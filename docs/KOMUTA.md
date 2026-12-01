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

## 2. State (measured)

| Area | State | Measured |
|---|---|---|
| Coolify apps | airecepsionist, bulsulabs, bulsulabs-studio, clipforge-web, clipforge-worker, dijitaldavetiye, songgift all `running:healthy`; n8n and Umami healthy; `coz` has no health check | Coolify API, 2026-12-01 |
| VPS | Heavy CPU steal: a web deploy takes ~80 min, worker ~95 min. Fix is a provider ticket or a bigger box (owner, paid) | deploy timings, 2026-11-30 |
| Text AI | DentVideo and ClipForge text runs on Claude (ANTHROPIC_API_KEY set, LLM_PROVIDER unset); narration on OpenAI | Coolify env names, 2026-12-01 |
| DentVideo web | Live, security rounds N1–N5 done, ClipForge Dodo ledger (0028) applied | 2026-11-30 |
| DentVideo iOS | App record + review demo exist; IAP server side on main; 0026 applied (see §5); iOS paywall in progress (branch `claude/dentvideo-ios-iap`) | 2026-12-01 |
| SongGift | Built, running on Coolify at an sslip.io address only (blocked by Crnogorski Telekom, no TLS); launch-readiness branch in progress | 2026-12-01 |
| Clinics | 6 clinic rows on Liman, 1 is the App Review demo; paying status of the other 5 not yet verified | Liman, 2026-12-01 |

## 3. Ads plan (research 2026-12-01, sources in the research note)

- TikTok cannot run at $20/day: campaign minimum $50/day, ad group $20. TikTok waits until the budget is $50+.
- First $20/day goes to **SongGift on Meta** (Instagram/Facebook), one sales campaign, 3 short videos
  labelled as AI-made, one country, 14 days (≈ $280). Stop rules: no sale and CTR < 1% after $100 →
  new creatives; day 7 cost per purchase > 1.5 × margin → stop; day 14 cost per purchase > margin → stop.
- Pre-conditions: public domain with TLS, purchase event tracked, and Dodo OK for AI songs (Dodo lists
  "mass-generated AI content marketed as personalized" as restricted; the Dodo account also carries
  DentVideo's payments, so a ban would hit both).
- DentVideo and AI Receptionist: no paid ads at this budget (dental CPC ≈ $7.85); sales by approved email.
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
- VPS decision (ticket or bigger box).
- "Start" for any ad campaign, with its daily budget.

## 6. Log

- 2026-12-01: command sheet created; 0028 (ClipForge Dodo ledger) applied; research on ads done;
  SongGift readiness and DentVideo iOS paywall started on branches.
