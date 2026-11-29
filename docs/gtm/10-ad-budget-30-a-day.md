# 10 Where to spend US$30 a day on ads

## Özet (Türkçe, sahibi için)

1. Karar: günde 30 USD (ayda yaklaşık 900 USD) **DentVideo** için **Google Arama** reklamına gitsin. Meta, TikTok ve Apple Ads şimdilik kapalı kalsın.
2. Neden Google: Manuel TBM ile çalışır, öğrenme dönemi için dönüşüm sayısı istemez. Takip kodda hazır (`dv_signup`, `dv_paid`) ve içe aktarmaya hazır kampanya paketi doğrulanmış durumda.
3. Neden Meta değil: Meta haftada yaklaşık 50 dönüşüm istiyor. Kayıt için bu günde yaklaşık 161 USD, ödeme için yaklaşık 1.071 USD demek. Ayrıca sağlık sitelerine kısıtlama riski var ve sitede piksel yok (bilinçli olarak).
4. Neden TikTok değil: TikTok bütçenin hedef maliyetin 10 katı olmasını istiyor (kayıt için günde 225 USD). Sitede TikTok ölçümü de yok.
5. Neden ClipForge değil: uygulamanın App Store bağlantısı hâlâ yer tutucu (`id0`), kodda Apple Ads ölçümü (AdServices) yok ve haftalık 5,99 USD fiyatla bir ödeyen kullanıcının maliyeti büyük ihtimalle geri dönmüyor.
6. Bütçe dağılımı: Türkiye 6 USD, Almanya+Avusturya 16 USD, ABD 8 USD (ABD yalnızca ücretsiz Keyword Planner kontrolünü geçerse açılır; geçmezse bu 8 USD harcanmaz).
7. Hedef maliyet (ödeyen klinik başına): TR 85 USD, DE 160 USD, ABD 145 USD. Her pazar yaklaşık 2,7 ayda kendini geri öder.
8. Durdurma: 560 USD harcanır ve hiç ödeme gelmezse tüm reklamlar durur. Kayıt başı maliyet hedefin 2 katını geçerse (80 tıklamadan sonra) o pazar durur.
9. Büyütme: bir pazarda hedef maliyetin altında en az 3 ödeyen klinik olursa o pazarın bütçesi haftada %20 artar. Günde 30 USD'nin üstü her zaman sizin onayınızla.
10. Önce yapılacaklar: Google Ads hesabı (EUR, Podgorica), reklamveren doğrulaması, iki dönüşüm işlemi, iki gerçek ödeme testi ve iadesi, CSV bütçelerinin yeni rakamlarla güncellenmesi. Hiçbir harcama sizin onayınız olmadan başlamaz.

---

Research date: 2026-11-29. This is a research document: nothing here creates, changes or spends on an ad account.
Every spend needs the owner's explicit approval (CLAUDE.md, "Money"). Platform help pages are primary sources.
Practitioner and vendor data are marked **(secondary)**; treat them as directional. Numbers we worked out ourselves
say **(derived)** and show the arithmetic. Repo files are cited by path.

## 1. The answer

**Product: DentVideo. Channel: Google Search. Budget: US$30/day, about US$900 for 30 days.**

| Rank | Option | Verdict | One-line reason |
| --- | --- | --- | --- |
| 1 | Google Search for DentVideo (TR + DE/AT, US gated) | **Do this** | Works at US$30/day with Manual CPC, tracking is built, high intent |
| 2 | TikTok for DentVideo | Not now | Needs about US$225/day for sign-ups and has no tracking yet |
| 3 | Meta for DentVideo | Not now | Needs about 50 conversions a week, health restrictions, no pixel by design |
| 4 | Apple Search Ads for ClipForge iOS | No | App not confirmed live, no ad attribution in the code, weak payback |
| 5 | TikTok for ClipForge | No | 10x CPA rule, no tracking, inconsistent prices between web and app |

