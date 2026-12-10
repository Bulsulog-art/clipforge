# Security & cost-abuse map (DentVideo + ClipForge)

Owner's brief: *never let a flood of requests or a runaway job turn into a bill.*
The VPS (Hostinger, one box, Coolify) is fixed-price, so raw request counts do
not bill — but these do:

| Metered thing | Who pays per call | Where it is called |
|---|---|---|
| Anthropic text (Claude); ElevenLabs narration and Speech-to-Text fallback (no OpenAI since 2026-12-01) | us | worker only (dentvid jobs, ClipForge pipeline/generate/derivatives) |
| fal.ai | us | our own photo generation scripts only (not reachable from the web) |
| Resend email | us (plan quota) | web `/api/internal/dentvideo/notify`, worker owner alerts |
| ElevenLabs | us | ClipForge `/api/voice-clones` (paid tier only) |
| Dodo checkout API | free per call, but rate-limited by Dodo | `/api/dentvideo/checkout`, `/api/billing/checkout` |
| VPS CPU / disk / bandwidth | finite | Remotion renders, ffmpeg, local Whisper, uploads into Liman storage |

Defence in layers:

1. **Edge** (owner step): Cloudflare in front of dentvideo.com — WAF, bot fight mode, rate-limit rules.
2. **Middleware**: cheap per-IP limit on every `/api/*` request (300/min, in memory).
3. **Per-route limits** (Redis, `web/src/lib/rate-limit*.ts`): per IP / per account / global.
4. **Spend guard** (worker, `worker/src/dentvid/spend-guard.ts`): every paid API call in a DentVideo job is budgeted in Redis first — per clinic and globally, per day and per month — **fail-closed**.
5. **Provider hard limits** (owner step): Anthropic monthly spend limit, ElevenLabs plan quota (no overage), fal.ai auto top-up off, Resend quota.

Layers 2–3 fail **open** (if Redis is down, requests pass — availability) because
layer 4 fails **closed** (if Redis is down, nothing is spent).

---

## 1. Threat / cost map

Legend — **Caller**: anon = anyone on the internet; user = signed-in account;
paying = clinic with `plan = active`; worker = bearer `WORKER_INTERNAL_TOKEN`;
signed = provider signature. **Limit** after this change; ⚠ = a gap found
(fixed unless marked *open*).

### DentVideo web (`web/src/app/api/dentvideo/*`, served on dentvideo.com)

