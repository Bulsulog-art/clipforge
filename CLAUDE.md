# DentVideo: operating brief

DentVideo (dentvideo.com) is a SaaS for dental clinics. Every Monday it delivers five short,
narrated, captioned patient-education videos in the clinic's language, with the clinic's logo and
colors. Every script is software-checked for clinical accuracy and the clinic's national
health-advertising rules before the dentist sees it. Nothing is published without the dentist's
approval, and the clinic posts from its own accounts.

Company: "BLS AI AUTOMATION" DOO PODGORICA (brand Bulsu Labs), Podgorica, Montenegro.
Contact: hello@dentvideo.com. The owner speaks Turkish: answer them in Turkish.

This repo also contains ClipForge (the older mobile app). DentVideo code lives mainly in
`web/src/**/dentvid*`, `web/src/app/dentvideo/**`, `web/src/app/api/dentvideo/**`,
`worker/src/dental/**`, `worker/src/dentvid/**` and `supabase/liman/**`.

## Non-negotiable rules

- **Money.** Do not spend paid API credit (Anthropic, ElevenLabs, Firecrawl, Apify, ads) unless
  the owner approved that specific spend. Tests run with `OPENAI_API_KEY=x` (harmless; nothing reads
  it), no `ANTHROPIC_API_KEY` or `ELEVENLABS_API_KEY`, and mocked HTTP.
- **AI providers.** No OpenAI (owner decision 2026-12-01: no OpenAI spend). All text and review
  (scripts, reviews, captions, the post-render video inspector, ClipForge scoring and translation)
  runs on the Claude API, on Sonnet and Haiku only. **Never a Fable model through the API** (owner
  decision 2026-12-09): `worker/src/lib/model-policy.ts` refuses one and its test fails if any worker
  code or config names one. Narration (TTS) runs
  on ElevenLabs only: a failure is retried once, then the video fails (no fallback provider).
  Transcription runs on the local faster-whisper service, else ElevenLabs Speech-to-Text. The worker
  needs `ANTHROPIC_API_KEY` and `ELEVENLABS_API_KEY`, no `OPENAI_API_KEY`; `LLM_PROVIDER=openai` is
  only the test suite's seam to its mocked client. ElevenLabs replaces OpenAI as a DPA sub-processor:
  clinics get the 30-day notice before the worker deploy. Details: `docs/TTS.md`,
  `docs/AUTONOMOUS_PLAN.md` ("No OpenAI").
- **Honesty.** No invented customers, testimonials, ratings, statistics, outcome claims, "#1" or
  "best" claims. No discounts, coupons, referral rewards, free videos, guarantees or refund offers.
- **No manipulation.** No click bots, fake reviews, fake traffic, doorway pages or keyword stuffing.
- **Outbound.** Never send outreach emails, DMs, posts or listings on the owner's behalf without
  explicit approval. Test emails go only to the owner or to `delivered@resend.dev`.
- **Secrets.** Never print, commit or ask for secrets in chat. Use the environment's credential
  mechanism. Never publish personal data (IDs, passport, birth dates).
- **bulsulabs.com** must not mention DentVideo.
- **New idea-level features:** ask the owner in one sentence first. Fixes, quality and polish
  within the agreed direction need no permission.
- **Never** commit `node_modules`, `web/node_modules` symlinks or `worker/package-lock.json`.

## Prices (source of truth: `web/src/lib/dentvid/pricing.ts`)

| Plan | USD | EUR | TRY |
|---|---|---|---|
| Starter | 49 | 49 | 1.490 |
| Practice | 79 | 79 | 2.490 |

Monthly, cancel anytime. Group: priced per location, by contact. Payments: Dodo Payments (merchant
of record). Products: Starter `pdt_0NrVahwZsINvy3TNz2H35`, Practice `pdt_0NrVai0xqpQKU8H3Zj3QN`.

## Release flow

