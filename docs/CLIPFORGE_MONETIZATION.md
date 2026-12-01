# ClipForge iOS: why downloads do not turn into purchases

Measured 2026-12-01 on the ClipForge Supabase cloud project (`rgtxjjnalesquhnexfez`, org on the
**Free** plan), read-only aggregate SQL. No personal data below; counts only.

## 1. The funnel

`clipforge.profiles` is created by an `auth.users` trigger for every sign-up in that project. The
project's other apps (Clearial / AuraGlow tables in `public`) share none of these users, so the
counts are ClipForge sign-ups. In-app events (`clipforge.app_events`) exist from 2026-11-07.

All time: 392 profiles (301 Sign in with Apple, 91 email). Only 16 ever have a `video_jobs` row.
Between June and October, 205 sign-ups produced **zero** jobs. The only subscription grants ever
recorded are 12 weekly grants for one account in May/June (a test account; 995 + 5 credits were
admin grants for App Review). **No real customer has ever paid.**

Since 2026-11-02 (the period with events), per stage, distinct people:

| Stage | People | Of sign-ups |
|---|---:|---:|
| Profile created (sign-up) | 179 | 100% |
| Opened the app after sign-up (any event) | 113 | 63% |
| Viewed Studio | 121 (incl. older accounts) | |
| Pressed "Start render" (old `job_created`, fired on upload *start*) | 30 | 17% |
| Got a job row on the server | 15 | 8% |
| Got at least one clip | **4** | **2%** |
| Saw a paywall | 29 | |
| ...of whom had not yet had any job | 26 | |
| ...of whom still held their free credit | 28 | |
| Started a purchase | 4 | |
| Completed a purchase | **0** (all 5 attempts: `purchase_cancelled`) | |

Jobs since 2026-11-02: 17, of which 4 produced clips. Failures by reason (all time): YouTube
blocked 5, "No viral moments found" 4, "Timed out" (reaper after ~63 min) 4, audio decode 1,
python3 missing 2 (May), `sourceUrl missing` 1. Credits: 23 consumed for processing, 21
"pipeline failure refund" + 8 "stuck job auto-refund" given back: nearly every charge was refunded.
Time to first result when it worked: about 1 minute for an upload.

Every upload that **ever** became a job was between 160 KB and 4.3 MB and 2 to 40 seconds long.
Nothing larger has ever reached storage.

## 2. Ranked causes

### 1. Real videos cannot be uploaded (the free credit is never used)

Evidence: 17 of the 30 people who pressed "Start render" never got a job; the largest raw upload
ever stored is 4.3 MB; no upload over 40 s exists. Two ceilings sit far below what the app promised
("500 MB" free, "4 GB" Plus):

- **Next.js middleware truncates the body at 10 MB.** `web/src/middleware.ts` matched
  `/api/jobs/upload`. Next 15.5 clones the request body for middleware and passes the route only the
  first 10 MB (`middlewareClientMaxBodySize`, `next/dist/server/body-streams.js`). `req.formData()`
  then threw on a truncated multipart body; the app showed "Server returned 500". A one-minute
  iPhone video is 50 to 150 MB.
- **Supabase Free plan storage refuses any object over 50 MB.** Buckets have no per-bucket limit,
  so the project's global limit applies, and on the Free plan it cannot be raised.

People who cannot get their first result never meet the paywall at a moment when it makes sense.

### 2. The few short videos that do get through cannot produce a clip

The scorer only cuts 25 to 70 s moments (`worker/src/pipeline.ts`, `minSec: 25`). The uploads that
fit under 10 MB were mostly 2 to 11 seconds long, so they failed with "No viral moments found" or
hung until the reaper wrote "Timed out" an hour later. YouTube links (the most natural thing to
paste) are blocked for our servers: 5 failures before the app started refusing them up front.

### 3. The paywall comes before value, and nothing has ever been bought

26 of 29 paywall viewers had not had a job yet; 28 still held their free credit. Most views come
from the credit badge in Studio's toolbar (opens Plans) and the "Buy more credits" row, not from
running out. 4 people started a purchase, all cancelled at the Apple sheet. Of the 4 people who got
clips, 2 saw the paywall and 1 started a purchase.

### Contributing: money-path bugs that would have lost revenue once people did pay

