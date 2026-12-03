# ClipForge: what a credit costs and what it earns

Written 2026-12-01, after the cost base changed: clip selection on Claude Sonnet, narration on
ElevenLabs instead of OpenAI, transcription on local faster-whisper with ElevenLabs Scribe as the
fallback. Numbers marked **(est.)** are estimates, not measurements. Everything else is read from
the code or from a measurement named next to it.

Code that charges: `worker/src/credit-pricing.ts` (the single place the numbers live; the web copy
`web/src/lib/credit-pricing.ts` is checked against it by a test).

## 1. What a credit earns

Live prices are the ones in the code (`web/src/lib/revenuecat-products.ts`, `web/src/lib/site.ts`),
not the ones in `docs/CREDITS_IAP_SETUP.md`, which still describes the 2026-05 catalogue
(weekly $5.99 / 10, monthly $14.99 / 40, yearly $59.99 / 500, three packs). Confirm in App Store
Connect which products are actually on sale; section 1b covers the old ones in case they are.

Fees on an App Store sale: Apple 15% (Small Business Program), RevenueCat 1% of revenue
(RevenueCat is free below $2,500 a month of tracked revenue, then 1%; 1% is used throughout to
stay on the safe side). Net = price × 0.84.

### 1a. Live catalogue

| Product | Price | Credits | Net after Apple + RevenueCat | **Net per credit** |
|---|---:|---:|---:|---:|
| Plus weekly (`clipforge_plus_weekly`) | $6.99 / week | 30 | $5.87 | **$0.196** |
| Plus yearly (`clipforge_plus_yearly`) | $49.99 / year | 1,200 | $41.99 | **$0.035** |
| Top-up (`clipforge_credits_topup`, members only) | $4.99 | 40 | $4.19 | **$0.105** |
| Free sign-up gift | $0 | 1 | $0 | $0 (acquisition cost) |

The yearly credit is the one every feature has to clear: **$0.035**. Web sales go through Dodo
Payments instead (fee about 4% + $0.40 per payment, **est.**): weekly ≈ $0.21 and yearly ≈ $0.040
per credit, so the App Store figures are the stricter ones.

### 1b. Retired catalogue (only if still on sale in App Store Connect)

| Product | Price | Credits | Net per credit |
|---|---:|---:|---:|
| Plus weekly (old) | $5.99 | 10 | $0.503 |
| Plus monthly | $14.99 | 40 | $0.315 |
| Plus yearly (old) | $59.99 | 500 | $0.101 |
| Booster / Power / Pro packs | $9.99 / $19.99 / $49.99 | 10 / 30 / 80 | $0.839 / $0.560 / $0.525 |

Every feature below clears these easily; the live yearly plan is the only tight one.

## 2. What each feature costs us

Unit prices used:

| Input | Price | Source |
|---|---|---|
| Claude Sonnet (clip selection) | $2 in / $10 out per million tokens | `worker/src/steps/clip-spend.ts` PRICES |
| Claude Haiku (scene plan, caption translation) | $0.10 / $0.50 per million | same |
| Clip selection, typical job | ~$0.01 | measured by the owner on live jobs |
| Clip selection, by length | +~$0.0007 per minute of transcript (input) **(est.)** | ~1,150 prompt characters per minute at 3.2 characters per token |
| Selection guard | at most $0.25 per job, $1.50 per user per day, $25 per day | `clip-spend.ts` defaults |
| ElevenLabs narration | ~$0.17 per 1,000 characters (Creator plan), $0.30 on overage | owner; `DENTVID_ELEVEN_USD_PER_1K_CHARS` default 0.30 |
| ElevenLabs Scribe (only when local whisper is down) | ~$0.22 per hour of audio **(est.)** | ElevenLabs API pricing pages, Nov 2026 |
| Local faster-whisper, FFmpeg/Remotion render, storage | ~$0.01 per job, our own server **(est.)** | fixed VPS cost spread over jobs |

### 2a. Clips job (upload a video, get up to 12 captioned clips)

Before this change: **1 credit for any source up to 90 minutes.**
Now: **1 credit per started 15 minutes of the part that is processed** (a free account's source is
cut to its first 5 minutes, so it is always 1 credit).

| Source | Cost to us (local whisper) | Credits now | Cost per credit | Yearly earns | Verdict |
|---|---:|---:|---:|---:|---|
| Short, 20 s (one whole-video clip, no Claude call) | ~$0.005 **(est.)** | 1 | $0.005 | $0.035 | profit |
| Typical, 5 min | ~$0.02 (selection $0.01 measured + $0.01 server) | 1 | $0.020 | $0.035 | profit |
| 15 min | ~$0.033 **(est.)** | 1 | $0.033 | $0.035 | break-even |
| 45 min | ~$0.054 **(est.)** | 3 (was 1) | $0.018 | $0.105 | profit (was a loss) |
| Long, 90 min | ~$0.087 **(est.)** | 6 (was 1) | $0.015 | $0.210 | profit (was 2.5× loss) |
| 90 min, worst case the guard allows ($0.25 selection) | ~$0.26 | 6 | $0.043 | $0.210 | small loss on yearly only |

