# DentVideo ad tracking (Google Ads, Meta)

How a paid click is measured from landing to first payment. Google Ads (§1–§7): without cookies,
third-party scripts or a Google tag on the site. Meta (§9): Meta's pixel and Conversions API, consent
first, and off entirely until `NEXT_PUBLIC_META_PIXEL_ID` is set. Code: `web/src/lib/dentvid/attribution.ts`
(UTM first touch), `ad-click.ts` (click ids + consent rules), `components/dentvid/ad-consent*.tsx`
(capture + prompt), `ad-conversions*.ts` (rows, CSV), `app/dentvideo/admin/ads` (export).
Database: `supabase/liman/0019_dentvid_ad_conversions.sql` (apply by hand before the first click).

## 1. Account settings

- **Auto-tagging: ON** (Admin → Account settings). It adds `gclid` (or `gbraid` / `wbraid` on iOS) to every click.
- **Final URL suffix** (set it on each campaign, so the campaign name is fixed text):

  ```
  utm_source=google&utm_medium=cpc&utm_campaign=tr-search-core&utm_term={targetid}&utm_content={adgroupid}-{creative}
  ```

  Use `de-search-core` / `es-search-core` for the other campaigns. Values must fit the site's slug rule
  `^[a-z0-9][a-z0-9._-]{0,39}$` (lowercase ASCII, no spaces). `{targetid}` gives `kwd-123…`, which
  passes; do **not** use `{keyword}` — Turkish/German keywords with non-ASCII letters are dropped by the
  sanitiser, and keyword text does not belong in our data anyway.
- Final URLs can be any public page now: `/tr`, `/de`, `/tr/ad-checker`, `/de/examples`, `/videos/<slug>`,
  guides. Every DentVideo page keeps the first-touch source for the tab, and `/start` sends it with the sign-up;
  the new account keeps it too, so later steps on another device still count for the campaign (§10).

## 2. Conversion actions (create before launch)

Goals → Conversions → New → Import → "Other data sources or CRMs" → "Track conversions from clicks".
The **name must match exactly** what the CSV says:

| Name | Value | Count | Click-through window | Primary | Recorded when |
|---|---|---|---|---|---|
| `dv_signup` | 5 USD (fixed) | One | 90 days | yes | an account is created (`/api/dentvideo/signup`) |
| `dv_paid` | 100 USD (clinic in TR) / 150 USD (elsewhere) | One | 90 days | yes | the clinic's first activation (Dodo webhook, `first = true`) |

At most one of each per account (unique in the table): webhook replays and retried sign-ups never double count.
A conversion is recorded only when the visitor came with a click id we may keep, and only within 90 days of the click.

## 3. Consent (what the visitor sees)

- Organic visitors (no `gclid` / `gbraid` / `wbraid` in the URL): nothing. No prompt, no extra request.
- Ad click from the **EU/EEA, UK or Switzerland**, or when the country is unknown: a small prompt in the
  page's language that names the recipient — "May we tell Google Ads which ad brought you? Only to measure our
  ads: we keep the ad click ID for 90 days and send it to Google if you sign up or subscribe. Never sold." (TR
  copy also says the transfer is abroad) — with equal Accept / Decline and a link to privacy §5 ("Who receives it"). Accept → the click id is kept in this site's `localStorage` (`dv-ad-click`,
  max 90 days). Decline → it is dropped; the visit still counts by its UTM tags.
- Ad click from elsewhere (e.g. **TR**): no prompt; the id is kept (legitimate interests, privacy policy §4).
- The country comes from `GET /api/dentvideo/geo`: our own server looks up the connecting address (last
  `X-Forwarded-For` hop, appended by Traefik) in a local DB-IP country database (`web/src/lib/dentvid/geo-ip.ts`);
  client-sent `CF-IPCountry` and the like are ignored. It answers `{ country, consentRequired }`, never the IP. The server checks again at sign-up: from a consent country (or unknown),
  only a click marked `granted` is stored.
- CSV column **Ad User Data** is `GRANTED` for visitors who accepted; empty where no prompt applied.
  **Ad Personalization** is always empty (we never ask for it).

## 4. Weekly export and upload (Monday, ~5 minutes)

