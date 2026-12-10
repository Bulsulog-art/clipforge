# DentVideo — growth log

One entry per growth change: what shipped, why, what to watch. Newest first.

## 2026-12-10: Fewer, stronger pages (six into two), legal pages out of the index, "dental" in every H1

**Why.** Search Console (URL-prefix property, read by the owner 2026-12-10): sitemap read OK (237 discovered),
215 indexed, 175 not indexed, of which 141 "Crawled, currently not indexed", 11 "Discovered, not indexed",
16 redirects, 4 "Not found (404)", 3 blocked by robots.txt. 28 days: 11 clicks, 933 impressions, average position
37.2. Google knows the site; it is choosing not to index much of it. Six English pages answered the same two
questions ("agency or software?", "how do I get patient-education videos?"), and llms.txt gave both "four" and
"five" ways for the same fact.

**What shipped** (branch `claude/seo-geo-fixes`)

- Six English pages became two (`web/src/lib/dentvid/merged-pages.ts`); the other four answer **301**:
  - `/guides/dental-marketing-agency-vs-patient-education-video-software` and `/videos/dentvideo-vs-dental-marketing-agency`
    → `/guides/dental-video-marketing-agency-or-software` (now holds the cost-at-a-glance and weekly-task tables, the
    hidden costs, the ADA fee-splitting point with the ADA Code PDF as source, how to compare quotes).
  - `/guides/best-way-to-get-patient-education-videos` and `/videos/dentvideo-vs-agency-canva-chatgpt`
    → `/videos/ways-to-make-dental-patient-education-videos` (now also has the library license checks, where ChatGPT
    fits, and the five choosing questions; the sourced, dated price claims stay).
  - English has no "compare" or "vs-agency" page any more; the DE/TR/ES ones keep their hreflang groups, with
    x-default on the group's first page where there is no English one.
- llms.txt: one count (five ways), every quick answer points at a page that exists; `LLMS_UPDATED` 2026-12-10.
- Terms, privacy, refunds and DPA (8 languages, 32 URLs): `noindex, follow` and out of the sitemap. Still linked
  from every footer and llms.txt. The imprint stays indexed (company facts). Sitemap: 237 → 201 URLs.
- Homepage H1 and meta description name the dental clinic in all 8 languages (EN "Dental patient-education videos,
  every Monday. You approve. You post."). The site-wide default description and the share cards no longer
  describe the old "five-minute phone recording" product.
- Guide H1s matched to the queries they already get impressions for: "Dental patient education videos: topics, uses
  and accuracy", "Dental social media post ideas: a year of safe topics".
- Entity: the Brand node inside the Organization now carries the same definition as llms.txt, the
  SoftwareApplication node and the homepage. `sameAs` stays Instagram only, with commented slots for LinkedIn and
  Crunchbase (`web/src/content/guides/entity.ts`).
- Bing: the `msvalidate.01` meta already renders from `DENTVIDEO_BING_SITE_VERIFICATION` (no token in code); now tested.
- Tests: `web/src/lib/dentvid/seo-geo-2026-12-10.test.ts` (redirects through the middleware, no link or sitemap entry
  to an old address, dental in title/H1/description per language, one definition, noindex legal pages, Bing meta).

**Measured before shipping**

- Live crawl of all 237 sitemap URLs: every page 200, 253 internal link targets, none redirecting or 404. After this
  deploy the four merged URLs would have been linked from the footer and hubs; those links are gone with the pages.
- Near-duplicate check (5-word shingles, same language): highest overlap 11 % (two Turkish example pages). The
  "crawled, not indexed" pages are not textual copies; the likely causes are a young domain with no links and many
  short pages (legal documents, ~140 to 370-word example and imprint pages).
- The four GSC 404s are not identifiable without the URL list. The only known candidates are the four sample files
  removed on 2026-12-02 (`/samples/fr/visites-dentiste.*`, `/samples/tr/dis-beyazlatma.*`), which answer 410 on
  purpose (GSC files 410 under "Not found (404)").

**Deployed and pinged (2026-12-10)**

- PR #360, squash merge `6151deb3`, Coolify web deployment `mb03vfjtvqcgvuk2lln12txd` (worker not redeployed,
  running:healthy). Live: the four old URLs answer 301 with the query kept, sitemap 201 URLs and valid XML,
  llms.txt / llms-full.txt / sitemap.xml identical by SHA-256 to the local build, terms/privacy noindex.
