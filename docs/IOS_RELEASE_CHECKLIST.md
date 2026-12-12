# DentVideo iPhone app: release checklist

Nothing ships until every box of its gate is ticked. Three gates, in order: TestFlight internal
(the owner and the team), TestFlight external (invited clinics), App Store submission. Each gate
includes the ones before it. Setup steps (secrets, App Store Connect, demo account) are in
`docs/APP_STORE_DENTVIDEO.md`; what the app is and why, in `docs/IOS_APP_PLAN.md`.

Write the result of each gate (date, build number, who checked, the CI run link) in the PR or
the release issue. A box that cannot be ticked is a stop, not a note.

**Minimum iOS: 18.0.** iOS 18.0 minimum (owner decision, 2026-11-17). On iOS 17.5 one-line text fields (sign-in email, clinic name and city, the delete confirmation) never took keyboard focus under XCUITest, while the same simulator typed into the Settings app and into the app's multi-line decline note; the cause was not found, so iOS 17 is not supported rather than shipped uncertain.
Raising the minimum again needs the same evidence on the new oldest version.

## What the automated checks cover (and what they cannot)

| Check | Where | Covers |
|---|---|---|
| Core unit tests | `ios/DentVideo/Core`, `swift test` (CI job `build-and-test`) | API client incl. 401 refresh, revoked sessions, 429, 5xx, timeouts, malformed JSON; week logic; post texts; deep links; strings complete in 8 languages, no price or purchase wording |
| App build, Debug + Release | CI job `build-and-test` | compiles with strict concurrency; **the Release binary is checked to contain no demo data** |
| App unit tests | `ios/DentVideo/Tests/Unit` (CI job `tests`) | AppModel: optimistic approve/decline/posted with rollback, approve-all partial answers, offline, gone session, error sentences, plan states, links and notification payloads |
| End-to-end UI journeys | `ios/DentVideo/Tests/UI` (CI job `tests`) | every journey against the in-process fake API: sign-in (ok, wrong password, other product, forgot), expired and revoked session, no plan, paused, week states, approve/decline/undo, approve all, post sheet (Photos allowed/denied, share sheet), record (camera allowed/denied, upload ok/failed/retry/remove, resume after the app was closed), settings save, validation and server refusal, account deletion confirm/cancel, sign out, offline start with the saved week, deep links, 8 languages, right to left, largest text size, 44 pt targets; a crash fails the test |
| Devices in CI | CI job `tests` | iPhone 17 Pro Max and iPad Pro 13" on iOS 26, iPhone SE (3rd generation) on iOS 18 (smallest screen, oldest supported iOS) |
| Screenshots of every screen | CI job `screens` | all screens and states, 8 languages, light/dark, AX5, iPad, for a human to look at |
| App Store set | CI job `store-frames` (needs `screens`, Linux) | the seven store screenshots per language in a drawn device frame under a headline (artifact `dentvideo-appstore-screenshots`), checked for size and that the printed captions are the listing's |
| App ↔ web copy | Core `WebParityTests` | the paywall's plan copy, the "Spanish version" label, the voice cards and samples (with the Latin American Spanish samples for a clinic in the Americas, and every sample file present in `web/public`) and the second-language rule are read from `web/src` and must match; so are the logo's chip rules and the marker the web writes into a cleaned logo (`logo-chip.ts`, `logo-marker.ts`; Core `LogoPlateTests` reads PNGs written by the web's own writer), and the download names (`download-name.ts`: a saved or shared video is `<clinic>-<week>-<n>-<title>.mp4`, its subtitles `.srt`) |

Not covered by CI, because a simulator cannot do it: the real camera and microphone, real APNs
pushes, the real Photos library on a device, Instagram and TikTok being installed, a real
background upload over a mobile network, the production server and its data, signing. Those
are the manual steps below.

Run the CI checks: GitHub → Actions → "iOS DentVideo" → Run workflow on the release branch
(screens `full`, tests on). All jobs green, the run link in the release note.

**Local run (not a substitute for the CI run in gate 1).** `ios/DentVideo/scripts/test.sh "<device>"
<iOS version>` runs the unit and UI suites on one simulator of a Mac (a version like `26.3` picks
that exact runtime). Last local run, 2026-12-09, commit `c94210e5` (PR #351), Xcode 26.4.1: iPhone
SE (3rd generation) on iOS 26.3: 62 unit + 74 UI tests, 0 failures, none retried; iPhone 17 Pro on
iOS 26.4: 62 unit + 74 UI, 0 failures, one UI test (`testArabicIsRightToLeft`) passed only on its
retry; its lost tap was then fixed (`ee1bf039`) and it passed 5 of 5 alone. Not run locally: iOS 18 (no iOS 18
runtime on that Mac) and iPad.

---

## Gate 1: before TestFlight internal

Automated

- [ ] "iOS DentVideo" run on the exact commit: `build-and-test`, all three `tests` legs and
      `screens` green. No test retried into a pass more than once (look at `test.log`; a flaky
      test is fixed, not ignored).
- [x] Core localisation test green (8 languages complete, purchase wording only on the paywall).
      *2026-12-09, agent, commit `ee1bf039` (PR #351): `swift test` in `ios/DentVideo/Core` on a Mac
      (Xcode 26.4.1), 142 tests, 0 failures, `LocalizationTests` included. Re-check on the release
      commit if the strings change again.*
- [x] Release binary check green ("Release build has no demo data").
      *2026-12-09, agent, commit `ee1bf039`: the CI step's commands run by hand on a Mac (Xcode
      26.4.1): Release build for the simulator succeeded, none of the five demo markers in the
      binary, `revenuecat_key.sh check` found the (dummy) key in the built app. Re-run on the
      release commit.*
- [ ] Screenshots of this run looked at by a person: every screen in English light and dark,
      Arabic, German and Japanese key screens, AX5, iPad. Nothing clipped, overlapping,
      untranslated or misaligned. Includes the Practice screens: `video-version` (the "Spanish
      version" label), `second-language`, `voices` (both voice cards, Listen / Stop, the line
      between them from the card's edge), and `preview-plate` (a web-cleaned white logo on its
      dark chip, in the row and in the video's corner).

Server

- [ ] Web deployed with the mobile API (`/api/dentvideo/mobile/v1/*`) and its tests green.
- [ ] `supabase/liman/0023_dentvid_devices.sql` applied; its check queries pass.
- [ ] Web deployed with `POST /api/dentvideo/mobile/v1/second-language` (#this branch) and
      `supabase/liman/0031_dentvid_practice_second_language.sql` applied; without the route the
      app's "Second language" save says "Something went wrong" (nothing breaks), without 0031 no
      second-language version is stored.
- [ ] APNs variables set on the web app (`APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_KEY_P8`,
      `DENTVID_APNS_BUNDLE_ID`).
- [ ] `https://dentvideo.com/.well-known/apple-app-site-association` answers the DentVideo app id
      for `/app` and `/app/*` with `application/json`.

Build

- [ ] Version (`CFBundleShortVersionString`) raised in `ios/DentVideo/project.yml` if this is a
      new version.
- [ ] Repository secret `REVENUECAT_PUBLIC_KEY` set to DentVideo's `appl_…` public key
      (`docs/APP_STORE_DENTVIDEO.md` §1.6). The release stops without it; a build without the key
      would say "not available yet" on the paywall.
- [ ] The owner (not an agent) runs "iOS DentVideo release (TestFlight)". It finishes green and
      the build shows in App Store Connect → TestFlight after processing.
- [ ] Export compliance does not ask (the app declares no non-exempt encryption).

## Gate 2: before external testers (invited clinics)

Everything in gate 1, plus a full manual pass on a **real iPhone** with the TestFlight build,
signed in with the demo clinic (`docs/APP_STORE_DENTVIDEO.md` §1.5) and then with one real clinic
that agreed to test. Use the newest iOS on one phone and, if available, iOS 18 (the minimum) on an older or
small phone (SE or mini).

### Manual test script (real device, about 30 minutes)

Write "ok" or what happened next to each step.

1. **Install and first start.** Install from TestFlight. Open: the sign-in screen shows, no
   crash, no prices, no "subscribe" anywhere.
2. **Wrong password.** Sign in with a wrong password: the sentence says email and password do
   not match. No crash, the keyboard can be dismissed.
3. **Forgot password.** "Forgot your password?" → Send link: the email arrives; the link opens
   dentvideo.com/reset; a new password works in the app.
4. **Sign in.** Correct password: the notification explanation appears once; tap "Allow
   notifications", then allow in the iOS prompt.
5. **This week.** The week, clinic name, progress, cards with pictures. Pull down to refresh.
   Scroll fast: no stutter, posters do not flicker.
6. **Watch.** Open a ready video: the poster shows, then the video plays with sound, also with
   the silent switch on. Full screen works. Back.
7. **Needs a look.** Open a flagged video: the note is in the app's language and readable.
8. **Approve.** Approve: a light tap is felt, the state changes to Approved, "Post this video"
   appears. Undo works. Approve again.
9. **Decline.** Decline another with a note; check on dentvideo.com (web app) that the note and
   the decision arrived. Undo.
10. **Approve all.** On a week with several ready videos: "Approve all ready (n)" → confirm →
    the notice says how many; flagged videos stay undecided.
11. **Post to Instagram.** On an approved video: Post this video → Save video and copy text →
    allow Photos (add only). "Saved to Photos. Text copied." Tap "Open Instagram": Instagram
    opens (on the new post with the video where Instagram supports it, otherwise at its home);
    create a Reel with the newest video, paste the caption: the text and hashtags are complete.
    Do not publish unless it is the clinic's own test account. "More apps…" → Save to Files: the
    file is named like the web's download (`<clinic>-<week>-<number>-<title>.mp4`), not a code.
12. **Post to TikTok.** Same with "TikTok & Shorts" and "Open TikTok": TikTok opens; paste: the
    short text with three hashtags.
13. **Photos refused.** iOS Settings → DentVideo → Photos → None. Post again: the sentence
    explains, "More apps…" still offers Save Video. Set Photos back.
14. **Posted tick.** Tick "Posted on our accounts": the card says Posted; the web shows it too.
15. **Reminders.** Settings → Posting reminders on, "at each video's suggested time". Change one
    approved video's time to a few minutes ahead if possible (or use a custom time): the
    reminder arrives; tapping it opens that video.
16. **Push.** Owner triggers the week-ready notice for the demo clinic
    (`POST /api/internal/dentvideo/notify`, `docs/APP_STORE_DENTVIDEO.md` §8). The push arrives
    with the app closed and with it open (banner); tapping opens the week. Turn "Week is ready"
    off in Settings and trigger again: no push (the email still comes).
17. **Universal link.** From the "your week is ready" email (or Notes), tap a
    `https://dentvideo.com/app` link: the app opens (not Safari) on the week.
18. **Record.** Record tab → Record with this card → allow camera and microphone. The card is
    readable while recording, hide/show works, the front/back switch works. Record 20 seconds,
    watch the take (picture upright, sound in sync), "Use this take".
19. **Background upload.** Record a 2-minute take on mobile data, "Use this take", then lock the
    phone immediately for 3 minutes. Unlock: the upload finished (or continues) and the clip
    reaches "We're editing your clip"; it appears on the web.
20. **Upload interrupted.** Start another upload, turn on airplane mode: it says interrupted;
    turn it off, Try again: it completes.
21. **Camera refused.** iOS Settings → DentVideo → Camera off: Record shows the explanation and
    "Open Settings" goes to the right page.
22. **Settings.** Change the city and the closing line, Save: "Saved". Check on the web. Try a
    closing line the market rules refuse: the server's sentence shows, nothing is saved.
23. **Offline.** Airplane mode, close the app fully, open it: the saved week shows with the
    offline note; approved videos play from the phone; approving says "No connection".
24. **Languages.** iOS Settings → DentVideo → Language: German, Arabic (right to left), Japanese:
    the app follows; videos keep the clinic's video language. Back to the phone's language.
25. **Largest text.** iOS Settings → Accessibility → Display & Text Size → Larger Text → the
    largest size: every screen is usable, buttons reachable, nothing cut off.
26. **VoiceOver.** Turn VoiceOver on: the week, a video, Approve and Post can be done by ear;
    every button says what it does; the order follows the screen.
27. **Dark mode.** Switch to dark: every screen readable, no white flashes.
28. **Sign out.** Settings → Sign out → confirm: back to sign-in; signing in again works and no
    previous clinic data shows before it.
29. **Voices.** Settings → Videos: both cards show; "Listen" plays a short sample (sound on, also
    with the silent switch on), "Stop" ends it, the other card's Listen stops the first. Choose
    the other voice, Save: "Saved". Change the video language: the sample sentence changes; for
    Italian or Portuguese the cards have no Listen and say there is no sample yet. A Spanish
    clinic in the Americas (for example a Mexico test account) hears the Latin American voices,
    a Spanish clinic in Spain the Castilian ones (the same sentence under the cards).
30. **Second language** (Practice account). Settings → Second language → pick one, Save: "Saved…";
    the web shows the same choice. Pick "None", Save: removed. On a Starter account the row is not
    there. After the next week is made: each video's version is listed right under it with
    "<Language> version", plays, approves and posts on its own.
31. **Delete account** (only on a throwaway test account): Settings → Delete account → the
    button stays off until the clinic name is typed; Cancel works; delete → signed out; the
    account is gone on the web.
32. **Logo colours** (new test account, "See it with your logo"): pick a strongly coloured image
    in Display P3 from Photos (a photo taken with the iPhone camera is one, e.g. of the printed
    logo). After the first week is made, the logo's colours in the video match the picture on the
    same phone (no shift towards dull or brighter). A logo uploaded on the web
    that is a white mark (its background removed there) shows on a dark chip in the app's
    preview, not as an empty white square.

### Crash-free and stability

- [ ] No crash in the manual pass. App Store Connect → TestFlight → Crashes: zero for this build
      after the internal testers' use (at least 3 days or 20 sessions, whichever is later).
- [ ] Xcode Organizer → Crashes and Energy: nothing for this build.
- [ ] TestFlight feedback read and answered; every reproducible defect has a fix or an issue.

### External test group

- [ ] Beta App Review information filled in (contact, demo account, the notes from
      `docs/APP_STORE_DENTVIDEO.md` §2); "What to Test" written.
- [ ] Testers are clinics that already have a DentVideo account and agreed to test. No public
      link.

## Gate 3: before App Store submission

Everything in gates 1 and 2, plus:

- [ ] External testers used the build for at least a week (one Monday delivery cycle), crash-free
      users 100% in App Store Connect, no open blocking feedback.
- [ ] The build submitted is the build that passed gate 2 (same build number), or a new build
      that passed gates 1 and 2 again.
- [ ] Demo account checked the day before: signs in, active plan, a ready week with at least one
      ready and one "needs a look" video, recording included.
- [ ] Metadata in eight languages from `docs/APP_STORE_DENTVIDEO.md` §3; no "best", "#1",
      prices or outcome claims; Support, Marketing and Privacy URLs open.
- [ ] Screenshots: the artifact `dentvideo-appstore-screenshots` of the final CI run (job
      `store-frames`, seven per language), iPhone 6.9" in eight languages and iPad 13" in English,
      each looked at (`_sheets/` shows a whole language at once); demo clinic only.
- [ ] App Privacy answers match `PrivacyInfo.xcprivacy` and §5 of the App Store doc; the privacy
      policy mentions the push token.
- [ ] Age rating questionnaire answered as in §4.
- [ ] Pricing Free download; the two subscriptions (Starter, Practice) created as in
      `docs/APP_STORE_DENTVIDEO.md` §1.4, each with the paywall review screenshot; availability set.
- [ ] Review notes pasted (§2 / `APP_STORE_LISTING_DENTVIDEO.md` §5), with the second
      (no-plan) account for the sandbox purchase.
- [ ] "Manually release this version" selected, so the owner decides the moment after approval.

After approval

- [ ] Install from the App Store on a clean phone, sign in, open a video, post one test video to
      the clinic's own test account. Then release.
- [ ] Watch App Store Connect crashes and the support inbox daily for the first week.

---

## Sahibin App Store Connect ve RevenueCat adımları (Türkçe)

Bu bölüm yalnızca sizin (sahibin) tarayıcıda, iki adımlı doğrulamayla yapacağınız tıklamalardır.
Hiçbir ajan App Store Connect'e ya da RevenueCat'e bir şey göndermez; incelemeye gönderme kararı
yalnızca sizindir. Metinlerin hepsi `docs/APP_STORE_LISTING_DENTVIDEO.md` içindedir (her kod
bloğunun sağ üstünde kopyalama düğmesi var). Sırayla yapın; bir adım olmadan sonraki çalışmaz.

**Durum (2026-12-02):** Ajanların kullanabildiği RevenueCat anahtarı yalnızca "Clearial" projesini
görüyor; DentVideo projesi yok ya da bu anahtara kapalı. Clearial'a dokunulmadı. App Store
Connect kaydının durumunu buradan göremiyoruz; aşağıdaki A1'de siz kontrol edin.

### A. App Store Connect (appstoreconnect.apple.com)

1. **Sözleşmeler.** Business (İş) → Agreements → "Paid Apps" sözleşmesi **Active** olmalı. Değilse
   vergi ve banka bilgilerini doldurun; son "Accept / Kabul" tıklaması sizindir.
2. **Uygulama kaydı.** Apps → **+** → New App. Platform: iOS · Name: `DentVideo` · Primary
   Language: English (U.S.) · Bundle ID: `com.bulsulabs.dentvideo` · SKU: `dentvideo-ios` · User
   Access: Full Access. (Kayıt zaten varsa bu adımı atlayın; başka bir uygulamanın kaydına dokunmayın.)
3. **App Information** (sol menü):
   - Category: Primary **Business**, Secondary **Photo & Video**.
   - Content Rights: "Does not contain, show, or access third-party content".
   - Age Rating → Edit: `APP_STORE_LISTING_DENTVIDEO.md` §1 tablosundaki cevaplar (Medical or
     Treatment Information: **Frequent**; Unrestricted Web Access, User-Generated Content,
     Messaging, Advertising: **No**). Regulated Medical Device sorusu: **No** (ABD, AB/AEA, BK).
   - Her dil için (Localization menüsünden dil ekleyin: Turkish, German, Spanish (Spain), French,
     Japanese, Arabic, Polish): Name `DentVideo`, Subtitle = §2'deki `subtitle` bloğu,
     Privacy Policy URL = §1 URL tablosu.
4. **Fiyat:** Pricing and Availability → Price: **Free** (uygulamanın kendisi ücretsiz; planlar
   abonelik). Availability: DentVideo'nun hizmet verdiği ülkeler.
5. **Abonelik grubu.** Monetization → Subscriptions → Subscription Groups **+** → Reference Name
   `DentVideo`. Grubun "App Store Localization" kısmına her dilde Display Name `DentVideo`,
   "App Name Display Options": Use App Name.
6. **İki abonelik** (grubun içinde **+** Create):

   | Alan | Practice | Starter |
   |---|---|---|
   | Reference Name | Practice monthly | Starter monthly |
   | Product ID | `dentvideo_practice_monthly` | `dentvideo_starter_monthly` |
   | Subscription Duration | 1 Month | 1 Month |
   | Grup içi seviye (Level) | **1** (üstte) | **2** |
   | Family Sharing | Kapalı | Kapalı |
   | Display Name / Description (her dil) | §4 `iap.practice.name` / `iap.practice.desc` | §4 `iap.starter.name` / `iap.starter.desc` |
   | Review Information → Screenshot | CI artifact `dentvideo-screens-store` → `phone/en/paywall.png` | aynı görsel |
   | Review Notes | "Same review notes as the app version." | aynı |

   Introductory Offer, Promotional Offer, Offer Codes, Win-back: **hiçbiri** (indirim ve deneme yok).
   Product ID'ler kodla birebir aynı olmalı (`web/src/lib/dentvid/apple-billing.ts`); bir harf
   farkı satın almayı bozar.
7. **Fiyatlar** (her abonelik → Subscription Prices → Add Subscription Price). Kaynak
   `web/src/lib/dentvid/pricing.ts`; karar (2026-11-17): **aynı rakam**, Apple'ın en yakın fiyat
   noktası, vergi dahil. Önce temel ülke ABD seçilir, Apple diğerlerini doldurur; sonra aşağıdaki
   ülkeleri **elle** düzeltin. Kaydetmeden önce seçtiğiniz kesin rakamları bu tabloya yazın:

   | Mağaza | Web fiyatı | Seçilecek Apple noktası (sırayla) | Seçilen (siz yazın) |
   |---|---|---|---|
   | ABD (temel) | Starter $49 · Practice $79 | $49.00 / $79.00 listede varsa o; yoksa $48.99 / $78.99 | |
   | Euro ülkeleri (DE, FR, ES, IT, NL, BE, AT, IE, PT, FI, GR, LU, SK, SI, EE, LV, LT, MT, CY, HR) | €49 · €79 | €49.00 / €79.00 varsa o; yoksa €48.99 / €78.99. Her ülkede ayrı ayrı; ABD'den otomatik çevrimi kabul etmeyin | |
   | Türkiye | 1.490 TL · 2.490 TL | 1.490,00 / 2.490,00 TL varsa o; yoksa en yakın (ör. 1.499,99 / 2.499,99 TL) | |
   | Diğer tüm ülkeler | (USD liste) | Apple'ın ABD fiyatından otomatik eşitlemesi | |

   Not: App Store fiyatı AB'de ve Türkiye'de KDV dahildir, web fiyatı KDV hariçtir; aynı rakam
   seçildiği için uygulama oralarda webden biraz ucuz olur (bilerek kabul edildi). Apple'ın
   komisyonu fiyata eklenmez.
8. **Billing Grace Period:** Subscriptions sayfasında **On** (aylık plan için Apple'ın sunduğu süre).
9. **In-App Purchase anahtarı (RevenueCat için):** Users and Access → Integrations → In-App
   Purchase → **+** → anahtarı indirin (.p8 yalnızca bir kez iner). Key ID ve Issuer ID'yi not
   edin. Dosyayı hiçbir sohbete, e-postaya, depoya koymayın; doğrudan RevenueCat'e yükleyin (B2).
10. **Sürüm sayfası (iOS App → 1.0 Prepare for Submission)**, her dil için `APP_STORE_LISTING_DENTVIDEO.md` §2:
    Promotional Text, Description, Keywords, Support URL, Marketing URL; Version `1.0`; Copyright
    `2026 BLS AI AUTOMATION DOO`. What's New 1.0'da istenmez (TestFlight "What to Test" için kullanın).
11. **Ekran görüntüleri:** GitHub → Actions → "iOS DentVideo" → son yeşil koşu → Artifacts →
    `dentvideo-appstore-screenshots` indirin. Her dilde "iPhone 6.9" Display" alanına
    `<dil>/1-…png` … `7-…png` sırasıyla; "iPad 13" Display" alanına `ipad-en/` (yalnızca English,
    diğer diller İngilizce iPad setini kullanır). `_sheets/` klasörünü yüklemeyin.
12. **App Privacy:** `APP_STORE_DENTVIDEO.md` §5 tablosu (Tracking: No; Purchase History ve User ID
    dahil). Gizlilik politikasına iPhone uygulaması paragrafı eklenmeden göndermeyin (aşağıda D).
13. **App Review Information:** Sign-in required: `appreview@dentvideo.com` ve parolası (sunucuda
    `/root/dentvideo-appreview.pw`, `APP_STORE_DENTVIDEO.md` §1.5). Notes: `APP_STORE_LISTING_DENTVIDEO.md`
    §5 `review.notes` bloğu; içindeki `<PASSWORD 2>` yerine ikinci hesabın parolasını **yalnızca App
    Store Connect'te** yazın. Contact: adınız, e-postanız, telefonunuz (+ ile).
14. **Build:** TestFlight'tan bu sürümün build'ini seçin (yalnızca bu kontrol listesinin 1. ve 2.
    kapısını geçmiş build). "In-App Purchases and Subscriptions" bölümünde iki aboneliği bu sürüme
    ekleyin (ilk abonelikler bir uygulama sürümüyle birlikte incelenir).
15. **Version Release:** "Manually release this version".
16. **Add for Review / Submit:** yalnızca bu listenin 3. kapısı tamamen işaretlendiğinde ve sizin
    açık kararınızla.

### B. RevenueCat (app.revenuecat.com)

1. **Projects → + New project** → adı `DentVideo` (Clearial'ı ve ClipForge'u kullanmayın, değiştirmeyin).
2. **Apps & providers → + New → App Store**: App name `DentVideo`, Bundle ID
   `com.bulsulabs.dentvideo`; A9'daki In-App Purchase anahtarını (.p8, Key ID, Issuer ID) yükleyin;
   isterse App Store Connect API anahtarı ve App-Specific Shared Secret (App Store Connect →
   uygulama → App Information → App-Specific Shared Secret).
3. **Product catalog → Products → Import** (ya da + New): `dentvideo_starter_monthly`,
   `dentvideo_practice_monthly`.
4. **Entitlements → + New**: identifier `starter` → Attach `dentvideo_starter_monthly`;
   identifier `practice` → Attach `dentvideo_practice_monthly`. (Bu adlar koddadır; değiştirmeyin.)
5. **Offerings → + New**: identifier `default`, description "Starter and Practice monthly".
   İçine iki paket: **Custom** identifier `starter_monthly` → `dentvideo_starter_monthly`;
   **Custom** identifier `practice_monthly` → `dentvideo_practice_monthly`. `default` offering'i
   **Current** yapın.
6. **Integrations → Webhooks → + Add**: URL `https://dentvideo.com/api/dentvideo/revenuecat/webhook`;
   Authorization header: yeni rastgele bir değer (en az 32 bayt, ör. Mac'te `openssl rand -hex 32`);
   aynı değeri Coolify'da web uygulamasına `DENTVID_REVENUECAT_WEBHOOK_AUTH` olarak girin; ortam:
   production + sandbox; olaylar: hepsi. "Send test event" → 200 beklenir.
7. **Project settings → General → Transfer behavior:** "Keep with original App User ID".
8. **API keys:** App Store uygulamasının **public** anahtarı (`appl_…`) → GitHub → Bulsulog-art/clipforge →
   Settings → Secrets and variables → Actions → `REVENUECAT_PUBLIC_KEY`. Gizli anahtar (`sk_…`)
   asla uygulamaya ya da bu secret'a girmez; yalnızca isterseniz worker'a
   `DENTVID_REVENUECAT_API_KEY` olarak (gece eşleştirmesi), `DENTVID_REVENUECAT_RECONCILE=on` ile.

### C. Sunucu ve veritabanı (Coolify, Liman)

1. `supabase/liman/0026_dentvid_apple_billing.sql` ve `0031_dentvid_practice_second_language.sql`
   uygulanmış olmalı (her dosyanın sonundaki kontrol sorguları geçmeli).
2. Web: `DENTVID_REVENUECAT_WEBHOOK_AUTH` (B6), `DENTVID_IAP_SANDBOX_ALLOW_EMAILS` = ikinci inceleme
   hesabı (`appreview.purchase@dentvideo.com`; önce uygulamada 6 haneli kodla adresi doğrulayın).
3. Bu dalın web değişikliği (`POST /api/dentvideo/mobile/v1/second-language`, mobil slot düzeltmesi)
   canlıya çıkmış olmalı; yoksa uygulamadaki "İkinci dil" kaydı hata der.
4. İncelemeden bir gün önce demo haftasını güncel haftaya taşıyın (`APP_STORE_DENTVIDEO.md` §1.5'teki SQL).

### D. Web sayfaları (8 dil, göndermeden önce)

1. `/privacy`: iPhone uygulaması paragrafı (bildirim jetonu, Apple ödemesi, RevenueCat):
   `APP_STORE_LISTING_DENTVIDEO.md` §3'teki İngilizce öneri. Bugün sitede yok.
2. `/terms`: "App Store abonelikleri" bölümü (Apple faturalar, iptal Apple Hesabı ayarlarından,
   iade Apple'ın süreciyle). Bugün yalnızca web ödemesi anlatılıyor.
