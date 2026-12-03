# DentVideo: brand search plan

Written 2026-12-03 (branch `claude/seo-brand-dec03`). Goal: dentvideo.com is the first result for its own name,
"DentVideo" and "dent video", and US dentists start finding the guides. **Nothing in this file has been submitted.**
Every listing below needs the owner's approval and the owner's own account. It costs nothing unless marked.

This file supersedes the profile text in `docs/OFFSITE_PLAN.md` §(d)3. That text predates the current product
(it says seven languages, "one tap" approval and old plan contents). Use the text in section 4 below.

---

## 1. Where things stand (measured 2026-12-03)

**What search engines show.** Free web search (one engine, US, 2026-12-03) returned **no dentvideo.com page** for
`site:dentvideo.com`, `dentvideo`, `"dentvideo.com"`, `DentVideo dental patient videos` or `DentVideo Bulsu Labs`.
The results were USC Libraries' dental video encyclopedia, a University of Michigan "DENT-Video" service page, a
WordPress dental-video plugin, Quintessence's Dental Video Magazin, ADA Toothflix, ViewMedica, Spear and HeyGen blog
posts. Direct Google/Bing result pages could not be fetched from the sandbox, so Search Console is the only place to see
Google's own index. In short: **the domain is not indexed yet, or only barely.** It is not a ranking problem yet.

**What the site itself does (all 231 sitemap URLs fetched 2026-12-03):** 231/231 return 200 to browsers, Googlebot,
Bingbot and OAI-SearchBot (no bot challenge); one H1 each; self canonical; no `noindex` (meta or header); every JSON-LD
block parses; hreflang reciprocal with x-default; no duplicate titles or descriptions; every internal link resolves
(the only links outside the sitemap are `/start?...`, which robots.txt disallows on purpose); `www` 308-redirects to
the apex; unknown paths return 404. robots.txt allows everything public and names the sitemap. The site is ready to
be crawled. What it lacks is **discovery and corroboration**: almost no other site links to it or names it.

**What changed on the site in this branch**

- Brand entity JSON-LD: `alternateName` is now `Dent Video`, `DentVideo.com`, `DentVideo app` on the WebSite,
  Brand and SoftwareApplication nodes. The Organization (Bulsu Labs, legal name "BLS AI AUTOMATION" DOO PODGORICA,
  register number, PIB, address, contact `hello@dentvideo.com`) now carries `alternateName` "BLS AI Automation DOO"
  and a full `Brand` node "DentVideo" (logo, url, sameAs). The SoftwareApplication names the company as `creator`.
  The About pages now carry the WebSite node too, so the site name is stated on the landing and About in all eight
  languages. Tests: `web/src/content/guides/us-practice-en.test.ts` ("brand entity").
- About pages (8 languages): the "Publisher" fact now names the company, its city and the contact address, in text a
  visitor can read, not only in JSON-LD.
- `sameAs` still lists only Instagram (confirmed live by the owner on 2026-11-22). The TODO list of profiles to add
  sits next to `SAME_AS` in `web/src/content/guides/entity.ts`. Never add a URL before the profile is live.
- Three US guides (section 5).

---

## 2. Owner actions, in order of effect

| # | Action | Why it matters | Time |
|---|---|---|---|
| 1 | **Google Search Console**: confirm the `dentvideo.com` property is verified (the meta tag is on the page; a Domain property via DNS TXT is better). Submit `https://dentvideo.com/sitemap.xml`. URL Inspection, then "Request indexing" for `/`, `/about`, `/guides` and the three new guides. | Nothing ranks before it is indexed. Search Console also shows the real "dentvideo" position and impressions, which no outside tool can. | 20 min |
| 2 | **Bing Webmaster Tools**: "Import from Google Search Console" (after step 1), then submit the sitemap. | Bing's index feeds ChatGPT search and Copilot. Import is the fastest verification. | 10 min |
| 3 | **IndexNow**: after this branch is deployed, run `node scripts/indexnow.mjs` (try `--dry-run` first). The key file is already live. | Tells Bing, Yandex, Seznam and Naver about every URL at once. Free, no account. | 2 min |
| 4 | **LinkedIn company page "DentVideo"**, with the founder's profile linked as an employee. | The strongest free `sameAs` signal, and the profile an answer engine reads first for "who makes DentVideo". | 30 min |
| 5 | **Crunchbase** organization or product profile. | Entity corroboration; answer engines quote it for company facts. | 20 min |
| 6 | **G2** free profile, which now also feeds **Capterra / GetApp / Software Advice** (G2 acquired them in February 2026, according to third-party reports). | Review-platform pages rank for "DentVideo review" and appear in "best X" answers. Real reviews only, never paid, never incentivised. | 45 min |
| 7 | **AlternativeTo** and **SaaSHub**. | Free, moderated, linkable; they rank for "alternatives to …" queries. | 15 min each |
| 8 | **Product Hunt** launch, once the English flow works end to end. Kit in `docs/OFFSITE_PLAN.md` §(b). | One-time spike of real visitors and a durable product page. | half a day |
| 9 | **YouTube** channel `@dentvideoapp` with the sample videos and **TikTok** `@dentvideo`, once live. | Both are reserved; once live, they are `sameAs` profiles and video results for the brand query. | 1 h |
| 10 | **Wikidata**: only after one independent source (a trade-press article or podcast page) exists. | Items without independent references are deleted. | later |