1. Open `dentvideo.com/admin/ads` (admins only). Opening it also deletes click data older than 90 days.
2. **Download CSV (Google Click ID)**. The file is Google's click template:
   ```
   Parameters:TimeZone=+0000
   Google Click ID,Conversion Name,Conversion Time,Conversion Value,Conversion Currency,Ad User Data,Ad Personalization
   Cj0KCQ…,dv_signup,2026-11-16 09:05:07,5.00,USD,GRANTED,
   ```
   Pending rows in the file are marked exported. "Include already exported" re-downloads without re-marking.
3. Google Ads → Goals → Conversions → Uploads → Upload → choose the file → Apply. Check the upload's
   diagnostics a few hours later (rejected rows, "click too old", "conversion action not found").
4. If there are iOS rows, **Download CSV (GBRAID / WBRAID)** and upload it the same way. Before the first
   time, compare its header (`GBRAID,WBRAID,…`) with the template your account offers under Uploads →
   "View templates"; if Google's template differs, tell us and we adjust `conversionsCsv`.
5. Google accepts clicks up to 90 days old; rows past that are left out of the file automatically.

Month 2: replace the CSV with an API upload from the worker (Google Ads API / Data Manager API — check which
Google recommends at that point; it needs a developer token).

## 5. Retention

Click ids and conversions are deleted **90 days after the click**, in both tables, by
`public.dentvid_purge_ad_data()` — run nightly by the worker after `billing-reconcile` and on every opening of
`/admin/ads`. With pg_cron you can also schedule it:
`select cron.schedule('dentvid-purge-ad-data', '41 4 * * *', $$select public.dentvid_purge_ad_data()$$);`
Deleting an account deletes its rows (`on delete cascade`).

## 6. Verify a test click end to end

1. Apply migration 0019 and run its "Checks" block (RLS on, no policies, no anon/authenticated grants).
2. In a private window, open
   `https://dentvideo.com/tr/examples?gclid=TEST123&utm_source=google&utm_medium=cpc&utm_campaign=tr-search-core`.
   From TR: no prompt. From DE/AT (or a VPN there): the prompt appears; press Accept.
   DevTools → Application: `localStorage["dv-ad-click"]` holds `{"type":"gclid","id":"TEST123",…}` and
   `sessionStorage["dv-attr"]` the UTM tags. No cookie was set by the page.
3. Click through to `/start` and create an account with a throwaway address you control (not an
   `e2e-monitor+…`, `qa+…` or company-domain address, nor one in `DENTVID_INTERNAL_EMAIL_PATTERNS`: internal
   accounts are skipped on purpose — see §7). The private window matters: a browser you have ever signed in
   to as the owner or QA carries `localStorage["dv-internal"]` and keeps no ad click. DevTools → Network → `signup` request body
   carries `attribution` and `adClick`.
4. `/admin/ads` shows a pending `dv_signup` row for `gclid: TEST123`; `/admin/funnel` shows the sign-up under
   `google / cpc / tr-search-core`.
5. Do **not** upload `TEST123` to Google (it is not a real click; Google would reject it). Delete the test
   account in Settings; its click and conversion rows go with it.
6. After launch, the first real rows confirm the chain: Uploads diagnostics in Google Ads should show them as
   imported within a day.

## 7. Internal traffic (owner, QA, e2e, monitor)

Before launch ~88% of funnel events were ours, and QA runs used real ad tags (`google / cpc / de-search-core`,
test gclids). Internal traffic is now marked where it starts (`web/src/lib/dentvid/internal-traffic.ts`):

- **Accounts.** Internal when the email matches a pattern — built-in: `*@bulsulabs.com`, `*@bulsulogistics.com`, `*@dentvideo.com`,
  `e2e-monitor+*@*`, `e2e*@*`, `qa+*@*`, `dvq*+*@*`, plus `DENTVID_INTERNAL_EMAIL_PATTERNS` (comma-separated;
  personal addresses go **only** there, never in the repo) — or when `app_metadata.internal = true`. Sign-up
  sets that marker for pattern matches, the synthetic monitor (it sends `internal: true`) and any sign-up from
  an internally flagged browser.
- **Browsers.** `localStorage["dv-internal"] = "1"`. Set when an internal account or an admin is signed in
  (the wizard, the app, the admin panel), or by `?dv_internal=1` **while signed in as one** (the server checks;
  a bare link marks nobody). Stays after sign-out. `?dv_internal=0` removes it. The browser smoke test sets it.
