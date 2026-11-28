# 09 TikTok Ads playbook for DentVideo

## Özet (Türkçe, sahibi için)

1. TikTok, diş hekimlerini meslek bazında hedefleyemiyor; doğru kişiyi reklamın ilk saniyesi ("Diş hekimleri:") seçiyor. Bu yüzden TikTok ana kanal değil, küçük ve ölçülü bir test kanalı.
2. Bugün sitede TikTok ölçümü yok: `ttclid` saklanmıyor, Pixel yok, Events API yok. Ölçüm kurulmadan tek kuruş harcanmamalı.
3. Önerimiz: Pixel değil, yalnızca sunucu tarafı Events API (Google Ads için kurduğumuz yapının aynısı): kayıt = CompleteRegistration, ilk ödeme = Subscribe.
4. İlk test: ABD, 14 gün, toplam yaklaşık 1.400 USD, günde 100 USD. Manuel (Smart+ değil) kampanya, Satış > Web sitesi, optimizasyon olayı CompleteRegistration, Maximum Results teklif.
5. Hedefleme geniş: ABD, 25 yaş üstü, İngilizce, ilgi alanı yok, yalnızca TikTok yerleşimi (Pangle kapalı). Ad grubunda 3 ila 5 farklı video.
6. Hedef maliyet: ödeyen klinik başına 150 USD (kodda dv_paid değeri). 300 USD üstü = kapat. Kayıt başına 22,50 USD hedef (kayıttan ödemeye %15 varsayımıyla).
7. Bütçe artışı en fazla %20 ila %30, en sık iki günde bir (TikTok kuralı). Öğrenme sırasında hiçbir ayar değiştirilmez.
8. Kreatif: kurucunun kendi çektiği, ilk 2 saniyede "diş hekimi" diyen, 21 ila 34 saniyelik dikey video; altyazı, ses, ekran kaydı, gerçek fiyat. İndirim, ücretsiz video, uydurma sonuç yok.
9. Politika: önce/sonra görüntüsü, tedavi iddiası, çocuk konusu (TR) kullanmayın; sentetik ses için AI etiketi açın. TR'de klinikler sponsorlu içerik veremiyor; reklamda "videonuzu boost edin" demeyin.
10. Sahibe sorular en altta: ABD mi TR mi önce, bütçe onayı, TikTok işletme hesabı, Events API için kod değişikliği onayı.

---

Research date: 2026-11-28. Every TikTok Help Center page cited here was opened on that date and its "Last
updated" date is given next to the link. Practitioner and vendor sources are marked **(secondary)**; treat their
numbers as directional. Numbers we derived ourselves (from our prices) say "derived" and show the arithmetic.
This is a research document: nothing here creates, changes or spends on an ad account. Every spend needs the
owner's explicit approval (CLAUDE.md, "Money").

## Winner settings (one screen)