**Google Business Profile: not eligible.** GBP is for businesses that meet customers in person or serve a local area.
DentVideo is online software with no staffed customer location. Do not create one with a home or virtual address;
Google's guidelines treat that as a violation.

After each profile goes live, send the URL; it is added to `SAME_AS` in `entity.ts` (one line, then the test and a
deploy).

---

## 3. What each listing needs

| Site | Account / proof | Assets | Fields that must match section 4 | Notes |
|---|---|---|---|---|
| Google Search Console | Google account; DNS TXT on dentvideo.com (Hostinger) or the existing meta tag | none | none | Domain property covers `www` and any subdomain |
| Bing Webmaster Tools | Microsoft account; import from GSC | none | none | Import keeps verification in sync with GSC |
| LinkedIn page | Personal LinkedIn account of the founder | logo `web/public/dentvideo/icon-512.png`, cover image 1128×191 (can be cut from the OG card) | name, tagline, About, website, industry "Software Development", HQ Podgorica, Montenegro | The page name must be exactly "DentVideo" |
| Crunchbase | Free account | logo | name, short and long description, website, LinkedIn URL, HQ, legal name | Use the real founding date; do not estimate it |
| G2 (and Capterra through it) | Work email on dentvideo.com or bulsulabs.com; G2 may ask for company proof | logo, 4 to 6 screenshots (reuse `docs/ASO.md` set), demo video | one-liner, description, features, pricing, website | Do not tick "free trial" or "free version". Capterra's guidelines forbid calls to action and contact details inside descriptions. A free Capterra profile may carry no backlink; its value is visibility and reviews |
| AlternativeTo | Free account | logo, 3 screenshots | one-liner, description, platform "Web", license "Commercial", tags `dental`, `patient-education`, `video`, `social-media` | List as an alternative to general video tools only where the comparison is fair |
| SaaSHub | Free account | logo, screenshots | one-liner, description, pricing "Paid" | Moderated before publication |
| Product Hunt | Maker account (founder) | gallery images, a short demo video, first comment | tagline (60 characters), description | One launch; ask no one to upvote on command (Product Hunt penalises it) |

---

## 4. Listing text (one set of facts everywhere)

Name: **DentVideo** (one word, capital V). Never "Dentvideo" or "Dent Video" in a profile name; "Dent Video" is only
an alias.

**NAP and company facts (same on every profile)**

| Field | Value |
|---|---|
| Product name | DentVideo |
| Website | https://dentvideo.com |
| Contact | hello@dentvideo.com |
| Company | "BLS AI AUTOMATION" DOO PODGORICA (trading as Bulsu Labs) |
| Address | Neznanih Junaka 60, 81000 Podgorica, Montenegro |
| Register | CRPS (Montenegro) 5-1333594, PIB 03784410 |
| Category | Software as a service: patient-education video for dental clinics |
| Video languages | English, German, Spanish, French, Italian, Portuguese, Turkish, Japanese, Arabic, Polish |
| Website languages | English, German, Spanish, Turkish, French, Japanese, Arabic, Polish |
| Prices | Starter 49 USD / 49 EUR / 1.490 TL a month; Practice 79 USD / 79 EUR / 2.490 TL a month; excluding tax; monthly, no minimum term; Group priced per location on request. No discounts, no free plan, no trial |

No phone number is published anywhere, so leave phone fields empty rather than inventing one. Do not publish the
founder's personal data beyond his name.

**Definition (verbatim from `entity.ts`; use it unchanged wherever a long description is asked for):**

> DentVideo is a web app for dental clinics that delivers five short, narrated and captioned patient-education videos
> every Monday, in the clinic's colors and logo, and checks every script for clinical accuracy and health-advertising
> rules before the dentist approves it. It is made by Bulsu Labs.

**Tagline (104 characters; LinkedIn, Crunchbase short field, G2 one-liner):**

> Weekly patient-education videos for dental clinics, checked for advertising rules and clinical accuracy.

**Product Hunt tagline (under 60 characters):**

> Weekly patient-education videos for dental clinics

**Long description (G2, Capterra, SaaSHub, AlternativeTo, Crunchbase):**