- **One browser check** (`internal-flag.ts isInternalClient`, 2026-12-09): flagged, or driven by automation
  (`navigator.webdriver`). The funnel events, the sign-up's `internal: true`, the kept ad click, the demo view,
  the share mark and the Meta pixel all use it. Before, the sign-up asked for the flag alone, so an account made
  by a QA script without the flag counted as a clinic while its events were left out.
- **Events.** Tagged `props.internal = true` by the browser (flagged, or driven by automation:
  `navigator.webdriver`) and by the server (internal account; a crawler, headless or automated browser or
  HTTP library by its user agent; a request with the header `x-dv-internal: 1`; a visit whose first touch is
  `utm_source=internal`, see `web/src/lib/dentvid/internal-request.ts`).
- **Scripts.** Monitor, smoke and e2e scripts never use real campaign tags or click ids. They use
  `utm_source=internal&utm_medium=e2e&utm_campaign=internal-<script>` and send `x-dv-internal: 1` on their
  calls to `/api/dentvideo/event`.
  `/admin`, `/admin/clinics`, `/admin/funnel` and the daily digest leave internal traffic out by default —
  tagged events, internal owners' clinics and their events — with an "Include" switch (`?internal=1`).
- **Ads.** An internal browser never keeps a click id; an internal sign-up stores no click and records no
  `dv_signup`; an internal owner's first payment records no `dv_paid`.

"Internal" is a measurement label, never a permission: it can only take someone out of the numbers.

Before ads start (and after changing the patterns), see how much existing data is internal with the read-only
report `scripts/dentvideo-internal-report.sql` (pass the env list with `-v extra=…`). It writes nothing.
Anonymous events from before tagging existed cannot be classified by account; the Nov 2026 analysis used a
±30 min window around internal sign-ins plus landing bursts — treat older "real" landing views as an upper
bound.

QA agents: sign in once with a `qa+…` account (or open any page with `?dv_internal=1` while signed in as one)
before browsing anonymously with ad tags.

## 8. Never

No gtag / Google tag, no third-party analytics scripts. The one third-party script is Meta's pixel (§9),
only for a visit from a Meta ad: after the visitor accepts the Meta prompt where one is shown, without a
prompt elsewhere, never with Global Privacy Control, Do Not Track or the opt-out. No ad cookie is set otherwise. No click ids in the
generic funnel events (`events.ts` has no rule for them). No discounts, coupons or referral offers in ads.

## 9. Meta (Facebook / Instagram) ads

Code: `web/src/lib/dentvid/meta-ads.ts` (consent and click rules, CSP hosts), `meta-basis.ts` (which
countries are asked first, Global Privacy Control / Do Not Track, the opt-out), `meta-client.ts` (the page-load
decision `startMeta`, pixel loader, browser events), `meta-capi.ts` (Conversions API), `meta-server.ts` (sign-up and payment events, the consent
row), `components/dentvid/meta-pixel*.tsx`, `meta-consent-prompt.tsx`, `meta-consent-settings.tsx` (privacy
§3), `app/api/dentvideo/meta/route.ts`. Database: `supabase/liman/0029_dentvid_meta_consents.sql`.

**Off by default.** With `NEXT_PUBLIC_META_PIXEL_ID` unset nothing changes on the site: no prompt, no
script, no CSP host, no server call. That is the production state until the ad account exists.

### Configuration (when the owner creates the ad account)

| Variable | Where | What |
|---|---|---|
| `NEXT_PUBLIC_META_PIXEL_ID` | web, **build time** (Coolify: "Build Variable") | the dataset / pixel id, digits only. Inlined into the browser bundle and the CSP at build: a change needs a redeploy. |
| `META_CAPI_TOKEN` | web, runtime, secret | Conversions API access token (Events Manager → dataset → Settings → Conversions API → Generate access token). Server only, never `NEXT_PUBLIC_`. |
| `META_TEST_EVENT_CODE` | web, runtime, optional | Events Manager "Test events" code while testing; remove after. |
| `META_GRAPH_VERSION` | web, runtime, optional | Graph API version (default `v24.0`). |