With the **Scribe fallback** (local whisper down), add ~$0.22 per hour of audio:

| Source | Cost | Credits | Per credit | Yearly | Weekly |
|---|---:|---:|---:|---:|---:|
| 5 min | ~$0.04 | 1 | $0.04 | loss ($0.035) | profit ($0.196) |
| 15 min | ~$0.09 | 1 | $0.09 | loss | profit |
| 90 min | ~$0.42 | 6 | $0.07 | loss | profit |

Not fixed in code (see section 4): it only happens while the local service is down.

### 2b. Prompt to video (web "Create": describe a video, get an mp4)

Before: **1 credit**, and the model decided on its own whether to add narration, up to 1,200
characters (the scene-plan schema limit). On ElevenLabs that is up to $0.20 (Creator) or $0.36
(overage) for one credit worth $0.035: **up to 10× more than the credit earns.**

Now: the person chooses. **1 credit without narration; 4 credits with a voiceover of at most 400
characters** (about 25 seconds of speech). The planner is told the limit, the worker trims at the
last full sentence that fits, a voiceover nobody paid for is removed, and if the voice cannot be
made the 3 narration credits are returned at once (the video is still delivered).

| Case | Cost to us | Credits | Per credit | Yearly earns | Verdict |
|---|---:|---:|---:|---:|---|
| No narration (Haiku plan $0.005 + render/storage) | ~$0.01 | 1 | $0.010 | $0.035 | profit |
| Narration, 400 chars, Creator rate | ~$0.08 | 4 | $0.020 | $0.140 | profit |
| Narration, 400 chars, overage rate $0.30/1k | ~$0.13 | 4 | $0.033 | $0.140 | profit (thin) |
| Before: narration 1,200 chars, overage, 1 credit | ~$0.37 | 1 | $0.37 | $0.035 | **10× loss** (fixed) |

### 2c. Captions translation (a finished clip into one of 14 languages)

One Haiku call on at most 70 seconds of transcript plus one re-render: ~$0.004 **(est.)** for
2 credits, $0.002 per credit. Profit on every plan.

The "Clone my voice (5 credits)" option was charged but never built: the worker ignored it and
returned the same captioned clip, so a person paid 5 credits for a 2-credit result. Removed from
the app, refused by the server (409 with the reason), and the worker charges 2 for any row that
still says voice clone.

## 3. What changed in code (this branch)

| Where | Change | Tests |
|---|---|---|
| `worker/src/credit-pricing.ts` | prices, 15-minute rule, 400-character narration cap, trimming | `credit-pricing.test.ts` |
| `worker/src/pipeline.ts` | after ffprobe, takes `ceil(minutes / 15) - 1` more credits before transcription (own ledger reference `<job>:length`); not enough credits → stops before anything paid, says the price, returns the upfront credit; a failure refunds both parts | `pipeline-credits.test.ts` (5 min, 45 min, 61 min short of credits, free 60 min) |
| `worker/src/generate.ts`, `remotion/plan-from-prompt.ts` | narration only when chosen, 4 credits, capped, refund of 3 when not delivered (reference `<job>:narration`); a re-run of an already charged job refunds nothing, so no credits are minted | `generate.test.ts` (9 new cases) |
| `worker/src/derivative.ts` | translation always 2 credits | `derivative.test.ts` |
| `web/src/app/api/generate` | `narration` flag, balance checked against 1 or 4, price in the 402 message | `route.test.ts` (5 new cases) |
| `web/src/app/api/clips/[clipId]/translate` | voice clone refused, 2 credits, ownership | new `route.test.ts` (4 cases) |
| `web/src/lib/retry-job.ts` | a retry keeps narration only if the plan carried one | `retry-job.test.ts` |
| `web/src/lib/upload-guard.ts` | `GET /api/jobs/direct-upload` publishes `sourceSecondsPerCredit` | |
| Web Create form, Studio upload, pricing page, home FAQ, billing page | price shown before spending: voiceover checkbox "+3 credits", button shows 1 or 4, upload page states the 15-minute rule, "15+ languages" corrected to 14 | |
| iOS `UploadVideoSheet`, `UploadService`, `ClipActionsSheet` | button shows "Start render · N credits" from the video's length; voice-clone toggle removed; TR/ES strings added | **not compiled here**: needs an Xcode build and `docs/IOS_RELEASE_CHECKLIST.md` |