- `node scripts/indexnow.mjs` (once, after the deploy): **HTTP 200 for 201 URLs**.

**Watch**

- GSC Pages: "Crawled, currently not indexed" count weekly; the 32 legal URLs move to "Excluded by noindex".
- GSC Performance for "dental patient education videos", "dental social media", "patient education dental implants",
  "dental video marketing" on the two merged pages.
- Owner: export the 404 and "crawled, not indexed" URL lists from GSC (Pages → each reason → Export) so the next round
  can act on named URLs instead of inference.

## 2026-11-23: English buyer-intent guides and GEO hardening of every English guide

**Why.** The English guides covered "how to post"; nothing answered the questions people ask just before buying
(agency or software, which way to get videos, is it worth it for a small practice, what the UK and US rules mean
for each video). Answer engines also quote short, self-contained passages, so every English guide now leads with one.

**What shipped** (branch `claude/dentvideo-seo-round2`)

- Five English guides (`web/src/content/guides/buyers-en.ts`), no named competitors (categories only; the sourced
  price comparison stays on the `/videos` answer pages, which these link to):
  `/guides/dental-marketing-agency-vs-patient-education-video-software`,
  `/guides/best-way-to-get-patient-education-videos`, `/guides/dental-video-marketing-for-small-practices`,
  `/guides/patient-education-videos-uk-dental-practices`, `/guides/patient-education-videos-us-dental-practices`.
- Key takeaways: a new optional `takeaways` field, rendered under the intro (label in `guides/ui-takeaways.ts`, kept
  out of the landing's client bundle) and copied into llms-full.txt. All 28 English guides have three to five.
- Every English intro is now a 40 to 60 word direct answer; every em dash is gone from English guide text.
- Internal links: each new page links 3+ guides and the free preview; seven existing guides link back to them.
- llms.txt: five new quick answers (easiest way to post weekly, what the software costs and includes, small
  practices, UK rules, US rules), prices from billing and plan contents from the English landing.
- `updated` bumped to 2026-11-23 on the 23 changed English guides (sitemap lastmod); `reviewed` keeps the date the
  facts were last checked. New pages have no `topic`, so no hreflang. Test: `guides/geo-en.test.ts`.

**Key sources (read 2026-11-23)**

- UK: GDC guidance on advertising (effective 30 Sep 2013) and on social media (27 Jun 2016); CAP Code scope,
  Sections 3 and 12; ASA teeth whitening advice (16 Sep 2025).
- US: 45 CFR 164.501 and 164.508(a)(3) via Cornell LII; ADA Code, advisory opinions revised to October 2024
  (5.F, 5.F.1 authorship, 5.F.7 social media, 5.H/5.I specialty, 4.E.1 split fees). hhs.gov and ftc.gov refused
  automated requests that day, so the new pages do not cite them.

**Watch**

- GSC queries "dental marketing agency vs", "patient education videos for dental practice", "dental video marketing
  small practice", "patient education videos uk/us"; watch for overlap with `/videos/ways-to-make-dental-patient-education-videos`.
- Run `node scripts/indexnow.mjs` after deploy for the new and changed URLs.

## 2026-11-09 — Owning "DentVideo" and the dental-video searches we can win

**Why.** The owner wants DentVideo first when people type "dent…/dental…". Google Suggest (≈130 seeds, 8 markets)
shows the head terms are patient searches (*dentist near me, dental insurance, dentolo, dentista…*) — not winnable or
useful. "dentvideo" has no suggestions and no strong incumbent, so the brand is ours to take; "dent video" (two words)
is shared with car dent-repair videos. Commercial demand exists for AI/patient/clinic video phrasings in every market.
Full map and outlook: `docs/SEO_PLAN.md` §9.

**What shipped** (branch `claude/seo-own-dental-video`)

- 12 commercial pages at `/videos/<slug>`, one product page per language + a fair comparison (DentVideo vs agency vs
  Canva vs ChatGPT) in en/de/es/tr, each with the three real sample videos, the checks, "what DentVideo does not do",
  FAQ and links to its guides:
  `/videos/ai-dental-video-maker`, `/videos/dentvideo-vs-agency-canva-chatgpt`, `/videos/zahnarztpraxis-videos-ki`,
  `/videos/dentvideo-agentur-canva-chatgpt`, `/videos/videos-dentales-con-ia`, `/videos/dentvideo-agencia-canva-chatgpt`,
  `/videos/dis-klinigi-sosyal-medya-videolari`, `/videos/dentvideo-ajans-canva-chatgpt`,
  `/videos/videos-traitements-cabinet-dentaire`, `/videos/shika-kanja-setsumei-doga`,
  `/videos/fidyohat-iyadat-al-asnan`, `/videos/filmy-marketing-stomatologiczny`.
- Brand entity: WebSite node (name DentVideo, alternateName "Dent Video") and one SoftwareApplication/Organization
  `@id` across landings, About, guides and the new pages; About pages retitled "What is DentVideo? …" in 8 languages
  with brand FAQ (price → pricing, sign-in, mobile app, reviews — honest: none yet); `SAME_AS` ready but empty.
- Internal links: every guide shows a descriptive link to its language's product page (agency/tool guides: the
  comparison, also linked inline); hubs, About pages and the footer link the commercial pages; footer "Sign in" link.