Apply migration 0029 before setting the pixel id (without it the payment event is simply not sent). In
Events Manager: turn **off** "Automatic advanced matching" and "Track events automatically without code"
(the site also sends `autoConfig false`), and use the dataset's "Controller Addendum" acceptance.

### Consent (what the visitor sees)

Changed 2026-12-08: the prompt used to be shown in every country. Many US visitors never answered it, so Meta
under-counted landing page views and could not optimise. The country rule is now the Google click id's (§3),
plus Türkiye, Montenegro (where the company is established) and Gibraltar, Jersey, Guernsey and the Isle of
Man (not "GB" in an IP database).

- Organic visit (no `fbclid` in the URL, and the browser never came from a Meta ad): nothing — no prompt, no
  script, no request to Meta, and no country lookup for this.
- Visit with `fbclid` from the **EU/EEA, the UK, Switzerland, Türkiye or Montenegro, or when the country is
  unknown** (`meta-basis.ts metaPromptRequired`: `ad-click.ts CONSENT_COUNTRIES`, which includes the EU
  territories with an ISO code of their own, + `META_PROMPT_EXTRA` = `TR`, `ME`, `GI`, `JE`, `GG`, `IM`; unknown, a failed
  `/api/dentvideo/geo` request or a country code we cannot read all count as "ask"): a small prompt in the
  page's language names Meta, the pixel, its cookies and the hashed email, with equal Accept / Decline and a
  link to privacy §3. Nothing from Meta loads before Accept. The pixel sets cookies, so PECR / ePrivacy needs
  consent in the UK and EU. Türkiye stays on the prompt, unlike the Google click id: the pixel sets
  advertising cookies and sends data abroad, and the Turkish privacy text rests that transfer on explicit
  consent (KVKK md. 9). Moving Türkiye to "no prompt" is one line (`META_PROMPT_EXTRA`) but needs the owner's
  decision and a new Turkish privacy text first.
- Visit from one of our ads from **anywhere else** (e.g. the **US**): no prompt. The pixel loads at once on the
  public pages (legitimate interests, privacy §3 and §4, as the Google click id). "One of our ads" means
  `fbclid` **and** `utm_medium=paid_social` in the landing URL (`meta-basis.ts metaPaidVisit`; every ad carries
  it, `docs/META_LAUNCH.md` "URL parameters"). Meta adds `fbclid` to every link clicked on Facebook or
  Instagram, also in posts and shares, and the privacy policy says the pixel is used only for visitors from
  our ads: a bare `fbclid` there loads nothing, asks nothing and is not remembered. **An ad without
  `utm_medium=paid_social` is not measured in these countries.** What this mode does and does not do:
  - browser events only, the same ones as after Accept (table below): PageView, ViewContent, Lead,
    CompleteRegistration with `{}`. `init` carries the pixel id only: no advanced matching, no user data;
  - **nothing through our server**: no Lead copy to `POST /api/dentvideo/meta`, no sign-up signal, so no
    `dentvid_meta_consents` row, no Conversions API CompleteRegistration, no Purchase and **no hashed
    email** for these visitors. Purchase from a no-prompt country is therefore not reported to Meta
    (`/admin/funnel` has it by UTM);
  - nothing is written as a consent: `dv-meta-consent` stays empty and the click id is not kept
    (`dv-meta-click` only after Accept). The browser keeps `dv-meta-li = {"at":…}` (90 days from the last ad
    visit), so the pixel also runs on that browser's later visits; the country is asked again on every
    page load, and in a prompt country without an ad link nothing loads.
- **Global Privacy Control** (`navigator.globalPrivacyControl === true`) or **Do Not Track**
  (`doNotTrack` `"1"` / `"yes"`): the pixel never loads, in any country, no prompt is shown, and an earlier
  Accept does not override the signal (`meta-basis.ts metaPrivacySignal`).
- **Opt-out**: privacy page §3, the box under the Meta paragraphs, all 8 languages. With no answer in this
  browser the button reads "Don't use my visit for ad measurement"; after Accept it reads "Withdraw consent".
  Either sets `localStorage["dv-meta-optout"] = "1"` (no expiry: it lasts until the site data is cleared),
  drops `dv-meta-li`, revokes the pixel and expires `_fbp` / `_fbc`. Checked before everything else on every
  page load and before every event. Storage that cannot be read counts as opted out (an opt-out could not
  have been kept there), so the pixel stays off.