Ledger detail: `consume_credits` and `grant_credits` are idempotent per (reference, kind), so each
extra charge and each partial refund has its own reference. Since 2026-12-03 a clips job is charged
per run (section 5): a BullMQ retry of the same run is not charged again, a re-run after a refunded
failure ("Try again") is.

## 4. Open risks and owner decisions

1. **Scribe fallback on the yearly plan.** While local whisper is down every clips job loses money
   on yearly credits (section 2a). Options: alert on whisper-service health (cheapest), or queue
   jobs until it is back instead of falling back. Not changed without the owner.
2. **The selection guard's per-job cap ($0.25)** allows a 90-minute job to spend slightly more than
   six yearly credits earn. Lowering `CLIPFORGE_SELECT_JOB_USD` to about $0.20 removes that case
   (the job then runs on Haiku). Measure real Sonnet spend on long sources first (`spentUsd` in the
   "moments selected" log line).
3. **ElevenLabs plan.** The 400-character cap is sized for the overage rate ($0.30/1k). On a
   cheaper plan the cap could grow; set `DENTVID_ELEVEN_USD_PER_1K_CHARS` to the real rate.
4. **`docs/CREDITS_IAP_SETUP.md` is stale** (old products and margins). Update it once App Store
   Connect is checked.
5. To re-measure: per job, `estimateUsd`/`spentUsd` in the worker log and `ttsChars` for narration;
   per day, the `cf:spend:actual:millicents:<day>` Redis counter.

## 5. ClipForge round of 2026-12-03 (behaviour that changed)

**Credits and attempts (worker).**

- A clips job is charged per run (`worker/src/clip-credits.ts`). The first run uses the job id as
  reference, a re-run after a refund uses `<job>:run2`, `<job>:run3` ..., the long-source extra
  `<run ref>:length`. Before, attempt 1 refunded on failure and attempt 2 hit the idempotent
  consume, so a job that succeeded on a retry, and every "Try again", was free.
- Only the final BullMQ attempt (or an error retrying cannot fix: no credits, too short/long, no
  audio, link refused, nothing rendered) marks the job failed and refunds. An interim failure puts
  the row back to `queued` and keeps the charge for the next attempt. Same rule for translations
  (`derivative.ts`).
- A job BullMQ ends without the pipeline's catch (stalled after a restart or OOM) is marked failed
  and its open charges refunded by the queue's `failed` handler (`clip-job-failure.ts`);
  `maxStalledCount` is 2.
- A job where no clip rendered is a refunded failure, not "ready" with broken cards. The ready push
  counts only rendered clips.
- A source with no audio stops before any paid step with a plain message, and is refunded.
- A stored transcript for the same window is reused on a retry or remix (`video_jobs.transcript`
  carries `windowSec`); remix copies the source job's transcript.
- The spoken language is detected (`"auto"`), never forced from the payload. Scribe gets no
  `language_code` then; its ISO 639-3 answer is mapped to ISO 639-1.
- Local whisper gets a timeout scaled to the audio (about 0.4 s per second, at least 5 min) instead
  of Node fetch's fixed 300 s, so a long CPU transcription no longer falls back to paid Scribe. A
  Scribe fallback raises a Sentry warning.
- Rendered clips get a peak bitrate cap for their length (`clipMaxVideoKbps`, about 45 MB at 70 s)
  and a file over the 50 MB storage object cap is refused before upload. DentVideo's
  `renderClipFile` calls are unchanged (no cap unless asked).

**Web.**

- `POST /api/jobs/[id]/retry`: checks the balance (402), refuses while the previous BullMQ job is
  still running (409), removes it before re-adding under the same id (BullMQ silently dropped the
  add before), resets `created_at` so the reaper's 60 minutes start again, and puts the row back to
  failed if the queue is down (503). The re-run is charged.
- `POST /api/jobs` and remix check the balance first (402). Remix only follows the caller's own
  source job.
- Upload refusals are recorded as `app_events` rows `upload_refused` with `{code, status,
  size_bucket, client}` (never the file name); 429s are only logged.
- Voice cloning (`POST /api/voice-clones`) and referral/promo codes return 410: those features are
  not on sale; delete and read paths still work.
- Web checkout failures redirect to `/dashboard/billing?checkout_error=<code>` with a fixed message
  per code; a top-up needs a plan and a second subscription is refused.
- The Google button on sign-in shows only when `NEXT_PUBLIC_AUTH_GOOGLE=1` (build time), after the
  provider is enabled on Liman.

**Database (draft, not applied).** `supabase/drafts/0034_clipforge_credit_hardening.sql`: the
reaper refunds per run reference net of earlier refunds, credit idempotency is scoped to the user,
clients can no longer insert `video_jobs` rows or update any clip column but `is_favorite`.
Until it is applied, the reaper refunds only the first run's reference.