> DentVideo is a web app for dental clinics that delivers five short, narrated and captioned patient-education videos
> every Monday, in the clinic's colors and logo, and checks every script for clinical accuracy and health-advertising
> rules before the dentist approves it.
>
> Each video answers a question patients ask about a treatment the clinic offers. Software checks every script and
> caption twice: once against commonly restricted advertising claims (guarantees, "painless", superlatives, prices,
> discounts, before-and-after promises, testimonials) and once for clinical accuracy. What fails is rewritten or not
> made. The dentist watches, approves or declines each video, then downloads it with a ready caption and hashtags and
> posts it from the clinic's own accounts. DentVideo never posts on its own.
>
> Videos are made in ten languages, with formal or informal address. The Practice plan adds two more videos a week,
> every video also in a second language, and clips cut from the dentist's own recordings. Before paying, a clinic sees
> a live preview with its own logo and colors.
>
> The checks are a careful filter, not legal advice; the clinic stays responsible for what it publishes. No avatar
> doctors, no fake patients, no promised patient numbers.
>
> DentVideo is made by Bulsu Labs ("BLS AI AUTOMATION" DOO PODGORICA, Montenegro).

**Key features (G2/Capterra feature list):** five finished videos every Monday (seven on Practice); clinic logo,
colors and name on every video; captions on every video and a downloadable subtitle file; advertising-rules check by
country; clinical-accuracy check; approve or decline each video; ready caption and hashtags; second language on
Practice; clips from the dentist's own recordings on Practice; free "Is my post allowed?" checker for captions.

**Target users:** dentists, dental clinic owners, practice managers, small dental groups.

**LinkedIn About:** the long description above, unchanged. Specialities: patient education, dental marketing,
social media video, health-advertising compliance, multilingual content.

Do not add review stars, customer counts, "trusted by" lines, rankings or outcome claims to any profile. None exist yet.

---

## 5. The three new US guides (on-site, this branch)

Picked for a dentist who would otherwise do the work by hand, which is the person a monthly plan serves. Each answers one
question, cites the official texts on the page and links the product once, at the end.

| URL | Target question | Main sources |
|---|---|---|
| `/guides/captions-for-dental-videos-ada-accessibility` | Do a dental practice's videos need captions? (Americans with Disabilities Act, HHS Section 504 web rule, WCAG) | DOJ web guidance (2022), 42 U.S.C. 12181, 45 CFR 84.84 and 84.85 (dates extended by the HHS interim final rule of 11 May 2026: 11 May 2027 / 10 May 2028), 45 CFR 92.204, 2024 Section 1557 rule (Medicare Part B), June 2026 vacatur notice, W3C 1.2.2 and 1.2.5, YouTube Help, CDA 2022, AGD 2022 |
| `/guides/chatgpt-for-dental-social-media-hipaa` | Can dentists use ChatGPT for social media posts? (HIPAA, FTC, ADA Code) | 45 CFR 160.103, 164.502(e), 164.508(a)(3), 164.514(b), CDA 2025 on AI and HIPAA, FTC AI release (Sept 2024), 16 CFR 465.2, ADA Code 2025 §5.F |
| `/guides/spanish-dental-patient-education-videos` | Where can a US practice get patient-education videos in Spanish, and what must it check? | Census Bureau (2019 ACS), MedlinePlus en español, NIDCR en español, ADA Toothflix page, 45 CFR 92.201 (machine translation review), 16 CFR 14.9, DOJ LEP |

hhs.gov refused requests from the sandbox, so HHS facts are cited from the regulation text (Cornell LII) and the
Federal Register (govinfo) instead. Have a US healthcare attorney skim the captions and ChatGPT guides once; add a named
reviewer to the page only when one exists.

---

## 6. What to expect, and how to measure it

- **"DentVideo" (one word):** there is no strong incumbent. The pages ranking today are about other things. Once Google
  has indexed the site and a few profiles link to it with the same name, position 1 is the realistic outcome. Timing
  depends on Google, not on us; Search Console will show it.
- **"dent video" (two words):** shared with paintless dent repair videos and with "dental video" libraries. Page 1 is
  plausible; position 1 is not something any honest action can promise.
- **US guides:** long-tail, informational. Expect impressions in Search Console within weeks of indexing and clicks
  only as links accumulate.
- **Measure monthly** (Search Console, Performance, query contains "dentvideo"): position, impressions, clicks; pages
  indexed (Pages report); the three guides' impressions. Re-run the free web searches in section 1 and log whether
  dentvideo.com appears.

## 7. What not to do

No bought links, link exchanges, PBNs or mass directory submissions (Google's spam policies treat them as link spam).
No review swaps, paid or incentivised reviews, or asking friends to review. No upvote rings on Product Hunt. No
"best"/"#1" claims, invented customer numbers or ratings on any profile. No mention of DentVideo on bulsulabs.com.
Nothing is posted, listed or emailed on the owner's behalf without his approval.