- Accept → `localStorage["dv-meta-consent"] = {"v":"granted","at":…}` (180 days), the click in
  `dv-meta-click` (90 days), and Meta's script loads. Decline → `{"v":"denied"}` and the opt-out above
  (`dv-meta-optout = "1"`, `meta-consent-prompt.tsx`); nothing loads and the browser is not asked again until
  its site data is cleared (privacy §3 and §7 say so). Without the opt-out a decline would lapse after 180
  days and the pixel could then load without a prompt from a no-prompt country.
- Withdraw: the same privacy page §3 button (all 8 languages). Expires `_fbp` / `_fbc`, revokes the pixel,
  drops the click, sets the opt-out above, and reaches the account (security round 2026-12-02 M3b):
  - signed in: at once. `DELETE /api/dentvideo/meta` deletes the caller's own `dentvid_meta_consents`
    row and records `app_metadata.meta_withdrawn_at` on the caller's own account (204; the session's id
    is the only input, so one clinic's withdrawal can never touch another's);
  - signed out: the browser keeps it as `dv-meta-consent = {"v":"denied","at":…,"w":true}` and sends it
    at the next sign-in, sign-up or password reset in this browser, before the next screen
    (`meta-client.ts syncMetaWithdrawal`; 401 = still signed out, kept). The code confirm and the reset
    exchange also carry `metaWithdrawn: true` while it is pending, so the account has it before those
    requests can send anything. A failed try is repeated on the next page load with a session.
  - Defence in depth: CompleteRegistration and Purchase are never sent when the consent row's
    `consented_at` is at or before `meta_withdrawn_at` (the row is then deleted), whatever deleted or
    failed to delete it. The privacy text says this in all 8 languages: the withdrawal applies to this
    browser and to the account, at once when signed in, otherwise at the next sign-in here. Clearing the
    site data stops the pixel in that browser but does not reach the account.
- The pixel never loads on signed-in or per-clinic pages (`/app`, `/admin`, `/approve`, `/d/…`, `/post`,
  `/reset`, dev benches) nor in an internal browser (`dv-internal`), so no clinic URL, name or content can
  reach Meta. `autoConfig` is off and Meta's own pushState tracking is disabled; page views are sent by us.