- Sitemap, hreflang (per page kind), llms.txt and llms-full.txt include the new pages. No new client JS: pages are
  server-rendered, videos `preload="none"`, the footer gets only paths and labels.
- Tests: `web/src/content/solutions/solutions.test.ts` (lengths, compliance words, prices, links, hreflang
  reciprocity, sitemap, JSON-LD, llms, header language) + no-free-trial scan of the new copy.

**Watch**

- GSC: position for "DentVideo" (target 1 within weeks of indexing), impressions per `/videos/…` page and query (§9.3).
- Native review before promoting ja/ar/pl pages; refresh the reviews FAQ once G2/Capterra/OMR reviews exist.
- Off-site (owner): `NEXT_PUBLIC_DENTVIDEO_URL`, GSC + Bing, IndexNow, LinkedIn/Crunchbase/Product Hunt/G2 profiles
  (then fill `SAME_AS`), trade-press links to the `/videos/…` pages. No Google Business Profile (not eligible).

## 2026-11-09 — First native guides for Japanese, Arabic and Polish; their guides hubs go live

**What shipped** (branch `claude/growth-ja-ar-pl`)

Six guides written natively (not translated), two per new market: one on the market's health-advertising rules for
clinic social media, one practical "what a dental clinic can post" guide (topics, formats, an approval workflow, a
pre-post checklist). Each has a quotable first paragraph, checklists, an FAQ, dated official sources and links to its
hub, the other guide and the landing/sign-up.

| Lang | Guide | URL |
| --- | --- | --- |
| ja | 医療広告ガイドラインと歯科医院のSNS | `/guides/iryo-kokoku-guideline-shika-sns` |
| ja | 歯科医院はSNSで何を投稿できるか | `/guides/shika-iin-sns-toko-naiyo` |
| ar | ضوابط الإعلان الصحي لعيادات الأسنان في الخليج | `/guides/dawabit-ilan-iyadat-al-asnan-al-khaleej` |
| ar | ماذا تنشر عيادة الأسنان على وسائل التواصل؟ | `/guides/madha-tanshur-iyadat-al-asnan` |
| pl | Reklama gabinetu stomatologicznego a Kodeks Etyki Lekarskiej | `/guides/reklama-gabinetu-stomatologicznego-kodeks-etyki` |
| pl | Co może publikować gabinet stomatologiczny w social mediach | `/guides/co-publikowac-gabinet-stomatologiczny` |

Hubs `/ja/guides`, `/ar/guides`, `/pl/guides` now exist (ja and ar in their own route folders for their web fonts; pl
through `[locale]/guides`). Because hub visibility follows `hasGuides()`, the header/footer "Guides" link, the mobile
menu, the landing's guides block, the sitemap (with hub hreflang across all eight languages), llms.txt and
llms-full.txt picked them up without special cases.

