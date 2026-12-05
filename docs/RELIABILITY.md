# DentVideo: post-purchase reliability

Goal: a clinic that pays gets what it paid for, every time — five videos in its library by
Monday 07:00 in its own time zone, an email that says so, and an honest state in the app
whenever that is not true yet. Anything that leaves a paying clinic without its week alerts
the owner (ops-alert, `OWNER_ALERT_EMAIL`, one email per incident key per day).

This file maps the chain end to end, lists every failure mode reviewed (round 1,
2026-11-16), what happens now and the test that proves it, and what is left for the owner.

Code: web `web/src/lib/dentvid/{billing,billing-webhook,week-job,ops-server,ops-alert}.ts`,
`web/src/app/api/dodo/webhook/route.ts`; worker `worker/src/dentvid/{jobs,schedule,watchdog,
delivery,reconcile,park,notify,retry,job-options,job-failures,ops,ops-alert}.ts`,
`worker/src/index.ts`. Tests named below live next to the code.

## 1. The pieces

| Piece | Where | Durable? |
|---|---|---|
| Plan state | Liman `dentvid_clinics.plan` (`trial` = unpaid, `active`, `paused`, `cancelled`), `plan_tier`, `plan_renews_at`, `dodo_subscription_id`, `admin_paused_at` | Postgres |
| Subscription ledger | `dentvid_subscriptions` (status, period_end, last_event_at), payment index | Postgres (0007) |
| Funnel events | `dentvid_events` (`payment_succeeded` with `first`, `activated`) | Postgres |
| Videos | `dentvid_items` (`week_of`, `status` ready/flagged/rejected), bucket `dentvid` | Postgres + storage |
| Queues | BullMQ `dentvid` (week, recording, restyle, dispatch), `dentvid-mail` (notify, watchdogs, reconcile, digest, lifecycle), `crons` (synthetic monitor) | Redis, AOF (`--appendonly yes`) |
| Ops state | `dv:ops:*` (dispatch marker, paid markers, alert log, delivery report), `dv:weekstate:*` (library delay note), `dv:parked` (spend-guard parked jobs) | Redis |
| Webhook replay | `claimWebhook` by `webhook-id` | Redis (limiter) |

Job ids are the idempotency keys: a week is `week:<clinic>:<monday>` everywhere (payment,
button, dispatch, watchdogs), so it is queued once however many paths fire. Since this round
the week job itself is idempotent too (it makes only what the week is missing).

## 2. Flows (sequence diagrams)

### 2.1 Payment → activation → first week → "ready" email

```
Clinic        Dodo            Web /api/dodo/webhook            Liman              Redis/BullMQ          Worker                     Web notify     Resend
  | checkout -> |                    |                            |                    |                      |                          |              |
  |             |-- subscription.active (signed) -->|             |                    |                      |                          |              |
  |             |                    | verify sig, claim webhook-id ----------------->| (replay store)       |                          |              |
  |             |                    | clinicFor(metadata→sub→ledger→payment) -->|      |                      |                          |              |
  |             |                    | ledger row (stale / ended / duplicate checks) ->|                       |                          |              |
  |             |                    | (DODO_API_KEY) confirm status with Dodo  |       |                      |                          |              |
  |             |                    | UPDATE plan=active, tier, renews_at ------>|     |                      |                          |              |
  |             |                    | markPaid (dv:ops:paid) ---------------------------->|                     |                          |              |
  |             |                    | event payment_succeeded{first,activated} ->|      |                      |                          |              |
  |             |                    | enqueueFirstWeek (≤5 s) ----------------------------> week:<c>:<monday> p1 |                         |              |
  |             |                    | welcome email (once per clinic) -------------------------------------------------------------------------------->|
  |             |<------ 200 --------|                            |                    |                      |                          |              |
  |             |                    |                            |                    |-- week job --------->| paying? week already made?|             |
  |             |                    |                            |                    |                      | spend guard reserve       |              |
  |             |                    |                            |                    |                      | OpenAI scripts/reviews, TTS, Remotion, upload ×2
  |             |                    |                            |<--- insert items (retried) --------------|                          |              |
  |             |                    |                            |                    |<- notify (or held) --| ------------------------>| send ------->|
  |  library shows 5 videos; email "your week is ready"           |                    |                      |                          |              |
Watchdog every 15 min: activation without videos at 45 min → re-queue once; at 2 h → owner alert.
```

### 2.2 Weekly run (every paying clinic, every Monday)

```
Sat 18:00 UTC  dispatch (dentvid queue)  → week:<c>:<next monday> for each active, not admin-paused clinic,
                                            priority by Monday-07:00-local deadline; marker dv:ops:dispatch:<week>
Sat 19:30 UTC  watchdog-monday           → every paying clinic has a job? missing → queued + owner alert
Sat → Mon      worker renders in waves (Auckland/Tokyo first … Americas last); ready email held to Mon 07:00 local
Hourly :41     watchdog-delivery (NEW)   → deadline + 1 h passed and the week is not in the library?
                                            re-queue at the front (once), library "taking longer", owner alert;
                                            writes dv:ops:delivery (the sweep's report)
Mon 07:00 loc  "ready" mail job fires    → notify → Resend; retried ~2.5 h, then owner alert (NEW)
```

### 2.3 Approvals

```
Dentist ── opens library (app) or "approve all" link in the ready email (signed, expiring token)
        ── POST /api/dentvideo/approve or items/[id] → item approved → posts from its own accounts
```
Purely request/response against Liman; a failure is shown to the dentist and changes nothing.
Out of the worker's path; nothing to retry.