- `REVENUECAT_SECRET_KEY` (the Clearial project's key) is **not used anywhere** in web, worker or
  Supabase functions. ClipForge credits come only from the RevenueCat webhook
  (`/api/revenuecat/webhook`, shared-secret auth). Not a cause, but the variable is misleading and
  should be removed from the ClipForge web app's environment.
- The webhook ignored failed writes: if `grant_credits` failed, it still answered 200, so
  RevenueCat never retried and the buyer kept no credits.
- `CANCELLATION` (auto-renew switched off) and `BILLING_ISSUE` dropped the account to free at once,
  taking away the rest of a paid week or year.
- A purchase made under an anonymous RevenueCat id (if the one-time `logIn` at launch failed) was
  acknowledged and dropped as "anonymous", even though RevenueCat lists the real user id in
  `aliases`.
- An Apple refund arrives as `CANCELLATION` with `cancel_reason: CUSTOMER_SUPPORT`, not `REFUND`, so
  refunds were never clawed back.
- Copy: the onboarding price cards showed retired prices ($5.99 / $14.99 / $59.99, 10 / 40 / 500
  credits) directly under a page quoting the current ones ($6.99 / 30 a week, $49.99 / 1,200 a
  year). The Plans screen promised a "$12.99/month win-back offer" that hangs off the retired
  monthly plan, so no current member could ever receive it.
- Analytics: `job_created` fired when the upload was handed to iOS, before the server accepted it,
  so activation looked twice as high as it was.

## 3. What this branch fixes (tested where it runs here)

Web (`npx tsc --noEmit && npx vitest run`: green)

- `/api/jobs/upload` is out of the middleware matcher; the route now does the per-IP rate limit and
  the Origin (CSRF) check itself, then refuses before reading the body when `Content-Length` is over
  the 50 MB storage limit, refuses with 402 `no_credits` when the balance is 0, answers a truncated
  or malformed body with 400 instead of crashing, and no longer leaks storage error text.
  `web/src/lib/upload-guard.ts`, tests `web/src/app/api/jobs/upload/route.test.ts` (success, CSRF,
  too big by header and by file, no credits, bad body, storage failure, 401, matcher).
- RevenueCat webhook: every failed write returns 500 so RevenueCat retries (grants are idempotent
  by transaction id); auto-renew off and billing issues keep Plus until `EXPIRATION`;
  `CANCELLATION`/`CUSTOMER_SUPPORT` is handled as a refund; anonymous purchases are credited through
  `aliases` / `original_app_user_id`. Tests `web/src/app/api/revenuecat/webhook/route.test.ts`
  (13 cases, success and failure).
- Web Studio's size check and label use the same 50 MB limit.

Worker (`npx tsc --noEmit && OPENAI_API_KEY=x npx vitest run`: green)

- Sources under 25 s fail at once with a message that says what to do, instead of "No viral
  moments" or an hour-long hang. `worker/src/source-limits.ts` + test.

iOS (**not compiled here**; needs an Xcode build and the release checklist)

- Upload sheet: 50 MB and 30 s minimum shown up front, with a sentence explaining why the button is
  disabled; footer no longer promises 500 MB / 4 GB.
- Upload errors show the server's own message (or a plain fallback per status) instead of "Server
  returned 500".
- `upload_started` replaces the premature `job_created`; `job_created` is now only the server-side
  confirmation (from `UploadService`), plus `upload_failed` with the reason.
- Before a purchase or restore, RevenueCat is bound to the signed-in user if it is still anonymous.
- Onboarding price cards match current pricing; the win-back card is gone; the advisor's
  per-credit figure is corrected.

## 4. Owner-only steps (in order)

1. **Raise the upload limit at the storage layer.** Either upgrade the Supabase org to Pro and set
   Storage → Settings → global file size limit (e.g. 1 GB), or move ClipForge uploads to Liman
   storage, where the limit is ours. Until then, only files up to 50 MB can work, and the app now
   says so honestly. After raising it, change `UPLOAD_MAX_MB` in web/src/lib/upload-guard.ts and
   deploy the web app: the iOS app reads the limit from `GET /api/jobs/direct-upload` (§7), so no
   app release is needed.
2. Remove `REVENUECAT_SECRET_KEY` (Clearial key) from the ClipForge web app's Coolify environment,
   or replace it with a ClipForge key if a reconcile job is ever built.
3. In RevenueCat (ClipForge project): confirm the webhook URL and that the event `aliases` field is
   sent (default), and look at the 5 cancelled purchase attempts' customers for StoreKit errors.
4. Build the iOS changes in Xcode, run the unit/UI suites, and test a real upload and a sandbox
   purchase on a device before any TestFlight build (docs/IOS_RELEASE_CHECKLIST.md).
5. Review, merge and deploy the web and worker changes through the normal release flow.

## 5. Proposals (A to D approved and implemented, see §7; E and F still open)

A. **Compress on the phone before upload.** Export to 720p HEVC with `AVAssetExportSession` when the
   file is over the limit. Lets ~2 to 3 minutes fit even under 50 MB, and cuts upload time on
   mobile data for any limit.
B. **Direct-to-storage resumable upload** (signed TUS upload URL from the API, then
   `POST /api/jobs` with the storage path). Removes the web server from the byte path, so no
   memory spike and no proxy limits. Required for hour-long Plus sources.
C. **Move the paywall to after the first result.** Hide the credit badge's Plans sheet and the
   "Buy more credits" row until the free credit is spent or the first clips are ready; show the
   Plans sheet on the first-clips screen instead.
D. **First-video guide.** An empty-state card in Studio: "Record or pick a 1 to 5 minute talking
   video", with a sample result, since 91 people opened Studio and never tried.
E. **Prices in the user's currency.** Onboarding, the nudge and the advisor hard-code USD; Turkish
   users see "$6.99" while the App Store charges in TRY. Read `localizedPriceString` from the
   offering where it is loaded.
F. **Check that a job marked "ready" with zero clips returns its credit** (two such rows exist);
   revisit the size of the free gift only after cause 1 is fixed and measured.

## 6. How to re-measure

Run the funnel queries again two weeks after the storage limit is raised; success looks like most
`upload_started` people getting a `job_created`, and most of those getting clips. Watch
`upload_failed` reasons in `clipforge.app_events`.

## 7. First result before the paywall (branch `claude/clipforge-first-result`)

Implements proposals A to D (approved by the owner 2026-12-01).

**Upload path (A + B).** iOS no longer posts the video to `/api/jobs/upload`:

1. `POST /api/jobs/direct-upload` `{ext, bytes}` checks auth, the declared size against
   `UPLOAD_MAX_BYTES`, quota and credits, a per-user limit of 20 signed URLs an hour, and returns a
   one-time signed upload URL in the caller's own folder (`<user id>/<uuid>.<ext>`).
2. The app PUTs the file to that URL on its background `URLSession` (no Next.js body, no memory
   spike, continues when the app is in the background).
3. `POST /api/jobs/direct-upload/complete` `{path, niche, …}` accepts only a path of exactly that
   shape in the caller's own folder (another account's file cannot be named), reads the stored
   object's size from storage (missing → 409, over the limit or empty → deleted and refused),
   checks quota and credits again, then creates and queues the job. Idempotent per path.

