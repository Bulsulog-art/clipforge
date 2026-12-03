# DentVideo for iPhone: App Store package

Everything the owner needs to put the DentVideo iPhone app (`ios/DentVideo`, bundle id
`com.bulsulabs.dentvideo`) on the App Store. The plan and the review-risk analysis are in
`docs/IOS_APP_PLAN.md`; the mobile API's security notes are in `docs/SECURITY.md`.

Rules for every text here (CLAUDE.md): no "best", "#1", "leading", no invented numbers or
customers, no prices, no medical or outcome claims, nothing that tells people to buy or subscribe
on the web.

**Since #189 the app sells the plans itself.** Starter and Practice are auto-renewable monthly
subscriptions bought through Apple's In-App Purchase (StoreKit through RevenueCat). The products,
prices and server side are in `docs/DENTVIDEO_IAP_PLAN.md` (branch `claude/dentvideo-iap-server`); the
paste-ready App Store Connect texts, including the in-app purchase entries, are in
`docs/APP_STORE_LISTING_DENTVIDEO.md` (branch `claude/dentvideo-appstore-listing`). The 3.1.3(c)
Enterprise Services argument that earlier versions of this file used no longer applies.

---

## 1. Owner setup, in order

### 1.1 Apple Developer (developer.apple.com → Certificates, Identifiers & Profiles)

1. **Identifiers → +** → App IDs → App → Bundle ID (explicit) `com.bulsulabs.dentvideo`,
   description "DentVideo". Team `YA6Y85MSY6` (the same team as ClipForge, already in
   `ios/DentVideo/project.yml`).
2. Capabilities on that App ID: **Push Notifications** and **Associated Domains**. Nothing else
   (no Sign in with Apple, no App Groups). In-App Purchase is on for every App ID by default;
   leave it on, the app sells its plans through it.
3. **Keys**: the team's existing APNs key (the one ClipForge's worker uses) works for every app of
   the team. If there is none: Keys → + → "Apple Push Notifications service (APNs)", download the
   `.p8` once, note the Key ID.

### 1.2 Server (Coolify, web app `y11bhiffmpb3u2hdekwhjhdq`)