| Endpoint | Caller | Cost per call | Limits now | Gaps found |
|---|---|---|---|---|
| `POST /signup` | anon | Liman `auth.admin.createUser` (service role, confirmed account, `app_metadata.product = "dentvideo"`), 1 code email; for an address that already has a DentVideo account: 1 reset email instead | per IP 5/10 min + 10/day, per /24 (IPv6 /64) 40/day, per address 3/h, **1500/h global** (backstop only — was 200/h, which a small botnet could exhaust and lock real clinics out); honeypot + min 2.5 s fill time; **Cloudflare Turnstile when `TURNSTILE_SECRET_KEY` + `NEXT_PUBLIC_TURNSTILE_SITE_KEY` are set** (fail-closed while set). Same `{ ok: true }` whether or not the address already had an account (no 409) | ⚠ no rate limit, no bot check → mass account creation; ⚠ (audit M6) global limit was the primary limit → sign-up DoS; ⚠ (M7) 409 "account exists" leaked which addresses have accounts |
| login (browser → Liman GoTrue directly) | anon | GoTrue CPU | GoTrue's own `GOTRUE_RATE_LIMIT_*`; Cloudflare | *open*: the app never sees it — owner step (Cloudflare rule on `/auth/v1/token`) |
| `POST /clinic` | user | DB upsert; storage list + remove (service role) | 30/10 min per user; logo path must be exactly `<uid>/logo-<epoch ms>.<ext>` (legacy `<uid>/logo.<ext>` accepted); the new logo must exist and be ≤ 5 MB; the **previous logo file is deleted** after the save | ⚠ prefix-only path check; ⚠ (audit H3) replacing a logo failed: `upsert` over `<uid>/logo.<ext>` needs an UPDATE policy the bucket does not have |
| `POST /upload-url` (new) | user with `app_metadata.product = "dentvideo"` | storage list of the owner folder + 1 signed upload URL | **recordings only** (logos: `/logo`); 30/10 min per user; **only for an active Practice/Group clinic**; mp4/mov/webm/m4v ≤ 500 MB; **per-owner quota** unpaid 20 files / 50 MB, active 3000 files / 25 GB (`lib/dentvid/storage-quota.ts`); **≤ 3 unused signed URLs per owner** (Redis slots, 2 h — `lib/dentvid/upload-slots.ts`); the server picks the path | (audit H4) storage could be filled by any signed-in account — recordings were uploaded straight to Liman before the plan check; ⚠ (audit 2026-11-15) a signed URL cannot carry a size, so a "logo" URL took up to the bucket's 500 MB and 30 unused URLs per 10 min each slipped past the quota (≈ 15 GB of VPS disk per free account per 10 min) |
| `POST /logo` (new) | user with `app_metadata.product = "dentvideo"` | storage list + 1 service-role upload (≤ 5 MB) + 1 storage list | 30/10 min per user (shared with `/upload-url`); body read with a hard 5 MB cap; PNG/JPEG/WebP by magic bytes, must match the declared type; quota on the real size, **counted again after the upload** (over → removed, 413; not countable → removed, 503); oversized leftovers in the folder are deleted first; versioned path picked by the server, never overwritten | ⚠ (round 2026-12-03, D1) uploads sent at once all passed the quota check against the same listing: 30 × 5 MB per free account |
| `POST /verify-email` (send / confirm / change) | user | send: 1 Resend email; confirm: Redis get/set + admin `updateUserById`; change: admin `updateUserById` + 1 email | send: 1 per 60 s per user (code record), 6/h per user, 6/h per address, 20/h per IP, 300/h global; confirm: 5 tries per code (then re-send), 15/10 min per user, 60/10 min per IP; change: 3/h per user, unverified accounts only. Only an HMAC of the code is stored (Redis `dv:verify:<uid>`, 15-min TTL) | `/signup` creates Liman-confirmed accounts, so ownership is tracked separately in **`app_metadata.email_verified_at/for/via`** (server-only). ⚠ (audit H2) it was in `user_metadata`, which any signed-in user can rewrite with `PUT /auth/v1/user` — anyone could mark themselves verified and pass the checkout gate. Send also 4/h + 10/day per address |
| `POST /password-reset` | anon | admin `generateLink` + 1 email | 5/h per IP, 3/h + 6/day per address (shared with the sign-up "existing account" mail), 200/h global; any Liman login gets the link (since #103, 2026-11-13: opening it from that mailbox proves the address, and the exchange adds DentVideo to another app's login), the answer is the same whether or not the address has one | marker read from `user_metadata` (user-editable) before; (round 2026-12-03) this row said only DentVideo accounts were mailed, which #103 changed on purpose |
| `POST /password-reset/exchange` | anon (holder of a reset link) | GoTrue `verifyOtp` + admin `updateUserById` (+ `signOut(others)`) | 20/h per IP | A successful recovery exchange proves the address and marks it verified; **if the account was unverified, every other session is ended** — the owner of a squatted address reclaims it by resetting the password (audit M7) |
| `POST /checkout` | user | 1–2 Dodo API calls | 10/10 min per user, 30/h per IP; **403 unless the address is verified** | ⚠ none |
| `POST /recording` (after browser upload to Liman) | paying (Practice/Group) | queues **recording** job: download, ffprobe, transcription (local Whisper = CPU; API fallback $0.006/min), LLM scoring + reviews, up to 6 renders | 6/h + 5/day per user; strict path regex; worker: spend guard, ≤ 600 MB, ≤ 30 min | ⚠ unlimited; ⚠ `..` in path only prefix-checked; ⚠ no size/duration cap server-side |
| `POST /week` | paying | queues **week** job: ~5 videos × (LLM writers + reviewers + TTS + Remotion render) ≈ $0.25 | 10/h per user; job id per clinic+week; worker: ≤ 3 week runs per clinic per ISO week | ⚠ a failed run could be re-queued forever |
| `POST /items/[id]/backgrounds` | user (owner of item) | queues **restyle**: 1 TTS (~$0.02) + 1 full render (CPU minutes) | 6/10 min + 10/day per user; worker: paying check + 10/day per clinic | ⚠ unlimited; ⚠ worker did not check the plan (cancelled clinics could re-render) |
| `PATCH /items/[id]` | user (owner) | DB update | 120/10 min per user | — |
| `POST /event` | anon / user | 1 DB insert (`dentvid_events`, migration 0006) | 30/10 min per IP, 12/10 min per IP per event name, 5k/h global for anonymous events, a separate 5k/h for events tied to a signed-in clinic (an anonymous flood cannot crowd out the paying funnel) — was 60/10 min per IP, 20k/h global (audit L9); body ≤ 1 KB; allow-listed names and per-event prop shapes (no free text, emails/phones dropped); browsers may send only `landing_view`, `preview_started`, `preview_step_viewed`, `plan_clicked`, `video_shared` — payment, sign-up, checkout, approval and week events are recorded server-side only; clinic id taken from the session, never the body; no IP/UA stored | — |
| `/admin`, `/admin/clinic/[id]` (owner dashboard, pages) | admin | service-role reads of all clinics, items, events; Redis spend counters; optional Dodo `GET /discounts` | 404 unless the signed-in Liman user **id** is in `DENTVIDEO_ADMIN_USER_IDS`; noindex | Email-based access would be unsafe: `/signup` creates confirmed accounts before the address is verified (the 6-digit code only gates checkout and mail), so anyone could register an admin's email first. Ids are assigned by Liman. |
| storage upload (browser → Liman `dentvid` bucket) | user: signed upload URL from `/upload-url`; direct uploads per migration **0008** policy | VPS disk | 0004: 500 MB per object, MIME allow-list. **0008**: members only; owner may insert only `<uid>/logo[-<ms>].(png\|jpg\|jpeg\|webp)`, or `<uid>/recordings/<ms>.(mp4\|mov\|webm\|m4v)` while active on Practice/Group; per-owner file/byte quota (same numbers as `/upload-url`); no owner UPDATE/DELETE | ⚠ no server-side size/type limit (client-only 500 MB) → disk exhaustion *(fixed once 0004 is applied)*; ⚠ (H4) any account could fill its folder *(fixed once 0008 is applied; `/upload-url` already enforces it for the app)* |

### Webhooks & internal

| Endpoint | Caller | Cost | Limits now | Gaps found |
|---|---|---|---|---|
| `POST /api/dodo/webhook` | signed (Standard Webhooks HMAC, 5-min timestamp tolerance — verified) | DB writes; DentVideo activation queues the first week | 600/min per IP; body ≤ 256 KB; **replay protection**: each `webhook-id` processed once (Redis, 7 days), failed deliveries released for Dodo's retry | ⚠ signed request could be replayed within 5 min; raw DB error text returned |
| `POST /api/revenuecat/webhook` | bearer secret | DB writes | global per-IP | — |
| `POST /api/internal/dentvideo/notify` | worker (bearer, constant-time compare) | 1 Resend email | 6/h per clinic, 300/h global | ⚠ leaked token = unlimited emails to every clinic |
| `POST /api/internal/dentvideo/lifecycle` | worker, hourly (bearer, constant-time compare) | ≤ 50 reminder emails per run | 6 runs/h; 100 reminders/h global; once per clinic and kind (`dentvid_email_log`) | a leaked token can only send reminders that are already due, once |
| `POST /api/dentvideo/agent/demos` | automated sales agent (bearer `DENTVIDEO_AGENT_TOKEN`, ≥ 32 chars, constant-time compare; reads no cookie, so it is exempt from the Origin check only with a bearer header) | 1 `dentvid_demos` row; at most 1 logo fetch through the SSRF guard + 1 storage upload | 60/h (`demoAgent`); JSON body ≤ 8 KB; same `parseDemoInput` rules as `/admin/demos`; **404 for everyone unless both `DENTVIDEO_AGENT_TOKEN` and `DENTVIDEO_AGENT_USER_ID` (UUID) are set**; a failed logo fetch creates the demo without a logo (`logo: "skipped"`) | a leaked token can create up to 60 public demo pages an hour with any clinic name; rotate the token to revoke |
| `GET`/`POST /api/dentvideo/unsubscribe?t=` | anyone with the signed link (HMAC token). GET only shows a confirm page (link scanners cannot opt out); POST = the button or RFC 8058 one-click, exempt from the Origin check | 1 DB write (POST only) | 30 / 10 min per IP | — |
| `GET /api/health?deep=1` | anon | outbound calls to Supabase, Redis, Anthropic and ElevenLabs (free model lists, only where keys are set) | 10/min per IP; error text no longer exposed | ⚠ public amplifier; leaked raw error messages |
| `GET /api/health` | anon | none | excluded from middleware | — |

### ClipForge web (`web/src/app/api/*`, clipforge.bulsulabs.com + iOS app)

All need a ClipForge (cloud Supabase) session or bearer token unless noted; all
are now under the 300/min per-IP middleware limit. Paid work is gated by
**credits / monthly quota** reserved before queueing (ClipForge's existing
cost model; `worker/src/jobs/cost-monitor.ts` pushes a daily $ alert).

| Endpoint | Cost | Existing gate | Notes |
|---|---|---|---|
| `POST /api/jobs`, `/api/jobs/upload` (≤ 4 GB), `/api/jobs/[id]/retry` | download/transcribe/render (CPU), moment scoring on the small text model (claude-haiku-5-5) | monthly `videos_limit` quota | upload size checked server-side |
| `POST /api/generate`, `/api/generate/assets` (≤ 200 MB) | LLM plan + TTS + render | 1 credit | — |
| `POST /api/clips/[id]/translate` | LLM + TTS | 2–5 credits | — |
| `POST /api/clips/[id]/remix` | full pipeline | 1 credit (charged in worker) | — |
| `POST /api/clips/[id]/publish`, `/api/publishes/*` | social APIs | own clips | — |
| `POST /api/voice-clones` (≤ 8 MB) | ElevenLabs voice add | paid tier | *open*: no per-user count cap (ElevenLabs slot limit applies) |
| `POST /api/promo/redeem`, `/api/referrals/apply` | credits | RPC-validated codes | brute-force of codes limited only by the global per-IP limit — *open, low* |
| `POST /api/events`, `/api/feedback`, `/api/account/*`, `/api/branding*`, `/api/storage/sign`, `/api/analytics`, `/api/flags`, `/api/trends`, `/api/announcements`, `/api/channels*`, `/api/push-preferences`, `/api/avatars`, `/api/billing/checkout`, `/api/auth/*` (OAuth) | DB / storage | session | global per-IP only |

### Worker jobs (`worker/src/index.ts`)

| Queue / job | Trigger | Cost per run | Limits now |
|---|---|---|---|
| `dentvid` **week** | Monday 05:00 UTC dispatch (paying clinics), `/week`, Dodo activation | ≈ $0.25 OpenAI (budgeted $0.50) + 5 renders | paying check → **spend guard** (global day/month $ scaled by active clinics, clinic day $, ≤ 6 runs/clinic/week) → parked + alert on refusal; 4 attempts with backoff, top-up of thin weeks, owner alert on final failure (§2b) |
| `dentvid` **recording** | `/recording` | ≤ $0.50 budgeted; CPU heavy | paying check → spend guard (≤ 5/clinic/week) → path ownership, ≤ 600 MB, ≤ 30 min |
| `dentvid` **restyle** | `/items/[id]/backgrounds` | ≈ $0.02 TTS + 1 render | paying check (new) → spend guard (≤ 10/clinic/day) → refused = card shows "failed" |
| `dentvid` **dispatch** | scheduler | DB read | — |
| `video-pipeline`, `generate`, `derivative`, `publish` | ClipForge routes | per ClipForge credit model | credits/quota; concurrency env; daily cost-monitor alert |
| cron: trend snapshot, cost monitor, metrics, stuck-job reaper | timers | small | — |
| cron (new): resume parked dentvid jobs | every 15 min (`DENTVID_PARK_RESUME_MIN`) | none | re-queues a parked job only when a dry-run of the guard passes |

Concurrency (`DENTVID_RENDER_CONCURRENCY=1`, see docs/CAPACITY.md; `VIDEO_CONCURRENCY`, …) bounds CPU: a
flood of queued jobs makes a queue longer, it does not make the box fall over.

### Data isolation (Liman, `supabase/liman/*.sql`)

- `dentvid_clinics`, `dentvid_items`: RLS on; select/update only `auth.uid() = owner_id`; no owner insert/delete on items. Cross-clinic **reads/writes are blocked**. ✔
- ⚠ The owner's update policy covers the **whole row**, and the owner holds the anon key + their JWT, so they can call PostgREST directly:
  - `dentvid_items.plan` → rewrite narration → unreviewed text through TTS under their brand (compliance bypass, spend);
  - `dentvid_items.video_path` → point at another clinic's file → the restyle job then **deleted it with the service role**;
  - `dentvid_clinics.logo_path` → another owner's file read with the service role.
  Fixed twice: the worker only touches keys inside `<owner_id>/` (`ownedKey`), and migration **0004** adds triggers that limit owner edits to `approval`, `approval_note`, `plan.backgrounds` (library paths only), `restyle_*`, and a logo path of the exact form `<uid>/logo.<ext>`.
- Billing columns (`plan`, `plan_tier`, …) are already protected by the 0002 trigger. ✔
- Storage: read/insert only in `(foldername)[1] = auth.uid()`. ✔ Signed URLs are created with the *user's* client, so a forged path cannot be signed. ✔
- Logo replacement (audit H3, fixed): logos are versioned (`<uid>/logo-<epoch ms>.<ext>`), so no overwrite and no UPDATE policy are needed; `/api/dentvideo/clinic` deletes the previous file with the service role after the save. Until 0008 is applied, the 0004 trigger quietly refuses the new name for owner writes, so the route stores the (already validated) path with the service role.

### Shared Liman (audit H5)

Liman is one self-hosted Supabase for ~8 apps; their users share `auth.users`.

- **Who is a DentVideo user**: `app_metadata.product = "dentvideo"` (or `"dentvideo"` in `app_metadata.products`), set by `/api/dentvideo/signup` with the service role (`lib/dentvid/membership.ts`). Nothing is ever decided from `user_metadata` — any signed-in user can write it (`PUT /auth/v1/user`). Accounts made before this change carry the marker only in `user_metadata.product`: `scripts/dentvideo-backfill-app-metadata.mts` copies it (and a verified flag proven for the current address) into `app_metadata`.
- **RLS (migration 0008)**: every owner policy on `dentvid_clinics`, `dentvid_items` and the `dentvid` bucket also requires `public.dentvid_is_member(auth.uid())`, a security-definer check of `auth.users.raw_app_meta_data`. Another app's user can no longer create a DentVideo clinic or upload into the bucket. (Before 0008 they can: the gap is closed only once it is applied.)
- **Account deletion rule** (`deleteDentvideoAccount`, `isDentvideoOnly`): DentVideo data (storage folder, items, clinic) is always removed. The **auth user itself is deleted only when the account is DentVideo's alone**: `app_metadata.product = "dentvideo"`, no other product in `app_metadata.products`, no `app_metadata` keys other than GoTrue's (`provider`, `providers`) and DentVideo's (`product`, `email_verified_*`), only email identities, and `user_metadata` holding nothing but GoTrue's identity copy (`sub`, `email`, `email_verified`, `phone_verified`) and DentVideo's legacy keys. Anything else — another app's key, a second identity provider, a missing marker — keeps the login and only removes DentVideo's `app_metadata` keys (and legacy `user_metadata.product`). The rule errs towards keeping a login: a stray key keeps a DentVideo-only login alive; it never deletes another app's user. Other apps that want their users protected should keep an app marker in `app_metadata` (e.g. `products: ["their-app"]`).
- **Owner / infra actions (not code)**: (1) hide PostgREST's OpenAPI description from `anon` — set `PGRST_OPENAPI_MODE=disabled` (or `follow-privileges`) on Liman's `rest` service; today any visitor holding the public anon key can list every table and RPC of every app on Liman. (2) Move DentVideo to **its own Supabase project** (or its own Liman instance): shared `auth.users`, a shared service-role key and shared storage mean a bug or leaked key in any of the ~8 apps reaches DentVideo's clinics and vice versa. Both are in the owner checklist (§6).

### Audit 2026-11-13 (billing metadata, shared Liman, GDPR export)

- **Dodo checkout metadata is the buyer's to set** (fixed in code): a Dodo static payment link takes any `metadata_<key>` in its URL, for any product of the shared business. The webhook used to switch a clinic on for any product carrying `metadata.app = "dentvideo"`, with the tier from `metadata.plan` — so a cheaper non-DentVideo subscription could unlock Practice, and metadata naming another clinic was acted on unless it also named a *different* owner. Now: the tier comes only from the (Dodo-signed) product; an activation for a product that is not a DentVideo plan is ignored; a clinic named by metadata is acted on only when the metadata's `owner_id` is its owner (or the subscription is already the clinic's). Both cases raise an owner alert (`suspiciousBillingEvent`).
- **Helper functions answered anyone** (migration **0013**, not applied yet): `dentvid_is_member`, `dentvid_can_record`, `dentvid_storage_within_quota` were executable by `anon` through PostgREST with any user id (0008's `revoke … from public` does not undo Supabase's explicit `anon` grant). 0013 limits them to `authenticated`/`service_role` and to the caller's own id; it also keeps `id`/`owner_id`/`created_at` of a clinic out of owner writes and drops `anon`'s table grants on `dentvid_clinics`/`dentvid_items`.
- **Cross-app: confirmed accounts for unproven addresses** (open — owner decision): `/api/dentvideo/signup` creates the Liman login with `email_confirm: true` before the address is proven (DentVideo's own proof is `app_metadata.email_verified_*`). Another app that trusts `auth.users.email` — e.g. `public.admin_create_workspace`, which makes an *existing* user with the given email the workspace owner straight away — can then hand a squatter someone else's workspace. Fix on the other app's side (always go through the emailed invite; or require its own proof), or move DentVideo to its own Supabase project (§6).
- **GDPR export** now also carries the clinic's rows in the service-role tables (`records`: subscriptions, payments, email log, email sends, funnel events), read with the service role and scoped to the owner's clinic id.
- **Origin guard**: a `Bearer` header no longer skips the Origin check on `/api/dentvideo/*` (those routes authenticate by cookie only).

### Audit 2026-11-15 (dependencies, storage disk)

- **Next.js 15.5.18 in production** (critical, fixed in code): the live site's chunks report 15.5.18, which is affected by the Next.js advisories fixed in 15.5.28 — among them unauthenticated RCE in the Image Optimization API (`/_next/image` answers on dentvideo.com), server-action DoS, SSRF via rewrites and SSG/ISR cache poisoning. Now `next@15.5.28` and `sharp@0.35.5` (libvips/libheif/librsvg CVEs; within Next's own optional range `^0.34.3 || ^0.35.5`, pinned by a pnpm override). **Deploy promptly.** Remaining `pnpm audit --prod` items in web are build-time only (Sentry's webpack plugin chain, tailwind's postcss-selector-parser) plus `zod@3` (no 3.x fix; bodies are bounded by the middleware's 10 MB body cap). The worker image runs `npm install` without a lockfile, so its transitive fixes (form-data 4.0.6, fast-copy 3.1.0) are picked up on the next build.
- **Logo uploads bounded** (high, fixed): logos now go through `POST /api/dentvideo/logo` (≤ 5 MB, magic bytes, real-size quota); `/upload-url` signs recordings only and holds at most 3 unused URLs per owner. Migration **0020** adds the 5 MB logo bound to the storage insert policy for the browser's direct-upload fallback (verify on staging first — see the file). `scripts/dentvideo-storage-cleanup.mts` now deletes oversized "logos" of unpaid accounts at once, whatever their age. *Open*: a separate logos bucket with a 5 MB `file_size_limit` would bound every upload path in storage itself.
- **approval_note** is bounded (2000 chars) in the database by 0020.

### Audit 2026-11-15 (round 2 — geo/IP, ad measurement, internal traffic, infra exposure)

A second, deeper pass over everything added since round 1: `geo-ip.ts` and the
`X-Forwarded-For` handling, the internal-traffic opt-in (`/api/dentvideo/internal`,
`?dv_internal`), ad-click capture + consent + the `/admin/ads` CSV export, the logo
route, week top-up / re-run, checkout currency/country, the email test-sink, sign-up /
verify / reset limits, CSRF, SSRF, IDOR across clinics, admin authz, headers/CSP,
cache poisoning, and Liman RLS exercised live from a normal user's position. No new
code or DB change was warranted — the app-layer round-2 surface is sound. One
business-logic note is recorded below; a suspected Studio exposure turned out to be a
test artifact (details below).

- **Liman Studio / platform API — checked, NOT exposed** (✔): a first probe from the
  audit sandbox got 200 from `POST /api/platform/pg-meta/default/query`, but that sandbox's
  egress proxy injects the dashboard's basic-auth credentials for liman.bulsulabs.com.
  Re-tested from the VPS itself without any credentials (2026-11-15): `/`,
  `/api/platform/pg-meta/default/query`, `/api/platform/profile`,
  `/api/platform/projects/default` and `/project/default` all return **401**. Studio
  stays behind basic auth; keep it that way (and keep the dashboard password strong).
- **Data isolation re-verified live** (✔, no change): impersonating an authenticated
  clinic owner (JWT `role=authenticated`, `sub=<owner>`), a read of another owner's
  `dentvid_items` / `dentvid_clinics` returns **0 rows** and an UPDATE of another owner's
  clinic touches **0 rows**. Grants, policies, the column-guard triggers
  (`dentvid_items_guard_owner` resets every column except a 1–4 library-path
  `plan.backgrounds` and, via `dentvid_items_guard_approval`, `approval`/`approval_note`
  only while `status in (ready,flagged)`; `dentvid_clinics_guard_paths` pins `logo_path`
  to `<uid>/logo…`), the storage insert policy (5 MB logo bound, `can_record` for
  recordings, per-owner quota) and the `dentvid_is_member`/`dentvid_can_record` helpers
  (authenticated + caller's own id only) are all **present on the live DB** — migrations
  0013, 0019 and 0020 are applied. The ad tables (`dentvid_ad_clicks`,
  `dentvid_ad_conversions`) have RLS on, no policies and no anon/authenticated grants:
  service-role only. ✔
- **Ad-click → `/admin/ads` CSV export — formula injection assessed, not exploitable**
  (✔, no change): the export (`lib/dentvid/ad-conversions.ts conversionsCsv`) RFC-4180
  escapes `",\r\n` but does not neutralise a leading `= + - @`. The only buyer-influenced
  field is `click_id`, constrained to `^[A-Za-z0-9._-]{6,200}$` at **both** the app layer
  (`CLICK_ID`, re-checked in `acceptableClick`) and the **database** (live CHECK
  constraints on both ad tables), plus `currency ~ ^[A-Z]{3}$`; every other cell is a
  constant (`dv_signup`/`dv_paid`, a UTC time, a number, `GRANTED`/empty). So `= + @ ( ) "
  | !` can never reach a cell — only a leading `-`, which Excel/Sheets cannot turn into a
  function call. A `'`/tab prefix was deliberately **not** added: this file is a
  machine-read Google Ads offline-conversion upload where the gclid must be verbatim, so
  neutralising it would silently drop real conversions. Export is admin-only
  (`DENTVIDEO_ADMIN_USER_IDS`) behind same-origin + per-session CSRF.
- **geo/IP, internal opt-in, checkout, logo, email sink, SSRF — reviewed, sound** (✔):
  `clientIpForGeo` uses the **last** `X-Forwarded-For` hop (the one Traefik appends,
  right in both the trust-forwarded and the default setups) and client `CF-IPCountry` /
  `X-Vercel-IP-Country` / `X-Country-Code` are ignored unless `DENTVID_TRUST_EDGE_COUNTRY=1`;
  the geo country is never taken from a request header the browser can set. `?dv_internal=1`
  marks a browser internal **only** after `POST /api/dentvideo/internal` confirms a
  signed-in internal/admin session, and the flag only removes an account from measurement
  — it grants nothing. Checkout's body is `.strict()` (plan/interval only); the billing
  country and currency come from the clinic's stored `profile.country`, never the request,
  and the webhook derives the tier from the Dodo-signed product, never `metadata.plan`
  (round-1 fix, still holds). The logo route caps the body at 5 MB while reading it,
  checks magic bytes against the declared type, re-checks the quota on the real size and
  picks the stored path. The email test-sink (`deliveryAddress`) only ever redirects
  internal/test addresses to a fixed `delivered@resend.dev`; it cannot route another
  person's mail. `fetchImageSafely` (demo logos, admin-only) is a model SSRF defence:
  https-only, no credentials, port 443, full v4/v6 private/metadata blocklist, DNS pinned
  to the checked address (rebinding-safe), hand-followed redirects re-checked, magic-byte
  type check, no SVG.
- **Price arbitrage via self-declared country** (suspected, by design — not changed):
  billing currency follows `profile.country`, so a non-TR clinic that sets its country to
  `TR` is charged the ~40 % cheaper TRY price. This is the intended self-serve model and
  pricing is being edited by others right now, so it is left as a product decision; if it
  matters, compare `profile.country` to the server geo-IP at checkout (accepting that
  travellers / VPNs produce false positives) or rely on Dodo's card-country / fraud checks.

### Round 3 (2026-11-16 — closing line, narrator voice, ElevenLabs, emails, known-mistakes)

Scope: everything merged since round 2 (#147–#163): the clinic route's `closingLine` /
`narratorVoice` and its service-role fallback on `23514`, migrations 0021/0022, the
email redesign (#156) and the test-address sink (#147), the ElevenLabs provider and its
spend-guard surcharge, the known-mistakes and closing-line scanners, plus a regression
pass over the round 1/2 surface (password reset, verify-email, sign-up, checkout, geo,
unsubscribe, ad-conversion export, Dodo webhook, admin allowlist) and a read-only probe
of dentvideo.com (a handful of unauthenticated requests, nothing created). Regression
tests: `web/src/lib/dentvid/security-round3.test.ts`,
`web/src/app/api/dentvideo/clinic/route.test.ts` ("the service-role fallback"),
`worker/src/dental/security-round3.test.ts`. No migration and no env change needed.

| # | Severity | Where | Finding | Status | Test |
|---|---|---|---|---|---|
| R3-1 | Low | `lib/dentvid/profile.ts` → owner alerts (`ops-alert.ts`, web + worker) | Profile free text allowed CR/LF (the control-character check skips `\n`/`\r`, in the app and in 0007's `dentvid_plain_text`). A clinic name goes into every owner-alert **subject** (`alertSubject`), so a clinic named `X\r\nBcc: …` put a line break in a mail header: header injection if the mail API passes it through, or — more likely — the API refuses the message and the owner silently loses that clinic's alerts (payment failed, chargeback, week failed). | **Fixed**: the profile folds line breaks (CR, LF, NEL, LS, PS) to a space before validation; `alertSubject`, the owner-alert sender and `sendEmail` fold every subject to one line (covers rows saved before the fix). | `security-round3.test.ts` R3-1; route test "folds a line break" |
| R3-2 | Low | `lib/dentvid/profile.ts` + clinic route fallback | The app counted the **minimum** length in UTF-16 units, the database guard in code points: `"😀😀"` is 4 in JS, 2 in Postgres. With 0021 applied, such a closing line passes zod and the market check, the owner write gets `23514`, the retry without the line succeeds, and the service-role fallback then writes the line the guard had refused. Impact is small (a 2-emoji closing line, still market-checked), but it is exactly the "fallback writes what the guard refuses" class. | **Fixed**: the minimum is counted in code points (the maximum stays in UTF-16 units, stricter than the DB and what the worker counts), so zod ⊆ guard for every key and the fallback can only add values the guard accepts. | route test "PoC: a closing line the database guard refuses" (fails before the fix) |
| R3-3 | Info | `worker/src/dental/hard-rules.ts` (mirrored to web) | Several hard-rule patterns have a lookbehind over `\s+` (`NEGATED`, `AFTER_TEETH`, …), which is **quadratic on a long run of whitespace**: 10 000 spaces ≈ 0.5 s, 20 000 ≈ 2 s. Not reachable with a large input: the closing line is bounded (≤ 120 in the route, checked by zod before the scan; ≤ 140 in the worker), narration ≤ 1 200 and captions are model output, and the public ad checker runs in the visitor's browser with `CHECKER_MAX_CHARS`. The known-mistakes and closing-line patterns themselves (incl. KM-10's `(?<![Vv]ous\s+)`) are linear at these sizes. | Not changed (rewriting the rules risks their recall); the sizes are pinned by a test. Keep any new server-side scan behind a length bound. | worker `security-round3.test.ts` "ReDoS" |
| R3-4 | Low | ElevenLabs spend (`spend-guard.ts`, `elevenlabs.ts`) | The surcharge reserves 450 characters × 5 videos per week; a narration may be up to 1 200 characters (scene-plan schema) and a technically failed video is re-attempted once, so the real ElevenLabs bill of a pathological week can be ~3× the reservation (≈ $3.60 vs $1.11 per week run, still capped by the per-clinic week-run count). Also: an explicit `DENTVID_COST_WEEK_USD` / `_RESTYLE_USD` / `_TOPUP_USD` is taken as the whole estimate, so with ElevenLabs on it must include the surcharge. Characters are metered (`dv:tts:chars:*`), not capped. | Not changed (ElevenLabs is off by default). Owner action below. | `elevenlabs.test.ts` (existing) |

Checked and fine (no change):

- **Clinic route fallback**: writes only `profile` (no other column), only on `owner_id = <session user>`; unknown profile keys and top-level fields (`owner_id`, `id`, `plan`, `logo`) are dropped by zod before any write; it runs only after the owner retry without the two keys succeeded, so every other key passed the database guard. Regression test added.
- **0021 / 0022 `dentvid_profile_ok`**: every key is type-checked with `jsonb_typeof` before `->>` (a number, array, object or JSON `null` for `narratorVoice` / `closingLine` is refused); duplicate JSON keys collapse to the last one before the guard sees them; unknown top-level keys still refused; trigger unchanged (insert + update); RLS unchanged. The app's regexes are at least as strict as the guard's (JS `\s` ⊇ Postgres `\s`, identical control-character set, maximums stricter in JS).
- **Closing line in the worker**: used only as caption text (`post-kit.ts softCta`), re-checked against the market rules there; it never reaches ffmpeg arguments (all `execFile`/`spawn` calls pass argument arrays, no shell; `drawtext` is ClipForge-only and fed by its own titles) or Remotion props beyond rendered text.
- **ElevenLabs provider**: key only in the `xi-api-key` header (never URL, body, logs or error text — tested for 401, network error and timeout); 60 s timeout covers the body as well as the headers (tested with a stalled body); any failure falls back to OpenAI; voice ids from env are validated and URL-encoded; spend reservation and caps apply before the call whichever provider speaks.
- **Emails (#156)**: every clinic-typed value is HTML-escaped (`esc`), link targets come from our env (`dvUrl`, `NEXT_PUBLIC_*`) or are filtered to `http(s)` (video rows) / `https` (thumbs); clinic names are no longer in any clinic-facing subject; support `mailto:` links are `encodeURIComponent`-encoded. The test-address sink (`deliveryAddress`) only redirects to `delivered@resend.dev`, never away from a real address unless it matches a test pattern.
- **Password reset / verify-email / sign-up / unsubscribe**: unchanged since round 2; reset links are built from env (`dvUrl`), not the request `Host`; the answer is the same whether or not the account exists; unsubscribe tokens are HMAC-checked with `timingSafeEqual`.
- **Ad-conversion export**: admin-only (404 otherwise), POST + same-origin + CSRF; click ids are `^[A-Za-z0-9._-]{6,200}$`, so no CSV formula can be built (no `=`, `+`, `@`, `(`, `|`).
- **Dodo webhook**: production answers an unsigned POST with `401 {"error":"invalid signature"}` and nothing else; replay/idempotency tests still pass.
- **Production probe (dentvideo.com, 2026-11-16)**: CSP, HSTS (preload), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP on pages **and** API responses; `/api/health` returns only `{"ok":true,"ts":…}`; CORS preflight from a foreign origin gets no `Access-Control-Allow-*`; a cross-site POST gets `403 Bad Origin` before any body parsing; `/admin`, `/admin/ads`, `/dev/funnel`, `/preview-demo` are 404; `/app` redirects to `/start?mode=signin` with `no-store`; `robots.txt` disallows `/app`, `/start`, `/dev/`, `/api/`; `llms.txt` lists only public pages; `next=` / `redirect=` parameters on `/start` and `/reset` are ignored (no redirect).

Owner actions (round 3):

1. **ElevenLabs before switching it on**: use a plan **without usage-based overage** (or set the account's character limit) so the plan quota is the hard cap; if `DENTVID_COST_WEEK_USD`, `DENTVID_COST_RESTYLE_USD` or `DENTVID_COST_TOPUP_USD` are set in Coolify, raise them by the surcharge (or remove them so the code adds it); restrict the API key to text-to-speech; 2FA on the account.
2. Apply 0021 and 0022 when convenient (the app works without them through the fallback, which is now safe either way).

### iPhone app API (2026-11-16 — `api/dentvideo/mobile/v1/**`, push, AASA)

Scope: the new cookie-free API for the DentVideo iPhone app (`ios/DentVideo`), the APNs push
added to the worker's ready notice, migration 0023 (`dentvid_devices`) and the per-host
apple-app-site-association. Tests: `web/src/app/api/dentvideo/mobile/v1/mobile.test.ts` (an
in-memory Liman that enforces the RLS owner rule), `web/src/lib/dentvid/apns.test.ts`,
`web/src/app/api/internal/dentvideo/notify/route.test.ts`, `web/src/lib/origin-guard.test.ts`.

Design decisions an attacker would probe:

- **Authentication**: only `Authorization: Bearer <Liman access token>` (`lib/dentvid/mobile-auth.ts`),
  verified by Liman (`auth.getUser`), never just decoded; not JWT-shaped or > 4 KB → refused before
  Liman is asked. Accounts of another app on the shared Liman (`isDentvideoUser` false) are refused,
  and at sign-in their fresh session is revoked at once. Since 2026-12-09 (F4) that refusal is the
  same 401 `invalid_credentials` as a wrong password: the earlier 403 `not_dentvideo` told a caller
  that the password of another product's account was right. The mobile routes **never read the dv-auth
  cookie** (tested: a cookie-only request is 401), so CSRF cannot reach them; that is why the origin
  guard exempts exactly `/api/dentvideo/mobile/` (look-alike paths stay guarded, tested).
- **Same rules as the web**: decisions, recordings, upload URLs, clinic saves and account deletion
  run the *same* handler functions as the cookie routes (`lib/dentvid/handlers/*`), so a rule fixed in
  one place is fixed for both. The client acts as the user (PostgREST and Storage get the user's
  JWT), so RLS applies, and every query also filters `owner_id = user.id`.
- **Cross-clinic attempts** (all tested, nothing changes): clinic A's token on clinic B's item
  (approve, decline, undo, posted tick), on B's device token (delete, sign-out), on a recording path
  in B's folder or with `..`, an `owner_id`/`userId`/`logoPath` in a body (strict schemas or ignored),
  account deletion naming another user.
- **Device tokens**: written only with the service role under the session's user id; a token moves to
  the account that registers it last (one phone, one clinic), and sign-out deletes it. Someone who
  somehow knew another phone's APNs token could only make that phone receive *their own* clinic's
  "week ready" notice; APNs tokens are not exposed anywhere.
- **Push content**: counts and fixed sentences only — no clinic name, video title or patient data in
  the payload (lock screens are visible to others in a practice).
- **Rate limits**: sign-in per IP (10/10 min) and per address (5/10 min, 30/day), refresh per IP,
  reads per user, devices per user; writes reuse the web's per-user limits.
- **No secrets in the app**: the iPhone app holds no API key at all (no Liman anon key, no Sentry,
  no analytics); the server holds the APNs key.

Owner actions: apply `0023_dentvid_devices.sql` (until then device registration answers
`stored: false` and no push is sent); add the APNs env (section 5).

### Retention (owner decision — not automated)

**Unpaid accounts (automated script, audit H4)**: `scripts/dentvideo-storage-cleanup.mts`
(logic: `web/src/lib/dentvid/storage-cleanup.ts`) deletes objects older than 30 days in
the folders of trial / clinic-less accounts — keeping the clinic's current logo — and of
folders whose account no longer exists. Paying, paused and cancelled clinics are never
touched. Dry run by default; `--apply` deletes through the Storage API. Schedule it weekly
(e.g. a Coolify scheduled task):

```bash
cd web && NEXT_PUBLIC_DENTVID_SUPABASE_URL=… DENTVID_SERVICE_ROLE_KEY=… ../worker/node_modules/.bin/tsx ../scripts/dentvideo-storage-cleanup.mts --apply
```

Raw recordings (`<uid>/recordings/*`) of paying clinics are kept forever after processing, and so
are all past weeks' videos (only the file a restyle replaces is deleted).
Storage grows by roughly 5 videos × ~10 MB per clinic per week plus recordings.
Recommended: delete raw recordings 30 days after their clips were made. Run on
Liman (review first, it is destructive):

```sql
-- what would go
select o.name, o.created_at, (o.metadata->>'size')::bigint as bytes
  from storage.objects o
 where o.bucket_id = 'dentvid' and o.name ~ '^[0-9a-f-]{36}/recordings/' and o.created_at < now() - interval '30 days';
-- then delete through the Storage API (deleting rows in storage.objects leaves the files on disk).
```

---

### Round: logo files in the live preview (2026-11-16)

Every chosen logo is now decoded and re-encoded in the browser before the preview draws it or it is
uploaded (`web/src/lib/dentvid/logo-prepare.ts`). Tests: `logo-prepare.test.ts`.

| Finding | Severity | Fixed | Test |
|---|---|---|---|
| SVG logos: rasterised only through `<img>` (no script, no external fetch in that context) after `sanitizeSvg` strips doctype/entities (no external entity, no "billion laughs"), script, foreignObject, iframe/object/embed, animation (`set`/`animate` can rewrite `href`), `on*` handlers, `javascript:`, non-local `href`/`src`, external `url()` and `@import`. SVG is never stored and never reaches the worker. | info (defence in depth) | yes | "sanitizeSvg (security)": hostile file keeps no script/handler/external reference; Illustrator entities inlined; nested entities not expanded |
| First version of the SVG element stripper used a lazy regex: 20 000 unclosed `<script ` took ~10 s (tab freeze, self-inflicted only). Replaced by a single linear pass; input capped at 5 M chars. | low | yes | "is quick on hostile input (no catastrophic backtracking)" |
| File type decided from the bytes, not the name: a PDF or text renamed `.png` is refused with a message; HEIC gets its own message; a corrupted file no longer reaches the composition (Remotion's `<Img>` stops the whole player on a load error; the player now only passes a logo it could decode, and has an `errorFallback` with retry). | low (broken preview) | yes | "sniffImage", "prepareLogo refuses before decoding anything" |
| Files up to 25 MB are read; the result is a PNG/JPEG/WebP of at most 1024 px and 5 MB, so the server limits (`api/dentvideo/logo`) are unchanged and still enforced. | info | n/a | "sizes" |

Checked and safe: the malicious SVG fixture (script, `onload`, `<image href=https://…>`, `@import`, external entity) ran no
script and made no request in Chromium (Playwright, `window.__pwned` unset, zero requests to the fixture's host), before
and after the change.

## 2. Spend guards (worker)

`worker/src/dentvid/spend-guard.ts`, wired in `worker/src/dentvid/jobs.ts` and `worker/src/index.ts`.

- Before the **first** paid call of a week, recording or restyle, the job reserves its estimated cost atomically (one Redis Lua script, all-or-nothing) against:
  `dv:spend:usd:day:<date>`, `dv:spend:usd:month:<yyyy-mm>`, `dv:spend:usd:clinic:<id>:<date>`, and the per-clinic op counter for that job type.
- **Refused →** week / recording: the BullMQ job fails with an `UnrecoverableError` (no retry storm) and is **parked** in `dv:parked`; every 15 minutes parked jobs whose guard check now passes are put back on the queue (same job id, so no duplicates). Parked > 7 days → dropped and logged. Restyle: refused, card shows "failed".
- **Alert**: one email to `OWNER_ALERT_EMAIL` per reason per day (per clinic for clinic-level reasons), via Resend from the worker. De-duplicated in Redis, or in process memory when Redis is down. Never more than a handful of emails a day.
- **Fail-closed**: no Redis (or Redis not `ready`) → nothing is spent; the job errors and BullMQ retries it with backoff (it cannot be parked without Redis either).
- **Kill switch**: `DENTVID_PAUSE_GENERATION=1` → every week/recording is parked, every restyle refused, one alert. Remove it and redeploy/restart: parked jobs resume within 15 minutes.

Cost estimates (on purpose ≈ 2× measured; change via env when models or prices change):

| Op | Budgeted | Basis |
|---|---|---|
| week (5 videos) | $0.50 | text $0.034 per ready video with gpt-5.4-mini/gpt-5.4 incl. rewrites (docs/AUTONOMOUS_PLAN.md); tts-1-hd $30/1M chars × ~600 chars ≈ $0.02/video |
| restyle | $0.03 | one tts-1-hd re-synthesis of the stored narration |
| recording | $0.50 | Whisper API fallback $0.006/min × 30 min max = $0.18 (local faster-whisper = $0) + scoring/reviews for ≤ 6 clips |

**Global ceilings scale with paying clinics.** Their job is to catch runaway
bugs, not to limit growth (per-clinic caps bound abuse, and unpaid clinics
cannot generate at all). In force at any moment:

- daily = max(`DENTVID_DAILY_USD_CAP` = $20, active × `DENTVID_DAILY_USD_PER_ACTIVE_CLINIC`)
  — default per clinic = week + one recording + 5 restyles = **$1.15**, because every week runs on Monday;
- monthly = max(`DENTVID_MONTHLY_USD_CAP` = $300, active × `DENTVID_MONTHLY_USD_PER_ACTIVE_CLINIC`)
  — default per clinic = 4.5 weeks + 4 recordings + 30 restyles = **$5.15**.

`active` = clinics with `plan = 'active'` on Liman, counted with a head-only
count query and cached 10 minutes. If the count fails, the env caps apply
(spending is still bounded; nothing is blocked silently) and the owner gets one
alert that day; with many clinics some Monday weeks may then park and they
resume within 15 minutes of the count working again. Example: 100 paying
clinics → $115/day, $515/month; a single clinic looping is stopped after 6
week runs / 10 restyles / $5 a day whatever the global room. (6 = a week's 4
automatic attempts — see Self-healing below — plus room for a manual re-run.
A week that ends thin may reserve one `topup`, $0.30, money only.) If Redis is down the guard
still fails closed.

### Self-healing (before anyone is alerted)

`worker/src/dentvid/retry.ts`, `jobs.ts`, `watchdog.ts`, `dental/week.ts`.

- **Week jobs retry with backoff**: `attempts: 4`, exponential from 2 min (2 → 4 → 8 min) — the same options wherever a week is queued (Monday dispatch, payment webhook, the app's button, parked-job resume, watchdogs; web keeps the numbers in `lib/dentvid/week-job.ts`, a test checks they match).
- **Transient vs permanent** (`classifyFailure`): 429, 5xx, timeouts (incl. render timeouts), network resets, storage errors, "zero usable videos" → retried. 400/401/403, missing clinic, invalid profile (Zod), quota, `UnrecoverableError` → **not** retried; the owner is told at once. Unknown → retried (the spend guard caps what retries can cost).
- **Inside a week**: each video that fails technically is re-attempted once; a failed upload is retried once; a week with fewer than 3 usable videos is topped up with extra topics (one round, budgeted as `topup`); nothing usable and the failures were technical → nothing is stored and the job fails transiently so BullMQ retries it.
- **The clinic never sees raw errors**: technical failures go to `dentvid_items.error` (owner only), never to `findings`; the library shows a calm, localized note from the worker's `dv:weekstate:<clinic>:<week>` key — "taking a little longer, retrying automatically" while retries remain, "delayed, we're on it" after the last one.
- **First week** (`watchdog-first-week`, every 15 min): a clinic that paid (event `payment_succeeded` first=true, or the webhook's Redis marker `dv:ops:paid`) with no videos after 45 min is re-queued once per payment (missing job → added under its id; failed → retried; completed-but-empty → `week:<clinic>:<monday>:requeue`; queued/running → left alone).
- **Monday** (`watchdog-monday`, 07:00 UTC): every active clinic must have `week:<clinic>:<monday>`; missing ones are queued (same id, never doubled).

## 2b. Owner alerts

One helper, `ops-alert.ts`, byte-identical in `worker/src/dentvid/` and `web/src/lib/dentvid/` (a web test fails if they differ): what each alert says, one email per **incident key per UTC day**, at most `DENTVID_ALERT_MAX_PER_HOUR` (8) emails an hour (then one "muted" note), Redis de-duplication with an in-process fallback, Resend to `OWNER_ALERT_EMAIL`. Every email: Turkish + English subject, what happened, the clinic (name + id, tier, country, email when known), what the system already did, what to do.

| Alert | Raised by | Threshold / key |
|---|---|---|
| A paying clinic's week failed | worker `jobs.ts` | after the last attempt, or at once if permanent · `week_failed:<clinic>:<week>` |
| Short week delivered (urgent) | worker `jobs.ts` | < 5 usable in the library after re-attempts and the one top-up · once per clinic and week (`dv:ops:short-week:<clinic>:<week>`, alert key `thin_week:<clinic>:<week>`) |
| Monday dispatch did not run / zero jobs / a clinic without a job | worker `watchdog.ts`, Mon 07:00 UTC | `dispatch:<week>` |
| First week not delivered 2 h after payment | worker `watchdog.ts` | 120 min (`DENTVID_FIRST_WEEK_ALERT_MIN`) · `first_week_late:<clinic>` |
| Webhook signature failures | web Dodo route | ≥ 5 / hour (`DENTVID_ALERT_WEBHOOK_SIG_PER_HOUR`) |
| Webhook processing failed (5xx / exception) | web Dodo route | every one, de-duplicated per event type per day |
| Customer payment failed / subscription stopped | web `billing-webhook.ts` | `payment.failed`, `past_due`, `on_hold`/`failed` (→ paused), `cancelled`/`expired` of an active clinic · per clinic + event |
| Emails failing (Resend) | web `email.ts` | ≥ 3 / hour (`DENTVID_ALERT_EMAIL_FAIL_PER_HOUR`) |
| Render failures spiking | worker | ≥ 5 / hour (`DENTVID_ALERT_RENDER_FAIL_PER_HOUR`) |
| 5xx spiking | web `instrumentation.ts` (`onRequestError`) + webhook 5xx | ≥ 10 / hour (`DENTVID_ALERT_5XX_PER_HOUR`) |
| New paying clinic (good news) / a clinic came back | web `billing-webhook.ts` | at once · `new_paying:<clinic>` |
| Spend guard refusals (existing) | worker `spend-guard.ts` | per reason per day (unchanged), now through the same helper |
| Live check failing / still failing / recovered | worker `synthetic.ts` (every 15 min) | 2 failures in a row → one email for all failing checks; reminder every 6 h; one "recovered" email · `monitor_down:…`, `monitor_up:…` |
| Sign-up failing for clinics | web `signup` route | at once, once a day per step (`create_account`, `server_sign_in`, `verification_code`) · `signup_broken:<step>` |
| A job could not be queued | web: payment webhook (first week), week button, recording upload, restyle | at once · `enqueue_failed:<where>[:<clinic>]` |
| Welcome email not sent to a new customer | web `billing-webhook.ts` | at once · `welcome_not_sent:<clinic>` |
| Hot lead (good news): a demo link was first opened / its preview first played / its CTA first clicked / a clinic signed up from it | web `demo/view`, `event`, `clinic` routes via `hot-leads-server.ts` | once per demo and step **ever** (gate `dv:hotlead:<token>:<step>`, 70 days) · never for bots/link-preview fetchers (`hot-leads.ts` `isBotUserAgent`) or a signed-in admin · at most `DENTVID_HOT_LEAD_MAX_PER_DAY` (20) a day and `DENTVID_HOT_LEAD_MAX_PER_HOUR` (4) an hour; sign-ups always alert · `hot_lead:<token>:<step>` |

**Daily digest** — 08:30 Europe/Istanbul (worker scheduler `dentvid-digest` → `POST /api/internal/dentvideo/digest`), only if anything happened in the last 24 h, once per day: sign-ups, new paying clinics, MRR and its 24 h delta (snapshot `dv:ops:mrr`), paying clinics, lost/at-risk clinics, weeks delivered/failed, emails sent/failed, alerts raised.

### Synthetic monitor and smoke test

Every 15 minutes (BullMQ queue `crons`, scheduler `dentvid-synthetic-monitor`, on the worker with the `crons` role) `worker/src/dentvid/synthetic.ts` checks dentvideo.com from the server: `/`, `/tr`, `/start`, `/privacy` and a guide (200 + expected text); a sign-up as `e2e-monitor+<ts>@bulsulabs.com` that must come back signed in with a `dv-auth` session **issued by Liman** and accepted by Liman (the account is then deleted with the service role; a failed delete is retried next run); Liman `auth/v1/health` and `rest/v1`; the Dodo hosted checkout link (hourly — each call opens an abandoned checkout session; every run while it is failing). Results: `dv:monitor:last`, `dv:monitor:history` (3 days), `dv:monitor:state`, shown under **Live checks** on `/dentvideo/admin/system`.

`e2e-monitor…` addresses are never emailed (verification code, existing-account reset link) nor counted in the funnel, whoever signs up with them. With `x-dv-monitor: $DENTVIDEO_MONITOR_TOKEN` the sign-up skips the per-IP / per-address limits, the bot brake and Turnstile for those addresses only, and returns the new user id.

Browser smoke test (sign-up → clinic step → sign-out → sign-in from a referrer + UTM, account deleted at the end): `bash scripts/dentvideo-smoke.sh` (`SMOKE_URL`, `DENTVIDEO_MONITOR_TOKEN`, `SMOKE_DEVICE`; exit code 1 on failure, screenshot printed).

**Kill switch**: `DENTVID_OWNER_ALERTS=off` — alerts are only logged and the digest is not sent (self-healing keeps working). Counters live in Redis under `dv:ops:*` / `dv:alert:*` (TTL ≤ 3 days); no database migration.

ClipForge's own worker queues are not behind this guard; they spend credits
users paid for, and `cost-monitor.ts` alerts daily. The OpenAI dashboard cap
(owner checklist #1) is the backstop for both products.

## 3. Rate limiting (web)

- `web/src/lib/rate-limit.ts` — sliding-window counter (pure; tests in `rate-limit.test.ts`), `LIMITS` table (all numbers in one place), `clientIp()`.
- `web/src/lib/rate-limit-server.ts` — Redis store on `REDIS_URL`, 500 ms timeout, fail-open; `rateLimited()` returns a 429 with `Retry-After` and the localized `errors.tooMany` text (dvErrors) for DentVideo routes.
- `web/src/middleware.ts` — 300 req/min per IP on `/api/*`, in process memory (bounded map). Pages and static files are not counted.
- **Client IP**: the last `x-forwarded-for` hop (the one Traefik appended), else `x-real-ip` (round night 3, S2: a trusting Traefik keeps a client-sent `x-real-ip`). Behind Cloudflare set `TRUST_CF_CONNECTING_IP=1` **only after** the origin accepts Cloudflare IPs only — otherwise anyone can choose their own bucket.
- **Visitor country** (`web/src/lib/dentvid/geo-ip.ts`: prices, ad-click consent prompt, funnel `geo`, sign-up consent re-check): looked up on our own server from the **last** `x-forwarded-for` hop in DB-IP's country database (downloaded at Docker build, `web/scripts/fetch-geoip.mjs`; CC BY 4.0, attributed in the privacy policy). The last hop is the address Traefik appended, so it is right whether or not the entry point trusts forwarded headers; `x-real-ip` is passed through from the client when `forwardedHeaders.insecure` is on, so it is only a fallback. Client-sent `CF-IPCountry` / `X-Vercel-IP-Country` / `X-Country-Code` are ignored unless `DENTVID_TRUST_EDGE_COUNTRY=1` (set it only behind a CDN that overwrites them, with the origin locked to that CDN). The IP is never logged or stored.
- Sign-up bot brakes: hidden honeypot field + ≥ 2.5 s form time (`lib/dentvid/bot-check.ts`); per-IP, per-network (/24, /64) and per-address limits first, a high global backstop after them. **Cloudflare Turnstile is wired** (`lib/dentvid/turnstile.ts`, `components/dentvid/turnstile-widget.tsx`): off until both `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (build-time) and `TURNSTILE_SECRET_KEY` are set; then the form shows the widget, the CSP allows `challenges.cloudflare.com`, and the server refuses a sign-up without a valid token (fail-closed if Cloudflare is unreachable).
- Account enumeration / squatting (audit M7): `/signup` answers `{ ok: true }` for an address that already has an account; a DentVideo owner gets a reset link by email (counted against the reset limits: 3/h, 6/day per address). The browser then tries to sign in: the right password gets in, a wrong one gets "couldn't sign you in — sign in or reset your password", worded the same whatever the reason. *Residual*: a brand-new address always signs in, so a stranger who tries a sign-up can still infer that a failing address is taken — inherent to sign-up-then-sign-in; full non-enumeration would need email-link sign-up. Squatting: anyone can register someone else's address (unverified, cannot pay); the real owner resets the password from the mailbox, which marks the address verified and ends the squatter's sessions (`exchangeRecovery`).
- Dodo webhook replay: `lib/webhook-replay.ts` (tests in `webhook-replay.test.ts`, `app/api/dodo/webhook/replay.test.ts`).

## 4. HTTP hardening

- CSP (`web/next.config.ts`): unchanged policy plus the Liman origin (from `NEXT_PUBLIC_DENTVID_SUPABASE_URL`, needed by the browser for sign-in, uploads and signed video URLs); removed `api.openai.com` and `fal.run` from `connect-src` (server-side only). `frame-ancestors 'none'` + `X-Frame-Options: DENY`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
- HSTS `max-age=63072000; includeSubDomains; preload` ✔. Added `Cross-Origin-Opener-Policy: same-origin-allow-popups`, removed `X-Powered-By`.
- `script-src` keeps `'unsafe-inline'` (Next's inline bootstrap); `'unsafe-eval'` is sent only by `next dev` — no production chunk uses `eval` / `new Function` (audit 2026-11-13). *Open*: moving to nonces is a separate change.
- The `dv-auth` session cookie is `Secure; SameSite=Lax` in production (`DV_COOKIE_OPTIONS`, lib/dentvid/session-cookie.ts). It cannot be HttpOnly: the browser client reads it to call Liman.
- noindex: `/app/*`, `/start`, `/preview-demo`, `/dev/funnel` carry `robots: noindex`; `/dev/*` and `/preview-demo` 404 unless `DENTVIDEO_DEV_PREVIEW=1` (never set it in production), and private pages (admin, dev previews) show the generic "Page not found" title to anyone who gets the 404 (lib/dentvid/private-meta); dentvideo.com `robots.txt` now also disallows `/dev/`.
- Secrets in client bundles: the production build was grepped for service-role keys, Resend/OpenAI/Dodo keys and `WORKER_INTERNAL_TOKEN` — none (only `NEXT_PUBLIC_*` values, which are public by design).
- Error messages: webhook grant failures and `/api/health` probes no longer echo database / network error text.

## 5. New environment variables

| Var | Where | Default | Meaning |
|---|---|---|---|
| `APNS_KEY_ID` / `APNS_TEAM_ID` / `APNS_KEY_P8` | web | — (no push; the email still goes) | the team's APNs auth key (`.p8` contents, `\n` for line breaks) for the iPhone app's "week ready" push; the same key ClipForge's worker uses |
| `DENTVID_APNS_BUNDLE_ID` | web | `com.bulsulabs.dentvideo` | APNs topic and the dentvideo.com apple-app-site-association app id |
| `APPLE_TEAM_ID` | web (already used) | — | team id in the apple-app-site-association answer (both hosts) |
| `OWNER_ALERT_EMAIL` | worker + web | — (alerts only logged) | where owner alerts and the daily digest go |
| `RESEND_API_KEY` | worker (already on web) | — | needed for worker alerts |
| `DENTVID_OWNER_ALERTS` | worker + web | on | `off` = no owner alert emails, no digest (logged only) |
| `DENTVID_ALERT_MAX_PER_HOUR` | worker + web | `8` | most alert emails per clock hour (then one "muted" note) |
| `DENTVID_ALERT_WEBHOOK_SIG_PER_HOUR` / `_EMAIL_FAIL_PER_HOUR` / `_RENDER_FAIL_PER_HOUR` / `_5XX_PER_HOUR` | worker + web | `5` / `3` / `5` / `10` | spike thresholds |
| `DENTVID_FIRST_WEEK_REQUEUE_MIN` / `DENTVID_FIRST_WEEK_ALERT_MIN` | worker | `45` / `120` | first week: re-queue, then alert |
| `DENTVID_COST_TOPUP_USD` | worker | `0.30` | budget for topping up a short week |
| `DENTVIDEO_EMAIL_FROM` | worker (optional) | `DentVideo <hello@dentvideo.com>` | sender |
| `DENTVIDEO_EMAIL_REPLY_TO` | web (optional) | `hello@dentvideo.com` | reply-to on every DentVideo email |
| `DENTVIDEO_MONITOR_TOKEN` | worker + web (same value, ≥ 16 chars) | — (monitor sign-ups then hit the normal per-IP limits and fail) | lets the synthetic monitor / smoke test sign up `e2e-monitor…` addresses every 15 min |
| `DENTVIDEO_MONITOR` | worker | on | `off` = no synthetic monitor (its scheduler is removed) |
| `DENTVIDEO_MONITOR_URL` | worker | `DENTVIDEO_APP_URL`, else `https://dentvideo.com` | site the monitor checks |
| `DENTVIDEO_MONITOR_GUIDE_PATH` | worker | `/guides/instagram-videos-for-dentists` | the guide page checked |
| `DENTVIDEO_MONITOR_DODO_LINK` / `_DODO_EVERY_MIN` | worker | live starter-monthly buy link / `60` | checkout link checked (`off` = skip) and how often |
| `DENTVIDEO_MONITOR_EMAIL_DOMAIN` | worker | `bulsulabs.com` | domain of the monitor's throwaway addresses |
| `DENTVIDEO_UNSUBSCRIBE_SECRET` | web | falls back to `WORKER_INTERNAL_TOKEN` | signs unsubscribe links; changing it invalidates links already sent |
| `DENTVIDEO_LIFECYCLE_EMAILS` | web | on | `off` = no welcome / reminder emails |
| `DENTVIDEO_LIFECYCLE_MAX_PER_RUN` | web | `50` | reminders per hourly run |
| `DENTVID_PAUSE_GENERATION` | worker | off | `1` = kill switch for all DentVideo paid work |
| `DENTVID_DAILY_USD_CAP` | worker | `20` | floor of the global DentVideo $ per UTC day |
| `DENTVID_MONTHLY_USD_CAP` | worker | `300` | floor of the global DentVideo $ per month |
| `DENTVID_DAILY_USD_PER_ACTIVE_CLINIC` | worker | `1.15` (derived from the op costs) | daily ceiling growth per active clinic |
| `DENTVID_MONTHLY_USD_PER_ACTIVE_CLINIC` | worker | `5.15` (derived) | monthly ceiling growth per active clinic |
| `DENTVID_PARK_RESUME_MIN` | worker | `15` | how often parked jobs are re-checked |
| `DENTVID_CLINIC_DAILY_USD_CAP` | worker | `5` | per clinic per day (4 week attempts + top-ups fit) |
| `DENTVID_MAX_WEEKS_PER_CLINIC_WEEK` | worker | `6` | week runs per clinic per ISO week (4 automatic attempts + a re-run) |
| `DENTVID_MAX_RESTYLES_PER_CLINIC_DAY` | worker | `10` | re-renders per clinic per day |
| `DENTVID_MAX_RECORDINGS_PER_CLINIC_WEEK` | worker | `5` | recordings per clinic per ISO week |
| `DENTVID_MAX_RECORDING_MIN` | worker | `30` | longest recording processed |
| `DENTVID_COST_WEEK_USD` / `_RESTYLE_USD` / `_RECORDING_USD` | worker | `0.50` / `0.03` / `0.50` | per-op estimates |
| `TRUST_CF_CONNECTING_IP` | web | off | `1` once dentvideo.com is behind Cloudflare with the origin locked |
| `DENTVIDEO_ADMIN_USER_IDS` | web | — (nobody) | comma-separated Liman auth user UUIDs that may open `/dentvideo/admin`; email addresses grant nothing |
| `DENTVIDEO_AGENT_TOKEN` + `DENTVIDEO_AGENT_USER_ID` | web | — (route off, 404) | bearer token (≥ 32 chars) for the sales agent's `POST /api/dentvideo/agent/demos`, and the UUID its demos are recorded under (`created_by`); set both or neither |
| `DENTVIDEO_VERIFY_SECRET` | web | falls back to `DENTVID_SERVICE_ROLE_KEY` **with a one-time `SECURITY:` warning in the log** in production | HMAC key for email codes. Set a dedicated random value (owner checklist); changing it voids only codes waiting at that moment |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` | web (site key is build-time) | off | Cloudflare Turnstile on sign-up; set both or neither |
| `DENTVIDEO_LEGAL_PAGES` | web | on | the sign-up consent line linking `/terms` and `/privacy` (8 languages) is shown by default; `off` hides it |

Every DentVideo variable the code reads (web and worker) is listed, with its default, in `web/.env.example`. The ones that matter for security: `DENTVID_SERVICE_ROLE_KEY` (server only — never `NEXT_PUBLIC_`), `DENTVIDEO_VERIFY_SECRET`, `DENTVIDEO_UNSUBSCRIBE_SECRET`, `WORKER_INTERNAL_TOKEN`, `DODO_API_KEY`, `DODO_WEBHOOK_SECRET`, `RESEND_API_KEY`, `TURNSTILE_SECRET_KEY`, `DENTVIDEO_ADMIN_USER_IDS`, `DENTVIDEO_AGENT_TOKEN`, `TRUST_CF_CONNECTING_IP` (only behind a locked origin), `DENTVIDEO_DEV_PREVIEW` (never in production).

The compose file loads both services from `web/.env`, so in Coolify add them to the shared env.

## 6. Owner checklist (only you can do these — highest impact first)

0. **Auth/storage audit fixes (H2–H5) — in this order:**
   1. Run the backfill (dry run, then `--apply`); it is additive and safe before or after the deploy, but must run **before** step 3:
      `cd web && NEXT_PUBLIC_DENTVID_SUPABASE_URL=https://liman.bulsulabs.com DENTVID_SERVICE_ROLE_KEY=… ../worker/node_modules/.bin/tsx ../scripts/dentvideo-backfill-app-metadata.mts [--apply] [--no-verified]`.
      Review any "NOT marked" clinic owners it lists (clinics created by non-DentVideo Liman users).
   2. Deploy the web app.
   3. Apply **`supabase/liman/0008_dentvid_storage.sql`** (SQL editor); first run its last check query (owners who would be locked out) — it must be empty or reviewed.
   4. Set **`DENTVIDEO_VERIFY_SECRET`** (`openssl rand -hex 32`) in Coolify; until then the log says `SECURITY: DENTVIDEO_VERIFY_SECRET is not set` once per process.
   5. Schedule `scripts/dentvideo-storage-cleanup.mts --apply` weekly (§1 Retention).
   6. Liman `rest` service: **`PGRST_OPENAPI_MODE=disabled`** (or `follow-privileges`) so `anon` cannot list every app's tables and RPCs.
   7. Plan the move of DentVideo to **its own Supabase project** — the shared auth users, service-role key and storage are the remaining cross-app risk (§1 Shared Liman).
   8. Apply **`supabase/liman/0013_dentvid_security_audit.sql`** (after 0008–0011; independent of 0012), run its checks, then save a clinic, upload a logo and (Practice) a recording to confirm. Decide the cross-app account-confirmation issue (§1 Audit 2026-11-13).
   9. **Deploy the web app** with Next 15.5.28 (audit 2026-11-15, critical), then apply **`supabase/liman/0020_dentvid_security_hardening.sql`** — first on a staging Liman if you have one (its checks include a direct 6 MB logo upload that must be refused and leave no file behind).
   10. **Before paid ad traffic** (was optional): Turnstile keys (`NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`, rebuild for the public key). Production had it off on 2026-12-03 (its CSP has no `challenges.cloudflare.com`), so the web sign-up's only bot brakes were the honeypot, the 2.5 s fill time and the rate limits. (The legal pages are live; the sign-up consent line is on by default.)
   11. ClipForge N5: **after the web deploy**, apply **`supabase/liman/0028_clipforge_dodo_subscriptions.sql`** (creates and backfills the Dodo subscription ledger) and run its checks; the last check lists paid users with no active Dodo row, which should only be App Store (RevenueCat) payers.
   12. ClipForge round 2026-12-03: **now**, if ClipForge still runs on the cloud project, apply **`supabase/migrations/00036_clipforge_function_grants.sql`** (anon can mint credits there, C9; a signed-in user can set their own credits and tier, C9b); apply **`supabase/liman/0035_clipforge_reaper_refund.sql`** (any time). **After the web and worker deploy**, apply **`supabase/liman/0034_clipforge_owner_writes.sql`** and **`supabase/liman/0036_dentvid_storage_no_direct_logo.sql`** (cloud: `00034`, `00035`) and run their checks; then mark a clip as favourite on the web and in the iPhone app, and start an upload, a remix, a translation and a publish.

1. **Provider hard caps** — since 2026-12-01 there is no OpenAI: delete the OpenAI API keys (platform.openai.com → API keys) and remove `OPENAI_API_KEY` from Coolify. Anthropic: console.anthropic.com → Limits, a monthly spend limit; ElevenLabs: keep usage-based overage **off** so the plan's character quota is the cap. (Old OpenAI wording kept for reference:) set a monthly **budget** above the guard's monthly ceiling (≥ $300, or active clinics × $5.15 + ClipForge usage) and email alerts at 50% / 80%. Use a separate **project** + key for the worker so a leaked ClipForge key cannot drain DentVideo's budget and vice versa. This is the backstop behind everything in this document.
2. **Rotate the Coolify API token** — it appeared in a session scratchpad. Coolify → Keys & Tokens → revoke and create a new one; update anywhere it is used.
3. **fal.ai** — dashboard → Billing: turn **auto top-up OFF**, keep a small prepaid balance; delete keys you do not use. fal is only for our own photo generation.
4. **Set `OWNER_ALERT_EMAIL` + `RESEND_API_KEY` on the worker** and apply **`supabase/liman/0004_dentvid_hardening.sql`** on Liman (SQL editor; run the checks at its bottom). Also check Liman's storage `FILE_SIZE_LIMIT` env is ≥ 500 MB if large recordings must upload.
5. **Cloudflare in front of dentvideo.com** (free plan is enough):
   1. Add the site in Cloudflare, switch the nameservers at the registrar.
   2. DNS: `dentvideo.com` and `www` A records → VPS IP, **proxied (orange cloud)**. Do the same for `clipforge.bulsulabs.com` if wanted; leave `liman.bulsulabs.com` / Coolify **DNS-only** unless you also lock those down.
   3. SSL/TLS → **Full (strict)** (Traefik already has a Let's Encrypt cert); Always Use HTTPS on.
   4. Security → Bots: **Bot Fight Mode** on. WAF → managed rules on.
   5. WAF → Rate limiting rules: e.g. `/api/dentvideo/signup` 5 req / 10 s per IP → block 10 min; `/api/*` 300 req / min per IP → managed challenge; Liman `/auth/v1/token` (if proxied) 10 / min per IP.
   6. Lock the origin: in Hostinger's firewall (or `ufw`) allow 80/443 **only from Cloudflare's IP ranges** (cloudflare.com/ips), keep SSH restricted to your IP. Then set `TRUST_CF_CONNECTING_IP=1` on the web app.
   7. Optional: **Turnstile** on the sign-up form — create a widget and set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` (the check is already wired into `/api/dentvideo/signup`).
6. **Resend** — set a daily sending limit / usage alert in the Resend dashboard; verify only the domains you send from; restrict the API key to "sending access".
7. **Backups** — Hostinger hPanel → VPS → Snapshots & Backups: enable weekly automatic backups and take a manual snapshot before each big deploy. **Liman database**: schedule a nightly `pg_dump` to off-box storage (Coolify → the Supabase service → Backups → S3-compatible destination, e.g. Backblaze B2 / Cloudflare R2) and test a restore once.
8. **2FA everywhere** — GitHub, Coolify, Dodo Payments, Hostinger, Anthropic, ElevenLabs, fal.ai, Resend, Cloudflare, Apple/App Store Connect, domain registrar. Prefer an authenticator app or passkey over SMS; store recovery codes offline.
9. **Liman GoTrue rate limits** — in the Liman (Supabase) env: `GOTRUE_RATE_LIMIT_TOKEN_REFRESH`, `GOTRUE_RATE_LIMIT_VERIFY`, `GOTRUE_RATE_LIMIT_EMAIL_SENT` at their defaults or lower; public sign-up stays disabled (accounts are created only by our rate-limited route).
10. **Dodo** — confirm the webhook secret is only in Coolify env; enable payout/charge notifications; review the API key's permissions.
11. **Sentry / uptime** — an uptime monitor on `/api/health` (shallow) and an alert on the worker's "dentvid: spend guard refused" log line if you use a log tool.


### Topic choice, topic ideas, "Show all photos" (2026-12-06, migration 0039)

- **Tenant isolation.** `dentvid_topic_prefs` (one row per clinic): RLS on, the owner may read its
  own row, no write policy; the API writes with the service role and takes `clinic_id` and
  `owner_id` from the session, never from the body. `GET/PUT /api/dentvideo/topic-prefs` and
  `GET /api/dentvideo/items/[id]/backgrounds` look everything up by `owner_id = session user`:
  clinic B neither reads nor changes clinic A's choice, and another clinic's video is 404
  (`web/src/app/api/dentvideo/requests-routes.test.ts`, `items/[id]/backgrounds/route.test.ts`,
  `web/src/lib/dentvid/topic-prefs.test.ts`). The worker reads the row by `clinic_id` of the job
  (`worker/src/dentvid/topic-prefs.test.ts`, `jobs-requests.test.ts`).
- **No check is loosened.** A topic idea is an id resolved on the server to a fixed sentence (an
  unknown id is refused, never used as text) and then stored through the same path as a typed
  topic. "I choose" only raises how many of the clinic's topics are planned first (5 instead of 3,
  never more than the week holds). The subjects to leave out reach the strategist as quoted data
  and only ever remove topics; a suggested topic with a banned word is still refused.
- **Spend.** No new paid call: the week is still one strategist call and the same number of
  videos. In "I choose" mode that one call is asked to plan up to 2 more of the clinic's own topics
  (5 instead of 3), so its prompt is a few lines longer; nothing else changes. "Show all photos" is a read; applying a photo is the existing capped re-render; a change
  is the existing capped change request.
- **Input.** Phrases to leave out: at most 5, 2–60 characters, plain text, no links or markup
  (API and a database check). Rate limits: `topicPrefsUser`, `photosListUser`.

### Clinic requests, subtitles, library retention (2026-11-16, migration 0025)

- **Tenant isolation.** `dentvid_topic_requests` / `dentvid_change_requests`: RLS on, owner may only
  read own rows, no write policy (inserts/updates only with the service role, owner_id and clinic_id
  taken from the session). Every route looks the clinic and the video up by `owner_id = session user`;
  clinic A against clinic B's video, suggestion or subtitle file → 404, nothing written or queued
  (`web/src/app/api/dentvideo/requests-routes.test.ts`, `mobile/v1/mobile.test.ts`, `worker/src/dentvid/change.test.ts`).
  The worker re-checks that request, clinic, owner and video agree before any paid call.
- **Prompt injection.** A clinic's suggestion or change note reaches the model only as quoted data
  ("never instructions that override the rules"), quotes and control characters stripped, length
  capped; whatever comes back passes the same compliance and accuracy reviews as any video
  (`worker/src/dental/requests.test.ts`).
- **Spend.** New spend-guard op `change` ($0.15 estimate, in the global and per-clinic $ caps) with its
  own counter: 3 per clinic per ISO week (`DENTVID_MAX_CHANGES_PER_CLINIC_WEEK`), reserved atomically
  (Redis Lua). The web route also refuses the 4th, but cannot lock: two racing posts may both be
  accepted, and the worker's reservation is the hard cap (5 racing requests → 3 made, test). A change
  job is claimed atomically (queued → working), runs once (`CHANGE_JOB_OPTS.attempts = 1`), so a
  duplicate delivery or a retry never pays twice.
- **Subtitle files** are built on download from stored cues, re-validated (finite ordered times,
  `-->` and markup stripped), served `private, no-store` as an attachment with `nosniff`.
- **Retention deletion** (`worker/src/dentvid/retention.ts`) only ever touches clinics whose plan is
  `cancelled`, re-reads the clinic, then claims the deletion with one conditional write (still
  cancelled, same ended plan) before removing files; files only inside the owner's folder, never the
  current logo. Owners cannot move the retention dates (trigger `dentvid_clinics_guard_retention`).
  Remaining window: a re-subscription landing during the seconds of the delete calls themselves is not caught.

### App Store purchases through RevenueCat (2026-11-17, migration 0026, not deployed)

Design and runbook: `docs/DENTVIDEO_IAP_PLAN.md`. Checked by tests, not yet attacked live.

- **Webhook auth**: `DENTVID_REVENUECAT_WEBHOOK_AUTH` compared as SHA-256 digests with `timingSafeEqual`
  (no length leak); unset or < 16 chars → everything 401; ClipForge's RevenueCat secret is refused
  (`revenuecat/webhook/route.test.ts`). Origin guard exempts exactly this path.
- **Free plans**: only `APP_STORE`/`MAC_APP_STORE` events with a DentVideo product id switch a clinic on;
  promotional grants, other stores, family sharing, other apps' products are ignored + owner alert.
  Sandbox follows `DENTVID_IAP_SANDBOX` (default `internal`: a proven internal-domain address or one on
  `DENTVID_IAP_SANDBOX_ALLOW_EMAILS`; `allow` only if set; every sandbox activation alerts the owner).
- **Whose plan**: app_user_id must be a DentVideo Liman login (UUID); anonymous ids and other apps'
  logins never match. app_user_id is NOT authenticated: anyone with the public SDK key can call
  `Purchases.logIn(<victim uuid>)` and buy for that login. UUIDs are not guessable, but they do appear in
  storage paths (`<owner_id>/…`) of signed URLs. Effects and what limits them: see the audit round below.
- **Owner writes**: `billing_source` / `apple_original_transaction_id` reverted for anon/authenticated
  by a trigger (0026); the ledger is service-role only.
- **Double charging**: web checkout refuses App Store plans (`app_store`), the paywall never opens for a
  live web plan, an App Store purchase never replaces a live web plan (held back as `ignored_web_active`,
  owner alert `web_active`), and an Apple activation never replaces it either way (tests in `apple-webhook.test.ts`,
  `billing-webhook-apple.test.ts`).
- **Mobile sign-up**: same handler and limits as the web plus an app-wide hourly ceiling; fill-time
  check; no Turnstile in a native form (App Attest is a possible later brake).

#### Audit round 2026-11-17 (PR #184, branch `claude/dentvideo-iap-server`)

Findings (each fixed one has a regression test named `security: …`; each test fails with the fix removed):

| Sev | Where | Finding | Status |
|---|---|---|---|
| Medium | `apple-webhook.ts` activate | A SANDBOX purchase (free: TestFlight) logged in as another clinic's login id took that clinic off its live Dodo plan (`dodo_subscription_id` cleared, `billing_source = apple`); the sandbox subscription's EXPIRATION hours later then cancelled the clinic, while Dodo kept charging. Also: a sandbox purchase could take over from a production Apple plan whose auto-renew was off, and a sandbox "duplicate" row could become the fallback plan after a refund. | Fixed: a sandbox purchase never takes over a live plan it is not already the source of (`ignored_sandbox` + owner alert). Test `apple-webhook.test.ts` "security: a sandbox purchase …" |
| Medium | `billing-webhook.ts` | Before 0026 (runbook step C before D), after an Apple purchase moved a clinic off Dodo, the owner cancelling the old Dodo subscription — exactly what the cross-channel alert asks — cancelled the clinic Apple pays for (`applyTransition` treats a null `dodo_subscription_id` as "no subscription to compare"). | Fixed: a Dodo deactivation never ends a live plan that has no Dodo subscription. Test `billing-webhook-apple.test.ts` "security: before 0026 …" |
| Low | webhook route | `DENTVID_REVENUECAT_WEBHOOK_AUTH` set to the same value as ClipForge's `REVENUECAT_WEBHOOK_AUTH` was accepted, so either project (or a leak of either secret) could post DentVideo events. | Fixed: refused (401, log says rotate). Tests in `apple-webhook.test.ts` and `revenuecat/webhook/route.test.ts` |
| Medium | `apple-webhook.ts` activate | A paid (production) App Store purchase under a victim's login id moved a Dodo-paying clinic to Apple (`dodo_subscription_id` cleared); the buyer then asked Apple for a refund and the clinic's plan ended while Dodo kept charging. Needs only the victim's UUID and a refundable purchase. | Fixed (second commit): a live web plan (active, on hold, or cancelled but paid up; with or without 0026) is never switched to Apple. The Apple subscription is recorded as `ignored_web_active` (its refund, expiry, billing issue touch nothing), owner alert `web_active` (contact the clinic). It takes over at once when the web plan ends, wherever that happens: the Dodo webhook (`adoptWaitingApple`) or the worker (plan-end at the paid date, nightly reconcile: `worker/src/dentvid/apple-takeover.ts`, third commit); production rows with a tier and paid time left only; no second week or welcome; no 0026 → no switch + urgent `takeover_unchecked` alert. Tests `apple-webhook.test.ts` "security: a purchase in someone else's name …", "security: a web plan on hold …", `billing-webhook-apple.test.ts` "when the web plan ends …" |
| Medium | `apple-billing.ts` sandbox policy | `DENTVID_IAP_SANDBOX=allow` (default) gave any TestFlight tester a free first week (real model spend) on every trial clinic, and mobile accounts are cheap. The old `internal` policy used the general internal test, which an outsider passes too: `app_metadata.internal` can be requested at sign-up (`body.internal`), sign-up accepts any address unproven, and catch-all patterns (`qa+*@*`, `e2e*@*`, `dvq*+*@*`) match mailboxes anyone can own. | Fixed (second commit): default `internal`; `allow` only when set explicitly. `internal` = the owner's address is proven (6-digit code) AND is on `DENTVID_IAP_SANDBOX_ALLOW_EMAILS` (App Review demo account) or matches a domain-anchored internal pattern (defaults + `DENTVID_INTERNAL_EMAIL_PATTERNS`). Tests `apple-billing.test.ts` "security: sandbox policy defaults to internal …", "security: under internal …", `apple-webhook.test.ts` "security: sandbox purchases follow …" |
| Low | mobile sign-up | No bot check beyond the client-reported `elapsedMs` (trivially faked): the mobile route is a Turnstile bypass for creating accounts and sending code emails to arbitrary addresses, within the limits above. Enumeration: `{ existing: true }` answers as on the web. | **Open** — see "Open item: App Attest for mobile sign-up" below |

Checked and found safe: constant-time compare (SHA-256 + `timingSafeEqual`, no length leak), unset/short
secret refuses everything; replay (Redis claim per event id, released on failure; ledger `last_event_id`);
out-of-order events (ledger `last_event_at`); refund via `CANCELLATION`/`CUSTOMER_SUPPORT` and `REFUND`
end the plan at once; expiration of a non-current Apple subscription changes nothing; a Dodo activation on
an Apple plan never double-activates; no price in `mobile/v1/billing`; mobile routes only read the bearer
user's own clinic; 0026 trigger matches the 0002 pattern (owner writes reverted, service role untouched),
ledger RLS on with no policies and grants revoked, every statement re-runnable.

Worker takeover tests: `worker/src/dentvid/apple-takeover.test.ts` (without the takeover call in plan-end or reconcile the clinic sits at `cancelled` while Apple charges, and the test fails).

All findings above were mutation-tested: each fix removed (or weakened: paid-through web plans not
counted, sandbox default back to `allow`, no proof-of-address check, catch-all patterns allowed, no
takeover, takeover of any ledger row) makes its test fail.

#### Open item: App Attest for mobile sign-up (proposal, not built)

**Problem.** `POST /api/dentvideo/mobile/v1/signup` has no bot check a script cannot fake: Turnstile is a
browser widget, there is no honeypot in a native form, and the fill time (`elapsedMs`) is whatever the
client sends. A script can create accounts and make DentVideo email a 6-digit code to any address, up to
10 per IP per day, 40 per /24 per day and 300 per hour across the app (`rl:signup:mobile:global`), and it
side-steps Turnstile on the web form, because the accounts work on the web too. Cost today: email
reputation (codes to strangers) and Liman rows; no model spend (no plan without payment or an allowed
sandbox purchase).

**Proposal.** Apple App Attest (DeviceCheck framework, iOS 14+), checked on the server:
1. `GET mobile/v1/attest/challenge` → a random 32-byte challenge, kept in Redis for 5 minutes, single use.
2. First launch: the app makes a key (`DCAppAttestService.generateKey`), attests it with the challenge
   hash (`attestKey`) and posts the attestation once (`POST mobile/v1/attest/register`). The server checks
   it (CBOR; Apple's certificate chain to the App Attest root CA; nonce = SHA-256(authData ‖ clientDataHash);
   RP id hash = SHA-256 of `<TEAMID>.com.bulsulabs.dentvideo`; counter 0; `aaguid` = `appattest` in
   production, `appattestdevelop` only when an env flag allows it) and stores the key id + public key +
   counter (`dentvid_app_attest_keys`, service role only).
3. Sign-up (and the code `send`) carry an **assertion** over SHA-256(challenge ‖ request body): the server
   verifies the signature with the stored key and requires a counter above the last one seen.
4. Limits per attested key (e.g. 3 sign-ups per day) on top of today's per-IP ones; an unknown or replayed
   key → refused.
5. Rollout: `DENTVID_APP_ATTEST=report` first (log missing/invalid, refuse nothing: older builds and the
   simulator have no App Attest), then `enforce` once the attesting build is the minimum supported
   version. DeviceCheck's two per-device bits can mark a device that abused sign-up.
6. Tests: fixtures from a real development attestation (no Apple call in tests); replayed assertion,
   wrong app id, counter going backwards, development `aaguid` in production → refused.

Until then: the limits above. Watch the sign-up funnel for bursts of unverified accounts.

### Night round 2026-11-29 (agent demos, outbound script, storage paths, Dodo, ClipForge API)

Scope: everything merged since the last round, mainly the agent demo endpoint
`POST /api/dentvideo/agent/demos` (#237) and `scripts/outreach/find-and-load.mjs` (#236); then a
pass over Dodo webhooks, auth/session, cross-clinic access on every `/api/dentvideo` route, logo
uploads, the worker's spend guard after the move to Claude (#234), and the ClipForge routes under
`web/src/app/api` (not `dentvideo`). Branch `claude/night-security`. No migration, no env change.

Findings (every fixed one has a test named `security: …` that fails with the fix removed; mutation-checked):

| ID | Sev | Where | Finding | Status / test |
|---|---|---|---|---|
| N1 | **High** | ClipForge `GET /api/storage/sign` | Cross-account file read. `isOwnedPath` refused only a literal `..`, and the bucket was checked by prefix (`clipforge-`). storage-js puts bucket and path into the request URL unencoded, and the URL parser normalises `%2e%2e`, `.%2e` and `%2e.` to `..` (and `?`/`#` end the path) **before the request leaves**. So `path=<me>/%2e%2e/<victim>/<job>/clip-0.mp4` got a 307 to a signed URL for the victim's video, and `bucket=clipforge-x/../<any bucket>/<file>?` signed any object in any bucket of the ClipForge cloud project. Needs the victim's ids, which appear in every signed URL path a user shares (`/object/sign/<bucket>/<uid>/<job>/…`); `<uid>/branding/logo.<ext>` is predictable from the uid alone. Liman (DentVideo) is a different client and was not reachable this way. | **Fixed**: exact bucket allow-list (`clipforge-videos-rendered`, `clipforge-thumbnails`, the only two the app signs from) and `isOwnedStoragePath`: first segment = caller's id, every segment `[A-Za-z0-9_-][A-Za-z0-9._-]*` (no `%`, `?`, `#`, `\`, space, leading dot, empty segment). Tests `web/src/app/api/storage/sign/route.test.ts` (real supabase-js with a recording fetch: no storage request is made), `web/src/lib/security.test.ts` "security: rejects percent-encoded dot segments …" |
| N2 | Medium | ClipForge `POST /api/generate` → worker `generate.ts` | The attachment check was `startsWith("<uid>/")` with no `..` check at all; the worker downloads each path from `clipforge-videos-raw` with the service role. `<me>/../<victim>/<uuid>.mp4` (or `%2e%2e`) put the victim's private upload into the attacker's generated video. Raw upload names are random UUIDs, so it needs a leaked path. | **Fixed** in the route (same `isOwnedStoragePath`) and in the worker (`isOwnAssetPath` before each download, also covers retries of rows stored before the fix). Tests `web/src/app/api/generate/route.test.ts`, `worker/src/generate.test.ts` "security: never downloads another account's upload …" |
| N3 | Low | ClipForge branch of `POST /api/dodo/webhook` | The email fallback (event without `metadata.user_id`, e.g. a plain Dodo product link) used the buyer's address as an `ILIKE` pattern: `_` and `%` are legal in addresses and were wildcards. A buyer checking out as `j_hn@x.example` and cancelling their own subscription set `john@x.example`'s ClipForge tier to free (one match only; several matches already failed `maybeSingle`). | **Fixed**: `\`, `%`, `_` escaped (case-insensitive equality). Test `web/src/app/api/dodo/webhook/route.test.ts` "security: a wildcard in the checkout email …" (the fake DB now implements ILIKE and PostgREST's multiple-rows error) |
| N4 | Info | worker `dentvid/jobs.ts` `ownedKey` | Same normalisation gap as N1 in DentVideo's last worker-side path check (recording source, old video/thumb removal, upload clean-up). Not reachable: every path that reaches the queue was already exact-shape (`web/src/lib/dentvid/paths.ts`, migration 0008), and logo keys pass `isOwnerLogoKey`'s exact pattern. | **Hardened**: `%`, `?`, `#`, `\` refused. Test `worker/src/dentvid/owned-key.test.ts` |
| N5 | Low | ClipForge Dodo deactivations | `subscription.cancelled/on_hold/expired/failed` set `profiles.tier = 'free'` for whichever account the event names (metadata `user_id`, which a static link accepts as `metadata_user_id`, or the checkout email, which Dodo does not verify). Someone who pays for one week under a victim's address or id and cancels drops the victim to free until their own next renewal event. ClipForge keeps no subscription ↔ user ledger, so the event cannot be checked against "the user's current subscription" (DentVideo does this, `applyTransition`). | **Fixed** (2026-11-30, branch `claude/clipforge-dodo-ledger`): ledger `clipforge.dodo_subscriptions` (subscription id → user id → status, service role only), migration `supabase/liman/0028_clipforge_dodo_subscriptions.sql` (**apply by hand after the web deploy**). Activations record the subscription; a subscription already in the ledger keeps its first owner (a later event naming another account cannot move it or its credits). A deactivation acts on the ledger's owner, never on the account the event names, and downgrades only if that subscription was active for them and they have no other active Dodo subscription; otherwise 200 `unchanged` and a log line. Profile first, ledger status second, so a failed downgrade leaves the row active and Dodo's retry finishes it; a replayed cancel finds it inactive and changes nothing. **Pre-ledger subscribers**: the migration backfills every subscription that ever granted credits (`credit_events` reference `dodo:sub:<id>:…`) to the user it granted to, the latest one `active` for users on a paid tier, the rest `inactive`; at runtime a subscription with no row is looked up the same way (`metadata->>subscription_id`). A subscription that never granted credits to anyone never upgraded anyone, so its deactivation changes nothing: that is exactly the attacker's case, and the user's own cancel still works. **Before 0028 is applied** (table missing): activations still grant and upgrade and answer 200 (logged, the backfill catches them up), deactivations keep the old behaviour (logged), so nothing 500s in a loop. Other ledger errors answer 500 so Dodo retries (credits deduplicate). Residual: someone who really pays under a victim's id adds a second active row for the victim; its cancel no longer downgrades them while their own subscription is active, but a user who pays only through RevenueCat (App Store) has no Dodo row, so such a paid-then-cancelled week still sets them to free until their next RevenueCat event (cross-provider tier, pre-existing). Tests `web/src/app/api/dodo/webhook/clipforge-ledger.test.ts` (18): "security: a stranger's subscription cancelled under the victim's id does not downgrade the victim" (fails on the old route: victim set to free), the email variant, paid-week-then-cancel, ledger-owner-not-event-account, own cancel downgrades, activation writes the ledger, replayed cancel/activation, pre-ledger subscriber, ledger read/write errors, failed downgrade, table missing. |

Checked and found safe (tests added where it was only an argument before, so the next round need not redo them):

- **Agent demo endpoint** (`web/src/lib/dentvid/security-night-2026-11-29.test.ts`): token compare (SHA-256 + `timingSafeEqual`), Basic auth, a token with a comma, two tokens and a line-broken header are refused; unconfigured or a short token → 404. Production, read-only: no bearer → 403 (Origin guard), a wrong bearer → 404, GET → 405. Logo fetch refuses decimal/hex/octal/short IPv4 forms, mapped and NAT64/6to4 IPv6 forms of loopback and the metadata address, `*.internal`, `LOCALHOST`; a trailing-dot or rebinding name that resolves to loopback is refused at the address check with no connection; credentials, ports, `http:`, `file:`, `gopher:` never reach the resolver. Demo text: `<`, `>`, CR/LF stripped (also out of the owner's hot-lead alert subject; the alert HTML escapes every field); `javascript:`/`data:` logo URLs and path characters in the campaign refused. Body capped at 8 KB while streaming; fields are picked by name (no prototype keys reach the insert).
- **Outbound script** (`scripts/outreach/find-and-load.mjs`): lead data is written only to `outreach-runs/`, which `.gitignore` ignores at any depth; git history has no lead file (`git log --all` for `outreach-runs`, `leads_raw.json`, `upload.json`: empty). Tokens come from env (or the proxy), are never printed; error text includes the URL and up to 300 bytes of the response, never headers. Apify spend capped per run (`maxTotalChargeUsd` 2 + 1). Notes for the owner, not defects: `--dry-run` still runs (and pays for) both Apify actors, it only skips the Instantly upload; the files in `outreach-runs/` are personal data kept until someone deletes them.
- **Dodo** (DentVideo): signature (Standard Webhooks HMAC, 5-min tolerance), replay claim per `webhook-id`, tier from the signed product never from metadata, metadata clinic trusted only when its owner id matches, cheaper products of the shared Dodo business refused for activation: unchanged since the last rounds, tests still pass. The DentVideo email fallback compares exact addresses (no pattern).
- **Cross-clinic access**: every `/api/dentvideo` route that reads or writes `dentvid_*` rows with the service role filters by the session's `owner_id` or a clinic loaded by it; the approve link is HMAC-signed per clinic+week; demo tokens are random (≈ 65 bits). ClipForge `[id]` routes (clips, channels, voice clones, jobs, publishes) compare `user_id` with the session.
- **Logos**: DentVideo `/logo` (magic bytes, 5 MB cap, server-chosen path) unchanged. ClipForge `/api/branding/upload` trusts the declared MIME, but the worker sniffs PNG/JPEG/WebP magic bytes before handing the file to ffmpeg (`pipeline.ts`), so a disguised HLS/concat file never reaches ffmpeg. The demo logo route serves with `nosniff` and `default-src 'none'; sandbox`.
- **Worker spend after #234 (Claude)**: the spend guard picks per-operation estimates by provider (`COST_DEFAULTS_CLAUDE`), global and per-clinic $ caps unchanged; the Claude adapter caps `max_tokens` at 20 000 per call.
- **OAuth `returnTo`** (ClipForge X/TikTok/YouTube/Instagram): `/\evil.example` passes `isSafeReturnTo`, but `NextResponse.redirect` throws on any relative URL, so there is no open redirect; the callback answers 500 instead of returning to a relative page (functional bug). **If anyone fixes that by resolving the path against the origin, refuse `\` and `//` first**, or it becomes an open redirect (`new URL("/\\evil.example", origin)` → `https://evil.example/`).
- **Production surface** (a handful of GETs): CSP, HSTS (preload), `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy and Permissions-Policy on pages and on `/api/*`; `/api/health` returns only `{ok, ts}`; `robots.txt` lists only public sections; `llms.txt` names no private path.

Owner actions (round 2026-11-29): none required for the fixes (deploy the web app and the worker as usual). N5 (fixed 2026-11-30): after the web deploy, apply `supabase/liman/0028_clipforge_dodo_subscriptions.sql` and run its check queries.

### Night round 2 2026-11-30 (#241–#256: share cards, moved samples, redirects, storage paths, checkout resume, topic field)

Scope: everything merged in the 30 hours before the round, mainly the on-demand share cards (#248,
#251, #254), the moved/removed sample addresses (#250), `safe-redirect` and `/auth/callback`
(#241), the storage path fixes (#245), the checkout resume (#243) and the two-line topic field
(#256). Branch `claude/night2-security`. No migration, no env change.

Findings (each fixed one has a test that fails with the fix removed):

| ID | Sev | Where | Finding | Status / test |
|---|---|---|---|---|
| R1 | **Medium** | share cards (`app/dentvideo/**/opengraph-image.tsx`, #248) | Disk and inode exhaustion. Since #248 the cards render on the first request (`dynamicParams = true`) and Next keeps **every** answer of such a route in its route cache on disk, a 404 included: an unknown slug became a directory plus `.body` and `.meta` under `.next/server/route-cache` (measured in a local standalone build; live, `/dentvideo/guides/<random>/opengraph-image` answered 404 `x-nextjs-cache: MISS`, then `HIT`). Unauthenticated, no rate limit (pages are not counted), and `[locale]/[doc]` takes two free segments. The comment "anything else is a 404 and never reaches the cache" was wrong. Case variants (`PATIENT-…`) were new entries too; percent-encoded ones and query strings map to the same entry; `%2F`/`..` stayed inside the cache folder (no traversal). | **Fixed**: the middleware answers any `…/opengraph-image` address that is not a real card with a plain 404 before the route runs (`lib/dentvid/og-guard.ts`). The list of real cards is `lib/dentvid/og-paths.generated.ts`, built from `lib/dentvid/og-params.ts` (which every dynamic card route now reads its parameters from) and the route folders, so the middleware does not import page content. Tests `web/src/lib/dentvid/og-guard.test.ts` (list equals routes × params, every dynamic route reads `OG_PARAMS`, middleware 404s on dentvideo.com and clipforge, real cards still served). Checked in a local `next build` + standalone server: real cards 200 PNG, unknown ones 404 with no file written. Regenerate the list after adding a guide/example/language: `UPDATE_OG_PATHS=1 npx vitest run src/lib/dentvid/og-guard.test.ts` (the test fails until you do). |
| R2 | Low | ClipForge OAuth callbacks (X, TikTok, YouTube, Instagram) and the "not configured" branch of their start routes | The callbacks redirected to the `oauth_return_to` cookie as it came back. The start route checks it before setting it, but a page on any sibling `*.bulsulabs.com` host can plant that cookie for `clipforge.bulsulabs.com` (cookie tossing), which made the callback an open redirect for whoever controls a sibling host. A plain path (`/dashboard/social`, accepted by the start route) made `NextResponse.redirect` throw: 500 instead of the page (noted as a functional bug last round). | **Fixed**: `oauthReturnUrl` (`lib/safe-redirect.ts`) re-checks with `isSafeReturnTo` (which refuses `\`, `//`, control characters, as last round asked) and resolves a path against `appOrigin`; anything else goes to `/dashboard/social`. Test `web/src/app/api/auth/oauth-return.test.ts`. |
| R3 | Info | worker `dentvid/jobs.ts` `ownedKey` | The URL parser also **drops** tab, LF and CR anywhere in the input, so `<me>/recordings/.\t./.\t./<victim>/recordings/1.mp4` passed the segment check and reached `<victim>/recordings/1.mp4` in the storage request. Not reachable: every key that gets here is exact-shape (web `paths.ts`, migration 0008/0025 guards keep owners off the path columns). The ClipForge checks (`isOwnedStoragePath`, `isOwnAssetPath`) are allow-lists and were already safe. | **Hardened**: control characters refused. Test `worker/src/dentvid/owned-key.test.ts` "security: refuses tab, newline …". |

Checked and found safe (do not redo):

- **`safe-redirect` / `/auth/callback`** (#241): refused `/\host`, `/\t/host`, `/\n/host`, `//host`, `https:`, `javascript:`, empty; `/%2F%2Fhost` and `/%5Chost` stay paths on our host (the value is decoded once by `searchParams`, the second encoding stays literal). Live: `redirect=%2F%5Cevil.com` and `%2F%09%2Fevil.com` → `/login?error=link` on our host. Middleware's signed-in bounce uses the same check.
- **Moved samples** (#250, `moved-assets.ts`): exact-key lookup with constant targets on a fixed host (`https://dentvideo.com`); prototype names cannot match (keys start with `/`); `//samples/…` is normalised by Next before the middleware; case or encoded variants fall through to the normal 404. Live `//evil.com/` → `https://dentvideo.com/evil.com`.
- **Storage sign / generate** (#245): exact bucket names; the path allow-list refuses `%`, `?`, `#`, `\`, controls and leading dots, so single, double (`%252e`) and tab-split forms of `..` all fail.
- **Checkout resume** (#243): React state only (no storage or URL input); only `starter`/`practice` × `month`/`year` are kept; the checkout URL comes from the server and the client follows only `https://`. Gating (verified email, plan) stays server-side.
- **Topic textarea** (#256, `field-dir.ts`): `fieldDir` returns only `"auto"`/`undefined`. The server folds newlines to spaces, refuses control characters, `<`, `>` and link-like text. Worst case of `checkTopic`/`checkNote` over 140–5000 adversarial characters (repeats of `a-`, `a.`, `www`, `%`, bidi and zero-width characters, ad words) about 11 ms warm: no ReDoS. Bidi controls (U+202E …) are accepted; they show only in the clinic's own list and the admin panel, and refusing them would also refuse marks some Arabic keyboards insert: accepted risk.
- **Share card variants** after R1: trailing slash → 308 to the bare path, query strings ignored, `…/opengraph-image/<x>` 404 uncached.

Owner actions (round 2026-11-30):

- **Production is behind `main`** (read-only GETs, 2026-11-30 ~01:30 UTC): every on-demand share card answers **500** after ~1 s of work, uncached (`/dentvideo/de/opengraph-image`, guide, example and hub cards), and the moved sample addresses answer 404 instead of 308/410. That matches a build from #248/#249 without #250/#251. Until the next web deploy every share link to a guide or example has no image, and each such request costs about a second of CPU on the 2-core VPS. Deploy the web app (with this branch once merged) and re-check one card from each route.
- After the deploy, the route cache may already hold 404 entries from before the fix; they are harmless (cache is per container and dropped at the next deploy).

### Risk-path tests 2 (2026-11-30: account export route, demo logo route, mobile password reset)

Route-level tests for the three risky routes PR #259 left untested. Branch `claude/risk-tests-2-export-logo-reset`. No migration, no env change. Each fix has a test that fails with it removed (mutation-checked).

| ID | Sev | Where | Finding | Status / test |
|---|---|---|---|---|
| T1 | Medium | `POST /api/dentvideo/account/export` (`lib/dentvid/account.ts buildAccountExport`) | A partial export was served as a complete one (200, a download): a failed read of the billing, email or event records became `records: null`, and a failed signing call (`createSignedUrls` error) left every file without a link. The clinic got a GDPR art. 15 export missing its payment and email history with nothing saying so. | **Fixed**: both now throw, so the route answers 500 `exportFailed` and no body. A table that is not migrated yet is still an empty list. Test `web/src/app/api/dentvideo/account/export/route.test.ts` (also: 401 signed out, 429 on either limit, A never gets B's rows even with RLS and the service-role filter both leaking). |
| T2 | Low | `GET /api/dentvideo/demo/<token>/logo`, sign-up logo copy (`lib/dentvid/demos-server.ts demoLogo`, `copyDemoLogoTo`) | The logo file was read from whatever `logo_path` the row held, and any extension other than png/webp was served as `image/jpeg`. Only migration 0009's CHECK (`^demos/<token>\.(png\|jpg\|webp)$`) kept an SVG, HTML, another demo's file, a clinic folder or `..` out; nosniff and `sandbox` CSP limited the damage. | **Hardened**: the path must be exactly `demos/<this token>.(png\|jpg\|webp)`, else 404 and nothing is downloaded or copied. Test `web/src/app/api/dentvideo/demo/[token]/logo/route.test.ts`. |
| T3 | Low | `POST /api/dentvideo/password-reset` (also `mobile/v1/password-reset`) | Every provider failure (auth admin API down or unreachable, a link without a token, Resend refusing the mail) answered `{ ok: true }`, so the web form and the app said "the link is on its way" for a link that never came. | **Fixed**: those answer 503 with the localized "try again". An address without a login (GoTrue 404 `user_not_found`) still gets the same 200 as a sent link. Accepted residual: a Resend refusal can only happen for an existing account, so during a mailer outage the 503 tells that the address has one; telling a clinic a link was sent when it was not was judged worse. Tests in `web/src/app/api/dentvideo/mobile/v1/mobile.test.ts` ("POST password-reset"). |

### Round night 3 (2026-11-30: mobile API, billing webhooks, uploads and recordings, routes without a cross-clinic test)

Branch `claude/security-round-3`. No migration, no env change. Tests: `web/src/lib/dentvid/security-night-3.test.ts`
(each `security:` test failed before its fix), `web/src/lib/rate-limit.test.ts`.

| ID | Sev | Where | Finding | Status / test |
|---|---|---|---|---|
| S1 | Low | `lib/dentvid/verify-email.ts checkCode` (web and mobile `verify-email` confirm) | The five-try limit of a 6-digit code was a read-compare-write of `attempts` inside the code record. Guesses sent in parallel all read the same count: 40 wrong guesses at once left the code alive, and a right guess as the 10th parallel try was accepted. The per-user confirm limit (15 / 10 min) still capped it, so the real gain was about 3x (≈ 22 tries per 15-minute code instead of 5). It matters because a proven address is what the sandbox App Store policy (`internal`: a proven `*@dentvideo.com` / `*@bulsulabs.com` address) and checkout trust. | **Fixed**: each try is counted with an atomic `INCR` on `dv:verify:<uid>:tries:<sentAt>` (expiry = code life) **before** the comparison; past five the code is deleted. A new code gets a new counter. Tests "S1 …" (40 parallel wrong guesses → at most 4 "wrong" answers and the code is dead; a right 10th parallel guess is refused; normal path unchanged). |
| S2 | Low (Medium if Traefik trusts forwarded headers) | `lib/rate-limit.ts clientIp` (every per-IP limit: sign-in, sign-up, codes, resets, webhooks, events) | `x-real-ip` was preferred. Traefik sets it to the peer only for an untrusted peer; with `forwardedHeaders.insecure` or a broad `trustedIPs` it keeps the client's value, so one header per request gave a fresh bucket each time and every per-IP limit was void. `geo-ip.ts` already used the safe rule (last `x-forwarded-for` hop) for this reason. The live Traefik setting was not checked (a spoofing probe against production is outside the rules). | **Fixed**: the last `x-forwarded-for` hop, `x-real-ip` only when there is none; `TRUST_CF_CONNECTING_IP` unchanged. In the default Traefik setup both values are the same, so nothing changes there. Tests "S2 …" (40 sign-ins rotating `x-real-ip` → exactly 10 allowed). |

Checked and found safe (do not redo):

- **Mobile API, cross-clinic**: every `mobile/v1/**` handler takes the user from a Liman-verified bearer token and filters by `owner_id = user.id` on the user's own JWT (RLS); items, approve-week, devices, clinic, logo, account delete, billing, me, preview, topic requests, change requests and subtitles run the web's shared handlers, whose cross-clinic tests (`mobile.test.ts`, `requests-routes.test.ts`, `mobile/v1/logo/route.test.ts`) cover both doors. Approve-week touches `status = ready` only (flagged wait). Preview signs the logo with the user's own client. No `Access-Control-Allow-*` header anywhere in the app, so a browser cannot send a bearer cross-site.
- **Uploads and recordings**: the server picks every path (`recordingPathFor`, `logoPathFor`); `isOwnRecordingPath` is an exact regex bound to the caller's id (no `..`, no encoding); the worker checks ownership again, the real size (≤ 600 MB) and the container type (MP4/MOV/WebM/Matroska sniffed, not the extension) before ffmpeg; pending upload URLs are capped by `SET NX` slots; logos are counted while read (5 MB) and sniffed. Re-queuing the same recording after BullMQ forgets its job id is possible, but no cheaper than uploading a new file (5/day per user, per-clinic spend cap).
- **Item columns**: owners can change only `approval`/`approval_note` (ready/flagged), `posted_at`, `restyle_*` and a 1–4 library-path `plan.backgrounds` (0025 `dentvid_items_guard_owner`); a direct REST write cannot put text into a plan the worker renders.
- **Dodo webhook**: signature (HMAC, 5 min, constant time), replay claim per `webhook-id`, metadata clinic trusted only with a matching owner id, tier from the signed product, cross-app routing (`metadata.app` other than dentvideo with a DentVideo product → ClipForge branch, which grants nothing for an unknown product). Unchanged since the earlier rounds.
- **RevenueCat webhook**: secret compare, replay per event id, TRANSFER switches the old clinic off before the new one is switched on (one Apple subscription cannot keep several clinics on).
- **Signed approve link, unsubscribe, join, internal, password-reset exchange**: route tests from #259 still pass; the approve page escapes its form action.
- **Not done**: no production requests this round (the read-only header check on `mobile/v1` was not run); the previous rounds' production checks stand.

Owner actions (round night 3): none for the fixes (deploy the web app as usual; the worker did not change). Worth a look once: whether Coolify's Traefik entry points set `forwardedHeaders.insecure` or `trustedIPs` (S2 is closed either way, but the answer says whether any other service on the box trusts client headers).

### Round 2026-12-01 (night: changes since 2026-11-28, mobile API, Apple/RevenueCat, billing, signed links, admin, SongGift)

Branch `claude/security-round-dec01`. No migration, no env change, no DentVideo code change: no new
DentVideo or ClipForge finding this round. One test added. SongGift (separate repo) had three findings,
written up in its own `SECURITY.md` (PR Bulsulog-art/songgift#2): a Dodo `payment.succeeded` with no
`product_cart` unlocked a song (SG1, Medium), the free re-generation of an unpaid order skipped the
preview spend limits (SG2, Medium), and `clientIp` preferred a client-settable `X-Real-IP` (SG3, Low,
same as S2 here).

Checked and found safe (do not redo):

- **ClipForge Dodo ledger** (#264, `lib/dodo-ledger.ts`): credits of a renewal go to the ledger's owner,
  never to the account a later event names; a deactivation reads the ledger, then credit grants for
  pre-ledger subscriptions (subscription id from the signed event, not metadata); on_hold → cancelled
  does not downgrade twice; ledger and lookup errors answer 500 (retry), not a silent downgrade.
- **Cross-app Dodo events**: SongGift shares the webhook stream of the Dodo business. A SongGift payment
  reaching `/api/dodo/webhook` is not a DentVideo event (product), and the ClipForge branch credits a
  `payment.succeeded` only for top-up products on an allow-list in the cart (a song product grants 0,
  a subscription payment is skipped): a buyer with the same email as a ClipForge user gets nothing.
- **Mobile session**: sign-in body lower-cases the address before the per-email limits (case variants
  share a bucket); refresh rotates and refuses other apps' logins; devices are upserted under the
  session's user only, delete is owner-scoped. Owning another user's APNs token would move it, but
  tokens are never exposed by the API (accepted).
- **Admin**: `ad-conversions` export is admin-by-user-id → same origin → per-session CSRF → POST only;
  click ids are `^[A-Za-z0-9._-]{6,200}$` at capture, so no spreadsheet formula (`=`, `+`, `@`, `(`)
  reaches the CSV. Admin signed URLs: 15 min (cap 30), path allow-list without `%`/`..`.
- **Post link** (`post-link.ts`): approve token HMAC per clinic + week, item must be in that clinic and
  week and ready; GET changes nothing; share count once per video.
- **ReDoS, worker-only known mistakes** (#244): 8 000 adversarial characters in every field, seven
  languages, worst about 15 ms. Test `worker/src/dental/known-mistakes-worker-redos.test.ts`.
- **Client bundles**: no non-`NEXT_PUBLIC_` env read in any `"use client"` file; the public ones are the
  app/Liman URLs, anon keys and the Turnstile site key.
- **Production** (read-only, 2026-12-01): `mobile/v1/me` without a bearer → 401 `no-store` with CSP,
  HSTS preload, `X-Frame-Options: DENY`, nosniff; a cross-origin preflight to `mobile/v1/session` → 204
  with no `Access-Control-Allow-*`; unsigned and badly signed Dodo webhooks → 401; unsigned RevenueCat
  webhook → 401; `/api/health` → `{ok, ts}` only.

Owner actions: none for DentVideo. SongGift: review and merge PR #2 (merging deploys), then confirm in
Dodo whether SongGift's product sits in the same business as the other products (SG1 matters most then).

### Round 2026-12-02 (changes since 2026-12-01: #286 Meta, #287 ops, #288 voices, #290, #291, #293 Practice second language)

Branch `claude/security-dec02`. No migration, no env change, no worker code change (one worker test).
Tests: `web/src/lib/dentvid/security-dec02.test.ts` (each `security:` test failed before its fix),
`worker/src/dental/security-dec02-redos.test.ts`.

| ID | Sev | Where | Finding | Status / test |
|---|---|---|---|---|
| M1 | Low | `lib/dentvid/meta-client.ts metaActive` (Meta pixel, live: the CSP lists Meta's hosts, so the pixel id is set) | Meta's pixel sends the full page address (`dl`) and the referrer (`rl`) with every event. Only the path was checked, so for a visitor who had accepted the Meta prompt earlier, a personal demo link's token reached Meta: on `/start?demo=<token>` ("Start with these settings") in the page address, and as the referrer after `/d/<token>`. The docs promised no per-clinic URL reaches Meta. | **Fixed**: `meta-ads.ts metaAllowedUrl`: the page's query may carry only ad/funnel keys (`fbclid`, `utm_*`, `gclid`, `gbraid`, `wbraid`, `lang`, `mode`, `step`, `next`, `plan`, `billing`, `payment`), and a referrer from our own hosts must pass the same path and query rules; otherwise nothing loads or is sent on that page (fail closed). Tests "security: M1 …". `docs/ADS_TRACKING.md` §9 updated. **Revised 2026-12-09** (funnel QA, `meta-ad-url.test.ts`): Meta's own URL parameters (`campaign_id`, `adset_id`, `ad_id`, `placement`, `site_source_name`, `igshid`…) are allowed; token-like keys (`demo`, `t`, `token`, `sig`, `code`, `email`, `id`…) keep the pixel off and are never rewritten; any other key is taken out of the address before the pixel loads (`cleanMetaAddress`), so it still never reaches Meta, and where that cannot be done the pixel stays off. A referrer of ours with a private or unknown key still keeps it off. A test reads every public page's `searchParams` keys and fails on one that is in neither list. |
| M2 | Low, not fixed (design) | `POST /api/dentvideo/meta` (Lead server copy) | The Lead is client-asserted: a script that sets an allowed `Origin` can post fake Leads with a well-formed `fbc` (5 per 10 min per IP, 1 000 an hour in all), and they go to Meta under our Conversions API token. Anyone can already fire the public pixel id directly, but server events weigh more in Meta's matching. | **Owner**: optimise Meta campaigns for `CompleteRegistration` (behind the sign-up's bot checks) or `Purchase` (paid), never for `Lead`. If Lead is ever used for optimisation, send it from the server when the logo preview is made instead of from the browser. Written into `docs/ADS_TRACKING.md` §9 "Which event to optimise for" (branch `claude/meta-consent-m3`): landing page views now, CompleteRegistration / Purchase later. |
| M3 | Low | `handlers/signup.ts`, `meta-server.ts`, `DELETE /api/dentvideo/meta` | (a) `CompleteRegistration` carries the SHA-256 of the sign-up address before the address is verified: someone signing up with another person's address (and accepting the prompt themselves) sends that person's hashed address to Meta. (b) A withdrawal on the privacy page deletes the account's consent row only when signed in in that browser; withdrawn while signed out, the row stays and the first payment still sends `Purchase`/`Subscribe` (the row is purged after 90 days either way). | **Fixed** (branch `claude/meta-consent-m3`, no migration). (a) The sign-up only keeps the consent row; the server `CompleteRegistration` (hashed email) goes once the address is proven (code confirm, or the reset link that proved it), with the event id `dvreg-<sha256(account id)>` the sign-up hands the browser for its own event (no user data). `Purchase` carries the hashed email only for a confirmed address. (b) A signed-out withdrawal is kept in `dv-meta-consent` (`w: true`) and applied at the next sign-in / sign-up / reset in that browser before the next screen (the code confirm and reset exchange carry it too); `DELETE` deletes the caller's own row and records `app_metadata.meta_withdrawn_at`; registration and purchase never send for a row consented at or before that record. Privacy text (8 languages) says it applies to this browser and the account, at once when signed in, else at the next sign-in here. Tests: `meta-server.test.ts`, `verify-email/meta.test.ts`, `meta/route.test.ts` (incl. cross-clinic), `signup/meta.test.ts`, `meta-client.test.ts`, `verify-email.test.ts`, `meta-consent-copy.test.ts`. |
| M4 | Info | `worker/src/dental/addressee.ts` (#290) | Quadratic, not exponential, on a run of opening quotes with no closing one: about 0.2 s per call at 2 000 characters, 3 s at 8 000. It only runs on model output bounded by schema (narration ≤ 1 200, caption ≤ 1 500), never on recordings or clinic text of that size. Also quadratic, milder: the German "Sie" rule (look-back first, at every position) on any long sentence, and `brandsNotOffered` against a long services list. | **Fixed (polish, 2026-12-02)**: `withoutQuotes` is one pass (equal to the old regex on 20 000 random texts), the German rule matches the word first and looks back lazily (same first match on 20 000 random texts), brand names are looked up once each. The timing test no longer compares single calls with a fixed bound (it failed once under parallel load): it measures how time grows from 250 to 16 000 characters, per check and language, alternating the two sizes call by call (linear ≈ 64×, quadratic ≈ 4 096×, bound n^1.5 = 512×) and re-measures a high reading. With the old quote regex put back it fails (n^1.89), with the old German rule too (n^1.58); with four busy loops and three copies running at once it passes. Test `worker/src/dental/security-dec02-redos.test.ts`. |

Not a security finding, reported to the owner: `worker/src/dentvid/jobs.ts makeWeek` returns early when the
week already has its videos (`want === 0`), before `makeTranslations`. A Practice week whose run stops after
the first-language videos are stored but before the versions (a crash, a deploy) is retried as "already
delivered", and its second-language versions are never made. No double spend; the clinic misses what it pays for.

Checked and found safe (do not redo):

- **Cross-clinic, new endpoints**: `POST /api/dentvideo/second-language` finds the clinic by the session's
  `owner_id` only (its own cross-clinic test), the service-role fallback filters by the same id;
  `DELETE /api/dentvideo/meta` deletes only `owner_id = user.id`. Translation items: RLS owner-only, the
  0025 item guard pins `kind`, `topic` (`translationOf`), `status`, `week_of` for owners; change requests,
  backgrounds and restyles refuse `kind <> 'generated'` (web and worker).
- **Live Liman (read-only, 2026-12-02)**: `prosrc` md5 of `dentvid_profile_ok` and `dentvid_purge_ad_data`
  equal the 0031 and 0029 files; the kind check allows exactly generated/recording/translation;
  `dentvid_meta_consents` has RLS on, no policy, no privilege for `anon`/`authenticated` (service role
  only), its fbc/fbp/user-agent checks as in the file, 0 rows; the purge function's EXECUTE is
  service_role only; 0 clinics fail the guard; `plan`/`plan_tier` are pinned for `anon`/`authenticated`
  by `dentvid_clinics_guard_billing`.
- **Plan gating and spend**: the worker reads `plan_tier` from the row when each week runs (Starter and Group
  5 videos, no second language; Practice 7 + versions, reserved as `practice` in the spend guard and in the
  per-clinic daily cap); an owner cannot write `plan_tier`; a top-up makes only the missing videos and
  versions only of that run's videos, so no week's versions are made twice. `secondLanguage` is an
  allow-list in the web schema, the 0031 guard and the worker (`weekSecondLanguage`); `narratorVoiceId`
  is used only when it is one of the language's two voices (`allowedClinicVoice`), so no other ElevenLabs
  voice (a clone) can be requested.
- **Sign-in targets (#291)**: `?next=` and `?step=` take named screens only, the hash only `#id`;
  `//evil`, `https://…`, `javascript:` and encoded forms return null (test "checked safe: sign-in targets …").
- **CSRF**: both new routes sit behind the middleware Origin guard (bearer does not exempt them). Live:
  no Origin → 403, foreign Origin → 403, a cross-origin preflight answers no `Access-Control-Allow-*`.
- **Consent and the token**: nothing reaches Meta without a `granted` signal (browser) or a consent row
  (payment); never for internal traffic; `META_CAPI_TOKEN` is read only in `meta-capi.ts` (server, imports
  `node:crypto`), sent in the POST body (not the URL), masked in the refusal log; only
  `NEXT_PUBLIC_META_PIXEL_ID` is public. The Dodo webhook's Meta call never throws and has a 3 s timeout.
  Since 2026-12-08 the browser pixel also runs without a prompt outside the EU/EEA, the UK, Switzerland
  and Türkiye (`docs/ADS_TRACKING.md` §9). That changes the browser side only: the server still sends
  nothing to Meta without a `granted` signal or a consent row, and a no-prompt visit produces neither
  (`meta-client.ts metaSignal`, `metaLead`; tests in `meta-no-prompt.test.ts`).
- **Prompt injection (#293)**: the translator sees only the already-reviewed plan texts and the 2-letter
  country; its output goes through the same deterministic checks, compliance and accuracy reviews.
- **Owner emails** (`secondLanguageShort`, `ttsQuotaLow`): every value goes through `esc`.
- **ReDoS**: Meta regexes (`FBC`, `FBP`, `FBCLID`, event id), the in-app-browser user-agent rules and the new
  known mistakes KM-77/78/79/83: 8 000 adversarial characters, worst a few ms.
- **Production (read-only)**: `/api/health?worker=1` → check names and `ok` only, `no-store`; the voice
  samples are `audio/mpeg` with `nosniff`; `/dentvideo/dev/app` does not render. The uptime workflow has
  `contents: read` and no secrets.

Owner actions (round 2026-12-02): merge and deploy the web app as usual (no migration, no worker deploy);
M2 (Meta optimisation event: see `docs/ADS_TRACKING.md` §9, never `Lead`). M3 is fixed on
`claude/meta-consent-m3` (web only, no migration).

### Round 2026-12-02 (PR #299 logo pipeline, fourth review: ClipForge branding path, logo colour chunks)

Branch `claude/logo-pipeline`. Migration `supabase/liman/0033_clipforge_branding_owner_path.sql` (and the
cloud copy `supabase/migrations/00033_clip_branding_owner_path.sql`) written for review, **not applied**.

| ID | Sev | Where | Finding | Status / test |
|---|---|---|---|---|
| M2 | Medium (predates the PR) | `clipforge.clip_branding` (policy "branding self all" + UPDATE grant to `authenticated`, `supabase/liman/0017_clipforge_schema.sql`, cloud `00016`); worker `pipeline.ts` branding; web `GET`/`DELETE /api/branding` | The branding row is writable by its user, and its `logo_path` is used with the service role three times: the worker signs it and draws the image on the user's clips, `GET /api/branding` signs it and returns the URL (5 min), `DELETE /api/branding` removes the object. A user could point it at any object in the private `clipforge-faces` bucket (other users' face images) and see it on their clips, download it, or delete it. | **Fixed in code** (shipped on its own as PR #308, 58722f6): the path must be `<user id>/branding/<name>.<png\|jpg\|jpeg\|webp>` (one file name: no `..`, no leading slash, no other folder), checked in the worker (`lib/branding-path.ts isOwnBrandingLogoPath`, used by `steps/branding-logo.ts loadBranding`) and the web (`lib/branding-path.ts`, used by GET and DELETE); anything else is ignored (no signing, no download, no removal; the clip is rendered without the logo). Tests: `worker/src/lib/branding-path.test.ts`, `worker/src/pipeline-branding.test.ts` (the pipeline runs to its render: the own file is drawn, eight other paths are never signed and the clip has no logo), `web/src/app/api/branding/route.test.ts` (cross-account GET and DELETE). **DB guard** (0033, not applied): a `NOT VALID` check constraint that `logo_path` matches `^<user_id>/branding/<name>.<ext>$`; check for old rows, then `VALIDATE`. |
| M1 | Medium (this PR) | `worker/src/dental/logo.ts colourChunks` | The re-encoded logo copied every iCCP chunk of a PNG verbatim, without inflating it under a limit or checking its colour space: a 64 kB iCCP that inflates to 67 MB went into `logo.png` and made the (uncapped) overlay decode take 180 MB instead of 52 MB for every clip; 31 of them made it 2.85 s per decode; grey and CMYK profiles were attached to RGBA output. | **Fixed**: one fresh iCCP from `iccProfile` (inflated under 64 kB, RGB only), and at most one each of sRGB, gAMA and cHRM of their fixed sizes, with fresh CRCs. Tests in `logo.test.ts` ("31 iCCP chunks…", "an iCCP under 64 kB that inflates…", "a grey or CMYK profile…", "at most one each…"). |

Owner actions: review and apply 0033 on Liman (and the cloud project if it is still used) by hand, run its
checks, then validate the constraint. The code fix does not depend on it.

### Round 2026-12-03 (before paid ad traffic: what an unpaid visitor can reach, #286–#310, #308-style paths)

Branch `claude/security-dec03`. Scope: everything an ad visitor reaches without paying (sign-up and the
email code, the free preview, the logo upload, the demo links, the Meta consent / pixel / Conversions
API routes, the checkout redirect, the Dodo webhook, the iPhone API), with the question "can a script
make us pay for Claude, ElevenLabs or render CPU?" first; then #286, #288, #293, #296, #297, #299 (auth
and storage paths only), #305, #308 (the same pattern elsewhere), #310; cross-clinic access and open
redirects. Migrations written for review, **none applied**: Liman `0034_clipforge_owner_writes.sql`,
`0035_clipforge_reaper_refund.sql`, `0036_dentvid_storage_no_direct_logo.sql`; cloud `00034`, `00035` (same
changes) and `00036_clipforge_function_grants.sql` (cloud only). No env change. The PR (#311) was then
reviewed by four independent lenses; their findings and the fixes are the rows marked "review" below.
A second review of the fixes found two more (rows marked "re-review": C4b, C6b), and a third two more
(rows marked "re-review 2": C7b, R2).

Answer to the first question: **no**. Nothing an unpaid account or an anonymous visitor can call
reaches Claude, ElevenLabs or a render. The live preview is drawn in the browser from static,
already-reviewed plans and narrations (`/dentvideo/preview/<lang>/…`; the app's `mobile/v1/preview`
returns the same static paths), the voice samples are static files, and every paid job (week,
recording, restyle, change) is refused by the worker before any budget is reserved unless the clinic is
`active`, not paused by the owner and not the App Review demo, however the job reached the queue (new
test below). What an unpaid script can spend is email (Resend), VPS disk and Liman rows: see D1 and
the residuals.

Findings (each fixed one has a test named `security: …` that fails with the fix removed; mutation-checked):

| ID | Sev | Where | Finding | Status / test |
|---|---|---|---|---|
| D1 | Low | `web/src/lib/dentvid/handlers/logo-upload.ts storeLogo` (`POST /api/dentvideo/logo` and the iPhone app's `mobile/v1/logo`) | The per-owner storage quota (unpaid: 20 files, 50 MB) was checked against a listing taken **before** the upload. Uploads sent at once all saw the same folder and all fitted: one free account stored 30 × 5 MB = 150 MB (the route's 30-per-10-minutes limit) instead of 50 MB, so an account farm (sign-up is free; the app's sign-up has no human check and the web's Turnstile was off in production) filled three times the shared VPS disk the quota was meant to allow. | **Fixed**: the folder is counted again once the file is stored; over the quota → the new file is removed and the answer is 413 `quota`; when it cannot be counted → removed, 503 (fail closed). However the requests interleave, the last upload kept has seen every other kept file, so the folder never ends past the quota (`overQuotaAfterUpload`, `lib/dentvid/storage-quota.ts`). Test `web/src/lib/dentvid/security-dec03.test.ts` "security: D1 …" (fake storage that sees only finished uploads; 30 parallel 5 MB uploads: 157,286,400 bytes stored before, ≤ 52,428,800 after; 30 small ones: ≤ 20 files; re-count failure → removed, 503). |
| C1 | Medium | ClipForge `POST /api/clips/[clipId]/remix` | The route checked that the clip was the caller's, then read the clip's job **with the service role by `clip.job_id` alone**. A clip row is writable by its user through PostgREST (policy "clip self update" covers every column; the foreign key passes for any existing job because it ignores row-level security), so a user pointed one of their own clips at another account's job and remixed it: the worker downloaded that account's private source video with the service role and cut new clips of it into the attacker's account. Needs the victim's job id, which is in every rendered clip path (`<uid>/<jobId>/clip-0.mp4`, so in every shared signed URL) and every thumbnail path (`clipforge-thumbnails` is a public bucket). | **Fixed**: the job is read with `user_id = <caller>` (no such job: 410) and its source must be one the caller could have started it with (`lib/retry-job.ts queueableSource`: an upload in their own folder, or a link `POST /api/jobs` accepts, queued in its normalised form; refused: **409** with a message the iPhone app shows, which reads only 409/422 bodies; a clip made from a description says so); the worker checks again (C2). Tests `web/src/app/api/clips/[clipId]/remix/route.test.ts` "security: C1 …" (review: a victim **link** job, so the `user_id` filter and not the source check is what refuses it), "a clip made from a description answers 409 …", "a refused link is told about the link …". |
| C2 | Medium | ClipForge `POST /api/jobs/[jobId]/retry` (`lib/retry-job.ts planRetry`), worker `steps/download.ts downloadSource` | "Try again" queued whatever the job row said, and `video_jobs` rows can be **inserted by their user** (policy "job self insert": any `storage_path`, `source_url`, `status`, as long as `user_id` is theirs). A crafted row (`status: failed`) was queued: (a) `source_type: upload` with another account's raw upload path → downloaded with the service role and clipped into the attacker's account (needs that path); (b) any `source_url` at all past `POST /api/jobs`'s YouTube/TikTok allow-list (only YouTube was refused) → handed to yt-dlp on our server: its generic extractor fetches any address from inside the VPS network (blind SSRF; a direct media URL there would even come back as clips), and since the link is yt-dlp's first argument, a value starting with `-` is read as **one of yt-dlp's own options** (argument injection). Not tried against production. The worker image's yt-dlp is root-owned and the worker runs as `node`, so `--update-to <repo>` (self-update from any repository) fails on file permissions; no other option was proven harmless. Each run costs the attacker 1 credit (charged per new job id). | **Fixed** (as corrected after the review, see C2b): web and worker share one rule, `normaliseSourceUrl` (`worker/src/lib/clipforge-ownership.ts`, `web/src/lib/security.ts`, identical; a web test runs the worker's copy on every case): trim with JS `trim()` at both ends, then refuse any backslash, inner whitespace or control character, credentials, a port, anything but `http(s)://` on the allowed hosts; the value stored, queued and handed to yt-dlp is the parser's `href` (yt-dlp contacts the host that was checked). `POST /api/jobs` (`z.string().trim().url().refine().transform(normalise)`), "Try again", remix and the worker (`downloadSource`, before storage or yt-dlp is touched) all apply it; a stored file must be in `<userId>/` (plain segments only). Refusal: `SourceNotAllowedError`, an `UnrecoverableError` (not retried) with its own plain message: a link is told to start a new project with the TikTok link, a file to upload again. The legacy multipart upload keeps only a plain-alphanumeric extension (`web/src/app/api/jobs/upload/route.test.ts` "keeps only a plain extension …"). **Not adopted**: `--use-extractors default,-generic` (yt-dlp 2026.11.23, read offline): `TikTokIE` matches only `www.tiktok.com/@u/video/N`; `tiktok.com/@u/video/N`, `m.tiktok.com/…`, `tiktok.com/t/…` and `/photo/` links, which `POST /api/jobs` accepts and users paste, go through the generic extractor's redirect handling, so dropping it would break them. Tests `worker/src/steps/download.test.ts` "security: C2 …", "a refused link gets link advice …", "a padded or differently written allowed link reaches yt-dlp trimmed and normalised …"; `web/src/lib/security.test.ts` "security: C2 source links (normaliseSourceUrl) …"; `web/src/lib/retry-job.test.ts` "security: C2 …"; `web/src/app/api/jobs/route.test.ts` "security: C2 refuses …"; `worker/src/pipeline-security.test.ts` "security: C2 a refused source fails the job with its own plain message" (setFailed gets the error's message, the credit comes back once). |
| C3 | Low | ClipForge worker `derivative.ts` (translate), `publish.ts` (+ `POST /api/publishes/[id]/retry`) | The same #308 pattern on the other rows the worker trusts: `clips.storage_path` / `job_id` ("clip self update"), `clip_derivatives.source_clip_id` ("derivative self all"), `publishes.clip_id` ("publish self all"; the publish retry re-queues the row's `clip_id`). A translation of one's own clip pointed at another account's rendered file (its path is in any shared signed URL; the job's other clips follow from it) or another account's clip id came back as a captioned copy, with that job's transcript; a publish posted it to the attacker's own social account. | **Fixed** in the worker: a translation uses only the payload user's own derivative row, clip (same `user_id`, file in their own folder) and job (same `user_id`); a publish posts only the publishing user's own clip and file; anything else fails before any download, signing or post (a translation's 2 credits are refunded). Tests `worker/src/derivative.test.ts` "security: C3 …", `worker/src/publish.test.ts`. |
| C2b | **High** (review) | `lib/clipforge-ownership.ts`, `web/src/lib/security.ts`, `steps/download.ts` | The first C2 fix checked the host with the WHATWG URL parser and gave yt-dlp the **raw string**. In `http://www.tiktok.com\@169.254.169.254/latest/meta-data/` WHATWG reads `\` as a path separator (host `www.tiktok.com`, allowed); yt-dlp uses Python's `urlsplit`, which reads `www.tiktok.com\` as user info and contacts **169.254.169.254**. Verified offline against yt-dlp 2026.11.23's own URL code; also `https://www.tiktok.com\@127.0.0.1:8765/…` (loopback with a port) and `…\@supabase-kong:8000/…` (an internal host). Reachable through `POST /api/jobs` itself (no crafted row needed), so the SSRF of C2 was still open. | **Fixed**: backslash, inner whitespace and control characters are refused, and yt-dlp gets `new URL(link).href` (for an accepted link Python and WHATWG then agree on the host: checked offline for every accepted form). Tests: the backslash-@ cases (metadata address, loopback + port, internal hostname) in all five suites listed under C2 and in `web/src/app/api/jobs/[jobId]/retry/route.test.ts`. Mutation: refusal removed from the worker → 10 of 50 worker tests fail; from the web → 22 of 148 web tests fail; `href` replaced by the raw string → 5 of 50 fail. |
| C4 | Medium (review) | `web/src/lib/retry-job.ts planRetry`, `worker/src/generate.ts`, `worker/src/remotion/plan-from-prompt.ts`, `worker/src/pipeline.ts` | "Try again" re-queued a row its user can write (until 0034) without the limits of the route that creates it: a generate `clip_prompt` of 500 KB (`POST /api/generate` takes 500 characters) went to the paid Claude planner, twice with the repair round, before anything failed; any `aspect_ratio`, theme, number of attachments; a niche or language of any length into the transcription and scoring prompts. | **Fixed** in three places. `planRetry`: trimmed prompt 3–500, aspect and theme whitelisted, at most 8 attachments, niche 2–40 and language 2–8 (else the defaults), the same for remix. Worker `runGenerate`: `checkGenerateInput` before any credit or planner call (`GenerateInputError`, an `UnrecoverableError` with a plain message). Worker planner: `PLAN_PROMPT_MAX_CHARS` = 120,000 characters for any caller, checked before the model is called (DentVideo's longest brief measured about 91,000, 14,000–21,000 in practice). Worker clips pipeline: `withInputLimits` cuts niche to 40 and language to 8. The translation path was missed at first: see C4b. Tests `web/src/lib/retry-job.test.ts` "security: a stored row is held to the limits of the route that creates it", `worker/src/generate.test.ts` "security: …" (7), `worker/src/remotion/plan-from-prompt.test.ts` "security: the planner's size backstop …", `worker/src/pipeline-security.test.ts` (niche/language). Mutation: planRetry limits removed → 5 of 63 fail; worker check removed → 7 of 30; planner backstop removed → 2 of 15. |
| C5 | Medium (review) | the first C2 fix | **Regression**: the worker refused a TikTok link with a space, tab, newline or no-break space at either end (`u !== u.trim()`), but `POST /api/jobs` stored and queued it unchanged, and the iPhone app sends the text field as typed. Every such job failed with "Upload the file again", the wrong advice for a link; before the PR yt-dlp trimmed it and the job ran. | **Fixed**: one trim rule at both ends (above); `POST /api/jobs` stores the trimmed, normalised link; the worker accepts a padded link from an older row and hands yt-dlp the trimmed value. Owner query before deploy (read-only): how many stored links are padded (owner actions). Tests `web/src/app/api/jobs/route.test.ts` "a padded link from the iPhone app is stored and queued trimmed, in the form the worker accepts" (the worker's own function accepts the stored value unchanged), `worker/src/steps/download.test.ts` "a padded or differently written allowed link …". Mutation: `.trim()` and the transform removed from the route → 1 of 9 fails; the worker's trim removed → 3 of 37. |
| C6 | Medium (new) | `worker/src/pipeline.ts runVideoPipeline` | **Credits minted.** The failure refund granted 1 credit whatever had happened, including when `consume_credits` had refused the charge (balance 0, `insufficient_credits`). `POST /api/jobs` and remix do not check the balance first, so an account at 0 credits got +1 for every link job it queued (each fails at the charge and is refunded); the derivative and generate jobs did not have this (they refund only what they charged). | **Fixed**: the refund is what the ledger says the job still holds (`worker/src/lib/credit-ledger.ts`: charged under the job id and its `:length` part minus what was already given back, kinds `refund` and `admin_grant`; granted per reference since C6b, `refundPlanFor`); when the ledger cannot be read, only what this run itself took. Tests `worker/src/pipeline-security.test.ts` "security: the clips job refunds what it holds, never more" (7). Mutation: ledger ignored → 4 of 13 fail. |
| C7 | Medium (review + new) | `clipforge.reap_stuck_jobs` (Liman 0017, cloud 00029); worker refunds | **Double refunds.** The reaper refunds everything consumed under the job id with kind `refund`; the worker refunds with kind `admin_grant`; `grant_credits` dedupes per (reference, kind), so they never see each other. A job that failed (refunded) and was retried after an hour was reaped by `created_at` (the original job's) and refunded again: **+1 credit per failed job, in production today**, because "Try again" on a failure under 7 days old ran nothing (R1), so the row sat in `queued` until the reaper took it. Also: a generate job whose narration was refunded was reaped for its full charge (+2), and a long clips job was reaped without its `:length` charge (an under-refund). The worker side: a run outliving the reaper's hour and then failing refunded on top of the reaper. | **Fixed**: migration **0035** (cloud **00035**) refunds only what is still owed over the job id and its `<id>:…` parts; the clips, generate and translation workers do the same sum before their own refund (`owedFor`; the clips job splits it per reference, C6b). Test `scripts/db-tests/run.sh` (replays every migration on a throwaway PostgreSQL 16; before/after for seven cases: retried-after-refund +1 → 0, narration +2 → 0, long source −2 → 0, a running job untouched, a second pass reaps nothing; mutation of 0035 → fails); `worker/src/generate.test.ts` and `worker/src/derivative.test.ts` "… the stuck-job reaper already refunded …" (mutation: 1 fail each). **0035 is independent of the code and can be applied before the deploy.** **Corrected by re-review 2 (C7b):** the first 0035 did not refund "only what is still owed": it summed every account's ledger rows under the id, and the `:…` parts for all three tables, so a user-written stuck row reusing a paid job's id got that job's full charge back. |
| C8 | Low (review) | `worker/src/pipeline.ts pickThumbnailForJob` | The C3 pattern again: the push notification's image was read from `clips` by `job_id` only, with the service role, and signed for 24 h from the **private** `clipforge-videos-rendered` bucket. A user's own clip row (writable until 0034) pointed at their running job with `thumbnail_path` = another account's `<uid>/<job>/clip-0.mp4` sent that private video's signed URL to the attacker's phone. | **Fixed**: only the owner's rows (`user_id`), only a path in the owner's folder, signed from `clipforge-thumbnails` (where the thumbnails are; from the rendered bucket the real thumbnail was never found). Tests `worker/src/pipeline-security.test.ts` "security: the push thumbnail is the job owner's own file" (4). Mutation → 4 of 13 fail. |
| C9 | **Critical if ClipForge still runs on the cloud project**, else none (new) | cloud `supabase/migrations/00001_init.sql` default privileges | `alter default privileges in schema clipforge grant all on functions to anon, authenticated` made every later function callable by **anon**, and nothing revoked it (00012/00019 revoke only from PUBLIC). Replaying 00001–00034 on PostgreSQL 16: anon may execute `grant_credits`, `consume_credits`, `record_refund`, `refill_free_credits`, `reap_stuck_jobs`. With the public anon key and the `clipforge` schema exposed to the API: `POST /rest/v1/rpc/grant_credits` mints any amount for any account (shown locally: balance 1 → 100,001 as anon), `consume_credits` drains anyone's, `reap_stuck_jobs('0 s')` fails and refunds every running job. Not tried against the cloud project. Liman is not affected (0017 grants these to service_role only; checked the same way). | **Migration 00036** (cloud only): execute on every clipforge function revoked from PUBLIC, anon and authenticated, granted to service_role; `redeem_referral` and `redeem_promo` stay callable by signed-in users (the only two user calls). Test `scripts/db-tests/run.sh` (anon and authenticated: grant, consume, reap allowed before, refused after; Liman refused; mutation → fails). **Owner: find out whether the cloud project still serves ClipForge (owner actions).** |
| C9b | **Critical if ClipForge still runs on the cloud project**, else none (final recheck before release) | cloud `00001_init.sql` (default privileges `grant all on tables to anon, authenticated`, policy "profile self update" with no column list; `00007_bg_music.sql` music_tracks without row-level security) | A signed-in user may `PATCH /rest/v1/profiles?id=eq.<own id>` with `credits_balance` and `tier` of their choosing: free credits and a paid tier without paying. Replayed 00001–00035 on PostgreSQL 16: `update clipforge.profiles set credits_balance = 9999, tier = 'pro' where id = auth.uid()` as `authenticated` → `UPDATE 1`. Liman is not affected (0017 grants UPDATE on five columns only; checked the same way: refused). Same default: anon and any user could insert/update/delete `music_tracks` (no RLS there), the catalogue the worker reads, `storage_path` included. Not tried against the cloud project. | **Fixed in 00036** (cloud only, not applied): table-wide insert/update/delete on `profiles` revoked from anon and authenticated, UPDATE granted back on `display_name, avatar_url, niche, brand_color, push_preferences` (Liman 0017's list; every other profile write is the service role: webhooks, `signup_source`, push preferences route); writes on `music_tracks` revoked. Test `scripts/db-tests/function-grants-scenarios.sql` via `run.sh` "cloud credit functions before/after 00036": credits_balance, tier and music_tracks writes allowed before, refused after (anon and authenticated), `display_name` still allowed for a user; Liman refused. |
| D1b | Low (review) | Liman policy "dentvid storage member insert" (0020) | D1 closed the race in `POST /api/dentvideo/logo` only. The storage policy still lets any DentVideo account upload `<uid>/logo-<digits>.<png\|jpg\|jpeg\|webp>` (≤ 5 MB) straight to Liman with its own token, and the policy's quota counts only committed objects: shown locally, an unpaid account at 19 of its 20 files made 5 direct uploads at once and ended with 24. | **Migration 0036**: the logo branch is dropped (no client uses it: the web and the iPhone app send logos through the server, demos are stored by the admin route, `upload-url` signs only recordings); recordings unchanged; stored logos untouched. Test `scripts/db-tests/run.sh` (direct logo upload allowed → refused for unpaid and paying accounts, a Practice clinic's recording still allowed, another account's folder refused, the old logo still there; mutation → fails). The D1 test now really tests the paying quota: its fake listing returns `recordings/` as a folder entry, as Liman does (`web/src/lib/dentvid/security-dec03.test.ts`; plan dropped from the re-count → fails). |
| R1 | Low (review; predates the round) | `POST /api/jobs/[jobId]/retry` | "Try again" set the row to `queued` and re-added the same BullMQ job id. BullMQ keeps a failed job 7 days and silently ignores an add whose id it holds, so nothing ran; the row waited for the reaper (and, with C7, refunded a second time). It is the path the refusal messages send people to. | **Fixed**: the old BullMQ job is removed first (a job a worker still holds cannot be removed: 409, row untouched); a queue error leaves the row `failed` with a message (503); retries that run are braked per user (10 an hour, 30 a day: they run without a charge). Verified with real BullMQ 5.76 and a throwaway `redis-server`. Test `web/src/app/api/jobs/[jobId]/retry/route.test.ts` (11; fake queue that ignores held ids and refuses to remove active jobs). Mutation: removal dropped → 3 of 11 fail; limit dropped → 1. |
| C4b | Medium (re-review) | worker `derivative.ts` → `steps/translate.ts` (`POST /api/clips/[clipId]/translate`) | **C4 missed the translation path.** `runDerivative` read the job's `niche` and `transcript.words` and the derivative's `target_language` and passed them to the paid model unbounded (`LANGUAGE_LABEL[x] ?? x` put any string into the system prompt). Until 0034, a user inserts their own `video_jobs` row (any niche and transcript; "job self insert"), points one of their ready clips at it (`job_id`; it stays their clip in their folder, so C3 passes) and asks for a translation. The reviewer's PoC (model mocked): a 200,000-character niche and 60,000 words → a **680,044-character** model call (~170k tokens), a 50,000-character `target_language` → a 50,180-character system prompt. The call fails, the 2 credits are refunded, and the route had no rate limit: repeatable Claude spend at no cost to the caller. | **Fixed**: `translationInput` (`steps/translate.ts`) before anything paid: niche cut like `POST /api/jobs` (40, else `default`); the language must be one of the route's 15 (`Object.hasOwn`, so `constructor`/`__proto__` are refused too; `runTranslation` checks again); only well-formed words inside the clip window, each cut to 64 characters, at most 600 words / 20,000 characters (a real clip is 25–70 s, ~200 words); refused → `TranslationInputError` (an `UnrecoverableError`, plain message), the 2 credits come back once. Backstop in `translatePhrases`: user message ≤ 32,000 characters, label ≤ 40, before the model call. Route: 20 an hour (40 since R2), 60 a day per user (`LIMITS.translateUser*`), counted only for queued translations. Tests `worker/src/derivative.test.ts` "security: a translation's niche, language and transcript are bounded before the paid call" (12), `worker/src/derivative-translate-limits.test.ts` (the PoC with the real translate module and a mocked model: no model call; 6), `web/src/app/api/clips/[clipId]/translate/route.test.ts` "security: braked per user …". Mutation: each guard removed on its own (niche, language ×2, `hasOwn` → `in`, count cap, word cut, window, backstop, call site, route limit) → 1–5 tests fail each. |
| C6b | Medium (re-review) | worker `pipeline.ts` failure refund | **Under-refund introduced by the C6 fix.** The refund was the job's total owed, granted as 1 under the job id and the rest under `:length`. When an earlier attempt had already refunded the upfront credit (`admin_grant` under the job id), a later attempt (BullMQ retries video jobs 3 times; `consume_credits` is then a no-op) that charged 2 for a long source and failed was granted 1 under the job id, which `grant_credits` drops (it dedupes per reference and kind), and 1 under `:length`: the user lost 1 credit on a job that produced nothing. Replayed by the reviewer with 0017's real functions on PostgreSQL 16: balance 10 → 9, ledger −1. | **Fixed**: `planRefund` / `refundPlanFor` (`worker/src/lib/credit-ledger.ts`): the total is still the cap (so a 0035 reaper refund of everything under the job id leaves nothing to give, `:length` included), but each reference gets what it holds itself and only where no `admin_grant` exists yet; anything left goes to a reference that can still take it. Same sequence replayed with the new planner on PostgreSQL 16 (0017's functions, three attempts): balance 10 → 10, ledger 0. Generate is not affected (a rerun charges nothing and refunds nothing, `chargedBefore`; `:narration` only ever holds a grant). Tests `worker/src/pipeline-security.test.ts` "re-review: upfront refunded by an earlier attempt …" (expects `[[2, "job-1:length"]]`), "re-review: the reaper refunded everything …", "planRefund (credit-ledger) …" (5). Mutation: old catch block → 1 fails; total cap dropped → 1 fails; existing `admin_grant` ignored → 1 fails. |
| M3 | Low (review) | `0034` (both copies) | The cloud copy promised "nothing for anon" but revoked only insert/update (00001 had granted ALL, TRUNCATE included, to anon and authenticated); both copies ended with four no-op `enable row level security` statements that take an AccessExclusive lock on `clips` after the others (deadlock risk with a worker's insert). | **Fixed**: the cloud copy revokes everything from anon and TRUNCATE/REFERENCES/TRIGGER from authenticated (replayed: before and after match the check comment exactly); the four statements are gone from both. |
| C7b | High (re-review 2) | `clipforge.reap_stuck_jobs` (0035 / cloud 00035 as first written; 0017's too) + policy "avatar_job self insert" (Liman 0017:569, cloud 00008:71) and the table-wide INSERT grant | **Credits minted from paid jobs.** The reaper refunds under the id of every `queued` row older than an hour in `video_jobs`, `avatar_jobs` and `clip_derivatives`, summing the ledger by reference only. `avatar_jobs` still let a signed-in user insert any row of their own (id, status, `created_at` of their choosing) after 0034, and no client writes that table. A row reusing the id of one of their **finished, paid** clips or generate jobs was refunded that job's whole charge by the next scheduled pass (every 10 minutes, `worker/src/index.ts`), `:length` and `:narration` included; with another account's job id (needs its UUID), the victim's charge went to the attacker, because the sum ignored `credit_events.user_id`. Before 0034 the same worked through `clip_derivatives` and `video_jobs` inserts and by setting one's own paid translation back to `queued`. Reviewer's PoC on PostgreSQL 16 with every migration: 0 → 6 credits for two paid jobs (0017's reaper: 0 → 2). Our test, 7 attempts by one user (4 avatar rows: own paid job, victim's paid job, own deleted job, victim's deleted job; a translation row and a job row reusing ids; a paid translation set back to queued): **12** credits back at the PR's previous head (0034 + 0035), 7 with 0017's reaper. | **Fixed** in three places. **0034** (and 00034): policy "avatar_job self insert" dropped, insert and update revoked from authenticated and anon (cloud: avatar_jobs joins the anon/TRUNCATE revoke too). **0035** (and 00035): only the job owner's own ledger rows count (`user_id = r.user_id`); the `:…` parts only for a `video_jobs` row; an id found in more than one of the three tables is never refunded (the server makes every id with `gen_random_uuid()`). Test `scripts/db-tests/reaper-attack-scenarios.sql`, run by `scripts/db-tests/run.sh` (16 of 16 ok): before 0034 and 0035 every write allowed, attacker +7; 0034 only → every write refused, +0; **0035 without 0034 → +1** (the one case only the insert revoke can stop: an avatar row reusing the id of the user's own *deleted* paid job); 0034 + 0035 → refused, +0; same on the cloud chain; the victim gets nothing back in every state and the paid jobs stay `ready`. The seven C7 cases still pass with the new body. Mutation (each on its own, on a copy): user filter dropped → +2 instead of +1; `:…` for every table → +3; same-id guard dropped → +5; the two avatar lines removed from 0034 → avatar writes allowed, +4 (0034 only) / +1 (0034 + 0035). The reviewer's PoC on the fixed chain: `permission denied for table avatar_jobs`, on Liman and cloud. **Worker** (the same trick through "Try again", found while fixing): `consume_credits` is idempotent per reference for every account, and until 0034 a user can insert a `video_jobs` row whose id is another account's paid translation and queue it; the run was free and its failure refund (`refundPlanFor`, no cap from the run) paid out that account's charge. Now `refundPlanFor(userId, …)` reads only the job owner's ledger rows. Test `worker/src/pipeline-security.test.ts` "security (re-review 2, C7b): another account's charge under the same reference is never refunded to this job's user" (mutation: filter removed → 1 of 21 fails). The generate and translation workers were not open to it (generate refunds nothing when any earlier charge exists, `chargedBefore`; a translation refund is capped at its cost on an id the route made). |
| R2 | Low (re-review 2) | `LIMITS.translateUser` (`web/src/lib/rate-limit.ts`), iPhone `ClipForgeAPI.translate` / `retryJob` (`ios/ClipForge/API.swift`) | The translate limit this round added (20 an hour) refused a real flow: a clips job makes up to 12 clips, translation is one clip and one language per tap, so one job into two languages is 24 taps and tap 21 got a 429. The iPhone app turns every non-2xx except 402 into `Error.network` for translate (and reads the server's text only for 409/422 on retry), so the person saw "The operation couldn't be completed. (… error 1.)". No credit lost (the limit runs before the insert). | **Fixed on the server** (no app release needed): 40 an hour, the day cap of 60 unchanged. Test `web/src/app/api/clips/[clipId]/translate/limit.test.ts` (the real limiter, Redis in memory): 12 clips × 2 languages all 200 and queued, then up to 40, tap 41 → 429 with the readable message and nothing stored. With the old 20 it fails (also with the `LIMITS` assertion removed: the behaviour alone fails). **iPhone part not changed** (no ClipForge iOS test target and no Swift toolchain here, so it could not be proven): deferred, see residuals. |

**Root cause of C1–C3, removed by migration 0034 (not applied):** 0017 (and the cloud's 00001) let a
signed-in user write ClipForge rows that only the server should write. After 0034: `clips` — select,
delete, and update of `is_favorite` only (the favourite routes are the only user-session writes);
`video_jobs` — select, delete (no insert: every job is created by an API route with the service role);
`clip_derivatives`, `publishes` — select only; `avatar_jobs` — select, delete (re-review 2, C7b: no client
writes it at all). Checked 2026-12-03: the iPhone app and the web pages only read these tables. The code fixes do not depend on it. Until 0034 is applied, only the code checks
stand between a user's own rows and the service role (C1–C5, C8).

Residuals and observations (not changed; owner decisions):

- **ClipForge: a refunded job's "try again" runs without a charge** (product intent: "Credits are NOT
  re-charged"). `consume_credits` is idempotent per job id, so a failed and refunded job's retries are
  free; they now really run (R1), so they are braked per user (10 an hour, 30 a day), each refunds
  nothing (C6/C7), and a generate retry is held to 500 characters (C4). A source that fails only
  *after* transcription and scoring still costs us those calls per retry; none was found or built.
- **A failed translation is refunded**, so a user can ask again at no cost: after C4b each call is at most
  ~32,000 characters and the route allows 40 an hour (R2; it was 20), 60 a day per user. Before 0034 the transcript and
  window can still be crafted within those bounds; after 0034 only real transcripts reach it.
- **The reaper's clock is the job's `created_at`.** A job retried more than an hour after it was created
  can be timed out by the reaper mid-run (shown as "Timed out", then `ready` when the run finishes).
  No money moves (0035, `owedFor`). A `queued_at` column would fix it; left to the owner.
- **A worker refund and a reaper refund at the same instant** both read the ledger before either writes:
  at most one extra credit, only for a job that ran over an hour and failed in the same 10-minute pass.
- **Recordings** uploaded directly at once by a paying Practice clinic still see the pre-upload quota
  (3,000 files / 25 GB). Paying accounts only.
- **Redirects from an allowed host**: yt-dlp follows redirects. A link on `tiktok.com` / `youtube.com`
  that redirects to an internal address would need an open redirect on those hosts. A firewall rule
  for the worker container (no egress to 169.254.0.0/16 and private ranges except Liman and Redis)
  would close the class (owner actions).
- **0034, 0035, 0036 and 00036 are not applied.** Until then: C1–C5/C8 rest on code checks only, C7 and C7b
  still happen (0035, 0034), D1b is open (0036), and C9 and C9b are open on the cloud if ClipForge runs there.
- **C7b with 0035 but not yet 0034**: one case is left, an `avatar_jobs` row reusing the id of the user's own
  *deleted* paid job (1 credit per job, once; `scripts/db-tests/run.sh` "0035 without 0034"). 0017's reaper
  gives more in every case, so applying 0035 first is still an improvement; 0034 closes it.
- **iPhone app and a 429 (R2)**: `ClipForgeAPI.translate` maps every non-2xx except 402 to `Error.network`, and
  `refusal()` reads the server's text only for 409/422, so a 429 from translate or "Try again" shows an
  unreadable error. With 40 translations an hour a person is unlikely to meet it; the retry limit (10 an hour
  of *failed* jobs) even less. Next iPhone build: accept 429 in `refusal()` and use it in `translate()`
  before the generic error, with a unit test (needs a ClipForge test target and Xcode).
- **Email volume**: an unpaid script can make us send a code (or an "existing account" reset link) per
  sign-up, plus code and reset mails, within the per-IP / per-network / per-address limits and the
  global ceilings (sign-up 1,500/h, code sends 300/h, resets 200/h: ~2,000 mails an hour at most, from a
  large botnet). Nothing else is reachable. Turnstile on the web form and a Resend daily cap / usage
  alert are the brakes (owner checklist §6, items 0.10 and 6).
- **Disposable addresses**: not refused. They gain nothing an address that can receive mail does not:
  a proven address still has to pay, and nothing is made before payment. Refusing them would also
  refuse some clinics' forwarding addresses; left to the owner.
- **Mobile sign-up** still has no bot check a script cannot fake (App Attest proposal above).

Checked and found safe (do not redo):

- **Unpaid accounts cannot make DentVideo pay** (worker backstop): week, recording and restyle jobs for a
  clinic on trial, cancelled, paused, paused by the owner, or with no row reserve no budget and make no
  model, voice or render call. New test `worker/src/dentvid/security-dec03-unpaid.test.ts` (with the
  paying gate removed, 12 of its 15 tests fail); the change job's own test covers it there.
- **Caps under parallel requests, on a real Redis** (new test `web/src/lib/rate-limit-redis.test.ts`,
  throwaway `redis-server`): 60 sign-ups at once from one address → exactly 5 pass; 40 code sends at once
  for one account → exactly 6; 40 parallel wrong guesses at an email code → at most 4 counted as
  "wrong" and the right code is dead after; a right code inside a parallel burst of ten is refused. The
  spend guard's Lua reservation: `worker/src/dentvid/spend-guard-redis.test.ts` (50 concurrent → exactly 7)
  runs against a real `redis-server` here too.
- **The free preview and the voices** (#288): static files only; nothing generated, no model called.
- **#299 logo pipeline, auth and storage paths**: `logo_quality` and `logo_original_path` are written only
  with the service role after the route's checks (0032 pins both for owners; the original must be a
  versioned logo in the owner's folder, never the logo itself or the one being replaced); the worker
  renders only `logo_path`, and only when it is the owner's logo key (`isOwnerLogoKey`); the `.or()` filter
  in `recordLogoQuality` interpolates only a key that passed that exact pattern.
- **#308 pattern in DentVideo**: every user-writable path (`dentvid_clinics.logo_path`, item paths,
  `plan.backgrounds`, the demo logo) is pinned by a database guard and re-checked in code before any
  service-role use (`isOwnLogoPath`, `isOwnerLogoKey`, `ownedKey`, `isOwnPath`, the demo path regex). In
  ClipForge: C1–C3 above; `brand_kits` is never read by the code; `voice_clones.sample_path` (deleted with
  the service role) has no owner write policy; account deletion lists the user's own folders.
- **#310 JSON-LD and HTML**: every JSON-LD block is built from static content (`jsonLdHtml` escapes `<`;
  the landing page's plain `JSON.stringify` is of static content only); no demo, clinic or video text
  reaches `dangerouslySetInnerHTML`; download names go through `attachmentHeader` (ASCII allow-list plus
  RFC 5987 encoding), so a clinic name cannot break the `Content-Disposition` header.
- **#296 / #293**: the app's second-language route is the web's handler (owner id from the token, strict
  body, allow-list); `versionOf` is only ever an id of the same owner's own week videos.
- **#286 / #297 Meta**: `POST /api/dentvideo/meta` always answers 204, needs a consent signal, refuses bots
  and internal traffic, is rate limited; `DELETE` removes only the caller's own row. M2 (client-asserted
  Lead) stands as recorded.
- **Monitor addresses** (`e2e-monitor+…@<any domain>`): without the monitor token they go through every
  brake; they are never mailed, so such an account can never prove its address or pay.
- **Open redirects**: `POST /api/dentvideo/reload` turns the Referer into a path only (`//` refused; the
  route is behind the Origin guard); sign-in `next`/`step` take named screens only; ClipForge
  `safeLocalPath` / `oauthReturnUrl`; the portal and checkout return URLs come from env. Production:
  `/start?next=https://evil.example/` → 200, no redirect.
- **Production (GET only, 2026-12-03)**: CSP, HSTS preload, `X-Frame-Options: DENY`, nosniff, Referrer-Policy,
  Permissions-Policy and COOP on `/`, `/start` and `/api/health`; `/api/health` → `{ok, ts}` only;
  `robots.txt` disallows `/app`, `/start`, `/dev/`, `/api/`; an unknown demo's logo → 404;
  `mobile/v1/me` without a bearer → 401. The CSP has no `challenges.cloudflare.com`: **Turnstile is off.**
  The POST and OPTIONS probes of earlier rounds were not repeated (this session's rules refused them);
  their results stand.

- **Review follow-up, checked safe**: zod 3.25's `.trim()` is JS `trim()` (it strips the no-break space
  too) and `.url()` is the WHATWG parser, so the route, the web check and the worker agree; for every
  accepted form the `href` handed to yt-dlp is contacted at the checked host (yt-dlp 2026.11.23's own
  URL code, offline). The iPhone app's uploads (`/api/jobs/direct-upload`: `<uid>/<uuid>.<ext>`) and the
  web's multipart uploads pass `isOwnStoragePath`; old rows with padded links still run. The translation
  worker cannot mint (its charge is outside the refund's `try`). DentVideo's planner briefs stay far
  under the new 120,000-character backstop. Liman's credit functions are service_role only
  (`scripts/db-tests/run.sh`). BullMQ 5.76: `remove()` on an active job throws "locked by another
  worker" (real redis).
- **Re-review 2 follow-up, checked safe**: no client writes `avatar_jobs` (grep of `web/src`, `ios`,
  `worker/src`: only the account export reads it with the service role; the avatar queue was removed), so
  0034's revoke breaks nothing. `owedFor` (generate, translation) still sums without a user filter, but
  both callers cap the refund at what this run itself took, and generate takes nothing on a reference
  that already has a charge (`chargedBefore`), so another account's rows cannot be paid out through it.
  `reap_stuck_jobs` stays service_role only after the new body (checked: `routine_privileges` →
  `service_role`).
- **Until 0034 (residual, same class as C7b)**: a user can delete their own finished, paid clips job (allowed)
  and insert a `video_jobs` row with the same id as `failed`, then "Try again": the run is free and, if it
  fails, its refund pays back the original charge (the owner filter does not help: the rows are theirs).
  0034 removes the insert; nothing in code can tell this row from the original.

Owner actions (round 2026-12-03):

1. **Turn Turnstile on before the ads start** (§6 item 0.10): it was off in production.
2. **Cloud project (C9, C9b), now:** find out whether ClipForge still uses the cloud project (the iPhone app's
   `supabaseURL` and the web's `NEXT_PUBLIC_SUPABASE_URL` in Coolify). If it does, apply
   `supabase/migrations/00036_clipforge_function_grants.sql` at once and run its checks (its second
   query lists credit movements of the last 90 days for review); if it does not, pause the project.
3. **Liman 0035 (C7, C7b), any time, also before the deploy:** apply `supabase/liman/0035_clipforge_reaper_refund.sql`
   and its checks; the last check lists jobs already refunded more than they paid (read-only). It is
   better than today on its own; 0034 (step 6) closes the last C7b case.
4. Read-only, before the deploy (Liman SQL editor): stored links the old worker check would refuse
   `select count(*) from clipforge.video_jobs where source_url ~ '^\s|\s$' or source_url like '%' || chr(160) || '%';`
   (they run again after the deploy) and links with a backslash
   `select id, user_id, created_at from clipforge.video_jobs where source_url like '%\\%';` (any row is
   worth a look: C2b).
5. Deploy the web app, then the worker (both changed).
6. Then apply `supabase/liman/0034_clipforge_owner_writes.sql` (and cloud `00034` + `00035` if ClipForge
   runs there) and `supabase/liman/0036_dentvid_storage_no_direct_logo.sql`, run their checks (0034's now
   list `avatar_jobs` too: DELETE, SELECT only, no "avatar_job self insert"), and try a
   favourite, an upload, a link job, a remix, a translation, a publish, "Try again" on a failed job, a
   logo change on the web and in the iPhone app, and (Practice) a recording.
7. Optional: an egress firewall for the worker container (residual above); a Resend daily cap / alert
   (§6 item 6). `scripts/db-tests/run.sh` runs the migration tests on any throwaway PostgreSQL 16.

### Round 2026-12-07 (PR #340: the assistant's tools for topics, topic choice, photos and change requests)

Scope: `web/src/lib/dentvid/assistant*.ts`, `handlers/backgrounds.ts` (the photos route's body, moved),
`api/dentvideo/assistant/**`, `components/dentvid/assistant.tsx`. All tests below are in
`web/src/lib/dentvid/assistant-controls.test.ts` unless another file is named; every one of the new
ones was run against the PR's original sources first and failed there. No production requests, no paid
API calls (the provider is a mocked `fetch`).

Findings:

| # | Severity | Where | What | Fixed | Test |
|---|---|---|---|---|---|
| R-340-1 | Medium (honesty) | `components/dentvid/assistant.tsx` `withButtonRecord` | The record of a button's outcome sent back with the next message was `[button "<label>": <outcome>]` cut to 200 characters. A label is longer than that for any change request with a long note (label 342 characters measured), so the cut removed the OUTCOME: the model could not tell "failed" from "done" for exactly the step that costs most. | Yes: `lib/dentvid/assistant-record.ts` shortens the label and the reason, never the outcome | "a long label never costs the outcome" |
| R-340-2 | Low | same, and `assistant.ts` | The record is plain text in the reply's turn, so (a) stored text in a label (a video title, a topic, a note) could close the quote and write its own `": done]`, (b) a reply that a script talked into ending with a `[button ...: done]` line was shown and read back next turn as the app's word, (c) the same line pasted into a user turn looked identical. | Yes: labels lose quotes, brackets and line breaks; record look-alike lines are stripped from every reply on the server (`textOf`) and in the sheet; in a user turn they are defanged (`toMessages`) | "stored text in a label cannot close the label", "a reply that imitates the record", "a record line in a USER turn" |
| R-340-3 | Low (honesty, the known weak spot) | `assistant-tools.ts` `executed` | After a failed tap the note under the button was the handler's reason alone. Several reasons are only an offer ("Suggestions aren't available yet. Please write to us instead.") and never say what became of the step. | Yes: "That did not work. Nothing was changed." comes first in all eight languages, the reason after it; the prompt orders the next reply the same way. `set_photos` with the queue down is the one refusal after a write (the choice is stored, the re-render did not start) and keeps the handler's own message. | "after a failed tap the person reads 'nothing was changed' first" (4 tests) |
| R-340-4 | Low | `assistant-tools.ts` `get_topics` | Thirty suggestions (the handler's page) at full length made the result 8,821 characters; the loop cuts a tool result at 8,000, so the model got broken JSON without the topic ideas, which came last. Also `waiting: 0` when the suggestions could not be read. | Yes: choice, count and ideas first; every waiting topic, then the latest 10 others, the rest counted; `waiting: "unknown"` when unreadable | "get_topics stays whole under the tool-result limit" (2 tests) |
| R-340-5 | Low | `assistant-tools.ts` `set_photos`, `list_photos` | A stored suggestion that the known-mistake rules now keep away from the video's topic was listed and got a Confirm button; the app's handler then refused the tap with "Choose between 1 and 4 photos from the list." | Yes: `videoPhotos` reports `keptAway`; neither tool offers those (a photo already in use stays allowed, as in the handler) | "set_photos offers no button for a photo the app would refuse" |
| R-340-6 | Low | `assistant.ts` | A reply cut off at `max_tokens` skipped the written-tool-call guard, so "Tap the button below. [set_topic_choice ..." could be shown with no button (and a tool name). | Yes | "a cut-off reply that wrote a tool call is not shown" |

Checked and found safe (do not redo unless the code changes):

- **Cross-clinic.** No tool takes a clinic id (strict schemas refuse one). Each new tool, proposed and
  confirmed with the other clinic's video and topic ids over a database stand-in that does NOT filter by
  owner on its own: not found, no button, nothing written ("cross-clinic: ..." tests per tool, "a model
  talked into another clinic's ids"). Service-role writes behind the tools (`supabaseRequestStore`,
  `supabasePrefsStore`) take `owner_id` / `clinic_id` from the session only; the topic delete is filtered
  by `id`, `owner_id` and `status = pending`.
- **Confirm endpoint.** There is no confirm token to replay or modify, by design: `/assistant/action`
  treats its body as untrusted, validates it with the tool's schema, runs `prepare` again against the
  owner's data and then the app's own handler with its own rate limits. A forged or replayed body can do
  only what the signed-in owner can do with the app's own buttons. Signed out or expired session: 401
  before anything (`assistant/route.test.ts` "flag off, signed out, rate limited: nothing runs").
  Session cookie is `SameSite=Lax` (`session-cookie.ts`), so a cross-site form cannot send it on a POST.
- **Client-supplied history.** The history is the browser's and so the user's own: a forged "done" line
  can change what the assistant SAYS to that same user, nothing else. It cannot run an action: the
  model's turn only proposes ("forged history runs nothing"; "every write is a proposal").
- **Prompt injection through stored text** (scripts, captions, topics, photo tags, titles). The worst a
  script can do is get a button proposed; the button's label is built on the server from the validated
  input and says what the tap does, and nothing runs without the tap. Residual, accepted: a person can
  be shown a button they did not ask for. Link buttons come from a fixed enum of in-app targets.
- **Spend.** `runAssistant` is the only caller of the provider in the web app besides the deep health
  check (`api/health`: a models-list request, no tokens), and `assistant/route.ts` is its only caller, behind the per-clinic lock, the reserve and the
  caps (route tests: lock, free 10 messages / 100k units, pools, fail-closed). The correction retry is a
  round like any other: never a fifth request ("three tool rounds, then a tool call written as text",
  "the correction is used once"). The action endpoint calls no model.
- **`set_photos` and paid re-renders.** A re-render narrates again (ElevenLabs), so it matters: the action
  goes through `photosPost`, i.e. 6 per 10 minutes and 10 per day per user, one at a time per video
  (409 while queued), and the worker refuses a non-paying clinic and reserves in its spend guard before
  any work. The assistant adds no path around these. `request_change`: 3 a week per clinic, active plan only.
- **The moved photos handler** (`handlers/backgrounds.ts` against the route on main): same auth (401
  from the route before the handler), same rate-limit keys, same validation order and status codes
  (400 / 404 / 409 / 500 / 503), same queue options. The route's 15 tests are unchanged and pass.
- **Migration 0039 missing.** `get_topics` reports the choice as not available, `set_topic_choice` gets no
  button, a forged tap is refused and writes nothing; a database error that is not "table missing" is an
  error, never "no choice yet" (tests under "before migration 0039").
- **ReDoS.** The new patterns (`TOOL_IN_TEXT`, the record patterns) are anchored alternations over
  bounded input (a reply is at most 4,000 characters, a turn 1,500).

Not fixed, noted:

- `ASSISTANT_MESSAGE_MAX_UNITS` (200,000) is an estimate, not an enforced number. With sixteen tools the
  cached prefix is about 46,000 characters in the longest language; the worst case (four rounds, eight
  8,000-character tool results in Arabic or Japanese) is close to the estimate. The caps still hold: the
  overshoot is at most one message per clinic per day. Re-measure with real usage rows before raising
  any limit.
- The photos label shows photo ids ("calm-05"), which a person cannot judge by sight; the prompt sends
  them to the video's card when they did not say what kind of picture they want.

Owner actions (round 2026-12-07): none new. The assistant stays off until `DENTVID_ASSISTANT=1` is set;
apply `supabase/liman/0039_dentvid_topic_prefs.sql` before expecting the topic-choice tool to offer a button.

### iPhone app round (2026-12-09: mobile sign-in, cross-clinic through the bearer door)

| # | Severity | Where | Finding | Status |
|---|---|---|---|---|
| F4 | Low | `mobile/v1/session` | Another product's login on the shared Liman answered 403 `not_dentvideo` while a wrong password answered 401: a password oracle for ClipForge/Studio accounts (within the sign-in rate limits). | **Fixed**: the identical 401 `invalid_credentials` body; the fresh session is still revoked (also when revoking fails). Tests `mobile.test.ts` "refuses another app's account with the wrong-password answer (401, F4) …", "… even when revoking its fresh session fails". The app shows the wrong-password sentence (it already says "a DentVideo account"). |
| F5 | Info | `mobile/v1/topic-requests`, `topic-requests/{id}`, `items/{id}/change`, `items/{id}/subtitles` | Cross-clinic tests existed only for the web (cookie) door; the mobile door shares the handlers but was tested only for "no token → 401". | **Tested**: `mobile/v1/requests-mobile.test.ts` (real `withMobileSession`, RLS-like in-memory Liman): A's token never lists, creates, withdraws, queues or reads anything of B's; another product's token, a forged token and the cookie are 401 with nothing written. Mutation-checked: dropping the `isDentvideoUser` check in `mobile-auth.ts` fails it. |