The duration is checked by the worker's ffprobe as its first step, before transcription is paid
for. `GET /api/jobs/direct-upload` publishes `{maxMB, maxBytes, minSourceSeconds,
freeSourceSeconds}`; `UPLOAD_MAX_MB` in `web/src/lib/upload-guard.ts` is the only place the number
lives. Resumable (TUS) upload is not used: after on-device compression a file is at most 50 MB, one
PUT, and the background session already retries on connectivity loss. Revisit when the limit is
raised past a few hundred MB. The old multipart route stays for the web Studio and older app builds.

Before upload, `VideoCompressor` (AVAssetReader → AVAssetWriter, HEVC or H.264, AAC 96 kbit/s
stereo) re-encodes any file over the limit at a bitrate computed from the duration: 5 minutes
lands near 1.1 Mbit/s at 1280 px, 10 minutes near 0.5 Mbit/s at 960 px, and anything that would need
less than 0.3 Mbit/s (about 15 minutes at 50 MB) is refused with "trim it to under N minutes".
AVAssetExportSession cannot do this: its presets have no bitrate and `fileLengthLimit` cuts the end.

**First result (worker).** A source from 4 to 25 seconds becomes one captioned clip of the whole
video (no scoring call, no burned-in hook); a source up to 70 s where scoring finds nothing gets
the same. A free account's source over 5 minutes is clipped from its first 5 minutes (audio is
extracted only for that window) instead of failing. A link that cannot be downloaded for any
reason now says "upload the file instead", and the app offers that button.

**Paywall after value (C).** `FirstValueGate` (iOS): the credit badge, "Buy more credits" and the
credit-advisor banner do not open a price list until the person has seen finished clips or has no
credits. The badge explains the free credit instead. When the person leaves their first finished
clips, Plans opens once with a header that says what a credit buys. Settings → Billing is always
open. Prices only from StoreKit: the top-up "$4.99", the fixed "86%" yearly saving and the
onboarding dollar amounts are gone (the saving is computed from the two StoreKit prices).

**First-video guide (D).** A new onboarding page (EN/TR/ES) and the empty Studio say what works:
someone talking to the camera, 1 to 5 minutes, clear sound, the file rather than a link.

Not proven here: none of the Swift compiles in this environment. Before any TestFlight build:
Xcode build, then on a real iPhone a 2, 8 and 12 minute video (compress, upload, job, clips), a
5 second video, a free account with an 8 minute video, airplane mode during upload, and the badge
and first-clips Plans sheet on a fresh account. Also confirm on the live Supabase project that a
signed upload URL accepts the PUT with only the anon `apikey` header.