Rendering: guide pages now load Noto Sans JP / IBM Plex Sans Arabic (not preloaded, so other guides pay only for the
@font-face rules), set `dir="rtl"` on Arabic `<main>`, and mirror arrows and paddings. Guide share cards draw Japanese
titles in a Noto Sans JP subset; Arabic cards fall back to the wordless card, as the Arabic landing does (next/og
cannot shape Arabic). Word counts now segment Japanese with `Intl.Segmenter`, so the 900-word and intro-length tests
apply to Japanese too.

**Key regulatory points (verify on each refresh)**

- ja: MHLW 医療広告ガイドライン (last amended 2024-09-13 per MHLW) and the 事例解説書 第6版 (March 2026, with SNS/video
  examples). No article numbers quoted.
- ar: DHA social-media standards v1.1 (2022) + circular CIR-2026-00000144 (17 Aug 2026); DoH circular 26/2023; MOHAP
  social-media advertising licence; UAE Media Council advertiser permit (mandatory from 1 Feb 2026, reported);
  Saudi MOH on Article 10 of the Health Professions Practice Law and a June 2026 licence suspension. The Saudi executive
  regulations and the DoH guideline text were not read directly; the guides say so.
- pl: Kodeks Etyki Lekarskiej in force 1 Jan 2025, art. 71 (via NIL text + NIL commentary); art. 14 ust. 1 of the
  ustawa o działalności leczniczej (Dz.U. 2026 poz. 156) still says information by a healthcare provider may not have
  the features of advertising — the guide tells clinics to treat that as binding.

**Watch**

- GSC by folder `/ja`, `/ar`, `/pl` and the six slugs; request indexing of the three hubs; run `node scripts/indexnow.mjs`.
- Native review: a Japanese 歯科医師 or 医療広告 specialist, a UAE/KSA healthcare-compliance contact, a Polish
  izba-aware lawyer — before promoting these guides.
- Next: per-market topic guides (ja: 自由診療の限定解除; ar: DHA approval workflow; pl: opinie pacjentów / ZnanyLekarz).

## 2026-11-22: English channel guides (US/UK), definition, Instagram sameAs

**Shipped**

- Five English guides (`web/src/content/guides/channels-en.ts`): YouTube Shorts for dentists, Google Business Profile
  for dentists, dental Instagram captions, dental waiting room TV, dental videos without being on camera. Each has an
  FAQ, a soft CTA to the free preview, links to the product and to related guides; sitemap, llms.txt and llms-full.txt
  pick them up from the library.
- Platform facts read on the official pages on 2026-11-22: Shorts up to three minutes; YouTube health source features
  list licensed doctors, nurses, psychologists, MFTs and clinical social workers (not dentists); YouTube GenAI
  disclosure examples; Business Profile videos up to 30 s / 75 MB / 720p, posts archived after six months without a
  date range; GOV.UK on TheMusicLicence. Instagram's five-hashtag cap (announced December 2025) also corrected in the
  en/de/fr post-ideas guides, which said five to ten.
- `SAME_AS`: https://www.instagram.com/dentvideo/ only. YouTube @dentvideoapp and TikTok @dentvideo wait until live.
- English definition now names the weekly delivery (five videos every Monday); the English pricing intro is a
  self-contained paragraph saying what DentVideo is.

**Watch**

- ~~The worker's Instagram post kit still emits 5–10 hashtags (up to 12 in `finalHashtags`): above Instagram's cap.~~
  Fixed in the follow-up below.
- After deploy: IndexNow for the five new URLs and the three edited post-ideas guides only (not the whole sitemap).

## 2026-11-22: Every Instagram hashtag list capped at five

**Why.** Instagram allows at most five hashtags per post and Reel (announced December 2025); the post kit gave 5 to 10.

- One constant per codebase: `INSTAGRAM_MAX_HASHTAGS = 5` in `worker/src/lib/hashtags.ts` and
  `web/src/lib/dentvid/posting.ts`, `PostKit.maxHashtags` in the iOS core. Lists are trimmed in order (the clinic's own
  tag, then local, then topic tags) with duplicates dropped.
- Worker: post kit, copywriter prompt and `finalHashtags`, ClipForge Instagram publisher. TikTok / Shorts keep three.
- Web: kits stored before the cap have their closing hashtag line cut to five when shown; samples trimmed to five.
- Guides: the Turkish and Spanish post-ideas guides said five to ten; now "at most five". ja/ar/pl named no number.

**Watch**

- After deploy: IndexNow for the two edited guides only.