1. Work in your own git worktree on a `claude/...` branch, never on `main`.
2. Before pushing: `node scripts/sync-hard-rules.mjs --check`, `node scripts/sync-remotion.mjs --check`,
   `node scripts/sync-inspect-register.mjs --check` (run it without `--check` after a new KNOWN_MISTAKES row),
   web `npx tsc --noEmit && npx vitest run`, worker `npx tsc --noEmit && OPENAI_API_KEY=x npx vitest run`.
   **Required, before pushing and again right before every deploy:**
   `COOLIFY_TOKEN=… node scripts/coolify-env-check.mjs` (token from the credential store, never
   printed). It reads what Coolify holds for web and worker and applies the configuration rules
   (`worker/src/dentvid/config-guard.ts`): exit 1 is a wrong or missing variable, exit 2 means it
   could not check. Either way: do not deploy, fix it in Coolify (owner) first.
3. Merge `origin/main` into the branch, re-run the checks, open a PR (draft first), squash-merge with
   the expected head SHA.
4. Deploy through the Coolify API (`POST /api/v1/deploy?uuid=`): web `y11bhiffmpb3u2hdekwhjhdq`,
   worker `aeoe3zdfhbhqzi89g32gkuwx` (only if worker code changed). Wait until `/deployments` is empty.
5. Verify live: pages return 200, changed assets match the repo by hash, worker `running:healthy`,
   and `https://dentvideo.com/api/health?worker=1` answers `ok:true` with `checks.config.ok` true
   (a `config` failure names the environment variable to fix on web or worker).
6. Migrations in `supabase/liman/` are applied by hand after review; run the check queries at the
   bottom of each file. Existing rows must still pass the guards.

## Release gate (owner rule: nothing ships until we are certain)

- **Web and worker:** a change reaches production only after every check passes, the risky paths
  (money, auth, data, emails, worker spend) have tests for success AND failure, cross-clinic access
  is tested for any new endpoint, and the changed screens were looked at in a local build. After the
  deploy, verify live; roll back at once if anything is off.
- **iOS app:** nothing goes to TestFlight external testers or App Store review until
  `docs/IOS_RELEASE_CHECKLIST.md` is fully green: unit + XCUITest suites on several simulators and
  iOS versions, and the owner's manual test on a real iPhone (sign-in, approve, post to Instagram and
  TikTok, record and upload, push notification). Internal TestFlight builds are allowed only for
  that testing. The owner approves every App Store submission explicitly.
- **iOS CI runs only when started by hand** (`.github/workflows/ios-dentvideo.yml`, workflow_dispatch).
  Pull requests do not trigger it, so failures on work in progress do not email the owner. Start it
  once the app work is ready, and do not add push or pull_request triggers back.
- When in doubt, do not ship: write down what is unproven and test it first.

## Quality references

- `docs/KNOWN_MISTAKES.md`: every mistake seen in a render, and the check that now catches it.
  A new mistake gets a row and a check before the next release. Configuration mistakes too (C-01:
  the worker without `DODO_ENVIRONMENT`). A new env var whose meaning depends on another one gets a
  rule in `worker/src/dentvid/config-guard.ts` (copied to `web/src/lib/dentvid/`) in the same change.
- `docs/VIDEO_INSPECTOR.md`: the post-render inspection and repair of every customer video, what a
  held video means for the week, its cost and its switches. It reports only (shadow mode) until the
  owner sets `DENTVID_INSPECT=on`.
- `docs/QUALITY.md`, `docs/PREVIEW_RERENDER.md`: how samples are rendered and judged.
- `docs/SECURITY.md`: threat model, findings by round, owner checklist.
- `docs/SITE_RESEARCH.md`: design system and the research behind it.
- `docs/SEO_PLAN.md`, `docs/ADS_TRACKING.md`, `docs/TTS.md`.

## Team

Specialised agents live in `.claude/agents/`. Use them for their area; each has its own checklist.