- The pixel sends the full page address and the referrer with every event, so every query key is judged
  (`meta-ads.ts metaQueryVerdict`, security round 2026-12-02 M1, revised 2026-12-09):
  - **Allowed, stays in the address:** the ad and funnel keys (`fbclid`, `utm_*`, `gclid`, `gbraid`, `wbraid`,
    `lang`, `mode`, `step`, `next`, `plan`, `billing`, `payment`), the keys Meta's "URL parameters" field is
    filled with from its dynamic values (`campaign_id`, `adset_id`, `ad_id`, `campaign_name`, `adset_name`,
    `ad_name`, `placement`, `site_source_name`), `h_ad_id`, and the ids Instagram and Facebook add to a shared
    link (`igshid`, `igsh`, `mibextid`).
  - **Private, pixel off on that page:** a key that carries a token, a code or an address: a demo link's
    `/start?demo=<token>`, `t`, `token`, `sig`, `code`, `email`, `id`… (`QUERY_PRIVATE`). Nothing is rewritten.
  - **Anything else** (another tool's click id, a link shortener's tag): before 2026-12-09 it switched the pixel
    off for the page, so one stray parameter on an ad link meant an unmeasured paid click. Now the browser takes
    such keys out of the address (`history.replaceState`, `meta-client.ts cleanMetaAddress`) and then loads the
    pixel: the key still never reaches Meta. Where the address cannot be rewritten, the pixel stays off.
  - The referrer cannot be rewritten: one of our own pages that is blocked, or carries a private or unknown key,
    keeps the pixel off, as before.
  - A new query key read by a public page must be added to `QUERY_OK` or `QUERY_PRIVATE`
    (`meta-ad-url.test.ts` reads the pages' `searchParams` and fails otherwise).

### Events

| Event | Browser (pixel) | Server (Conversions API) | Dedup `event_id` | user_data |
|---|---|---|---|---|
| PageView | every allowed page, after consent or in a no-prompt country | no | n/a | |
| ViewContent | logo preview section seen (landing `#try`) | no | n/a | |
| Lead | the landing preview was started: a logo chosen, or a clinic name of three letters or more typed (once per tab; the name itself is never sent) | `POST /api/dentvideo/meta`, **after Accept only** (browser-asserted: reporting only, never an optimisation event, below) | random UUID, same in both | fbc, fbp, user agent |
| CompleteRegistration | after a new account, **no user data** (`{}`, no advanced matching) | **after Accept only, and only once the address is confirmed**: the 6-digit code (`handlers/verify-email.ts`) or a reset link that proved it (`exchangeRecovery`); never at sign-up | `dvreg-<sha256(account id)>`: the sign-up answers it as `metaEventId` and the browser uses it, so both match | **em (SHA-256)**, fbc, fbp, user agent stored at sign-up |
| Purchase + Subscribe | no (never on `/app`) | Dodo webhook, first web payment only, **after Accept only** (it needs the consent row) | `dvpay-<sha256(clinic id)>` (+`-sub`), stable across replays | em (SHA-256) only for a confirmed address (checkout requires one), fbc, fbp, user agent stored at sign-up |

Why CompleteRegistration waits (security round 2026-12-02 M3a): anyone can sign up with someone else's
address. Sending its hash at sign-up would hand a stranger's address to Meta under our token. The sign-up
now only keeps the consent row (Meta's ids, user agent, no email); the server event goes once the account
proved it receives mail there, only with that row, never for an internal account, never after a withdrawal.
Meta deduplicates the browser and server copies on event name + id within 48 hours; a code confirmed
later than that can count twice in Meta's reports (rare: the code is asked for right after sign-up).

Purchase value and currency: the tier's list price in the clinic's currency from `pricing.ts`
(Starter 49 USD/EUR or 1490 TRY, Practice 79 / 2490). Group sends nothing. App Store purchases send nothing.
Internal accounts and internal / automated requests send nothing. The email is normalised (trimmed, lower
case) and hashed; it is never sent in plain text. No name, clinic name, IP, video, script or payment detail
is ever sent. Every call has a 3 s timeout and never throws: a Meta error cannot break a sign-up or the webhook.

### Which event to optimise for (security round 2026-12-02 M2)

- **Never optimise a campaign for `Lead`.** Its server copy (`POST /api/dentvideo/meta`) is asserted by
  the browser: a script can post well-formed fake Leads (rate-limited, but they reach Meta under our
  Conversions API token). Lead is for reporting only.
- **Now (launch, few conversions):** optimise for **landing page views** (or link clicks) with Meta's
  own measurement; the PageView / ViewContent events are there for reporting.
- **Later, once there is volume:** **CompleteRegistration** (sent only after the address is confirmed,
  behind the sign-up's bot checks) and then **Purchase** (a real first payment). Switch only when Events
  Manager shows enough of them per week for Meta's learning phase.

### Retention

`dentvid_meta_consents` (fbc, fbp, user agent; no email): deleted 90 days after the click (or consent)
by `public.dentvid_purge_ad_data()` (0029 replaces 0019's version to include it), with the account, and
when a withdrawal reaches the account. `app_metadata.meta_withdrawn_at` (a timestamp only) stays with the
account as the record of the withdrawal; it is DentVideo's own key (`membership.ts DV_APP_METADATA_KEYS`),
so it is removed when a shared login leaves DentVideo. A pending withdrawal in the browser lasts as long
as the answer (180 days), longer than any consent row (90 days).

### Verify end to end (once configured, with `META_TEST_EVENT_CODE`)

Steps 1 to 6 are the prompt path: run them from a prompt country (or a VPN exit in one). From a no-prompt
country (the US, or a VPN exit there; Montenegro is a prompt country) use step 7.

1. Private window: `https://dentvideo.com/?fbclid=TESTFBCLID12345&utm_source=facebook&utm_medium=paid_social&utm_campaign=uk-test`.
   DevTools → Network: no request to `facebook.com` / `connect.facebook.net`, no `_fbp` cookie, before Accept.
2. Accept → `fbevents.js` loads; Events Manager → Test events shows PageView. Scroll to the preview
   (ViewContent), choose a logo (Lead, browser + server, deduplicated).
3. Sign up with a throwaway address you control (not internal): the browser CompleteRegistration
   only (no server event yet). Enter the emailed code: the server CompleteRegistration arrives with
   the same event id (Events Manager shows it deduplicated).
4. Privacy §3 → Withdraw while signed in: "…and for your account"; `_fbp` / `_fbc` gone, no further Meta
   requests on reload, and the account's consent row is gone.
5. Signed-out withdrawal: sign up again (new throwaway, Accept), sign out, withdraw on the privacy page
   ("…the next time you sign in on this browser"), sign in: the row is deleted before the next screen.
6. Delete the test accounts (their consent rows go with them).
7. No-prompt country, private window, the same URL as step 1: no bar; `fbevents.js` loads at once and
   Test events shows PageView; `localStorage["dv-meta-li"]` is set, `dv-meta-consent` and `dv-meta-click`
   are not. Choose a logo: one browser Lead, **no** request to `/api/dentvideo/meta`. Privacy §3 → "Don't
   use my visit for ad measurement": `_fbp` / `_fbc` gone, `dv-meta-optout = "1"`, no Meta request on reload
   or on a new visit with `fbclid`. A fresh private window with `?fbclid=TESTFBCLID12345` alone (no
   `utm_medium=paid_social`): no bar and no Meta request. In a browser with Global Privacy Control on (Brave, Firefox with the
   setting, DuckDuckGo): no request to Meta at all.

## 10. Campaign credit across tabs and devices (2026-12-03)

The browser keeps a visit's utm tags for one tab only (`sessionStorage["dv-attr"]`). A dentist who signs up on
a phone inside Instagram and saves the clinic, opens the checkout or pays later on a computer, or from an
email link, used to lose the campaign's credit for those steps. Code: `web/src/lib/dentvid/first-touch.ts`.

- **Kept with the account.** The sign-up's tags are stored once in `app_metadata.dv_first_touch`: only
  `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, each through the event allow-list's
  rule (short slug), and only when one of the first three is there. Written by the server when the account is
  created, or when a login from another Bulsu Labs app joins DentVideo with its password; never overwritten.
  `app_metadata` is written only with the service role: `user_metadata` and request bodies are never read
  for it. No referrer, no click id (`gclid`, `fbclid`), nothing Meta-specific.
- **Fallback, not override.** `code_verified`, `clinic_saved`, `checkout_opened`, `payment_succeeded` and a
  signed-in clinic's own browser events (`plan_viewed`, `plan_clicked`, ...) take the account's tags only when
  the request has no utm tag of its own; they are then marked `utm_from: "account"` (set by the server only;
  the browser cannot send it). A request with its own tags keeps them. Anonymous events never get any.
  `payment_succeeded` reads the paying clinic's owner (lookup bounded at 1.5 s; a failure only means the event
  goes without tags, the activation is unaffected).
- **Where the checkout breaks (2026-12-11).** `payment_failed` (`first: true`) is a card declined on the
  clinic's first checkout (Dodo `payment.failed` while the clinic was never active), recorded like
  `payment_succeeded` (clinic id, the owner's first touch, internal flag), fire-and-forget: the webhook's answer
  never waits for it. Renewal failures are not funnel events. `checkout_opened` carries `currency` (`USD`, `EUR`,
  `TRY`: what the checkout charges in). `payment_failed` and an activating `payment_succeeded` carry the
  clinic's `country` when the owner's alert has already read it (no extra query; renewals go without; `/admin`
  places clinic events by the clinic's country anyway).
- **Device kind.** Funnel events carry `device`: `mobile`, `tablet` or `desktop`, from the pointer type and
  screen size (`web/src/lib/dentvid/device.ts`). The user agent is never stored.
- **Where it shows.** `/admin` credits an event by its own tags, else by the clinic's earliest sourced event,
  so the fallback events now count for the campaign that brought the account. The account export lists
  `first_touch`; it is DentVideo's key (`membership.ts DV_APP_METADATA_KEYS`), removed with the account or when a
  shared login leaves DentVideo. Privacy §2 ("Usage events") says this in all 8 languages.
- **Not covered.** The iOS app sends no tags or device; a login that joins DentVideo through a password-reset
  link keeps no first touch; the checkout button sends the tab's tags and device only once the plan step's
  request includes `attribution` (otherwise `checkout_opened` uses the account fallback).