| Variable | Value |
|---|---|
| `APNS_KEY_ID` | the key's Key ID |
| `APNS_TEAM_ID` | `YA6Y85MSY6` |
| `APNS_KEY_P8` | the `.p8` file's contents, line breaks written as `\n` |
| `DENTVID_APNS_BUNDLE_ID` | `com.bulsulabs.dentvideo` (also the default) |
| `APPLE_TEAM_ID` | `YA6Y85MSY6` (already used for ClipForge's universal links) |

Then apply `supabase/liman/0023_dentvid_devices.sql` by hand (check queries at its end). Without
it the app works but no push is sent (the "ready" email still goes).

Check after deploy: `curl -s https://dentvideo.com/.well-known/apple-app-site-association` must
answer `{"applinks":{"apps":[],"details":[{"appID":"YA6Y85MSY6.com.bulsulabs.dentvideo","paths":["/app","/app/*"]}]}}`
with `Content-Type: application/json`, and the same URL on clipforge.bulsulabs.com must still
name ClipForge.

### 1.3 Build on a Mac (or let CI build it)

```bash
brew install xcodegen
cd ios/DentVideo && xcodegen generate && open DentVideo.xcodeproj
```

- Core tests: `cd ios/DentVideo/Core && swift test` (also runs on Linux).
- CI: GitHub → Actions → "iOS DentVideo" → Run workflow (or open a PR that touches
  `ios/DentVideo/**`). It runs the Core tests and builds the app for the simulator, unsigned.
- Archive: Xcode → Product → Archive (scheme DentVideo, Release) → Distribute → App Store Connect.
  Automatic signing creates the profiles; `aps-environment` is `production` in Release.
  Or let CI do it: §1.6.
- See every screen without a phone: Actions → "iOS DentVideo" → Run workflow (screens: `full`).
  The `screens` job runs the app in the simulator in **demo mode** (DEBUG builds only: an
  in-process fake API and the fictional "Sample Dental Practice" clinic, `App/Sources/Demo/`; Release builds
  contain none of it) and uploads two artifacts: `dentvideo-screens-review` (every screen and
  state, iPhone 6.9" in eight languages, light and dark, largest text size, iPad 13") and
  `dentvideo-screens-store` (full-size PNGs for §6). Locally on a Mac: `scripts/screens.sh`.
- Tests: the same workflow's `tests` job (input "tests", on by default) runs the app's unit tests
  (`Tests/Unit`) and the end-to-end UI journeys (`Tests/UI`, demo flow mode against the in-process
  fake API) on iPhone 17 Pro Max and iPad Pro 13" with iOS 26 and on iPhone SE (3rd generation)
  with iOS 18, the oldest supported version. Locally: `scripts/test.sh "iPhone 17 Pro Max" 26`. What must pass before each
  TestFlight and App Store step: `docs/IOS_RELEASE_CHECKLIST.md`.

### 1.4 App Store Connect → My Apps → +

- Minimum iOS **18.0** (`project.yml`): iOS 18.0 minimum (owner decision, 2026-11-17). On iOS 17.5 one-line text fields (sign-in email, clinic name and city, the delete confirmation) never took keyboard focus under XCUITest, while the same simulator typed into the Settings app and into the app's multi-line decline note; the cause was not found, so iOS 17 is not supported rather than shipped uncertain.
- Platform iOS, name **DentVideo**, primary language English (U.S.), bundle id
  `com.bulsulabs.dentvideo`, SKU `dentvideo-ios`, full access.
- **Pricing**: Free download. The plans are **In-App Purchases**: one subscription group
  "DentVideo" with two auto-renewable monthly subscriptions, Starter (`dentvideo_starter_monthly`,
  level 2, five videos a week) and Practice (`dentvideo_practice_monthly`, level 1: seven videos a week,
  each also in a second language, plus the dentist's own recordings).
  No free trial, no introductory, promotional or offer-code offers, Family Sharing off. Group
  (multi-location) is not sold in the app. Prices per storefront, the RevenueCat set-up and the
  order of the steps: `docs/DENTVIDEO_IAP_PLAN.md` §1, §2 and §10. Each subscription needs a review
  screenshot: the paywall image from the `screens` job (§6).
- **Availability**: the countries DentVideo serves.
- **Category**: primary **Business**, secondary **Photo & Video**.
  *Why not Medical*: the app does not diagnose, treat or give health advice to anyone; it is a
  workflow tool for a clinic's own social-media videos (review, approve, post, record). Medical
  would set wrong expectations for users and draws the medical-app checks (1.4.1) that do not
  apply; Business matches what it is: software a company uses to run part of its business.
- **Support URL**: `https://dentvideo.com/help`. **Marketing URL**: `https://dentvideo.com`.
  **Privacy Policy URL**: `https://dentvideo.com/privacy`.
- **Copyright**: `2026 BLS AI AUTOMATION DOO`.

### 1.5 Demo account for App Review (never commit its password)

One command creates it on Liman, with the service role and no payment, **after** the worker with
`review_demo` (migration 0024, worker `getsWeeks`) is deployed:

```
scripts/dentvideo-review-demo/run.sh --worker-has-review-demo
```

**Status: done.** `appreview@dentvideo.com` exists on Liman with the clinic below (Practice,
`review_demo = true`). Its password is kept only on the server, in `/root/dentvideo-appreview.pw`;
it is never written into the repository, an issue, a PR or a chat. Read it from there when filling
in App Store Connect.

It backs up the dentvid tables, applies 0024 (idempotent), creates `appreview@dentvideo.com`
(confirmed, `app_metadata.internal`, so it stays out of the metrics) with a password that is never
printed (sent over ssh stdin), and a clinic
"DentVideo Review Clinic" (English, US, Practice set by hand, emails opted out, `review_demo = true`).
Its current week holds the three English site samples (`web/public/dentvideo/samples/en`: no
render, no API spend), all "ready" and undecided, each with a filming card, so the reviewer can
approve, decline, post and record.

- `review_demo = true` keeps the clinic out of the Monday batch and the delivery watchdogs, and a
  "week" or "restyle" job for it makes nothing (worker `getsWeeks`, `paying`). The reviewer's own
  recording is still processed (transcription plus the script checks per clip, under the spend
  guard), so the recording flow works; that is the only paid work the demo clinic can cause.
- Put the email and password in App Store Connect → App Review Information → Sign-in required.
- The week moves on every Saturday 18:00 UTC. The day before submitting, bring the samples into the
  current week: `update dentvid_items set week_of = date_trunc('week', now() + interval '30 hours')::date,
  approval = 'pending', posted_at = null where clinic_id = (select id from dentvid_clinics where review_demo);`
- If a reviewer deletes the account (5.1.1(v)), run the script again before resubmitting.
- This clinic's plan was set outside the app, so it sees **no paywall**, only a neutral note that its
  plan is managed outside the app. For the paywall and the sandbox purchase, App Review needs a
  **second account without a plan**: proposed `appreview.purchase@dentvideo.com`
  (`APP_STORE_LISTING_DENTVIDEO.md` §5, `DENTVIDEO_IAP_PLAN.md` §11). Before submitting: create it,
  prove the address with the 6-digit code (an unproven address can never activate a sandbox
  purchase), and put it in `DENTVID_IAP_SANDBOX_ALLOW_EMAILS` on the web app (sandbox policy
  `internal`). Its password goes only into the App Review notes in App Store Connect.

### 1.6 TestFlight from GitHub Actions (no Mac needed)

Workflow `.github/workflows/ios-dentvideo-release.yml` ("iOS DentVideo release (TestFlight)"),
manual only. It runs the Core tests, archives with Xcode 26 (App Store Connect only accepts builds
made with the iOS 26 SDK), signs with Xcode's automatic signing through an App Store Connect API
key, exports the `.ipa` and uploads it. The build number is the UTC time (`yyMMddHHmm`, always
increasing) unless you type one. No certificate or profile is stored anywhere: Apple keeps a
cloud-managed distribution certificate for the team.

Once:

1. App Store Connect → Users and Access → Integrations → App Store Connect API → **Team Keys** → +.
   Name "GitHub DentVideo", role **Admin** (automatic signing on CI needs the right to create the
   cloud-managed distribution certificate; App Manager works only if "Access to Cloud Managed
   Distribution Certificate" is ticked for it). Download `AuthKey_<KEYID>.p8` (only once possible).
2. GitHub → Bulsulog-art/clipforge → Settings → Secrets and variables → Actions → New repository
   secret, four times:

   | Secret | Value |
   |---|---|
   | `ASC_KEY_ID` | the key's Key ID (10 characters, shown in the key list) |
   | `ASC_ISSUER_ID` | the Issuer ID shown above the key list (a UUID) |
   | `ASC_KEY_P8` | the whole text of the `.p8` file, including `-----BEGIN PRIVATE KEY-----` and `-----END PRIVATE KEY-----` |
   | `APPLE_TEAM_ID` | `YA6Y85MSY6` (optional, this is the default) |
   | `REVENUECAT_PUBLIC_KEY` | RevenueCat's **public** Apple SDK key for DentVideo, `appl_…` (RevenueCat → the project → API keys → the App Store app). Required. |

   About `REVENUECAT_PUBLIC_KEY`: it is the key the app's purchase screen uses to load the plans
   and buy through the App Store. It is public by design (it is inside every copy of the app, so
   a GitHub secret is only to keep it out of the repository), and it is **not** the RevenueCat
   secret key (`sk_…`), which must never go into an app or this secret. The release workflow
   writes it to `ios/DentVideo/Config/RevenueCat.xcconfig` (gitignored) with
   `scripts/revenuecat_key.sh`, which refuses anything that is not `appl_` followed by letters and
   digits, and after the archive checks that the built app carries it. If the secret is missing
   or wrong, the release stops at its second step with "REVENUECAT_PUBLIC_KEY is empty" (or "is
   not an App Store public SDK key") before anything is built, because a build without it would
   show "not available yet" on the paywall to every clinic. The "iOS DentVideo" CI run passes a
   dummy key through the same script on every Release build, so the path stays tested. On a Mac,
   put the same line in that file by hand: `REVENUECAT_PUBLIC_KEY = appl_…`.

3. The app record must exist first (§1.4), with bundle id `com.bulsulabs.dentvideo`, and the App ID
   must have Push Notifications and Associated Domains (§1.1).

Each release: raise `CFBundleShortVersionString` in `ios/DentVideo/project.yml` when the version
changes (1.0.0 → 1.0.1), merge, then Actions → "iOS DentVideo release (TestFlight)" → Run
workflow (leave the build number empty). Turn "upload" off for a dry run that only archives and
exports. After Apple's processing (usually 5 to 30 minutes) the build appears in TestFlight;
answer the export-compliance question once (the app sets `ITSAppUsesNonExemptEncryption = NO`, so
it should not be asked). Never paste the `.p8` into a chat, an issue or a commit; the workflow
writes it to the runner only for the job and deletes it at the end.

---

## 1.6 In-app purchase (planned, not live)

The app will sell Starter and Practice monthly through Apple in-app purchase (RevenueCat project
"DentVideo", subscription group "DentVideo", products `dentvideo_starter_monthly` /
`dentvideo_practice_monthly`). Server side, App Store Connect / RevenueCat runbook, price points and
review notes: `docs/DENTVIDEO_IAP_PLAN.md`. Until that build ships, the notes below (no purchase in the
app) are the ones to use; the IAP build replaces the 3.1.3 paragraph with §11 of that file.

## 2. App Review notes (paste into "Notes")

The paste-ready notes are in `docs/APP_STORE_LISTING_DENTVIDEO.md` §5 (`review.notes`); keep this
summary in step with them and with `docs/DENTVIDEO_IAP_PLAN.md` §11. Replace the second account's
password placeholder in App Store Connect, never in a file.

- **Sign-in required**: `appreview@dentvideo.com` (Practice, `review_demo`, §1.5); the password
  from `/root/dentvideo-appreview.pw` on the server.
- **What the app is**: a service for dental clinics. Every Monday it delivers short
  patient-education videos made for the clinic; in the app the clinic's dentist reviews them,
  approves or declines them, saves them to Photos with the caption copied for posting on the
  clinic's own Instagram or TikTok, and records their own clips with filming cards. The dentist
  approves every video because they are health information published under the clinic's name; we
  never post anything.
- **Account 1, with a plan**: three ready videos to play, approve or decline, post ("Save video and
  copy text") and record against; Settings → Delete account. Its plan was arranged outside the app,
  so it sees no paywall, only a neutral note that its plan is managed outside the app (no link, no
  price).
- **Account 2, without a plan** (`appreview.purchase@dentvideo.com`): sign in, fill in the short
  clinic form, then the plan screen shows Starter and Practice with the price from the App Store,
  the renewal terms, Terms of Use, Privacy Policy and Restore Purchases. Buy either plan with a
  sandbox Apple Account; the plan shows as active once our server receives the App Store
  notification. Sandbox purchases switch on the service only for our own test accounts, so an
  account the reviewer creates can see the paywall but a sandbox purchase on it stays pending.
- **In-app purchase (3.1.1)**: two auto-renewable monthly subscriptions in one group (Starter,
  level 2; Practice, level 1), no trials or offers or other purchasable items, through StoreKit
  (RevenueCat), Restore Purchases on the plan screen. The website keeps its own checkout for web
  visitors; the app does not link to it, mention it, or show web prices. If an account with an App
  Store subscription is deleted, the app explains that deleting the account does not cancel the
  subscription and opens Apple's subscription management.
- **Account creation and deletion**: sign-up on the first screen with email and password and a
  6-digit code by email; account deletion in Settings for every account.
- **Permissions and data**: camera and microphone only in Record; Photos (add only) when saving a
  video; one push when the week's videos are ready and optional local posting reminders. No
  tracking, no ads, no analytics or crash SDKs; the only third-party SDK is RevenueCat (purchases).

---

## 3. Metadata in eight languages

The paste-ready texts (name, subtitle, promotional text, description, keywords, What's New, URLs,
in-app purchase names and descriptions, review notes, screenshot captions) live in one place only:
`docs/APP_STORE_LISTING_DENTVIDEO.md`, checked by `scripts/dentvideo-appstore-listing-check.py`
(limits in bytes and characters, banned words, digits, links, captions = the images). The copy that
stood here until 2026-12-02 was older than that file (it described Practice as "adds your own
recordings" and had no keyword research) and was removed so the two cannot disagree.

Facts every text there follows: Starter five videos a week; Practice seven, each also in a second
language the clinic chooses, plus its own recordings (`docs/PRACTICE_PLAN.md`); both narrator voices
can be heard before choosing; no prices in metadata (StoreKit shows them); no "best", no outcome
claims, no free or discounted anything.

---

## 4. Age rating (App Store Connect questionnaire)

All "None" / "No", except: **Medical or Treatment Information: Frequent** (every video is dental
patient education about a treatment or care topic, so "Frequent" is the honest answer; expect 16+,
which does not matter for a business app; 2.3.6 wants honest answers). Unrestricted web access:
**No** (links such as privacy, terms and Apple's subscription page open outside the app; there is
no browser). User-generated content shared with other users: **No** (a
clinic's recordings are visible only to that clinic). Messaging, gambling, contests, ads: **No**.
Accept whatever rating Apple computes from these answers.

## 5. App Privacy ("Data Collection")

Tracking: **No** (no data is used to track people across apps or websites, no IDFA, no ad SDK).
Matches `ios/DentVideo/App/Resources/PrivacyInfo.xcprivacy`, and `APP_STORE_LISTING_DENTVIDEO.md` §3.
The only third-party SDK is RevenueCat, for purchases.

| Data type | Collected | Linked to the user | Purpose | Notes |
|---|---|---|---|---|
| Contact Info → Email Address | Yes | Yes | App Functionality | sign-in |
| User Content → Photos or Videos | Yes | Yes | App Functionality | recordings the dentist uploads |
| User Content → Audio Data | Yes | Yes | App Functionality | the sound of those recordings |
| User Content → Other User Content | Yes | Yes | App Functionality | clinic profile edited in Settings, decline notes |
| Identifiers → Device ID | Yes | Yes | App Functionality | the APNs push token, to deliver the "week ready" notification (declared to be safe; it identifies the phone for push only) |
| Usage Data → Product Interaction | Yes | Yes | Analytics | approving a video records a `video_approved` event on the clinic (`dentvid_events`, owner metrics); no third party |
| Purchases → Purchase History | Yes | Yes | App Functionality | RevenueCat and our webhook record which plan the clinic bought, renewals and refunds |
| Identifiers → User ID | Yes | Yes | App Functionality | the account's id is passed to RevenueCat as `app_user_id` (`Purchases.logIn`) |
| Everything else (location, contacts, health, financial, browsing, search, diagnostics) | No | | | the app has no analytics or crash SDK |

Payment card data is never collected: Apple handles the payment. With in-app sign-up, a person who
signs up but does not buy also receives up to three "finish your setup" emails, so Email Address
should then also carry the purpose **Developer's Advertising or Marketing**
(`APP_STORE_LISTING_DENTVIDEO.md` §3, owner decision 5).

**Privacy policy addition (owner, all eight languages)**: dentvideo.com/privacy describes
recordings and clinic data already, but not the iPhone app's push token, App Store billing or
RevenueCat. Suggested English paragraph for section 2 ("What we collect"), as in
`APP_STORE_LISTING_DENTVIDEO.md` §3:

> **iPhone app.** If you allow notifications, we store your phone's push notification token with
> your account to send the "your week is ready" notice; it is deleted when you sign out on that
> phone, turn the notice off, or delete your account. If you subscribe in the app, Apple processes
> the payment; Apple and our subscription service provider RevenueCat, Inc. (USA) tell us which plan
> was bought, when it renews and whether it was refunded, linked to your DentVideo account. The app
> contains no advertising or tracking software.

## 6. Screenshots

Made on CI, never by hand: Actions → "iOS DentVideo" → Run workflow (screens `full`). Three
artifacts per run:

| Artifact | What | Use |
|---|---|---|
| `dentvideo-screens-review` | every screen and state, iPhone 6.9" in eight languages, light and dark, largest text size, iPad 13" (half-size JPEGs) | a person looks at all of it before each TestFlight build (checklist gate 1) |
| `dentvideo-screens-store` | the store screens and the paywall at full size, straight from the simulator | input of the next row; `phone/en/paywall.png` (and `tr`) is each subscription's **review screenshot** |
| `dentvideo-appstore-screenshots` | the seven store screenshots per language in a drawn device frame under a headline (`ios/DentVideo/scripts/appstore_shots.py`, job `store-frames`), 1320 × 2868 for eight languages and 2064 × 2752 for iPad in English, plus `_sheets/` strips for review | upload to App Store Connect as they are |

The set, its captions and why it is built this way: `docs/APP_STORE_LISTING_DENTVIDEO.md` §6 and
§8. The demo clinic is fictional in every language ("Sample Dental Practice", "Örnek Diş Kliniği",
"Demo Zahnarztpraxis", "Clínica Dental Ejemplo", "Cabinet Dentaire Exemple", "サンプル歯科",
"عيادة أسنان تجريبية", "Przykładowy Gabinet Stomatologiczny"), with no social handle; the Core test
`DemoNamesTests` fails if a retired name comes back. Locally on a Mac: `scripts/screens.sh`, then
`python3 ios/DentVideo/scripts/appstore_shots.py build/screens/store out --sheets` (needs Pillow with
libraqm, Noto Serif CJK JP and Noto Naskh Arabic; Instrument Serif is taken from `web/assets/fonts`).

Sizes: App Store Connect requires one iPhone set ("iPhone with Dynamic Island, large display":
1320 × 2868 accepted, it scales it down for smaller iPhones) and, because the app runs on iPad
(`TARGETED_DEVICE_FAMILY 1,2`), one iPad 13" set (2064 × 2752). Up to ten per size; we use seven.
Apple has announced screenshots for a new display class ("iPhone Duo") as required from April 2027
for apps built with the iOS 27.1 SDK; nothing to do until the app is built with that SDK.

## 7. Universal links and deep links

- `https://dentvideo.com/app` and `/app/*` open the app when installed (the emails' "Check it in the
  app" links included); served by `web/src/app/.well-known/apple-app-site-association/route.ts`
  (per host, `lib/dentvid/aasa.ts`), entitlement `applinks:dentvideo.com`.
- The email's signed "approve & share" links (`/post?…`, `/api/dentvideo/approve?…`) stay on the
  web on purpose (they work without signing in).
- A push or a posting reminder opens the week (or the video it names).

## 8. Before each submission

- [ ] Demo account signs in, has an active plan and a ready week.
- [ ] `swift test` in `ios/DentVideo/Core` green; CI "iOS DentVideo" green.
- [ ] Archive installs on a real iPhone: sign in, push arrives (it comes with the Monday notice;
      to test earlier, POST `/api/internal/dentvideo/notify` for the demo clinic with the worker's
      `WORKER_INTERNAL_TOKEN` — it also sends the email; the admin "resend" sends the email only),
      offline start in airplane mode,
      save to Photos, Instagram and TikTok hand-off, a recording uploads while the app is in the
      background, VoiceOver pass, Arabic, largest text size, dark mode.
- [ ] No price or purchase wording outside the plan screen; prices only from StoreKit on the paywall
      (the Core localisation test enforces it for strings; check screenshots by eye).
- [ ] Version and build number raised in `project.yml`.

## 9. Status, IDs and history

| Item | State (2026-12-02) |
|---|---|
| Bundle id / SKU / team | `com.bulsulabs.dentvideo` / `dentvideo-ios` / `YA6Y85MSY6` |
| Version in `project.yml` | 1.0.0 (build 1); CI release builds use a `yyMMddHHmm` build number |
| App Store Connect app record | not confirmed from here (no App Store Connect access from an agent session; the owner checks My Apps) |
| Subscription group / products | planned: group "DentVideo", `dentvideo_practice_monthly` (level 1), `dentvideo_starter_monthly` (level 2); steps in `docs/IOS_RELEASE_CHECKLIST.md` (Turkish section) |
| RevenueCat | the RevenueCat API credential available to agent sessions sees **one project only, "Clearial"** (another app of the owner; read-only calls `GET /v2/projects` and its app list on 2026-12-02: "Clearial (App Store)" `com.bulsulabs.clearial` and RevenueCat's Test Store, nothing for `com.bulsulabs.dentvideo`; nothing touched): no DentVideo project is visible, so the DentVideo project, app, products, entitlements and offering are still to be created by the owner (exact values below). Nothing was created or changed in RevenueCat. |
| Submissions to App Review | none |
| TestFlight | internal builds only, through "iOS DentVideo release (TestFlight)" when the owner runs it; no external testers |

RevenueCat configuration the code expects (`ios/DentVideo/App/Sources/Billing/RevenueCatPurchases.swift`,
`web/src/lib/dentvid/apple-billing.ts`):

| Thing | Value |
|---|---|
| Project | "DentVideo" (its own project, not ClipForge's or Clearial's) |
| App | App Store, bundle id `com.bulsulabs.dentvideo`; its public SDK key `appl_…` goes into the GitHub secret `REVENUECAT_PUBLIC_KEY` |
| Products | `dentvideo_starter_monthly`, `dentvideo_practice_monthly` (imported from App Store Connect) |
| Entitlements | `starter` → `dentvideo_starter_monthly`; `practice` → `dentvideo_practice_monthly` (Restore Purchases looks for these names; the server decides the plan from the product id, never from the entitlement) |
| Offering | `default`, marked **current**, two packages with custom identifiers `starter_monthly` and `practice_monthly` (the app finds a package by its product id, so the package names are free; two monthly products cannot both use `$rc_monthly`) |
| Webhook | `https://dentvideo.com/api/dentvideo/revenuecat/webhook`, Authorization = the value of `DENTVID_REVENUECAT_WEBHOOK_AUTH` on the web app, production and sandbox, all events |
| Transfer behaviour | Keep with original App User ID |
| Reconcile (optional) | a secret v1 key of this project as `DENTVID_REVENUECAT_API_KEY` on the worker, `DENTVID_REVENUECAT_RECONCILE=on` |

History

- 2026-11-17: listing, age rating, privacy answers and demo account prepared (`APP_STORE_LISTING_DENTVIDEO.md`).
- 2026-11-18 to 2026-12-01: in-app purchase build (#189), CI on three simulators, logo preview, requests.
- 2026-12-02: app parity with Practice (second-language versions, second language in Settings,
  narrator voice cards with samples), store screenshots in a device frame with headlines (seven per
  language, CI job `store-frames`), subtitles and keywords researched, IAP descriptions updated for
  Practice, owner steps in Turkish. Branch `claude/ios-dec02`. Nothing submitted.
- 2026-12-03: logos sent in sRGB, the logo preview's chip from the web-cleaned file's own marker,
  saved and shared videos and subtitles under the web's download names, the Latin American
  Spanish voice samples for a Spanish clinic in the Americas (as the web), voice-card separator,
  tap targets and Dynamic Type fixes from the screenshot review. Branch `claude/ios-dec03`.
  Nothing submitted.

