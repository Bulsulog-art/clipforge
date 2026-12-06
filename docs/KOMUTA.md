# Bulsu Labs portfolio: command sheet

One page that says what every product is, what state it is in, what the team does next and what only
the owner can do. The `portfolio-director` agent reads it at the start of every run and updates it at
the end. Facts here carry a date and how they were measured; an undated claim is not a fact.

Owner: Berke (answer in Turkish). Company: "BLS AI AUTOMATION" DOO PODGORICA (brand Bulsu Labs).

## 1. Order of work (decided 2026-12-01)

Six products at once meant none of them got finished. Until one of them earns steadily:

| Rank | Product | Role | Rule |
|---|---|---|---|
| 1 | **DentVideo** (dentvideo.com, iOS app) | Main revenue: recurring $49/$79 a month per clinic | Most of the engineering time. Goal: first 3 paying clinics, then the iOS app with in-app subscriptions. |
| 2 | **SongGift** (repo `Bulsulog-art/songgift`) | Fast consumer test: personalised AI gift song, one-time purchase via Dodo | Make it sellable; ads only after a public domain and Dodo's written OK (policy risk below). |
| 3 | AI Receptionist (airecepsionist.bulsulabs.com) | B2B, €500/month | Bug fixes only; sales by personal contact. |
| frozen | ClipForge, Digitally Invite, AuraGlow, Clearial, Telve, Studio | | Bug and security fixes only, no new features, until rank 1 or 2 earns. |

## 1a. Product direction (owner, 2026-12-06)

The owner's words, in short: the product sells if it works very well; video and content quality come
first; a clinic that pays must be able to do what it wants, with choices instead of videos it had no
say in.

- **Quality first.** Work that raises the quality of the videos and the app ranks above new channels
  and new features. The gates in `docs/KNOWN_MISTAKES.md` and `docs/QUALITY.md` are not loosened to
  ship faster.