### 2.4 Renewal, payment failure, on hold, recovery

```
Dodo ── subscription.renewed ──> webhook: plan stays active, renews_at moves (no new week: the Monday run makes it)
Dodo ── payment.failed / past_due ─> plan unchanged (grace), clinic emailed (portal / email fix), owner "at risk"
Dodo ── subscription.on_hold ──> plan=paused, clinic emailed, owner "at risk"; Monday run skips it
Dodo ── subscription.renewed/active after on_hold ──> plan=active, week queued now (F1 makes this work), watched (F3)
Nightly 03:17 UTC reconcile: Dodo status (with DODO_API_KEY) or renews_at + 3 days grace → paused/cancelled + owner alert
```

### 2.5 Cancellation and re-subscribe

```
Dodo ── subscription.cancelled / expired (current subscription only; a late cancel of an old one is ignored)
        paid-through date = event next_billing_date, else GET /subscriptions/{id} (DODO_API_KEY)
        ├─ in the future (and ledger 0007 present) → plan stays active, plan_renews_at = end,
        │    ledger status cancelled/expired + period_end = end; owner "at risk" once;
        │    app settings: "Your plan ends on {date}. You keep getting your weekly videos until then."
        │    Monday weeks keep coming. Hourly (with watchdog-delivery) plan-end.ts: end passed → plan=cancelled
        │    (conditional on still active on that subscription → idempotent). Reconcile never cuts the tail early.
        └─ missing / past / no ledger → plan=cancelled at once
Clinic ── new checkout ──> refused while a subscription is live/pending (checkoutBlock) ──> new subscription.active
        ──> plan=active, week queued (F1), watched (F3), "a clinic came back" to the owner, no second welcome
```

### 2.6 Plan change (Starter ↔ Practice)

```
Clinic ── POST /api/dentvideo/billing/change-plan ──> Dodo change-plan (prorated) ──> subscription.plan_changed{status active}
        ──> webhook: plan_tier = the new product's tier (never metadata). No new week (the clinic is active already).
Worker: tier is read at run time — a recording queued before a downgrade to Starter is skipped (recordings are Practice).
```

### 2.7 Recording upload → clips

```
Browser ── signed upload to <owner>/recordings/… ──> POST /api/dentvideo/recording (Practice, rate-limited)
        ──> rec:<path> on dentvid (priority 5) ──> worker: paying? tier? spend guard → download, ≤30 min check,
            Whisper + review + render ≤6 clips → insert → notifyReady (immediate)
Final failure → owner alert "recording could not be processed" (job-failures.ts).
```

### 2.8 Refund / dispute

```
dispute.opened/accepted/lost → active clinic paused, ledger "disputed", owner alert; dispute.won → back to active,
week queued (bounded, alerted if it cannot be queued — NEW), watched (F3).
```

### 2.9 App Store purchase (iPhone app, RevenueCat) — `docs/DENTVIDEO_IAP_PLAN.md`

```
App ── Purchases.purchase ──> Apple ──> RevenueCat ── POST /api/dentvideo/revenuecat/webhook (shared-secret header)
        claim event id (Redis) → app_user_id = Liman user → DentVideo login → clinic (none yet → 503, RC retries)
        INITIAL_PURCHASE/RENEWAL/UNCANCELLATION → plan=active, tier, plan_renews_at=expiration, billing_source=apple
        first activation → billing-activation.ts afterPaid (same as Dodo: week queued, watchdog, welcome once, owner alert)
        CANCELLATION → active until expiration (F9 rule) · EXPIRATION → cancelled · refund → cancelled now
        BILLING_ISSUE → active through Apple's grace, else paused · RENEWAL recovers
        Dodo live + Apple arrives → clinic on Apple, owner refunds Dodo · Apple live + Dodo arrives → Dodo ignored, owner refunds it
Nightly reconcile: App Store clinics never asked at Dodo; RevenueCat REST when DENTVID_REVENUECAT_RECONCILE=on, else the clock
```

## 3. Failure modes

"Before" is the behaviour on `main` at 1e948ea; "After" is this branch. Tests: web
`web/src/lib/dentvid/*.test.ts`, worker `worker/src/dentvid/*.test.ts`.