AI Receptionist (airecepsionist.bulsulabs.com) and Digitally Invite (digitallyinvite.com) are not ranked. The brief
said to use only what their public sites say, and neither site could be read from this session (both hosts are
outside the session's network allowlist; a web search found no indexed pages for either). Re-check them once the
hosts are allowed.

## 2. The numbers each option has to clear

### 2.1 Product price and payback

| Product | Price | Source |
| --- | --- | --- |
| DentVideo Starter / Practice | US$49 / US$79 a month (€49 / €79, 1.490 / 2.490 TL), monthly, cancel anytime | `web/src/lib/dentvid/pricing.ts`, CLAUDE.md |
| ClipForge iOS Plus | US$5.99 a week, US$14.99 a month, US$59.99 a year (RevenueCat product ids `clipforge_plus_weekly`, `_monthly`, `_yearly`) | `ios/ClipForge/Views/PlansView.swift`, `ios/ClipForge/Views/OnboardingView.swift`, `docs/CREDITS_IAP_SETUP.md` |
| ClipForge iOS credit packs | US$9.99 / US$19.99 / US$49.99 | `docs/CREDITS_IAP_SETUP.md` |
| ClipForge web | README says "Free / $29 / $79 / $199 monthly", which does not match the app | `README.md` |

DentVideo unit economics already worked out in the repo (`docs/gtm/dentvideo/ads/ads-plan.md`, section U16, at
today's prices, 70/30 Starter/Practice mix, fees and COGS included):

| | US / rest of world | Euro area (DE/AT) | Türkiye |
| --- | --- | --- | --- |
| Gross profit per clinic per month | US$53.3 | US$58.9 | US$31.7 |
| Target CAC (cost per paying clinic) | US$145 | US$160 | US$85 |
| Ceiling CAC (only once month-2 churn is under 8%) | US$220 | US$245 | US$130 |
| Payback at target CAC (derived: CAC / gross profit) | 145 / 53.3 = 2.7 months | 160 / 58.9 = 2.7 months | 85 / 31.7 = 2.7 months |

The Google conversion value in code is `dv_paid` = US$150 (US$100 for Türkiye), described as "roughly the target
cost per paying clinic" (`web/src/lib/dentvid/ad-conversions.ts`). It sits between the U16 targets and is used for
bidding only, not for the kill rules below.

ClipForge payback (derived): a weekly subscriber nets US$5.09 after Apple's 15% small-business commission
(`docs/CREDITS_IAP_SETUP.md`). Median revenue per install across subscription apps was US$0.31 in RevenueCat's 2025
report, and median download-to-paid was 2.2% for freemium apps and 12.1% for hard paywalls
([Subscription Insider summary of RevenueCat 2025](https://subscriptioninsider.com/article-type/news/revenuecats-state-of-subscription-apps-2025-report-ais-dominance-retention-challenges-and-the-shift-away-from-pure-subscriptions), **secondary**).
US Apple Ads cost per install ranges from US$1.33 (Shopping) to US$26.70 (Sports) by category
([AppTweak Apple Ads benchmarks](https://www.apptweak.com/en/aso-blog/apple-ads-benchmarks), **secondary**). Even at
the lowest category CPI of US$1.33, the median app earns US$0.31 per install, so a paid install loses about US$1
before churn. With a 2.2% download-to-paid rate, one payer costs 1.33 / 0.022 = US$60 against US$5.09 a week
(derived), so about 12 weeks of retained subscription just to break even. RevenueCat reports AI apps churn about 30%
faster than others ([PPC Land on RevenueCat](https://ppc.land/ai-apps-earn-41-more-per-user-but-churn-30-faster-revenuecat-finds/), **secondary**).

### 2.2 Learning-phase minimums against US$30/day

| Channel | What the platform needs | What that means at our CPA (derived) | Fits US$30/day? |
| --- | --- | --- | --- |
| Google Search, Manual CPC | No conversion minimum: you pay per click at caps you set. Smart bidding: 15 conversions in 30 days is the minimum for value-based bidding; Maximize Conversions has no minimum; 30 in 30 is recommended for steady results ([Smart Bidding best practices PDF](https://services.google.com/fh/files/misc/smartbiddingbestpractices1s.pdf); [Finding success with Smart Bidding](https://support.google.com/google-ads/answer/6167141?hl=en)) | Manual CPC works from click 1. Smart bidding only in month 2 or later | **Yes** |
| Meta | About 50 optimization events in 7 days to leave learning ([Jon Loomer](https://www.jonloomer.com/learning-phase/), [Lebesgue](https://lebesgue.io/blog/facebook-ads-learning-phase/), both **secondary**; Meta's own page could not be fetched) | Sign-ups: 22.50 x 50 / 7 = US$161/day. First payments: 150 x 50 / 7 = US$1,071/day | **No** |
| TikTok | Ad group daily budget at least 10x the CPA of the optimized event; minimum US$20 per ad group, US$50 per campaign ([Bidding best practices](https://ads.tiktok.com/help/article/bidding-best-practices?lang=en); [About budgets](https://ads.tiktok.com/help/article/budget?lang=en); both cited in `docs/gtm/09-tiktok-ads-playbook.md` on branch `claude/tiktok-ads-playbook`) | Sign-ups at US$22.50: US$225/day. Paid at US$150: US$1,500/day. The playbook itself proposes US$100/day and calls US$30/day "for creative learning only" | **No** |
| Apple Ads (ClipForge) | Basic is pay per install, up to US$10,000 a month per app; Advanced is pay per tap with no maximum ([Compare Apple Ads solutions](https://ads.apple.com/app-store/help/apple-ads-basic/0001-compare-apple-ads-solutions)) | Budget is not the problem; payback and readiness are (2.1, 3.4) | Budget yes, product no |
| TikTok (ClipForge) | Same 10x rule as above | A subscription CPA of even US$30 needs US$300/day (derived) | **No** |

The 15% sign-up to paid rate behind the US$22.50 cost per sign-up is a planning assumption from the TikTok
playbook (150 x 15%). It is not measured: as of 2026-11-15, 0 of 5 sign-ups had paid (`ads-plan.md`, section 0).

### 2.3 Tracking that exists today (checked in the code)

| Channel | DentVideo | ClipForge |
| --- | --- | --- |
| Google Ads | **Built.** `gclid` / `gbraid` / `wbraid` capture with EU consent prompt, `dv_signup` and `dv_paid` offline conversions, weekly CSV from `/admin/ads`, internal traffic excluded (`docs/ADS_TRACKING.md`, `ad-click.ts`, `ad-conversions.ts`, migration `0019`, applied per `ads-plan.md` U8) | None |
| Meta | None, by design: "no Meta pixel, no third-party scripts, no ad cookies" (`docs/ADS_TRACKING.md` section 8) | None |
| TikTok | None: `ttclid` is dropped, no Events API (`09-tiktok-ads-playbook.md`, "Gaps") | None |
| Apple Ads | n/a | None: no `AdServices` or SKAdNetwork code anywhere in `ios/` (grep on 2026-11-29) |
| UTM first touch to `/admin/funnel` | Yes, every page (`attribution.ts`) | No |

## 3. Option by option

### 3.1 Google Search for DentVideo (winner)

For:
- Intent: someone typing "diş kliniği sosyal medya" or "Social Media Zahnarztpraxis" is already looking. Search is
  the only channel that captures that (`ads-plan.md`, section 1).
- Budget fit: Manual CPC has no learning threshold (2.2). Google may spend up to 2x the daily budget on one day but
  never more than 30.4x the daily budget in a month, so US$30/day caps a month at US$912
  ([About average daily budgets](https://support.google.com/google-ads/answer/6385083),
  [Why daily costs might exceed your budget](https://support.google.com/google-ads/answer/2375423)).
- Ready: 3 campaigns, 12 ad groups, 133 keywords (exact and phrase only), 20 RSAs, all validated and import-ready,
  all imported Paused (`docs/gtm/dentvideo/ads/LAUNCH.md`, `validation-output.txt`).

Against:
- Small B2B volume: Türkiye is expected to be volume-limited at 4 to 18 clicks a day (`ads-plan.md` 4.2, estimate).
- US B2B dental-marketing clicks are expensive: "social media marketing for dentists" was quoted at about US$77 CPC
  (`ads-plan.md` section 0, third-party estimate). Dentist keywords overall average US$7.85 CPC in WordStream's 2025
  data, but that is mostly patient search ([WhatConverts citing WordStream 2025](https://www.whatconverts.com/?p=34419),
  **secondary**). That is why the US part stays gated (section 4).
- German break-even CPC is reached only if conversion is good: at 5% click to sign-up and 15% sign-up to paid,
  break-even is about US$1.23 against DE caps of €1.08 to €2.26 (`ads-plan.md` U16, U17).

### 3.2 Meta for DentVideo

- Learning needs about 50 events a week, which costs US$161/day even on sign-ups (2.2).
- Since 2025 Meta restricts lower-funnel event optimization for accounts it classifies as health and wellness, and
  from 2025-09-02 it proactively flags custom conversions that may suggest health information
  ([Search Engine Land](https://searchengineland.com/meta-ads-restrictions-health-wellness-campaigns-453094), **secondary**;
  [Meta Marketing API, Custom Conversion](https://developers.facebook.com/docs/marketing-api/reference/custom-conversion/)).
  A dental-content site is at risk of that label.
- Targeting dentists by job is weak, and copy such as "Are you a dentist who...?" breaks Meta's personal-attributes
  rule (`ads-plan.md` section 1).
- No pixel and no Conversions API (2.3). Building CAPI plus consent is real work for a channel we cannot feed.

### 3.3 TikTok for DentVideo

The playbook on branch `claude/tiktok-ads-playbook` already did the work: TikTok cannot target dentists, needs
US$225/day for sign-up optimization, has 10 tracking gaps (no `ttclid`, no Events API, consent and privacy copy name
only Google), and recommends a US$1,400 test at US$100/day. At US$30/day it would sit in learning permanently. Keep
it as round 2 once Google has given us a measured sign-up to paid rate.

### 3.4 Apple Search Ads for ClipForge iOS

- Not confirmed live: the web fallback landing links to `https://apps.apple.com/app/clipforge/id0`
  (`web/src/components/fallback-landing.tsx`), a placeholder. The last review notes are for 1.0.2 after a Guideline
  2.1 rejection (`docs/review-notes-1.0.2.md`); the latest iOS commit is 1.0.3 build 8.
- No attribution: Apple Ads reports installs through the AdServices Attribution API
  ([Compare Apple Ads solutions](https://ads.apple.com/app-store/help/apple-ads-basic/0001-compare-apple-ads-solutions)),
  and the app has no AdServices code, so we could not tie a paid subscriber to a keyword.
- Cost: US median cost per tap on search results was US$1.91 ([AppTweak](https://www.apptweak.com/en/aso-blog/apple-ads-benchmarks), **secondary**;
  other datasets say US$1.84 to US$2.50, [App Developer Magazine](https://appdevelopermagazine.com/apple-ads-search-results-benchmarks-report-2025/), **secondary**).
  Payback per payer is about 12 weeks at best-case CPI (2.1).
- Crowded category ("AI clips") with large, funded competitors; no evidence in the repo of an edge in the App Store.

### 3.5 TikTok for ClipForge

Creators do live on TikTok, so the audience fits better than for DentVideo. But: the 10x CPA rule needs hundreds of
dollars a day (2.2), there is no TikTok SDK or Events API in the app or web, the iOS and web prices disagree
(2.1), and the app is not confirmed live (3.4). Revisit only after ClipForge is on the App Store with attribution.

## 4. The 30-day plan (Google Search, DentVideo)

### 4.1 What must be built or done first (no spend)

| # | Who | Task | Source |
| --- | --- | --- | --- |
| 1 | Owner | Open the Google Ads account: currency **EUR**, time zone **Podgorica**, auto-tagging on, auto-apply off, Search Console linked | `LAUNCH.md` A |
| 2 | Owner | Start advertiser verification for BLS AI Automation DOO | `LAUNCH.md` step 4 |
| 3 | Owner | Create conversion actions `dv_signup` (5 USD, One, 90 days) and `dv_paid` (different values, default 150 USD, One, 90 days) | `LAUNCH.md` B, `ADS_TRACKING.md` section 2 |
| 4 | Dev agent | Change the budgets in `docs/gtm/dentvideo/ads/build_csvs.py` from €4.50 / €8.00 / €4.50 to **€5.40 / €14.50 / €7.25** (TR / DE / US, the US$6 / US$16 / US$8 below at the repo's ECB rate 1 EUR = 1.1014 USD, rounded down), regenerate and run `python3 -I validate.py` | `ads-plan.md` U17 |
| 5 | Owner | Import the CSVs, all Paused | `LAUNCH.md` C |
| 6 | Owner | Hard cap: account budget or prepayment **€815** (US$900 / 1.1014, rounded down), end date day 30 | `LAUNCH.md` step 13 |
| 7 | Owner | Test click end to end, then one real TR-card and one DE-card checkout, cancel and refund, delete the test accounts, never upload `TEST` rows | `ADS_TRACKING.md` section 6, `LAUNCH.md` steps 17 to 19 |
| 8 | Owner (free) | **US gate check in Keyword Planner:** at least 10 US exact keywords with a low-range top-of-page bid at or under US$1.50 (€1.36). Pass: `us-search-test` may start on day 1. Fail: it stays Paused and its US$8/day is not spent | `ads-plan.md` U4 (gate reused without its "measured click to paid" half, because a month at US$30/day cannot measure that first) |
| 9 | Owner | Lower any Max CPC that is above Keyword Planner's low-range top-of-page bid; pause keywords with no volume; never raise caps | `LAUNCH.md` step 15 |

No pixel, no Meta or TikTok code, no web change is needed. The tracking chain is already in production.

### 4.2 Campaign settings

| Setting | Value | Source |
| --- | --- | --- |
| Campaigns | `tr-search-core` (Türkiye), `de-search-core` (Germany + Austria), `us-search-test` (US, gated) | `1-campaigns.csv` |
| Daily budget | TR US$6 (€5.40), DE US$16 (€14.50), US US$8 (€7.25). Total US$30 (€27.15) | This plan (derived split, 4.3) |
| Network | Google Search only. Search Partners off, Display off | `LAUNCH.md` step 13 |
| Location | Presence only ("in or regularly in") | same |
| Languages | TR: Turkish + English. DE: German + English. US: English | same |
| Bidding | Manual CPC. Caps: TR €0.18 to €0.72, DE €1.08 to €2.26, US €1.36 | `3-adgroups.csv`, `ads-plan.md` U17 |
| Match types | Exact and phrase only; no broad; AI Max and automatically created assets off | `LAUNCH.md` step 13 |
| Schedule (account time) | TR 05:00 to 21:00, DE 07:00 to 22:00, US none | `ads-plan.md` U17 |
| Final URL suffix | `utm_source=google&utm_medium=cpc&utm_campaign=<campaign>&utm_term={targetid}&utm_content={adgroupid}-{creative}` | `ADS_TRACKING.md` section 1 |
| Keywords | The reviewed set: TR 61, DE 63, US 9 (for example `[dental patient education videos]`, `[patient education videos for dental office]`, `[dental social media content]`). Add US exact terms only from the Keyword Planner check | `4-keywords.csv`, `LAUNCH.md` C |
| Negatives | Shared lists NEG-ALL (37), NEG-TR (76), NEG-DE (57) plus 102 campaign and ad-group negatives | `LAUNCH.md` C |
| Ads | 20 RSAs, prices only as "Aylık 1.490 TL'den Başlar", "Ab 49 € im Monat", "From $49 a Month"; no discounts, no outcome claims | `LAUNCH.md` C, CLAUDE.md "Honesty" |
| Conversion upload | Every Monday from `/admin/ads`, and the same day for any pending `dv_paid` | `ADS_TRACKING.md` section 4, `ads-plan.md` U12 |
| Smart bidding | Not in month 1. Switch a campaign to Maximize conversion value only at 15 or more uploaded conversions in 30 days | `ads-plan.md` 4.2; Google's 15-in-30 minimum (2.2) |

### 4.3 Why this split (derived)

- **TR US$6:** Türkiye is volume-limited (4 to 18 clicks a day at caps of €0.18 to €0.72, `ads-plan.md` 4.2 and U9).
  US$6 covers about 8 to 30 clicks at those caps; more would go unspent.
- **DE US$16:** Germany is the market that can spend (`ads-plan.md` U9). At caps of €1.08 to €2.26 (about US$1.19 to
  US$2.49), US$16 buys about 6 to 13 clicks a day.
- **US US$8:** enough for about 5 clicks a day at the US$1.50 cap, only behind the free gate (4.1 step 8). If the gate
  fails, the US$8 is held. From day 8 it may move to DE only if DE shows "Search lost IS (budget)" over 30% (same test
  as `ads-plan.md` U9).

Expected month (derived, estimates): TR 120 to 450 clicks, DE 180 to 390, US 0 or 150 to 240, so about 300 to 1,080
clicks. At the repo's click-to-paid range of 0.24% to 1.6% (`ads-plan.md` U16 table) that is 1 to 17 paying
clinics; the middle case (0.75%, about 750 clicks) is about 5 or 6. The real unknown is sign-up to paid.

### 4.4 Kill, keep and scale rules (numbers from the price)

Read sign-ups, previews, checkouts and payments from `/admin/funnel` (Sources, rows `google / cpc / <campaign>`) and
spend and clicks from Google Ads. Leave brand ad groups (TR-0, DE-0) out of the sums (`ads-plan.md` U10). Check on
days 3, 7, 10, 14, 21 and 28 (`ads-plan.md` U11).

Target cost per sign-up = target CAC x 15% (planning assumption, 2.2): **TR US$12.75, DE US$24, US US$21.75**
(derived). Replace 15% with the measured rate once a market has 10 sign-ups.

| Level | Kill | Keep | Scale |
| --- | --- | --- | --- |
| Keyword | Spend of US$15 (TR) or US$40 (DE, US) with 0 sign-ups: pause. Any patient, student, job or agency-buyer term: add as phrase negative the same day | Has sign-ups | Converting search term not yet a keyword: add as exact |
| Ad group | US$50 spent with 0 sign-ups: pause | | |
| RSA | 500+ impressions and CTR under half of the ad group's best RSA: replace the angle | | |
| Market, cost per sign-up (after 80+ non-brand clicks) | Over 2x target: **TR over US$25.50, DE over US$48, US over US$43.50**: pause the campaign | At or under 2x target | At or under target: allowed to scale once it has paid clinics |
| Market, funnel | 10+ sign-ups and 0 checkouts opened: pause and fix the plan step. Sign-up to preview completed under 50% after 10 sign-ups: hold budget flat | | |
| Market, paid | CAC above ceiling (TR US$130, DE US$245, US US$220) after 3 paid: cut that market's budget back to its day-1 level | 1 to 2 paid at CAC at or under ceiling: hold | **3+ paid at CAC at or under target (TR US$85, DE US$160, US US$145): +20% budget per week** |
| Whole programme | **US$560 spent with 0 paid: stop all ads** | | Any total above US$30/day needs the owner's approval |

Where the rules come from:
- Keyword, ad group, RSA and funnel rules: `ads-plan.md` sections 2, U5 and U11, kept unchanged.
- 2x target as the market kill line: TikTok's own "CPA more than twice the usual" rule, used the same way in
  `09-tiktok-ads-playbook.md`. It replaces the flat US$40 in `LAUNCH.md` step 25 for this plan: stricter in TR
  (US$25.50), looser in DE (US$48). The owner may keep US$40 if preferred.
- Programme stop (derived): weighted target CAC = (6 x 85 + 16 x 160 + 8 x 145) / 30 = US$141. 4x that is US$564,
  rounded to US$560. At an assumed average CPC of US$1.20 that is about 467 clicks; at 0.75% click to paid we would
  expect 3.5 paid, and the chance of seeing 0 if the funnel really works that well is e^-3.5, about 3% (Poisson). So
  0 paid at US$560 means the funnel or the market is wrong, not bad luck. This replaces the US$400 stop that was set
  for a US$14/day budget (`ads-plan.md` U11).
- +20% a week: the cautious step used in the TikTok playbook; Google Manual CPC has no learning reset, but a small
  step keeps CAC readable week to week.

### 4.5 Day by day

| Day | Action |
| --- | --- |
| 0 | Section 4.1 finished, owner approves the budget and turns on `tr-search-core` and `de-search-core` (and `us-search-test` only if the gate passed) |
| 1 | Evening: impressions and clicks started, spend under 2x daily budget, `/admin/funnel` shows `google / cpc` visitors |
| 1 to 7 | Every day, 5 minutes: search terms report, add bad terms as phrase negatives, check for disapproved ads. No bid changes |
| 3 | First rule check. Ad group with no impressions: add 5 close exact keywords from Keyword Planner |
| 7 | Rule check (4.4). DE/US budget move test (4.3). Monday conversion upload |
| 10, 14 | Rule check. Payment read by campaign in `/admin/funnel` |
| 14 | One +20% Max CPC raise allowed for an ad group with CTR of 4% or more and "lost IS (rank)" over 50% (`ads-plan.md` 4.2) |
| 21 | Rule check; first scale decision possible |
| 28 to 30 | Verdict. Write the measured click to sign-up and sign-up to paid rates into this file; decide month 2 (scale Google, or start the TikTok test with real numbers) |

### 4.6 First week checklist

- [ ] Section 4.1 steps 1 to 9 done; budget approved by the owner in writing
- [ ] Account budget €815 and end date set
- [ ] Both conversion actions show "No recent conversions" (created, not yet fed)
- [ ] Test click and both real checkouts passed and were refunded
- [ ] US gate result written down (pass or fail, with the 10 keywords and bids)
- [ ] Daily search-term pruning done on days 1 to 7
- [ ] No ad disapproved; none mentions a discount, free video, guarantee or outcome
- [ ] Day 3 and day 7 rule checks written in `docs/GROWTH_LOG.md`
- [ ] Monday CSV uploaded from `/admin/ads`; upload diagnostics checked the next day
- [ ] Internal traffic stayed at 0 in `google / cpc` rows (`ADS_TRACKING.md` section 7)

## 5. What is unproven

- **Sign-up to paid.** 0 of 5 so far (`ads-plan.md` section 0). Every CAC number above depends on it. This month is
  mostly a measurement of that rate.
- **US keyword prices.** The US$77 figure is a third-party estimate for a broad marketing term; the long-tail
  "patient education videos" terms are unpriced until Keyword Planner is opened.
- **Click to sign-up.** 3% to 10% is a B2B SaaS assumption (`ads-plan.md` section 2). The all-industry Google Ads
  conversion rate was 7.52% in WordStream's 2025 data ([WordStream 2025 benchmarks](https://wordstream.com/blog/2025-google-ads-benchmarks), **secondary**),
  inside that range.
- **Churn.** Payback of 2.7 months assumes the U16 churn range (5% to 12% a month). Real churn needs month 2.