- **Customer control with an AI default.** Every choice has two paths: "DentVideo chooses" (the
  default, nothing to set up) and "I choose". State on 2026-12-06 (branch `claude/customer-control-dec06`,
  not live until its PR is merged and deployed, and Liman 0039 is applied):
  - Topics: who chooses (auto, or the clinic's own topics first, up to 5 a week), a list of topic
    ideas to pick from, free text, and up to 5 subjects to leave out.
  - Photos: the suggested photos, plus "Show all photos" for the rest of the library.
  - One video: "Ask for a change" re-makes it with the clinic's note (3 a week).
  - Not built: the clinic's own uploaded photos behind a video (needs an image review step; see the
    PR's proposals).
- **A choice never loosens a check.** A topic the clinic picks or types, a photo it swaps and a
  change it asks for go through the same hard rules, reviewers and known-mistake checks as a video
  DentVideo planned by itself. No customer choice may produce a guarantee, an outcome claim or a
  banned word; a request that cannot pass is refused with a reason, and the old video stays.
- **In-app assistant.** An assistant inside the clinic app is being built separately
  (`components/dentvid/assistant*`, `api/dentvideo/assistant*`). It uses the same server functions
  as the screens (topic requests, topic choice, change requests), so it can do nothing the clinic
  could not do by hand and is bound by the same caps and checks.

## 2. State (measured)

| Area | State | Measured |
|---|---|---|
| Coolify apps | airecepsionist, bulsulabs, bulsulabs-studio, clipforge-web, clipforge-worker, dijitaldavetiye, songgift all `running:healthy`; n8n and Umami healthy; `coz` has no health check | Coolify API, 2026-12-01 |
| VPS | 2 vCPU / 8 GB. At 05:29 UTC: load average 34, CPU steal ~70% (vmstat), swap 2.8 of 8 GB used, disk 64/96 GB. Coolify itself ~135% CPU; Liman and a second Supabase stack `nuve` (/opt/nuve-supabase, up since 2026-11-28, owner to confirm what it is) each run Studio + Meta. A web deploy ~75 min, worker ~75 min. The steal is the host being oversold: the fix is a provider ticket or a move to a dedicated-CPU box (owner, paid) | host vmstat/docker stats, 2026-12-01 |
| Text AI | DentVideo and ClipForge text runs on Claude (ANTHROPIC_API_KEY set, LLM_PROVIDER unset); narration on OpenAI until PR claude/no-openai deploys, then ElevenLabs only (needs ELEVENLABS_API_KEY, DPA notice first) | Coolify env names, 2026-12-01 |
| DentVideo web | Live, security rounds N1–N5 done, ClipForge Dodo ledger (0028) applied | 2026-11-30 |
| DentVideo iOS | App record + review demo exist. In-app subscriptions are built on both sides: server (apple-billing/webhook) and iOS paywall (PR #189, merged 2026-11-18). Liman 0025 and 0026 are applied. PR #266 hardens the paywall rule; not compiled yet (no Swift here), it rides the next iOS CI run. Left: RevenueCat project + App Store Connect products (owner's Mac) | Liman + git, 2026-12-01 |
| SongGift | Built, running on Coolify at an sslip.io address only (blocked by Crnogorski Telekom, no TLS); launch-readiness branch in progress | 2026-12-01 |
| Clinics | 6 clinic rows: 1 App Review demo (active), 5 on `trial`, all 5 owned by bulsulabs.com test accounts. No real clinic yet, so no clinic has signed the DPA and text on Claude needs no 30-day notice today. The notice is owed the day a real clinic signs up before the switch is announced | Liman, 2026-12-01 |

## 3. Ads plan (research 2026-12-01, sources in the research note)

- TikTok cannot run at $20/day: campaign minimum $50/day, ad group $20. TikTok waits until the budget is $50+.
- First $20/day goes to **SongGift on Meta** (Instagram/Facebook), one sales campaign, 3 short videos
  labelled as AI-made, one country, 14 days (≈ $280). Stop rules: no sale and CTR < 1% after $100 →
  new creatives; day 7 cost per purchase > 1.5 × margin → stop; day 14 cost per purchase > margin → stop.
- Pre-conditions: public domain with TLS, purchase event tracked, and Dodo OK for AI songs (Dodo lists
  "mass-generated AI content marketed as personalized" as restricted; the Dodo account also carries
  DentVideo's payments, so a ban would hit both).
- DentVideo (owner decision 2026-12-02): Meta, US first, $20/day for 14 days, Traffic optimised for landing page views (never Lead). The first line of the copy, "Dentists:", filters the audience, because Meta cannot target dentists directly. Kill rules: on day 3 an ad with link CTR < 0.5% is paused; on day 14 the test continues only with ≥ 1 paid clinic or 5 qualified sign-ups, and fewer than 80 landing page views means stop. Google Search is deferred. AI Receptionist: no paid ads; sales by personal contact.
- ClipForge / Digitally Invite: Apple Search Ads once they are on the App Store.
- No money is spent until the owner says so for that campaign.

## 4. Who does what

| Work | Agent (`.claude/agents/`) |
|---|---|
| Runs the whole portfolio, writes the owner's report | `portfolio-director` |
| DentVideo revenue team (daily) | `growth-director` and its specialists |
| Ships a branch, applies migrations | `release-manager` (+ skill `liman-migration`, `coolify-release`) |
| Security rounds | `security-auditor` |
| Site/app visual sweep | `ui-qa-inspector` |
| Health, Dodo, DNS, backups | `ops-guardian` |
| App Store, RevenueCat, TestFlight (needs the owner's Mac) | `app-store-operator` |
| SongGift launch | `songgift-operator` |

## 5. Owner-only (the team never blocks on these; it works around them and lists them here)

- DNS for SongGift's public address (`sarki.bulsulabs.com` A → 72.62.39.172, or a purchased domain).
- Mac session for App Store Connect, RevenueCat dashboards, Apple keys (APNs, Admin API), real-iPhone test.
- AI Receptionist: before the next `aires-deploy` from the Mac, `git pull` (Forgejo main now has 98edf08 + 531e768 from this session).
- Coolify: delete unused env vars `OPENAI_API_KEY` (web + worker) and `REVENUECAT_SECRET_KEY` (clipforge-web); the API delete was blocked for the team.
- "Start" for any ad campaign, with its daily budget. The DentVideo US Meta ads are ready (4 files, 10 independent review rounds, last round all four LAUNCH). Setup prompt for Claude in Chrome: `/home/user/dv-preview-sources/meta-ads-2026-12-02/META-KURULUM-TALIMATI.md` (Traffic → landing page views, 2 ad sets × $10/day, 14 days, US 25+, English, Advantage+ creative enhancements off, AI label on Ad A). It stops before "Publish".
- GitHub → Settings → Actions → General: allow scheduled workflows. The outside uptime probe (`dentvideo-uptime.yml`) has had 0 scheduled runs since it merged on 2026-12-01, even after the cron was moved to `4-59/10`; a manual run passes.
- Coolify: set a worker memory limit (about 6 GB) and turn on notifications.
- Cloudflare R2: renew the backup key (backups currently stay on the VPS only); check Hostinger's weekly VPS backups.
- ElevenLabs: move to Pro before the 3rd Practice or the 10th Starter clinic (Creator covers about 4 Practice or 13 Starter).
- Real-iPhone test: Instagram in-app browser and the consent bar; listen to the Latin American Spanish voices (Ninoska, Enrique).
- One internal paid end-to-end purchase test (approve the spend).
- App Store Connect and RevenueCat: the steps in `docs/IOS_RELEASE_CHECKLIST.md` ("Sahibin App Store Connect ve RevenueCat adımları"). Nothing is submitted without the owner.

## 6. Log

- 2026-12-02 night → noon (live: worker and web 854a36f, then dacc622): every change below passed independent review before it shipped; spend $0.
  - Shipped:
    - Backgrounds round 2 (#301).
    - Polish (#303): download names, 44 px taps, German hyphenation, Arabic font CLS.
    - iOS Practice parity, App Store listing and screenshots (#296). Its web part is the mobile second-language route; the app itself was not submitted.
    - Logo pipeline (#299, 7 rounds, 5 independent reviews). Any upload is read within hard limits: 16 MP, a 16384 px side, crafted headers and decompression bombs refused, every logo ffmpeg capped at 1.2 GB with a 20 s timeout and a once-per-process self-check. The plate decision is stored in the file and in `logo_quality`, colour profiles are kept, and the owner is alerted for unusable logos. Liman 0032 applied: 0 violations, the guard trigger is on, and a quality without a score is refused.
    - Backgrounds round 3 (#305, 4 rounds). 17 real Pexels photos, 3 retired. 13 samples re-rendered with their audio offset fixed to 0 ms. Instrument photos open only on a strong treatment signal (0 of 148 fail-safe cases, 0 violations in 104,748 probe calls). Stock rooms are never in the last slot, and the landing shots were re-captured.
  - Security: ClipForge branding `logo_path` hotfix (#308). Any signed-in user could read or delete any object in clipforge-faces through `/api/branding`. Both databases had 0 branding rows, so nothing leaked. The DB guard 0033 is written but not applied.
  - Money: the ClipForge trend cron paid for 10 Claude calls on every worker start, and its table lookup used a wrong column (#304, #306). Verified live: "trend snapshots fresh, nothing to build".
  - AI Receptionist: the Coolify health check was found off and turned back on (10 s); it takes effect at the next deploy.
  - Meta ads: 4 final files after 10 gate rounds. The setup prompt is in section 5. Ads optimise for landing page views, not Lead.
  - Not done: 0033 (apply after its own check, on both Liman and the cloud project); the uptime schedule (owner, Actions settings); the Remotion AAC path delays narration by 42.7 ms (LOW, below EBU R37; needs an impulse test before a fix).

- 2026-12-02 00:30: live (worker 7184a4e, web b91a763): Meta pixel 2476142652913902 consent-first (#286, 0029 applied), ops hardening + outside uptime probe + ElevenLabs quota warning (#287), clinic voice choice with 16 samples (#288, 0030 applied), US week quality fixes KM-75..84 (#290), journey fixes incl. in-app browser downloads, compact consent bar, required country (#291). Dodo webhook now subscribed to all 16 handled events. Meta: business DentVideo, ad account 1820475019223598 (USD, NY), page 1569678299552883, domain verified. Ads: US first, ~$20/day for 14 days, Lead objective; waits for owner "start". Open owner items: R2 backup key (401, backups only on the VPS), ElevenLabs plan before ~10 paying clinics, Coolify notifications/worker memory limit/remove OPENAI_API_KEY, listen to voice samples, real-phone test (Instagram in-app, consent bar), one internal paid end-to-end run.

- 2026-12-01: owner decision — cold email goes to Turkey (Turkish-speaking businesses) only; no new foreign-market campaigns. Measured in Instantly (all time): 27,731 sent, 466 replies, 142 opportunities; the foreign UGC/catch-all campaigns (US, UK, CA, AU, India, Gulf) had ~0 replies. The one still-active foreign campaign (zeynep-catchall-test-US) was paused; the foreign DentVideo drafts (EN-UK, DE, FR, ES, PL, JA, AR) stay unlaunched. Hostinger Reach is a newsletter tool for opted-in lists, not a replacement for Instantly. Keep the bulsulabs.com mailbox out of cold campaigns (protects the main domain).

- 2026-12-01 noon: VPS upgraded to Hostinger KVM 4 (4 vCPU, 15 GiB, swap 0 B after upgrade; CPU steal still 8–55% in a 10 s sample). An AI Receptionist build took 6 min (worker builds took ~80 min before). Next: measure one week of renders; move to KVM 8 or a second (render) server if RAM or render time runs short. The "nuve" Supabase stack is Digitally Invite's database. AI Receptionist: production code lives in Forgejo on the VPS (git.bulsulabs.com, Coolify deploys from it), ~275 commits ahead of GitHub; the security round was ported onto it (98edf08, live), migration 0051 applied (0 violations before/after, 4 triggers), GitHub PR airecepsionist#2 mirrors it. ClipForge iOS CI on main green (run 46637864282). Owner wants a plan for selling AI Receptionist beyond email: plan together.

- 2026-12-01 morning: live (worker 0d623be, then web): render review fixes (#281: stock clips with people/food refused, sign-off name once, Japanese narration on eleven_v3, katakana line breaks) and the TR/JA follow-up (#282: one addressee per card, topic fidelity check, native hook rating, Japanese headings no longer split an ending like こうしま/しょう). Eval after the reviewer change: tr,de,en ready 92%, hook 3.82, voice 3.36 ($1.98). SongGift security fixes (songgift#2) live. Worker and deep health all ok (supabase, redis, anthropic, elevenlabs). A worker build takes ~80 min on this VPS (CPU steal ~70%), which is why only one deploy runs at a time.

- 2026-12-01 night: shipped (web + worker live): ClipForge upload/purchase/first-result fixes (#270, #272), Claude clip selection (#271, live eval 100/100 at ~$0.01/job), credit economics (#276), DentVideo app UX + faster /app (#274), script quality (#275, #278; Sonnet kept after a model comparison), ElevenLabs voices (#268) and no OpenAI (#273), iOS builds verified on CI (#266, #277, #279). SongGift launch readiness (songgift#1) live; security fixes songgift#2 waiting for deploy. AI Receptionist security PR airecepsionist#1 (one HIGH: HTML injection in emails) waits for the owner's aires-deploy, because production runs a commit not on main. ClipForge funnel measured: 179 sign-ups → 4 got clips → 0 purchases (cause: uploads capped at 10 MB / 50 MB, clips needed ≥25 s, paywall before value).

- 2026-12-01: verified 0025/0026 already applied (docs were stale); 5 trial clinics are internal tests; PR #266 (paywall guard) opened.

- 2026-12-01: command sheet created; 0028 (ClipForge Dodo ledger) applied; research on ads done;
  SongGift readiness and DentVideo iOS paywall started on branches.