| # | Scenario | Before | After | Test |
|---|---|---|---|---|
| 1 | Duplicate webhook delivery | `webhook-id` claimed once; same event again is idempotent (`applyTransition` no-op) | unchanged — OK | `app/api/dodo/webhook/replay.test.ts`, `lib/webhook-replay.test.ts` |
| 2 | Out-of-order webhooks (old cancel after new active, payment before activation) | ledger `last_event_at` ignores older events; a cancel of a non-current subscription is ignored | unchanged — OK | `billing-webhook-ledger.test.ts` |
| 3 | Late activation of an ended subscription | ignored unless newer than the end or Dodo confirms; owner alerted | unchanged — OK | `billing-webhook-ledger.test.ts` |
| 4 | Webhook while Liman is down | 500 → Dodo retries for days; nothing half-applied; owner alert per event type | unchanged — OK; proved | `reliability.test.ts` "webhook while the database is down" |
| 5 | **Webhook while Redis is down** | `queue.add` hangs (offline queue, no retry limit): no answer to Dodo, no welcome, no "could not queue" alert | enqueue bounded to 5 s → `firstWeek: "failed"`, owner alerted, welcome sent, watchdog marker written first | `reliability.test.ts` F2 |
| 6 | **Re-subscribe / renewal-after-on-hold while the Saturday job already ran** (skipped: not paying) | `queue.add` with the same id swallowed by the kept *completed* job → no week until next Saturday, no alert | finished job with nothing delivered is removed and re-queued; a waiting batch job jumps to the front | `reliability.test.ts` F1 |
| 7 | **Returning clinic whose week could not be queued** | first-week watchdog only knew first-ever payments | every activation is marked (`activated`, Redis `returning`) and watched; alert says "came back" | web `reliability.test.ts` F3, `billing-webhook-ledger.test.ts` H8; worker `reliability.test.ts` F3 |
| 8 | Worker crash mid-job (OOM, deploy) | BullMQ stalled → re-run; **a crash after the insert made and paid for a second full week** | week job makes only what the week is missing (`videosToMake`); stalled final attempt alerts (existing) | `jobs-week.test.ts` "a week is made once" |
| 9 | OpenAI / TTS timeout, 5xx, 429 | per-video re-attempt, job retried 4× (2/4/8 min); out-of-credit = permanent, budget released; owner alerted on last | unchanged — OK | `retry.test.ts`, `jobs-week.test.ts` |
| 10 | Remotion / ffmpeg failure | per video: re-attempt, else rejected; zero usable → transient retry; short week (<5) urgent alert | unchanged — OK | `jobs-week.test.ts` |
| 11 | Storage upload failure | one retry per file, else the video is dropped (not a broken card) | unchanged — OK | `jobs-week.test.ts` |
| 12 | **DB blip at the final insert** | whole job failed; retry re-made the week (paid twice), first run's files orphaned | insert retried 4× with exponential backoff + jitter; only then the job fails (transient) | `jobs-week.test.ts` F7 |
| 13 | **Clinic deleted mid-job** | FK error retried as transient; uploaded videos left in storage after account deletion | FK not retried; files of the run removed; no alert | `jobs-week.test.ts` F10 |
| 14 | Redis restart | AOF keeps jobs. **A week lost after Sat 19:30 (data loss, removed job, worker down Sunday) reached Monday silently** | hourly delivery watchdog: deadline + 1 h → re-queue, honest note, owner alert | worker `reliability.test.ts` F4 |
| 15 | Monday run after a mid-week language change | profile read at run time: the next run uses the new language; a week already made stays in the old one | unchanged — acceptable (the dentist approves every video) | — |
| 16 | Monday run after a mid-week plan change | tier read at run time; Starter skips queued recordings | unchanged — acceptable | `jobs-guard.test.ts` |
| 17 | DST / time zones, every market | deadlines from `mondayMorning` (IANA zones) | proved across every 2026 DST weekend (US, EU, UK, AU, NZ, CL) and no-DST markets (TR, MX, JP, SA, AE) | worker `reliability.test.ts` "DST and time-zone edges" |
| 18 | Email provider failure (ready email) | **notify returned false: held job "completed", no retry, no alert; immediate sends only logged** | 5xx/429/network/provider-failure → retried ~2.5 h on the mail queue, then owner alert; final reasons (test account, no address) not retried | worker `reliability.test.ts` F5 |
| 19 | Email provider failure (welcome, payment problem) | welcome failure alerts the owner; payment mail logged | unchanged — OK | `billing-webhook.test.ts` |
| 20 | Spend cap hit | week parked, owner alerted, library "taking longer", resumed every 15 min | unchanged; **after 7 days it was dropped with only a log line** → now owner alert + library "delayed" | worker `reliability.test.ts` F6 |
| 21 | Partial week (3 of 5) | top-up round; <3 usable → thin-week alert; the button tops up the missing ones | unchanged — OK; a re-run never overshoots 5 (#8) | `jobs-week.test.ts` |
| 22 | Renewal fails then succeeds | on_hold → paused (+clinic email); renewal → active + week (now actually made, #6) | fixed via #6/#7 | `reliability.test.ts` F1, F3 |
| 23 | Cancellation at period end vs immediate | `subscription.cancelled` → `cancelled` at once, whatever `next_billing_date` says (the app said "paid until {date}" but no weeks came) | **F9:** future paid-through date → active until then, "ends on {date}" in settings, cancelled hourly after the date; past/missing date → at once; re-subscribing clears it; duplicates idempotent | web `reliability.test.ts` F9, `plan-ends.test.tsx`; worker `reliability.test.ts` F9, `reconcile.test.ts` |
| 24 | Plan change Starter ↔ Practice | tier from the signed product on `plan_changed`; no extra week | unchanged — OK | `billing-webhook-plan-change.test.ts` |
| 25 | Recording upload failure | owner alerted on final failure; the clinic sees nothing new | 2026-12-05: the app (home and Record) shows "we couldn't process your recording" with the reason and a re-upload hint, read from the failed BullMQ job of the newest recording (`lib/dentvid/recording-status.ts`) | `job-failures.test.ts`, `recording-status.test.ts`, `app-notices.test.tsx` |
| 26 | Dispute won while Redis is down | week enqueue could hang; failure only logged | bounded, owner alerted, watched (#7) | covered by F2/F3 code path |
| 27 | **The review turns down every topic of a week (top-up too)** (B1) | the rejected rows were stored; `weekMade` counted any row, so the watchdog saw a delivered week and the clinic had nothing | nothing stored, `TransientWeekError` (BullMQ retries; last attempt → "delayed" + owner alert); `weekMade` and `deliveredSince` count only `ready`/`flagged`, so the delivery watchdog re-queues it once, emails the clinic and alerts the owner | `jobs-week.test.ts` B1; `delivery-reliability-dec05.test.ts` B1 |
| 28 | **Provider refusal remembered for 6 h** (R2) | a refusal from a real call held every week until its TTL, even after a top-up; the weeks burnt their 4 attempts in ~14 min | a remembered refusal older than 15 min is checked again with the free probe; ok → the key is cleared; a week refused before it spent anything (pre-flight, or its first real call; paid calls are counted per run) is parked as `provider_down` in `dv:parked` and resumed by the 15-minute loop once the pre-flight passes, at most 3 times per job after a refused real call (`dv:ops:provider-down-parks:<jobId>`), then it fails as "delayed" with the owner alert; a pre-flight park spends nothing and does not count, and a week still parked after 24 h is marked delayed with one urgent `parkedOverdue` alert and stays parked until the providers answer (re-review); a refusal after paid calls follows the normal retry/fail path (review #1) | `delivery-reliability-dec05.test.ts` R2; `jobs-week.test.ts` R2, review #1 |
| 29 | **Practice extras refused by the spend guard** (R3) | week made at Starter size; the thin-week check compared against 5, so nobody heard; the extras were never made | thin-week alert against the promised 7 naming the 2 missing videos and the second-language versions; Redis `dv:weekdowngrade:<clinic>:<week>` + `downgraded` on the ready notice; the extras are parked under `week:<clinic>:<week>:extras` and made when the guard has room; rows are marked owed their version so the resume path makes it; the extras run reserves only `practice`, makes at most the extras (promised − max(usable, 5), so 2 and their versions; a short Starter part stays with the week's own path), gives its Practice reservation back when its first real call is refused and is parked again as extras; a run with nothing missing gives back the week's reservation (review #3, re-review) | `jobs-practice.test.ts` R3, review #3 |
| 30 | **Spend-guard alert send fails** (R3) | the day's claim was used up: no email for that reason until tomorrow | the claim is released when the send fails | `delivery-reliability-dec05.test.ts` R3 |
| 31 | **"Running late" email fails** (R4) | sent once; a failure was dropped (the claim stayed, never retried) | a retryable failure goes to the `dentvid-mail` queue as `delay-notice` (`late-notice:<clinic>:<week>`, 6 attempts, backoff); final failure → `delayNoticeFailed` owner alert; could not even be queued → the same alert at once; each retry first checks the week is still missing (`runDelayNotice`), a delivered week ends quietly (review #10) | `watchdog.test.ts` R4; `delivery-reliability-dec05.test.ts` R4, review #10 |
| 32 | **Dodo lookup fails during reconcile** (R6) | a failed lookup returned null = "nothing to ask" → the clock paused paying clinics during a Dodo outage | `{ failed }` is distinct: the clinic is held back (not paused), one `dodoLookupFailed` alert per run (urgent when all failed); the same for a failed RevenueCat lookup (App Store); held 3 nights in a row → urgent `billingLookupHeld` naming the clinic, never an automatic pause (review #5, #13) | `reconcile.test.ts` R6, review #5, #13 |
| 33 | **`DODO_ENVIRONMENT` not `live` with a live key** (H6) | every lookup asked the test API and failed silently | start-up error log + one `dodoNotLive` alert | `reconcile.test.ts` H6 |
| 34 | **Nobody sees Monday's coverage** (R8) | per-clinic late alerts only | one note after Monday 16:00 UTC (and every clinic's deadline + grace): "N/N clinics delivered; short: …; behind: …"; urgent `coverageBehind` when anyone is behind; a `lastDelivered` error sends no note, and the week's key is claimed only after the note is built and given back when it was not sent (review #6, #7) | `delivery-reliability-dec05.test.ts` R8, review #6, #7 |
| 35 | **A job scheduler lost after start-up** (R9) | schedulers were created only at start-up: a lost one stayed lost until the next deploy, silently | upserted at start-up only; every hour the heartbeat re-creates only those `getJobScheduler` reports missing, or whose next job (`repeat:<id>:<next>`) is gone (an upsert of a live one would drop its due job, review #2); `/api/health?worker=1` is 503 when `dv:ops:delivery` is older than 3 h on a worker up more than 3 h | `delivery-reliability-dec05.test.ts` R9, review #2; web `api/health/route.test.ts` R9 |
| 36 | **A one-time urgent alert muted or failed** (R7, partial) | the key was released but a thin week / week failed / second language short is raised once, so it never came back | kept in `dv:ops:alerts:missed`, sent as one summary on the next hourly delivery run, before and independent of the delivery check; the list is taken atomically (`take`: LRANGE + DEL in one MULTI) and put back when the summary does not go out; left out if it went out meanwhile (review #8, #9) | `delivery-reliability-dec05.test.ts` R7, review #9 |
| 37 | **Watchdog query errors** (H1) | read as "nothing found": the re-queue marker was consumed and the week never re-queued; `firstPayments` limited before filtering, so renewals could hide a new payer | query errors throw (the cron fails and alerts); the marker is not consumed on an error; every payment in the window is read in pages (`.range`, ordered by `created_at` then `id`, until an empty page, at most 200 pages, past that the run fails) and first/activated filtered in JS, no PostgREST `.or()` on JSON (review #11); the cron's failure alert is one per key and day | `watchdog.test.ts` H1; `delivery-reliability-dec05.test.ts` review #11 |
| 38 | **A Practice source without id, plan or caption** (H2) | skipped silently: one version fewer, nobody told | named in the second-language alert ("the stored video has no caption …") | `jobs-practice.test.ts` H2 |
| 39 | **A later run's ready email** (H3) | every run used `ready:<clinic>:<week>`: a late or extras run's email was swallowed by the earlier job of the same id | the run is in the id (`:late`, `:extras`); the week's own job keeps the plain id, so a retry still does not email twice; a parked week's resume settles on the plain id too (review #4) | `jobs-week.test.ts` H3; `jobs-ready-resume.test.ts` review #4 |
| 40 | **Reconcile pauses a clinic without telling it** | the clinic's videos stopped with no word to the clinic; only the owner's `accessLapsed` alert | with `DENTVID_WEB_NOTICES=1` (default off: logged once, nothing sent, no alert), after `setPlan(…, "paused")` succeeds, POST `{clinicId, kind: "paused", reason}` (`on_hold` when Dodo said on_hold / failed / paused, `lapsed` for no renewal past the grace, not for an App Store clock pause: Apple bills, so the Dodo billing email would be wrong (review #13); one try, never fails reconcile or undoes the pause; a lost notice (5xx, network, no token, or a 4xx from a web app older than PR #332) → one `pauseNoticeFailed` alert per run; nothing for the R6 hold | `reconcile.test.ts` "reconcile tells a paused clinic" |
| 41 | **The dentist never hears how a change request ended** | the result showed only in the panel | with `DENTVID_WEB_NOTICES=1` (default off, as row 40), after `runDentvidChange` marks it done / refused / failed, POST `{clinicId, kind: "change", requestId}` (web PR #334); a final web reason (no clinic, no request, not finished, no email, test account) is quiet; `send failed`, 5xx, network → `change-notice` on `dentvid-mail` (`change-notice:<requestId>`, the ready email's 6 attempts), last failure → `changeNoticeFailed`; a 4xx (older web) or no queue → that alert at once; never fails or undoes the change | `change-notice.test.ts`; `change.test.ts` "the dentist is told" |

## 4. Fixes in this round

- **F1** `web/src/lib/dentvid/week-job.ts` `enqueueFirstWeek`: a kept `completed`/`failed` job under
  the week's id (nothing usable delivered) is removed before re-adding; a waiting one is moved to
  priority 1.
- **F2** `billing-webhook.ts`: `withTimeout(enqueue, 5 s)` on the payment and dispute-won paths;
  the watchdog marker is written before the enqueue is tried.
- **F3** every activation is marked (`markPaid(…, returning)`, event prop `activated`, allow-listed
  in `events.ts`); the worker's first-week watchdog includes them; alert wording for "came back".
- **F4** `worker/src/dentvid/delivery.ts` (hourly `watchdog-delivery`): Monday-deadline check per
  clinic, re-queue once, library note, `weekLate` alert, report `dv:ops:delivery`; shown on
  `/dentvideo/admin/system` as "Delivery check"; failing cron alerts (`MAIL_CRONS`).
- **F5** `notify.ts` `notifyReadyChecked` classifies the outcome; held `notify` jobs throw on a
  retryable failure (6 attempts, 5 min exponential); failed immediate sends are handed to the mail
  queue; final failure → `readyEmailFailed` alert (`job-failures.ts`).
- **F6** `park.ts` `onDrop` → `parkedDropped` alert and library "delayed".
- **F7** `jobs.ts` insert retried with backoff + jitter.
- **F8** `jobs.ts` `videosToMake`: a run makes `min(requested, 5 − usable already)`; 0 → no spend.
- **F10** `jobs.ts`: clinic deleted mid-run → uploaded files removed, nothing stored.
- **F9** cancelled but paid until a date: `billing-webhook.ts` step 6 (date from the event or
  Dodo's subscription), `billing.ts` `planEndsAt` / `checkoutBlock` (a second checkout still gets
  the "paid until, write to us" answer), `billing-state.ts` `loadPlanEnd`, settings `PlanStatus`
  "ends on" copy in all 8 languages (`content/dentvideo-app.ts` `billing.ends`), worker
  `plan-end.ts` (hourly end), `reconcile.ts` (keeps the tail). No migration: the end lives in
  `plan_renews_at` and the 0007 ledger row (`status`, `period_end`); without 0007 a cancel is
  immediate as before.
- `scripts/dentvideo-delivery-report.sql`: read-only Liman view of the same facts.

`ops-alert.ts` stays byte-identical in web and worker (new: `weekLate`, `parkedDropped`,
`readyEmailFailed`, `firstWeekLate.returning`, cron text for `watchdog-delivery`).

### Round 2026-12-05 (delivery gaps: no paying clinic silently gets nothing, a short week or a late week)

- **B1** `jobs.ts` `makeWeek`: zero usable after the top-up and nothing already in the week →
  `TransientWeekError`, nothing stored. `watchdog.ts` `supabaseWatchDb.weekMade`/`deliveredSince`
  count only `ready`/`flagged`.
- **R2** `provider-health.ts`: refusals stored as `{at, reason}`; older than `PROVIDER_RECHECK_MS`
  (15 min) → probed again, cleared on ok, kept on a refusal or no answer. `jobs.ts`: pre-flight
  refusal or a refused first call → `parkWeek(…, "provider_down")`; `park.ts` `resumeParked` waits
  for the pre-flight before re-queuing those.
- **R3** `jobs.ts`: Practice refusal → extras parked under `extrasJobId` (`also: "practice"`),
  thin-week alert against the promised size with the downgrade, `DOWNGRADED_WEEK_KEY`
  (`downgrade.ts`, JSON `{promised, made, secondLanguage, reason}`, 14 days; cleared by a full week),
  ready notice field `downgraded`. `spend-guard.ts` `alertRefusal` forgets its claim on a failed send.
- **R4** `watchdog.ts` `noticeClinicOnce`: retryable failure → `notify.ts` `queueDelayNoticeRetry`
  (`delay-notice` on `dentvid-mail`); `job-failures.ts` → `delayNoticeFailed` on the final failure.
  `watchdog.test.ts` "first-late email … not retried every 15 minutes" now asserts the hand-off
  instead of "no retry": the watchdog still sends once, the queue owns the retry.
- **R6/H6** `reconcile.ts`: `dodoLookup` returns `{failed}`; held back, not paused; one alert per run.
  `checkDodoEnvironment` at start-up.
- **R7** `ops.ts` `ownerAlert` keeps muted/failed one-time alerts; `flushMissedAlerts` sends them
  hourly with the delivery watchdog.
- **R8** `delivery.ts` `weeklyCoverage` (`dv:ops:coverage:<week>`), alerts `weeklyCoverage`,
  `coverageBehind`.
- **R9** `schedulers.ts` + `heartbeat.ts` `everyHour`; web `worker-health.ts` `deliveryCheck`.
- **Pause notice** `reconcile.ts` `notifyPausedOnce` → `notify.ts` `notifyPausedChecked` (web kind `paused`, PR #332), `noticeLost`; alert `pauseNoticeFailed`.
- **H1** `watchdog.ts` `checkFirstWeeks` / `supabaseWatchDb`; **H2** `jobs.ts` `makeTranslations`;
  **H3** `jobs.ts` `runTag`, `notify.ts` `readyMailJobId(…, run)`.

Review of PR #331 (same day), each with a test that fails on the code before it:

- **#1 (blocker)** `jobs.ts`: `RunSpend` counts paid calls (`countPaid`, narration); park/release on a
  provider refusal only when `paid === 0`; `PROVIDER_DOWN_PARKS` = 3 per job, then the normal
  "delayed" path. `park.ts` dry-runs only the extras' own reservation.
- **#2 (blocker)** `schedulers.ts` `ensureSchedulers(…, {onlyMissing})`; `index.ts` upserts all at
  start-up, hourly only the missing ones. Also fixed: the monitor env var is `DENTVIDEO_MONITOR`.
- **#3** extras run: no week reservation; non-extras run with `want === 0` releases the week.
- **#4** `resumeReadyEmail` settles on the base ready id (no `:resume`).
- **#5** `reconcile.ts` `noteHeld` / `clearHeld` (`dv:ops:reconcile-held:<id>`), alert `billingLookupHeld`.
- **#6/#7** `delivery.ts` `weeklyCoverage`: no note when `lastDelivered` fails; key claimed after the
  note is built, released in `finally` when not sent.
- **#8/#9** `index.ts` flushes missed alerts before the delivery check (no unit test: it is the order
  of two calls in the job handler); `ops.ts` `RedisOpsStore.take` + put-back.
- **#10** `watchdog.ts` `runDelayNotice`.
- **#11** `watchdog.ts` `supabaseWatchDb.firstPayments` (`FIRST_PAYMENTS_PAGE`, `FIRST_PAYMENTS_MAX_PAGES`).
  The old `.or()` was never run against Liman; the new query uses only `eq`/`gte`/`order`/`range`.
- **#12** deploy order: web #332 (kind `paused`) and #334 (kind `change`) before this worker; an older
  web answers 4xx, which is final and alerts once. Gated in code too: `notify.ts` `webNoticesOn`, env
  `DENTVID_WEB_NOTICES=1` (default off; off = logged once per kind, nothing sent, no alert). The owner
  turns it on once web #334 is live.

Re-review (same day): the extras run is capped at the extras (`extrasOwed`) and releases its Practice
reservation on a refused first call (`RunSpend.extrasRun` / `practiceReserved`); `parkWeek(…, {realCall})`
counts only real-call refusals; `park.ts` `PROVIDER_DOWN_OVERDUE_MS` + `onOverdue` (alert `parkedOverdue`);
`webNoticesOn`; `firstPayments` loops until an empty page with an `id` tiebreak; `schedulers.ts` repairs a
scheduler whose next job is gone (`schedulerNextJobId`). Tests: `jobs-week.test.ts`, `jobs-practice.test.ts`,
`change-notice.test.ts`, `delivery-reliability-dec05.test.ts` ("re-review").
- **#13** `reconcile.ts`: RevenueCat `{failed}` → held (and escalated by #5); App Store clock pause sends
  no clinic notice (skipped rather than a new `appstore_lapsed` kind the web does not have).
- **Change notice** `change-notice.ts` `sendChangeNotice` / `runChangeNotice`, `notify.ts`
  `notifyChangeChecked` / `queueChangeNoticeRetry`, `job-failures.ts` `change-notice`, alert `changeNoticeFailed`.

`ops-alert.ts` (byte-identical in web and worker) adds `delayNoticeFailed`, `dodoLookupFailed`,
`dodoNotLive`, `weeklyCoverage`, `coverageBehind`, `missedAlerts`, `pauseNoticeFailed`, `billingLookupHeld`,
`changeNoticeFailed`, `parkedOverdue` and `thinWeek.downgrade`, and the optional `OpsStore.take`.

Not in this round: backups (R1), the Resend bounce webhook, and the web side reading
`dv:weekdowngrade:*` / the `downgraded` field (the ready email and the library do not show it yet).

## 5. Owner decisions and open items

1. **Cancellation (F9) — done on the owner's direction.** A clinic keeps its weeks to the end of
   the paid period. Two edges: a Saturday batch run for a clinic whose period ends on Sunday still
   makes that Monday's week (the clinic gets one week more, never less); and an owner who refunds
   a cancelled clinic and wants access to stop now should pause it in `/dentvideo/admin`.
2. **Deploy order.** Web and worker both changed. The new `activated` event prop and Redis
   `returning` flag are additive (old worker ignores them; new worker reads old rows as before).
   Deploy the worker to start the hourly delivery watchdog and the plan-end check; no env change,
   no migration. Deploy web and worker together: the web keeps cancelled-but-paid clinics active and
   the worker's hourly check is what ends them.
3. **Recording failures are invisible to the clinic** (#25). Done 2026-12-05: no table holds a
   recording's state, so the app reads what exists — the newest file in `<owner>/recordings/`, its
   clips (`dentvid_items.source_path`) and its BullMQ job `rec:<path>` (kept 14 days after it fails).
   A failed job with no clips shows a notice on the home and Record pages with the reason (too long,
   too large, unreadable, other) and a re-upload hint. An upload after it hides it.
4. **Redis durability.** AOF with `everysec` loses at most ~1 s; losing the volume loses queued jobs,
   parked jobs and alert dedupe. The delivery watchdog now catches the consequence (weeks
   re-queued from Liman's view), but parked recordings would be lost. Keep the Redis volume in the
   VPS backups.
5. **Ready email after a crash between insert and notify** is not resent (the run that finds the
   week made sends nothing, to avoid duplicates). The videos are in the library; rare.

## 6. Daily sweep (ops-guardian)

1. `/dentvideo/admin/system` → **Delivery check**: `late` and `behind` must be 0, report not
   `STALE` (older than 3 h means the hourly watchdog is not running); per-clinic failed / stuck
   job counts.
2. Same page: failed jobs on `dentvid` / `dentvid-mail`, parked jobs, alerts of the last 24 h.
3. Database view when Redis is in doubt (read-only):
   `psql "$LIMAN_DB_URL" -f scripts/dentvideo-delivery-report.sql` — last delivered week per
   paying clinic (`BEHIND` / `NEVER DELIVERED`), active clinics past `plan_renews_at` + 3 days,
   thin weeks in the last 4 weeks.

## 7. Ops audit 2026-12-02 (before paid ads, VPS now Hostinger KVM 4)

Read-only audit of production on 2026-12-01 23:00–23:45 UTC. State then: web `50d5d49` and worker
`0d623be` (both current with `main`), every container healthy, no OOM kill, 0 failed DentVideo jobs
in 14 days, 0 paying clinics (one `active` row is the App Review demo), Redis AOF on with
`noeviction`. Disk 31 %, RAM 10 GB available, swap unused, CPU steal 5–22 % per 10-minute sample
since the upgrade (12.7 % average; 70 % on the old box in the morning).

### Who tells the owner when something breaks (as measured)

| Layer | Runs on | Mails through | Covers |
|---|---|---|---|
| worker alerts (`ops-alert.ts`): first week late, delivery watchdog, stalled week, spend cap | worker | Resend (web key) | anything the worker can still see |
| host watchdog `/opt/dentvideo-ops/watchdog.sh` (cron, 5 min) | the VPS | Resend (same key, read from the web container) | pages, containers, worker heartbeat in Redis, synthetic monitor, Liman, TLS, disk, memory |
| Liman `healthcheck.sh` + `alarm.sh` (cron, 5 min) | the VPS | Resend (NUVE key) | Liman containers, disk, backup freshness, weekly restore test |
| **outside probe** `scripts/dentvideo-uptime.mjs` (GitHub Actions, 10 min), **new** | GitHub | GitHub's own failure email | the VPS itself down, Resend key refused, the worker check (`/api/health?worker=1`), Liman, both certificates |
| Coolify notifications | — | — | **all off** (email, Discord, Telegram, Slack, Pushover) |

Before this round nothing polled `/api/health?worker=1` (its doc comment says it is "for an outside
uptime monitor"; none existed), and everything above ran on the one VPS. `?worker=1` also gained a
check: a dentvid job whose current attempt has run for more than 2 hours (`ACTIVE_RUN_MAX_MS`) is a
503. A hung render inside a live process keeps beating and keeps its BullMQ lock, so neither the
heartbeat check nor BullMQ's stall detection notices it, while every clinic queued behind the only
render slot misses its Monday.

### Findings and what is needed (owner / server, not code)

1. **Off-box backups are off.** The root crontab runs `R2_YOK=1 /opt/liman-backups/backup.sh`;
   `R2_YOK=1` skips the R2 copy (the script's own comment: "manual test, skip R2"). All 14 daily
   dumps, the weekly set and the config/secrets archive sit on the same disk as the database.
   Restore test: green weekly (last PASS 2026-11-29, 165/165 tables, dentvid row counts equal).
   Fix: check the R2 credentials (`rclone lsd r2:` on the host; they failed with 401 for 11 days in
   October), then remove `R2_YOK=1` from the crontab line and confirm `rclone ls r2:liman-backups`
   shows the next night's files. Hostinger's weekly VPS backups could not be checked from the
   server: confirm in hPanel that they are on and recent.
2. **Dodo sends only 8 of the 16 event types the webhook handles.** The endpoint
   (`https://clipforge.bulsulabs.com/api/dodo/webhook`, same container as dentvideo.com, enabled,
   signing secret equal to `DODO_WEBHOOK_SECRET`, unsigned POST → 401) subscribes to
   `subscription.{active,renewed,on_hold,cancelled,expired,failed,plan_changed}` and
   `payment.succeeded`. Missing: `payment.failed`, `subscription.past_due`,
   `subscription.paused`, `subscription.unpaused`, `dispute.opened`, `dispute.accepted`,
   `dispute.lost`, `dispute.won`. Consequence: a failed renewal sends the clinic no "update your
   card" email and the owner no "at risk" alert until `on_hold`; a chargeback never pauses the clinic
   (flows 2.4 and 2.8 above). Fix: Dodo dashboard → Webhooks → the endpoint → add those 8 events.
3. **Coolify notifications are all disabled**: a failed deploy or a container Coolify cannot start
   tells nobody. Fix: Coolify → Notifications → Email (use Resend SMTP) for "deployment failed" and
   "container status changed".
4. **No memory limit on the web or worker container.** A runaway render (Chromium + a 2 GB footage
   cache on >2 cores) can take memory from Postgres on the same box. Fix (Coolify → worker →
   Advanced → memory limit): 6 GB for the worker is ~2.5× one render's peak.
5. **`OPENAI_API_KEY` is still set** in the web and the worker container (owner decision
   2026-12-01: no OpenAI). It is read only when `LLM_PROVIDER=openai` (not set), and
   `worker/src/lib/text-llm.ts` assumes the worker has no such key ("an OpenAI call would be
   refused, not billed"): today it would be billed. Remove it from both apps' env in Coolify at the
   next deploy.
6. DMARC is `p=none` (reports to hello@dentvideo.com). Fine while warming up; move to
   `p=quarantine` once a few weeks of reports show only Resend and Hostinger mail.

After merging, run the workflow once by hand (Actions → "DentVideo uptime (outside the server)" →
Run workflow) to see a green run, and confirm that a failed run would email the owner's account
(GitHub → Settings → Notifications → Actions).

## 8. Customer communication gaps (2026-12-05)

- **R5 — email bounces were invisible.** `POST /api/dentvideo/resend/webhook` (Svix-signed with
  `RESEND_WEBHOOK_SECRET`; 503 without it) takes `email.bounced`, `email.complained`,
  `email.delivery_delayed` and `email.delivered`, and matches the recipient to exactly one clinic by
  its owner's login. Every write goes through one SQL function (`dentvid_flag_email_issue`, migration
  0037) under a row lock, so a delay can never overwrite a bounce, even when both arrive at once
  (tested on a real Postgres). Only the SHA-256 of the address is stored, and every address in
  Resend's bounce reason is replaced by `<address>` before it is stored or alerted (the table refuses
  a `detail` that contains one).
  - Bounce / spam report: owner alert at once; the app shows a banner (home and Settings) until the
    clinic clicks "This address is right" or the address changes.
  - "This address is right" does NOT make email arrive: Resend still suppresses the address. The click
    records `confirmed_at` (the row is kept), alerts the owner in Turkish ("Klinik e-posta adresini
    doğruladı: Resend engelini kaldırın") and tells the clinic only that we will check and write. If
    that alert is not delivered (failed, muted or disabled alerts), nothing is recorded and the banner stays.
  - Delay: never shown to the clinic. Counted over a rolling 7 days; the owner hears once, at the
    third delay with no bounce since. `email.delivered` to that address removes the delay row.
  - Idempotent on `svix-id` (Redis and the row).
  Owner: create the webhook in Resend with all four events, set the secret, apply 0037; when the
  Turkish "confirmed" alert arrives, remove the address from Resend's suppression list.
- **R10 — pauses the clinic never heard about.** A chargeback pause now also emails the clinic
  (`paymentProblemEmail` kind `disputed`: "payment under review, write to us, don't buy a new
  plan"; kind `dispute_closed` when the first event we see is `dispute.lost` / `dispute.accepted`:
  "the payment was returned to your card", never "under review"). For the worker's reconcile pause
  the web exposes the email: `POST /api/internal/dentvideo/notify` `{clinicId, kind: "paused", reason:
  "on_hold" | "lapsed"}` (Bearer `WORKER_INTERNAL_TOKEN`), sent only while the clinic is still
  paused, once per 3 days per reason. An App Store clinic gets no email (final reason `app store`:
  Apple bills it, and the app already shows Apple's own wording); `lapsed` with a Dodo subscription
  that has ended offers "choose a plan" (checkout) instead of "update your card".
  **Still open (worker):** `reconcile.ts` does not call it yet; the caller is added in PR #331. After
  `setPlan(c, "paused")` returns true, post that body the way `notify.ts` `postNotice` does
  (`on_hold` when Dodo reported on_hold/failed/paused, `lapsed` for the no-renewal grace). The app's
  billing panels already explained both pauses.