| Setting | Winner for DentVideo's first test | Why (source) |
| --- | --- | --- |
| Gate before launch | TikTok click id captured + Events API sending CompleteRegistration and Subscribe. No spend before this works. | Pixel or Events API is a prerequisite for web conversions ([About Events API](https://ads.tiktok.com/help/article/events-api?lang=en), Apr 2025). We have neither (see "Gaps"). |
| Market | US first (as asked), English, then Türkiye with the same structure | Owner brief; repo GTM docs rank TR first, see open questions |
| Campaign type | Manual campaign (Smart+ toggled off) for round 1; Smart+ Web as challenger in round 2 | Smart+ forces automatic placements and wants 6+ creatives and 7 days ([Smart+ Web](https://ads.tiktok.com/help/article/about-smart-plus-web-campaigns?lang=en), Mar 2026; [Smart+ Web best practices](https://ads.tiktok.com/help/article/best-practices-for-smart-plus-web-campaigns?lang=en), Apr 2025) |
| Objective | Sales, destination Website (web conversions) | Smart+ Web article describes this path ([link](https://ads.tiktok.com/help/article/about-smart-plus-web-campaigns?lang=en), Mar 2026); TikTok's B2B guide uses web conversions for sign-ups ([B2B guide PDF](https://ads.tiktok.com/business/library/TikTok_B2B_Lead_Generation_Guide.pdf), undated) |
| Optimization event | CompleteRegistration (account created). Later: Subscribe (first payment) once volume allows | Standard event list ([Standard events](https://ads.tiktok.com/help/article/standard-events-parameters?lang=en), Apr 2026); B2B guide's "101" set optimizes on contact, submit form or complete registration ([B2B guide](https://ads.tiktok.com/business/library/TikTok_B2B_Lead_Generation_Guide.pdf)) |
| Bid strategy | Maximum Results (lowest cost) while learning; switch to Target Cost per Result by hybrid bidding before scaling | [Bidding best practices](https://ads.tiktok.com/help/article/bidding-best-practices?lang=en) (Aug 2026); [CPA stability](https://ads.tiktok.com/help/article/how-to-achieve-cpa-stability-while-scaling-spending-on-tiktok?lang=en) (Aug 2026) |
| Budget level | Ad group daily budget, campaign budget left open (no CBO) with one ad group; total US$100/day, US$1,400 over 14 days | "Leave campaign budget open initially, use daily ad group budget" ([Budget best practices](https://ads.tiktok.com/help/article/budget-best-practices?lang=en), Aug 2026); minimums US$20 per ad group, US$50 per campaign ([About budgets](https://ads.tiktok.com/help/article/budget?lang=en), Jul 2026) |
| Targeting | Broad: US, ages 25+, English, no interests or behaviours, Smart Targeting off | Broad (>80% of a country's users) gave 15% lower CPA and 20% higher CVR in TikTok's tests ([Targeting best practices](https://ads.tiktok.com/business/en/blog/targeting-best-practices), 2023-11-01) |
| Placements | TikTok only. Pangle, Lemon8 and Search off for the test | Manual campaigns are the only way to exclude Pangle ([Smart+ Web](https://ads.tiktok.com/help/article/about-smart-plus-web-campaigns?lang=en), Mar 2026). Our choice: a clean read of B2B traffic |
| Attribution | 7-day click, 1-day view (default). Event count: Once for CompleteRegistration | Default and options ([Ad group attribution](https://ads.tiktok.com/help/article/attribution-settings-at-the-ad-group-level?lang=en), Nov 2025); cannot be changed after publishing |
| Dayparting | None | No TikTok guidance for B2B dayparting found; small budgets need every hour. Check the hour report after day 14 |
| Ads per ad group | 3 to 5 clearly different videos | [Creative best practices](https://ads.tiktok.com/help/article/creative-best-practices?lang=en) (Jun 2025) |
| Creative | Founder or dentist-style talking head plus screen recording, 9:16, sound on, captions, hook and "dentists" call-out in the first 2 seconds, 21 to 34 s, clear CTA to the live preview | 21 to 34 s performs best ([Video advertising guide](https://ads.tiktok.com/business/en/guides/video-advertising-guide)); brand in first 2 s ([Creativity pays dividends](https://ads.tiktok.com/business/en/blog/creative-effectiveness), 2025-05-05) |
| Format | Spark Ads from DentVideo's own TikTok account once it has posts; non-Spark until then | [About Spark Ads](https://ads.tiktok.com/help/article/spark-ads?lang=en) (Jun 2026) |
| Learning rule | No edits, pauses or budget changes until about 25 results or 7 days | [Learning phase](https://ads.tiktok.com/help/article/learning-phase?lang=en) (Jun 2026) |
| Kill rule | Kill an ad group when CPA is more than 2x target or it has no conversions after one target CPA of spend | TikTok: close ads with CPA more than twice usual or no conversions ([Performance Fundamentals](https://www.tiktok.com/business/en/blog/tiktok-fundamentals-unlock-full-potential-tiktok-advertising), 2024) |
| Scale rule | +20% to +30% per step, no more often than every 2 days, only after exit from learning; or duplicate into a new ad group | Max 30% after learning, 40% during, every 2 days ([About budgets](https://ads.tiktok.com/help/article/budget?lang=en), Jul 2026); +20% steps ([Bidding best practices](https://ads.tiktok.com/help/article/bidding-best-practices?lang=en)) |
| KPI targets | Cost per paying clinic at or under US$150; cost per sign-up at or under US$22.50; CTR 0.8% or more; CPM expected US$10 to 18 | Derived from our prices (section 7); CTR benchmark 0.84% ([WebFX](https://webfx.com/blog/social-media/tiktok-benchmarks), 2025-10-27, secondary); B2B CPM ([Stackmatix](https://stackmatix.com/blog/tiktok-ads-cost-benchmarks), 2026-09-11, secondary) |

## 1. Is TikTok a fit for reaching dentists at all?

**Short answer: only as a small, creative-led test, and only after tracking exists.** It is not where we should
expect most paying clinics to come from. Reasons, with evidence:

**Against.**

- TikTok has no job-title or industry targeting comparable to LinkedIn; targeting is location, age, gender,
  language, interests, behaviours and custom audiences. TikTok itself recommends broad targeting for most
  advertisers ([Targeting best practices](https://ads.tiktok.com/business/en/blog/targeting-best-practices),
  2023-11-01). For us that means the ad is shown mostly to patients and the creative has to select the dentist.
- A practitioner comparison for B2B SaaS calls TikTok "a top-of-funnel instrument" whose clicks convert worse
  (CVR about 1.5% to 3% vs Meta's wider and higher range) and recommends 80% to 90% of paid social on Meta at
  seed stage ([GrowthSpree, 2026](https://www.growthspreeofficial.com/blogs/tiktok-ads-vs-meta-ads-for-b2b-saas-2026-the-benchmarks-a-real-b2b-test-and-how-to-use-each.md),
  **secondary**, mostly DTC data).
- B2B costs more on TikTok than consumer brands: B2B SaaS and tech CPM US$10 to 18, CPC US$1.50 to 3.50, CPA
  US$80 to 250 ([Stackmatix, updated 2026-09-11](https://stackmatix.com/blog/tiktok-ads-cost-benchmarks),
  **secondary**). The same source says to budget at least US$5,000/month to reach 50+ conversions per ad group.
  We cannot do that in round 1, so our test will not leave the learning phase. That is acceptable for a
  directional read, not for a final verdict.
- In a 2024 Dentaly survey reported by DentistryIQ, 42% of Americans said seeing a dentist promote services on
  TikTok lowered their trust ([DentistryIQ, 2024-02-26](https://www.dentistryiq.com/practice-management/marketing/article/14305765/promoting-services-on-tiktok-can-backfire-on-dentists-finds-study),
  **secondary**). This is about clinics' own promotion, but it means our ads should sell "patient education", not
  "promotion".

**For.**

- Reach in the right ages exists: 44% of US adults aged 30 to 49 and 30% of those aged 50 to 64 use TikTok
  (Pew survey Feb to Jun 2025, [Pew, 2026-03-02](https://www.pewresearch.org/short-reads/2026/03/02/8-facts-about-americans-and-tiktok/)).
- 66% of company decision makers on TikTok say they use it to discover or learn about business products,
  software or services (TikTok US Marketing Science via Suzy, Feb 2023, n=759 IT decision makers, cited in
  [TikTok's B2B guide](https://ads.tiktok.com/business/library/TikTok_B2B_Lead_Generation_Guide.pdf), TikTok's
  own research). A TikTok and NewtonX study presented on 2025-11-05 reports 53% of B2B buyers prefer short videos
  under 30 seconds for business content and 74% of decision makers meet B2B content on social without searching
  ([ANA webinar listing](https://www.ana.net/webinars/show/id/B2B-250910), TikTok-sponsored research).
- One reported B2B software test (£500, 21 days): CPM £5.40, CPC £0.61, 14 leads at £35.71 each vs Meta £38 and
  LinkedIn £72; a rough founder-filmed clip produced 9 of the 14 leads; leads were earlier-stage
  ([GrowthSpree, 2026](https://www.growthspreeofficial.com/blogs/tiktok-ads-vs-meta-ads-for-b2b-saas-2026-the-benchmarks-a-real-b2b-test-and-how-to-use-each.md),
  **secondary**, single case).
- Our product fits TikTok better than most B2B SaaS: it is a visual product (the ad can show the actual video
  output), it is self-serve at US$49 / US$79 per month with no sales call, and the live preview gives an
  immediate next step. That is the profile ("visual, simple, modest-ticket") where the GrowthSpree case worked.

**When TikTok beats Meta and Google for us (and when it does not).**

| Question | Best channel | Why |
| --- | --- | --- |
| Someone is searching "patient education video software" | Google Search | Intent exists; our offline-conversion setup is already built (`docs/ADS_TRACKING.md`) |
| Cheap reach and finding which hook works | TikTok | Lower CPM than Meta on average: TikTok US$9.16 vs Facebook US$14.91 ([WebFX, 2025-10-27](https://webfx.com/blog/social-media/tiktok-benchmarks), **secondary**) |
| Converting a known list or site visitors | Meta (or Google) | Deeper custom-audience and retargeting tools ([GrowthSpree](https://www.growthspreeofficial.com/blogs/tiktok-ads-vs-meta-ads-for-b2b-saas-2026-the-benchmarks-a-real-b2b-test-and-how-to-use-each.md), **secondary**) |
| Dentists who already watch dental content on TikTok | TikTok (Spark Ads, creator-style) | Native format, comments and follows accrue to our account ([Spark Ads](https://ads.tiktok.com/help/article/spark-ads?lang=en)) |

**Türkiye.** We found no reliable public B2B CPM or CPA for TikTok in Türkiye. One advertiser blog claims an
average TikTok CPM of €4.20 in Türkiye (2025, unverified single-advertiser data, not linked as a benchmark).
TikTok's own Türkiye study is about app installs, not B2B ([TikTok and Adjust, 2025-11-04](https://ads.tiktok.com/business/en/blog/tiktok-adjust-meta-analysis-turkiye)).
Treat TR costs as unknown until a test runs.

**US platform status.** The TikTok USDS joint venture closed in January 2026; trade press reports Ads Manager and
ad formats kept running, with possible delivery shifts as the US algorithm is retrained
([Search Engine Journal](https://www.searchenginejournal.com/tiktok-us-deal-closes-after-years-of-regulatory-uncertainty/565688/),
**secondary**).

## 2. Campaign structure that wins now

### Objective

- **Website conversions (Sales objective, Website destination)** for round 1. Our conversion is product-led
  (sign up, see the clinic's own branded preview, pay), and the preview is the best "offer" we have.
- **Lead Generation with an Instant Form** is a valid round-2 test. TikTok says instant forms load faster and
  convert better, and recommends 3 to 5 ad groups with budgets of at least 10x expected CPA
  ([Lead Generation objective](https://ads.tiktok.com/help/article/lead-generation-objective?lang=en), Jan 2026).
  In the GrowthSpree case the in-app form converted at 4.2% vs under 1.5% on the website (**secondary**). The
  catch for us: a form lead is not a sign-up, someone must follow up, and outreach needs the owner's approval
  (CLAUDE.md). Use it only with a clear follow-up process.
- **Traffic** only if conversion tracking cannot be built; it optimizes for clicks, not clinics.

### Smart+ vs manual

| | Manual (round 1) | Smart+ Web (round 2 challenger) |
| --- | --- | --- |
| Placements | You choose; Pangle can be excluded | Automatic only (TikTok, Pangle, Search, Lemon8) ([Smart+ Web](https://ads.tiktok.com/help/article/about-smart-plus-web-campaigns?lang=en), Mar 2026) |
| Creatives | 3 to 5 per ad group | At least 6 at creation ([Smart+ Web best practices](https://ads.tiktok.com/help/article/best-practices-for-smart-plus-web-campaigns?lang=en), Apr 2025) |
| Budget | 10x CPA guidance | 30x historical CPA, never under 10x, with Target CPA ([same](https://ads.tiktok.com/help/article/best-practices-for-smart-plus-web-campaigns?lang=en)) |
| Minimum run | 7 days of learning | At least 7 days, no edits ([same](https://ads.tiktok.com/help/article/best-practices-for-smart-plus-web-campaigns?lang=en)) |
| Fit | Clean B2B read | Built for "performance-focused commerce advertisers" ([Smart+ Web](https://ads.tiktok.com/help/article/about-smart-plus-web-campaigns?lang=en)) |

TikTok also suggests creating at least four new ad groups every week if you are not on Smart+
([Performance Fundamentals](https://www.tiktok.com/business/en/blog/tiktok-fundamentals-unlock-full-potential-tiktok-advertising), 2024).
At our budget that is not possible; we refresh creatives inside the ad group instead, which TikTok also recommends
([Creative best practices](https://ads.tiktok.com/help/article/creative-best-practices?lang=en), Jun 2025).

### Budget level (CBO vs ad group)

- TikTok: "For your campaign budget, leave it open initially. Use the daily budget instead of lifetime budget for
  your ad group budget" ([Budget best practices](https://ads.tiktok.com/help/article/budget-best-practices?lang=en), Aug 2026).
- Minimum daily budgets: campaign more than US$50, ad group more than US$20; the campaign budget should not be
  lower than the ad group budget ([About budgets](https://ads.tiktok.com/help/article/budget?lang=en), Jul 2026).
- TikTok's B2B guide lists campaign budget optimization "with more than 1 ad group"
  ([B2B guide](https://ads.tiktok.com/business/library/TikTok_B2B_Lead_Generation_Guide.pdf)). With one ad group
  in week 1 CBO adds nothing; turn it on in week 2 only if two ad groups run side by side.

### Bidding

- Two strategies: **Maximum Results** (spend-based, no CPA target, CPA fluctuates) and **Target Cost per Result**
  (goal-based, keeps average CPA near your target; only for Conversions with optimization goal Conversion)
  ([Available bidding strategies](https://ads.tiktok.com/help/article/bidding-strategies?lang=en), Sep 2026).
  Older names: Lowest Cost / Maximum Delivery and Cost Cap ([Why bidding matters](https://ads.tiktok.com/business/en/blog/why-bidding-matters), 2024-03-05).
- "If you don't have a specific Cost Per Result goal, we recommend using Maximum Results", with a daily budget of
  10x the average daily CPA of the last 7 days to pass learning
  ([Bidding best practices](https://ads.tiktok.com/help/article/bidding-best-practices?lang=en), Aug 2026).
- Before raising budget on a Maximum Results ad group, switch it to Target Cost per Result with hybrid bidding;
  after a CPA spike, switch rather than pause, to keep the ad group's history
  ([CPA stability](https://ads.tiktok.com/help/article/how-to-achieve-cpa-stability-while-scaling-spending-on-tiktok?lang=en), Aug 2026).
- With Target Cost per Result, set the budget to at least 10x the bid; if budget is under-used, raise the bid by
  at least 20%; do not cut the bid right away when CPA misses
  ([Bidding best practices](https://ads.tiktok.com/help/article/bidding-best-practices?lang=en)).
- A practitioner says to use Lowest Cost first and switch to Cost Cap only after 50+ conversions
  ([Stackmatix](https://stackmatix.com/blog/tiktok-ads-cost-benchmarks), **secondary**). Same direction.

### Optimization event and the event ladder

TikTok's minimum budget table ([Budget best practices](https://ads.tiktok.com/help/article/budget-best-practices?lang=en), Aug 2026):

| Optimization | Minimum budget TikTok recommends |
| --- | --- |
| Shallow conversion (page view and similar) | 50x current CPA, at least US$100 |
| Deep conversion (add to cart, purchase and similar) | 10x current CPA, at least US$200 |

Another TikTok page says the ad group daily budget should be target CPA x 10
([Bidding and budget solutions](https://ads.tiktok.com/help/article/bidding-budget-solutions-drive-tiktok-auction-ad-performance?lang=en), Aug 2026),
and the B2B guide says budget 20x target CPL ([B2B guide](https://ads.tiktok.com/business/library/TikTok_B2B_Lead_Generation_Guide.pdf)).
The guidance is not consistent; the common floor is **10x the CPA of the event you optimize for**.

Our ladder (choose the deepest rung whose CPA x 10 fits the daily budget; derived from our prices in section 7):

| Rung | TikTok event | Our event (today's name) | Expected cost (derived) | 10x rule needs |
| --- | --- | --- | --- | --- |
| 1 (goal) | Subscribe (first payment, with value) | `payment_succeeded` with `first = true` (Dodo webhook) | US$150 target | US$1,500/day. Not affordable now |
| 2 (start here) | CompleteRegistration | `signup_completed` / `/api/dentvideo/signup` | US$22.50 target | US$225/day. We run US$100/day, so learning is slow |
| 3 (fallback) | ViewContent (or a custom event) on preview played | `preview_started` / `preview_played` | not known; must be several times cheaper | US$100/day if CPA is about US$10 |
| 4 (last resort) | InitiateCheckout | `checkout_opened` | between rungs 1 and 2 | only useful as a quality signal, not for volume |

Rules: start on rung 2. If after 7 days the ad group has fewer than about 10 sign-ups, move to rung 3 in a new ad
group (attribution and optimization settings cannot be edited on a live ad group,
[Ad group attribution](https://ads.tiktok.com/help/article/attribution-settings-at-the-ad-group-level?lang=en)).
Move up to rung 1 only when an ad group produces at least 25 to 50 first payments a week. "ClickButton" is no
longer in TikTok's April 2026 standard-event list
([Standard events](https://ads.tiktok.com/help/article/standard-events-parameters?lang=en)); use ViewContent or a
custom event instead.

### Learning phase, waiting and judging

- Volatility "typically" starts to decline after about 25 campaign results or 7 days. Avoid pausing, edits that
  re-trigger learning, and unreasonable budget or creative volumes
  ([Learning phase](https://ads.tiktok.com/help/article/learning-phase?lang=en), Jun 2026).
- Do not change targeting, bid or budget before the ad group passes learning; afterwards wait at least 2 days
  between changes ([Budget best practices](https://ads.tiktok.com/help/article/budget-best-practices?lang=en), Aug 2026).
- Start to scale when an ad group generates at least 50 conversions within a week and meets the target
  ([Scaling auction ad spend](https://ads.tiktok.com/help/article/scaling-auction-ad-spend-solutions?lang=en), Apr 2025).
- Judge on 7-day windows, not daily numbers. Creative-level kills are allowed earlier (adding or removing an ad
  inside the ad group is the normal way to refresh, per [Creative best practices](https://ads.tiktok.com/help/article/creative-best-practices?lang=en)).

### Scaling

- Budget increases: at most 40% per step during learning, at most 30% after, never more often than every 2 days
  ([About budgets](https://ads.tiktok.com/help/article/budget?lang=en), Jul 2026). Another page says to keep the
  budget "within the 50% range" after learning ([Budget best practices](https://ads.tiktok.com/help/article/budget-best-practices?lang=en));
  we use the stricter 30%.
- On Maximum Results, increase by at least 20% at a time after learning
  ([Bidding best practices](https://ads.tiktok.com/help/article/bidding-best-practices?lang=en)).
- Alternative: add new ad groups instead of raising a Maximum Results budget
  ([CPA stability](https://ads.tiktok.com/help/article/how-to-achieve-cpa-stability-while-scaling-spending-on-tiktok?lang=en)).
- Smart+: up to +30% when it spends 90% or more of budget; bid edits up to 15% every 2 days after day 7
  ([Smart+ Web best practices](https://ads.tiktok.com/help/article/best-practices-for-smart-plus-web-campaigns?lang=en)).

### When to kill

- TikTok: close ads where the CPA is more than twice the usual, or with no conversions
  ([Performance Fundamentals](https://www.tiktok.com/business/en/blog/tiktok-fundamentals-unlock-full-potential-tiktok-advertising), 2024).
- Our numbers are in section 7.

## 3. Targeting

- **Broad first.** Ads reaching more than 80% of a country's users had 15% lower CPA and 20% higher conversion
  rate in TikTok's Q2 2023 tests; "when in doubt, do not restrict your targeting settings"
  ([Targeting best practices](https://ads.tiktok.com/business/en/blog/targeting-best-practices), 2023-11-01,
  TikTok's own test).
- **Interests and behaviours.** TikTok has no "dentist" profession target. Interests like dental health reach
  patients, not owners. Do not add them in round 1; if tested later, enable Smart Targeting, which on average
  improves CPA by 5% for web conversion advertisers and never expands age or gender
  ([same](https://ads.tiktok.com/business/en/blog/targeting-best-practices)).
- **Age.** 25+. Our choice: dentists finish dental school in their mid-twenties; 18 to 24 is mostly students and
  patients. TikTok's healthcare rules also require 18+ for medical institutions in many markets
  ([Healthcare and Pharmaceuticals](https://ads.tiktok.com/help/article/tiktok-ads-policy-healthcare-pharmaceuticals?lang=en), Sep 2026),
  which we meet anyway.
- **Language and location.** US + English for round 1. For Türkiye: Türkiye + Turkish, never mixed with US in one
  ad group (different CPA and different creative).
- **Gender.** All.
- **Custom audiences.**
  - Customer file: CSV or TXT of emails, phone numbers or mobile ad IDs, hashed or plain; "only opted-in people
    can be reached" ([Customer File audiences](https://ads.tiktok.com/help/article/customer-file?lang=en), Sep 2025).
    Our US outbound list of clinic emails could be used for retargeting or exclusion only if we have the right to
    use it this way (open question). Expect low match rates for work emails (our assumption, not measured).
  - Exclude existing customers (export of paying clinics' owner emails) once there are any.
  - Website visitor audiences need the pixel. With Events API only, we can still build audiences from events we
    send (for example ViewContent of the preview). Engagement audiences from people who watched our ads are the
    easiest retargeting pool for us.
- **Lookalikes.** Minimum source size is 1,000 people ([About lookalike audiences](https://ads.tiktok.com/help/article/lookalike-audience?lang=en), Jun 2025).
  We are far from 1,000 paying clinics, so lookalikes are not available for a while. TikTok recommends broad
  lookalikes when they are ([Targeting best practices](https://ads.tiktok.com/business/en/blog/targeting-best-practices)).
- **Placements.** TikTok recommends automatic placement including Pangle for reach
  ([Performance Fundamentals](https://www.tiktok.com/business/en/blog/tiktok-fundamentals-unlock-full-potential-tiktok-advertising)).
  For a B2B test we exclude Pangle (third-party apps) to keep the read clean; this is our judgement, not a TikTok
  recommendation.
- **Dayparting.** Ad scheduling by hours and days exists in the ad group's Budget and Schedule section
  ([How to check ad scheduling](https://ads.tiktok.com/help/article/how-to-check-ad-scheduling-in-tiktok-ads-manager?lang=en)).
  We found no evidence that it helps B2B on small budgets. Do not use it in the test; after 14 days look at
  sign-ups by hour before deciding.

## 4. Creative

### What wins (TikTok's own guidance)

- Made for TikTok: sound on, vertical 9:16, at least 720p, content inside the UI safe zone; feature real people;
  DIY, not overly polished ([Creative best practices](https://ads.tiktok.com/help/article/creative-best-practices?lang=en), Jun 2025).
- Hook, unique selling points, clear CTA. Put the hook in the first 6 seconds and the proposition in the first 3;
  use captions or text overlays ([same](https://ads.tiktok.com/help/article/creative-best-practices?lang=en)).
- Brand within the first 2 seconds; entertaining ads fatigue less; "high frequency cannot save poorly performing
  ads" ([Creativity pays dividends](https://ads.tiktok.com/business/en/blog/creative-effectiveness), 2025-05-05).
- Length: up to 60 seconds, "though 21 to 34 seconds performs best"; hook in three seconds
  ([Video advertising guide](https://ads.tiktok.com/business/en/guides/video-advertising-guide), undated).
- Lo-fi ads: +76% uniqueness, +33% consideration, +12% purchase intent vs average (TikTok/Lumen 2021 study, in
  [Performance Fundamentals](https://www.tiktok.com/business/en/blog/tiktok-fundamentals-unlock-full-potential-tiktok-advertising)).
- B2B: "humanize, edutain, empower"; use employees or creators as the face of the brand
  ([B2B guide](https://ads.tiktok.com/business/library/TikTok_B2B_Lead_Generation_Guide.pdf)). In the B2B case a
  founder-filmed clip beat motion graphics and stock footage ([GrowthSpree](https://www.growthspreeofficial.com/blogs/tiktok-ads-vs-meta-ads-for-b2b-saas-2026-the-benchmarks-a-real-b2b-test-and-how-to-use-each.md), **secondary**).
- TikTok's B2B guide advises showing value "with testimonials from existing clients". **We have none and must not
  invent any** (CLAUDE.md, "Honesty").

### Spark Ads vs non-Spark

- Spark Ads run organic posts from our own (or an authorised creator's) TikTok account; likes, comments, shares
  and follows go to the organic post. Supported for Conversions and Lead generation, video up to 10 minutes
  ([About Spark Ads](https://ads.tiktok.com/help/article/spark-ads?lang=en), Jun 2026).
- TikTok's small-business guide: test ideas with organic posts, then promote the winners with Spark Ads
  ([Video advertising guide](https://ads.tiktok.com/business/en/guides/video-advertising-guide)).
- Smart+ Web cannot mix Spark and non-Spark ads in one campaign
  ([Smart+ Web](https://ads.tiktok.com/help/article/about-smart-plus-web-campaigns?lang=en)).
- Third-party sites quote Spark Ads uplift figures (for example "142% higher engagement") that we could not trace
  to a TikTok publication, so they are not used here.
- **Our status:** `docs/GROWTH_LOG.md` (2026-11-22) says the TikTok account @dentvideo is not live yet. Until it
  has a few organic posts, run non-Spark ads.

### How many and how often

- 3 to 5 different creatives per ad group, 3 to 5 ad groups per campaign; big differences between creatives when
  testing ([Creative best practices](https://ads.tiktok.com/help/article/creative-best-practices?lang=en)).
- Refresh "when delivery results exhibit a consistently declining trend, or when daily new users are low"; add the
  new creatives to the existing ad group rather than creating a new one ([same](https://ads.tiktok.com/help/article/creative-best-practices?lang=en)).
- No official fixed refresh cadence exists. Practitioner rules of thumb disagree (for example a 20% to 40% week
  over week CTR drop, or rising CPM at frequency under 2), and one source notes these are rules of thumb, not
  standards ([PPC Land](https://ppc.land/creative-fatigue/), **secondary**). Our rule: plan 2 new videos a week and
  swap the weakest when its 7-day CTR falls 30% below its own first-week CTR.

### AI and disclosure

- TikTok requires a disclaimer ("This ad contains AI-generated content") for completely AI-generated or
  significantly AI-modified image, video or audio in non-Spark ads; undisclosed content can be rejected or
  restricted ([About ad disclaimers](https://ads.tiktok.com/resources/help/article/about-ad-disclaimers-in-tiktok-ads-manager?lang=en),
  Sep 2025 per search result). Our sample videos use a synthetic voice; turn the toggle on whenever a sample
  video appears, and use TikTok's AI label on organic posts used for Spark Ads (same rule we keep on Instagram,
  `docs/gtm/08-social-launch-kit.md`).

### Concrete hooks for DentVideo (US, English)

All hooks follow our rules: no invented results or statistics, no discounts, no free videos, no "best". The free
thing we may name is the live preview on dentvideo.com. Every sample clinic on screen carries the "sample, not a
real clinic" badge from the social kit.

| # | First 2 seconds (spoken + on-screen text) | Body (about 20 to 30 s) | CTA |
| --- | --- | --- | --- |
| 1 | "Dentists: this is what your Monday could look like." | Screen recording: five finished patient videos, captioned, in the clinic's colors; dentist taps Approve | "See your clinic's preview at dentvideo.com" |
| 2 | "Dentists, how many times a week does your front desk answer 'does whitening hurt?'" | A 20 s sample answer video in the clinic's colors; "general information, not a substitute for an exam" line | "Type your clinic name, see it on a video" |
| 3 | Founder to camera: "I built this for dentists who know they should post and never have the time." | Why it exists, what you get (5 videos every Monday, narrated, captioned, your logo) | "Preview first, then decide" |
| 4 | "Can a dental office post this? We check every script before you see it." | Two checks (health-advertising rules, clinical accuracy), "a careful filter, not legal advice", the dentist approves every video | "See how the check works" |
| 5 | "No avatar doctors. No fake patients. No auto-posting." | What DentVideo does not do, then what it does | "See a sample week" |
| 6 | "Agency, DIY, or software? A 30-second comparison for dental offices." | Category comparison, no named competitors | "Compare at dentvideo.com" |
| 7 | "$49 a month. Five patient videos every Monday. Cancel anytime." | Plain price and what is included; Practice adds the dentist's own recordings at $79 | "See your preview before you pay" |
| 8 | "POV: you're a dentist and your Instagram hasn't moved since March." | Monday delivery, approve on the phone, share from the clinic's own account | "Your clinic's preview" |

Do not use in ads: before/after images, treatment outcome claims, prices of dental treatments, children as the
main subject (see section 6), any client logo or testimonial.

## 5. Tracking

### What TikTok recommends

- Pixel and Events API together with event deduplication; share events consistently and pass all relevant match
  keys ([About Events API](https://ads.tiktok.com/help/article/events-api?lang=en), Apr 2025). Advertisers using
  both saw 19% more events and 15% better CPA on average (TikTok analysis Nov 2022 to Feb 2023, in
  [Performance Fundamentals](https://www.tiktok.com/business/en/blog/tiktok-fundamentals-unlock-full-potential-tiktok-advertising)).
- "Pixel or Events API set-up is a pre-requisite" for web conversions, so Events API alone is enough to run
  them ([About Events API](https://ads.tiktok.com/help/article/events-api?lang=en)).
- Deduplication needs the same `event_id` through Pixel and Events API; duplicates within 48 hours are merged.
  Not needed if each event goes through only one channel
  ([Event deduplication](https://ads.tiktok.com/help/article/event-deduplication?lang=en), May 2025).
- TikTok Click ID (`ttclid`) is appended to the landing URL; sending it with Pixel or Events API events lets
  TikTok match the conversion to the click; each click id follows the click-through window
  ([About TikTok Click ID](https://ads.tiktok.com/help/article/tiktok-click-id?lang=en), Sep 2025).
- The Pixel sets cookies; third-party cookies are on by default, first-party cookies optional; cookies expire
  after 13 months ([About TikTok Pixel](https://ads.tiktok.com/help/article/tiktok-pixel?lang=en), Jun 2026;
  [Cookies with TikTok Pixel](https://ads.tiktok.com/help/article/using-cookies-with-tiktok-pixel?lang=en), Jul 2025).
- Advanced Matching sends SHA-256 hashed email or phone. For regulated industries such as healthcare TikTok
  suggests Manual rather than Automatic Advanced Matching
  ([Advanced Matching for Web](https://ads.tiktok.com/help/article/advanced-matching-web?lang=en), Sep 2025).
- Landing pages must disclose data collection in a privacy policy
  ([Data Collection Standards](https://ads.tiktok.com/help/article/data-collection-standards?lang=en), Feb 2025).

### Recommended design for DentVideo: Events API only, no Pixel

Our site promises "no third-party advertising or analytics scripts" (privacy policy, `web/src/content/legal/en.ts`)
and `docs/ADS_TRACKING.md` §8 says "no Meta pixel, no third-party scripts, no ad cookies". The CSP in
`web/next.config.ts` allows scripts only from `'self'` (plus Turnstile), so a Pixel would be blocked anyway.
Adding the Pixel would mean a consent banner for cookies in the EU, a privacy rewrite and a CSP change. The
Google Ads design already solves the same problem server-side; copy it:

| Step | TikTok event | Where it fires (existing code) | Data sent |
| --- | --- | --- | --- |
| Landing with `ttclid` | none (store the click) | `AdCapture` / `ad-click.ts`, same consent rules as gclid | `ttclid` kept in this site's storage, max 90 days |
| Preview played | ViewContent (rung 3 only) | `/api/dentvideo/event` `preview_started` | `ttclid`, event_id, time, IP + user agent of the request |
| Account created | **CompleteRegistration** | `/api/dentvideo/signup` (where `dv_signup` is recorded) | `ttclid`, event_id = account id + name, time |
| Checkout opened | InitiateCheckout (quality signal) | `checkout_opened` | `ttclid`, value, currency |
| First payment | **Subscribe** (value = first charge, currency) | `billing-activation.ts` (where `dv_paid` is recorded, `first = true`) | `ttclid`, event_id, value, currency |

Attribution window for these ad groups: 7-day click, 1-day view (default for web; click options 1, 7, 14, 28
days; view off, 1 or 7 days; locked after publishing)
([Ad group attribution](https://ads.tiktok.com/help/article/attribution-settings-at-the-ad-group-level?lang=en), Nov 2025).
If sign-up to payment often takes more than 7 days, measure it in `/admin/funnel` and consider 14 or 28 days for
a Subscribe-optimized ad group later. How old an event the Events API still accepts is not confirmed in TikTok's
own docs (one vendor says 28 days, [Amperity](https://docs.amperity.com/user/events_tiktok_ads_manager.html),
**secondary**): send events in real time, not in a weekly batch like the Google CSV.

UTM tags (the site keeps lowercase slugs, `attribution.ts`): `utm_source=tiktok&utm_medium=paid-social&utm_campaign=us-web-signup&utm_content=<ad-slug>`.
Then `/admin/funnel` shows TikTok sign-ups and payments by ad without any TikTok data, which is our ground truth
when TikTok's own reporting and ours disagree.

## 6. Healthcare and dental ad policy (US and Türkiye)

**What we advertise is software for clinics, not a medical service.** The healthcare policy's "medical
institutions" rules are written for clinics and hospitals. Our risk is that ad review reads a dental sample video
as a health ad. Write the first line and caption so it is obvious the advertiser is a software company.

**TikTok's global principle.** Healthcare products and services "must be in compliance with all applicable laws
and regulations in each market"; medical services with remote diagnosis or remote treatment are not allowed
([Healthcare and Pharmaceuticals](https://ads.tiktok.com/help/article/tiktok-ads-policy-healthcare-pharmaceuticals?lang=en), Sep 2026).

**United States** ([same page](https://ads.tiktok.com/help/article/tiktok-ads-policy-healthcare-pharmaceuticals?lang=en)):
medical institutions and cosmetic clinics "may be allowed" if they comply with local law and restrict ads to 18+;
certifications may be required. In the US and Canada TikTok now allows cosmetic surgery and related aesthetic
procedure ads only with a TikTok sales representative's permission, licensed providers, risk disclosure, and no
"before-and-after" imagery that exaggerates results
([Cosmetic surgery update](https://ads.tiktok.com/help/article/update-to-cosmetic-surgery-na-march-2026?lang=en), Apr 2026).
In other markets TikTok lists "cosmetic dentistry" under aesthetic treatments that need a sales rep and must
avoid "prohibited testimonials or before-and-after imagery (where restricted)" ([Healthcare page](https://ads.tiktok.com/help/article/tiktok-ads-policy-healthcare-pharmaceuticals?lang=en)).
The 2026 policy change log has no dental-specific change
([Key TikTok Ad Policy Updates](https://ads.tiktok.com/help/article/tiktok-ad-policy-change-log-2026?lang=en), Nov 2026).

**Türkiye** ([same page](https://ads.tiktok.com/help/article/tiktok-ads-policy-healthcare-pharmaceuticals?lang=en)):
cosmetic clinics are **not allowed**; medical institutions only with proof of approval from the Ministry of Health
and 18+ targeting; "medical-related products or services" not allowed; **medical claims are not allowed**,
including claims "to treat, cure, heal, or prevent any medical condition", encouraging self-diagnosis, and
"featuring or appealing to people of 18 years and younger".
Separately, Turkish law (Sağlık Hizmetlerinde Tanıtım ve Bilgilendirme Faaliyetleri Hakkında Yönetmelik, Resmî
Gazete 12 November 2025) restricts clinics and doctors to informative posts and, as reported, bars paid or
sponsored content on their pages ([Alomaliye, 2025-11-12](https://www.alomaliye.com/2025/11/12/saglik-hizmetlerinde-tanitim-ve-bilgilendirme-faaliyetleri-hakkinda-yonetmelik-2025/),
**secondary** summary of the Official Gazette; see also `docs/MARKETS.md`).

**What gets rejected or must be avoided (our checklist).**

1. Before/after images of teeth, smiles or treatments. Never.
2. Any claim that a treatment cures, prevents or heals (for example "prevents cavities"). In TR this is an
   explicit ban. Sample videos about prevention (the TR social-kit post "Çocuklarda çürüğü önlemek") must not be
   used as TR ads.
3. Children as the subject or audience. Explicit ban in TR; avoid everywhere.
4. Treatment prices, discounts or campaigns. Our own rules forbid discounts anyway.
5. Testimonials, review stars, client logos. We have none and must not imply any.
6. Outcome promises for the clinic ("more patients", "fill your chair"). Our rules forbid them
   (`docs/gtm/README.md`).
7. Synthetic voice or AI visuals without the AI disclosure (section 4).
8. In TR ads: never suggest that clinics should boost or sponsor their DentVideo posts; the product is for organic,
   informative posting.

## 7. Launch plan

### Economics (derived from our prices)

- Prices: Starter US$49, Practice US$79 per month, monthly, cancel anytime (`web/src/lib/dentvid/pricing.ts`).
- **Target cost per paying clinic (US): US$150.** This is the `dv_paid` value in `web/src/lib/dentvid/ad-conversions.ts`,
  described there as "roughly the target cost per paying clinic". It equals 3.1 months of Starter
  (150 / 49) or 1.9 months of Practice (150 / 79). TR target: US$100 (same file).
- **Kill line: US$300 per paying clinic** (2x target, matching TikTok's "CPA more than twice the usual" rule).
- **Target cost per sign-up: US$22.50** = 150 x 15%, where 15% sign-up to paid is our **planning assumption**
  (no measured rate exists yet; `docs/gtm/01-icp-and-markets.md` assumes 35% preview to paid, also unmeasured).
  Replace it with the real rate from `/admin/funnel` after the first 14 days.
- TikTok's 10x rule would want US$225/day for a US$22.50 CPA. We plan US$100/day, so expect to stay in learning
  and to judge directionally. Raising to US$225/day is the owner's call (open question 2).

### Structure and exact settings (round 1, US)

**Campaign `us-web-signup`**

- Advertising objective: Sales; destination: Website; Smart+ toggle: **off**.
- Campaign budget: open (no limit, no CBO) in week 1.

**Ad group A `us-broad-signup` (days 1 to 14)**

- Optimization location: Website, Events API data source.
- Optimization goal: Conversion; event: **CompleteRegistration**.
- Bid: **Maximum Results**.
- Budget: daily **US$100**; schedule: continuous, no dayparting.
- Attribution: 7-day click, 1-day view; event count: Once.
- Placement: TikTok only; Pangle, Lemon8 and Search off.
- Location: United States; language: English; age: 25 to 34, 35 to 44, 45 to 54, 55+; gender: all.
- Audiences, interests, behaviours: none; Smart Targeting: off (nothing to expand).
- Ads: 5 non-Spark videos (hooks 1, 2, 3, 4, 7 from section 4), each linking to the English landing with the UTM
  tags above (`utm_content` = hook slug). AI disclosure toggle on for any video containing a sample with the
  synthetic voice. Comments: on, read daily, reply as DentVideo.

**Ad group B `us-broad-signup-2` (from day 8, only if the rules below allow)**

- Same settings as A, US$50/day, the 2 best videos from A plus 3 new hooks (5, 6, 8).
- If two ad groups run, switch the campaign to campaign budget at the sum of both and keep at least US$20 per ad
  group minimum ([About budgets](https://ads.tiktok.com/help/article/budget?lang=en)).

### 14-day schedule with decision rules

Total planned spend: about US$1,400 (US$100/day for 14 days; B is funded by moving budget from losing ads, not by
adding money, unless the owner approves more).

| Day | Action | Decision rule (numbers) |
| --- | --- | --- |
| 0 | Verify tracking end to end with a test click (as in `docs/ADS_TRACKING.md` §6): `ttclid` stored, CompleteRegistration and Subscribe arrive in Events Manager | No launch until both test events show up |
| 1 to 3 | Launch A. Watch delivery only. No edits | If an ad has no impressions after 24 h, check review status only |
| 4 | Creative check per ad (not ad group) | Pause an ad with 3,000+ impressions and CTR under 0.4% (half of the 0.84% average, [WebFX](https://webfx.com/blog/social-media/tiktok-benchmarks)) or CPC over US$3.50 (top of B2B range, [Stackmatix](https://stackmatix.com/blog/tiktok-ads-cost-benchmarks)). Keep at least 3 ads live |
| 7 | First ad group read (7-day window) | **Kill A** if spend is US$150 or more with 0 sign-ups. **Keep** if cost per sign-up is US$45 or less (2x target). **Strong** if US$22.50 or less. If fewer than about 10 sign-ups, plan rung 3 (ViewContent) for ad group B instead of CompleteRegistration |
| 8 | Start B per the rules above; replace paused ads in A with new hooks | A is not edited apart from adding or removing ads |
| 10 to 11 | Payment read | Count first payments by `utm_content` in `/admin/funnel`. If cost per paying clinic is already over US$300 with 0 payments at US$1,000 spent, stop the campaign |
| 12 | Budget step (only if allowed) | If A has exited learning (TikTok status) and its cost per sign-up is at or under US$22.50: switch A to Target Cost per Result at the observed CPA (hybrid bidding) and raise budget by 20% to 30% |
| 14 | Verdict on the whole test | See below |

**Verdict at day 14 (about US$1,400 spent).**

| Result | Meaning | Next step |
| --- | --- | --- |
| 9 or more paying clinics (cost per paying clinic at or under about US$155) | **Scale.** TikTok works at our target | Raise budget 20% to 30% every 2 to 3 days; add Spark Ads; plan Smart+ Web challenger with 6+ proven creatives |
| 5 to 8 paying clinics (US$175 to US$280) | **Keep and iterate** | Another 14 days, new hooks, same budget; test Lead Gen instant form ad group |
| 1 to 4 paying clinics, cost per sign-up at or under US$45 | **Funnel problem, not traffic** | Fix landing to payment before spending more; keep a small always-on (US$30/day) for creative learning only |
| 0 paying clinics, or cost per sign-up over US$45 | **Stop paid TikTok** | Keep organic posting; revisit after Google/Meta results |

### KPI targets (US round 1)

| KPI | Target | Source or derivation |
| --- | --- | --- |
| CPM | expect US$10 to 18 | B2B SaaS range ([Stackmatix](https://stackmatix.com/blog/tiktok-ads-cost-benchmarks), **secondary**) |
| CTR (destination clicks) | 0.8% or more | 0.84% average ([WebFX](https://webfx.com/blog/social-media/tiktok-benchmarks), **secondary**) |
| CPC | US$2.00 or less | inside the US$1.50 to 3.50 B2B range ([Stackmatix](https://stackmatix.com/blog/tiktok-ads-cost-benchmarks)) |
| Cost per sign-up | US$22.50 or less (kill above US$45) | derived: 150 x 15% assumption |
| Sign-up to first payment | 15% or more | planning assumption to be replaced with real data |
| Cost per paying clinic | US$150 or less (kill above US$300) | `ad-conversions.ts` dv_paid value; 2x rule from TikTok |
| Share of internal traffic in TikTok-tagged sessions | 0 | `docs/ADS_TRACKING.md` §7 (owner and QA browsers flagged) |

### Türkiye (round 2, after the US read)

Same structure, Turkish creatives, location Türkiye, language Turkish, age 25+. Target cost per paying clinic
US$100 (kill above US$200) and cost per sign-up US$15 (100 x 15%). Budget US$40 to 50/day, which is above
TikTok's US$20 ad group and US$50 campaign minimums only if one ad group runs. Apply section 6 strictly: no
prevention claims, no children, no suggestion to sponsor clinic posts. Ask the owner whether TR should go first
(open question 1).

## Gaps in our tracking (checked in `web/` on 2026-11-28; no code was changed)

1. **`ttclid` is dropped.** `web/src/lib/dentvid/ad-click.ts` accepts only `gclid`, `gbraid`, `wbraid`
   (`CLICK_TYPES`), so a TikTok click is never stored. The database enforces the same list:
   `supabase/liman/0019_dentvid_ad_conversions.sql` has `check (click_type in ('gclid', 'gbraid', 'wbraid'))` on
   both tables. A new migration is needed. The `CLICK_ID` pattern (`^[A-Za-z0-9._-]{6,200}$`) has not been checked
   against real `ttclid` values; verify with a real click before relying on it.
2. **No TikTok Events API sender.** `ad-conversions.ts` only knows `dv_signup` and `dv_paid` with fixed USD values
   and a Google CSV export. TikTok needs a real-time server call (Events API) with `event_id`, `ttclid`, IP, user
   agent and, for Subscribe, the real value and currency. The hook points already exist: the sign-up handler and
   `billing-activation.ts` (first Dodo payment).
3. **No TikTok Pixel, by design.** No `ttq` code anywhere in `web/src`; the CSP (`web/next.config.ts`) would block
   `analytics.tiktok.com`; the privacy policy says no third-party ad scripts. Recommendation: keep it that way and
   use Events API only (section 5). If the owner wants the Pixel, it needs a cookie consent banner for EU/UK/CH
   visitors, a CSP change and a privacy rewrite.
4. **One click per account.** The current tables keep one ad click per account (first touch). If a clinic clicks a
   Google ad and later a TikTok ad, only one network gets the conversion. Decide whether first touch is fine.
5. **Consent prompt names only Google.** `web/src/components/dentvid/ad-consent-prompt.tsx` asks "May we tell
   Google Ads which ad brought you?" in each language. A TikTok click from the EU/EEA/UK/CH needs its own wording
   naming TikTok (US and TR visitors need no prompt under the current rules).
6. **Privacy policy and DPA name only Google Ads** as an ad recipient (`web/src/content/legal/*.ts`, §2, §4, §5,
   retention). TikTok must be added in all 8 languages before the first TikTok click is stored.
7. **No ViewContent-level server event with a click id.** `/api/dentvideo/event` records `preview_started`, but
   funnel events deliberately carry no click ids (`events.ts`). Rung 3 of the event ladder needs a separate,
   consent-aware path.
8. **Internal-traffic exclusion** must also cover `ttclid` (internal browsers keep no click id today only for the
   Google types).
9. **No TikTok business account or organic posts yet** (`docs/GROWTH_LOG.md`, 2026-11-22), so Spark Ads and
   engagement retargeting are not available at launch.
10. **No Events API credential.** The access token must be stored with the environment's credential mechanism,
    never in the repo or chat.

What already works: UTM first-touch attribution on every DentVideo page, carried through `/start` and the Dodo
checkout, with internal traffic excluded (`attribution.ts`, `docs/ADS_TRACKING.md` §7). TikTok sign-ups and
payments will appear in `/admin/funnel` under `tiktok / paid-social` from day one, even before the Events API
exists. That is enough to measure a test, but not enough for TikTok to optimize delivery.

## Open questions for the owner

1. **Which market first?** You asked for US first; `docs/gtm/01-icp-and-markets.md` ranks Türkiye first. TikTok's
   rules in Türkiye are stricter for anything health-related (section 6).
2. **Budget approval.** US$1,400 over 14 days at US$100/day (under TikTok's 10x guidance), or US$225/day
   (about US$3,150) to give the algorithm a real chance? No spend happens without your explicit approval.
3. **Events API work.** May the dev agent build the `ttclid` capture, migration, consent copy, privacy update and
   Events API sender (gaps 1, 2, 5, 6, 8)? This is a measurement change to money-adjacent code and goes through the
   release gate.
4. **Pixel: yes or no?** We recommend no (keeps the "no third-party scripts" promise).
5. **TikTok account.** Will you open the TikTok business account (@dentvideo) and post the social-kit videos
   first, so we can use Spark Ads?
6. **Customer file.** May the US outbound clinic list be uploaded to TikTok as a custom audience (hashed)? This
   depends on how the list was collected and on our privacy policy.
7. **Who films?** Hook 3 needs the founder on camera (in English for the US). Is that acceptable?
8. **Lead Gen instant form.** If tested in round 2, who follows up with form leads and how fast?
