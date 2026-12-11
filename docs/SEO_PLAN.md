# DentVideo — SEO + GEO plan

Goal: dentists in Türkiye, DACH, Spain/LatAm, France and the US/UK find dentvideo.com when they search for
help with social media videos and advertising rules — and ChatGPT, Perplexity and Google AI Overviews cite
DentVideo's guides and describe the product correctly.

Status (branch `dentvideo-seo2`): 32 guides live in code (tr 6, de 6, es 6, fr 6, en 8), a guides hub and an
About page per language, entity facts in one place, llms.txt + llms-full.txt, sitemap with lastmod and
hreflang, IndexNow. Everything below the "Owner checklist" needs a human.

---

## 1. Positioning in search

DentVideo sits where three intents meet. Most competitors cover only one:

| Intent | What dentists type | Who ranks today (Nov 2026 spot checks) | Our angle |
| --- | --- | --- | --- |
| **Content** — what to post | "diş hekimi instagram paylaşımları", "Instagram Ideen Zahnarzt", "post instagram clínica dental", "dental social media post ideas" | US agency blogs; machine-translated pages from AI-tool vendors (predis.ai, fluxnote.io) in DE/ES/FR/TR | Native-language, practical lists **filtered by what the local rules allow** |
| **Compliance** — what is allowed | "diş hekimi reklam yasağı", "Heilmittelwerbegesetz Zahnarzt Instagram", "publicidad sanitaria dentistas", "publicité dentiste", "gdc advertising guidance" | Law firms, chambers, trade press (zm-online, ZWP, redaccionmedica), each covering law but not "so what do I post" | Plain-language rules + checklist + safer wording, hedged and sourced, then a path to safe content |
| **Tool / alternative** — who does it | "diş kliniği sosyal medya yönetimi / reklam ajansı", "Social Media Agentur Zahnarzt", "agencia marketing dental", "agence communication dentaire", "dental social media marketing agency" | Agencies selling themselves | Honest comparison (agency / freelancer / team / software) with questions to ask — DentVideo as the software option |

Gap that matters most: **non-English SERPs have almost no authoritative, native guide that combines "what to post"
with "what the rules allow"**. The Turkish SERP for content questions returned no Turkish-language guide at all;
DE/ES/FR content queries are dominated by translated vendor pages that recommend testimonials, before/after and
discount promotions — the very things the local rules restrict. That is our opening.

## 2. Research method and raw findings

- Google Suggest (`suggestqueries.google.com`, `hl`/`gl` per market, seed + a…z expansion; ~80 seeds).
  Raw output kept out of the repo; re-run with the script pattern in `worker/src/dental/questions.ts`.
- SERP spot checks with web search for the head term of each cluster; regulation facts checked against official
  or professional sources (links in each guide's "Sources" block).
- No search-volume tool was available. Priorities below combine suggest presence (a query that autocompletes
  has demand), commercial closeness to DentVideo, and how weak the current SERP is. Replace with Search Console
  impressions after 4–6 weeks.

Notable suggestions per market (real autocompletes, verbatim):

- **tr**: diş hekimi reklam yasağı · diş hekimi reklam cezası · diş hekimi reklam yönetmeliği · diş hekimliği reklam
  yasağı · diş kliniği reklam yönetmeliği · diş kliniği reklam ajansı · diş kliniği sosyal medya yönetimi · diş
  kliniği dijital pazarlama · diş kliniği tanıtım videosu · sağlık hizmetlerinde tanıtım ve bilgilendirme faaliyetleri
  hakkında yönetmelik (… 2025, … 2026, … resmi gazete, … pdf) · 32263 sayılı … yönetmelik (old number — searchers are
  still looking for the 2023 text) · instagram fenomeni diş hekimi.
- **de**: social media manager zahnarzt(praxis) · social media agentur zahnarzt · instagram ideen zahnarzt · instagram
  für zahnarztpraxis · darf zahnarzt werbung machen · werbung zahnarzt erlaubt · zahnarzt marketing agentur ·
  praxismarketing zahnarztpraxis · hwg vorher nachher bilder · heilmittelwerbegesetz instagram · patientenaufklärung
  videos · social media zahnarztpraxis seminar/fortbildung.
- **es**: publicidad sanitaria (+ comunidad de madrid, euskadi, aragón, asturias) · registro / autorización publicidad
  sanitaria · ley / decreto / normativa publicidad sanitaria · real decreto 1907/1996 · post instagram clínica dental ·
  marketing para dentistas instagram · estrategias de marketing para dentistas · agencia marketing para dentistas ·
  publicidad para clínica dental.
- **fr**: publicité dentiste · publicité cabinet dentaire · publicité clinique dentaire · dentiste sur les réseaux
  sociaux · code de déontologie des chirurgiens dentistes (pdf, commenté) · vidéo présentation cabinet dentaire.
  ("dentiste instagram/tiktok" is navigational — people looking for dentist influencers — skip.)
- **en**: dental social media post ideas · dental posts for social media · dental office social media ideas · dental
  social media calendar 2026 · dental social media consent form · dental social media marketing agency · dental social
  media manager · dental patient education videos (free download) · patient education videos waiting room · dental
  education videos for waiting room · dental video marketing · gdc advertising guidance · gdc ethical advertising ·
  dental advertising guidelines · dental reels ideas · dental captions for instagram · dental hashtags for instagram ·
  how to make dental videos.

## 3. Keyword clusters → pages

Priority: **P1** = build/optimise now (high fit, weak SERP), **P2** = next, **P3** = later.
URLs are the public dentvideo.com paths. `[hub]` = guides index for that language.

### Türkiye (tr) — priority market

| Pri | Cluster (primary → secondary) | Intent | Page |
| --- | --- | --- | --- |
| P1 | diş hekimi reklam yasağı → diş hekimliği reklam yönetmeliği, diş kliniği reklam yasağı, diş hekimi reklam cezası, sağlık hizmetlerinde tanıtım ve bilgilendirme yönetmeliği 2025 | compliance | `/guides/dis-hekimi-reklam-yasagi` |
| P1 | diş hekimi instagram paylaşımları → diş kliniği instagram, diş hekimi sosyal medya, diş hekimi tiktok | content | `/guides/dis-hekimi-instagram-paylasim-fikirleri` |
| P1 | diş hekimleri için instagram videoları → diş hekimi video, reels | content/how-to | `/guides/dis-hekimleri-icin-instagram-videolari` |
| P2 | diş kliniği sosyal medya yönetimi → diş kliniği reklam ajansı, diş kliniği dijital pazarlama | tool/alternative | `/guides/dis-klinigi-sosyal-medya-yonetimi` |
| P2 | hasta bilgilendirme videosu → diş tedavisi bilgilendirme, bekleme salonu videosu | content | `/guides/hasta-bilgilendirme-videolari` |
| P2 | diş hekimi video çekimi → diş kliniği tanıtım videosu, telefonla video çekimi | how-to | `/guides/dis-hekimi-video-cekimi` |
| P1 | sağlık turizmi reklam yönetmeliği → sağlık turizmi reklam yasağı, sağlık turizmi reklam kuralları (suggest, Nov 2026) | compliance | `/guides/saglik-turizmi-dis-klinigi-tanitim-kurallari` (2026-11-17, art. 8 of the 2025 regulation) |
| P3 | diş hekimi reklam cezası (standalone) | compliance | covered as FAQ; split out if GSC shows demand |

### DACH (de)

| Pri | Cluster | Intent | Page |
| --- | --- | --- | --- |
| P1 | Heilmittelwerbegesetz Zahnarzt → HWG Instagram, HWG Vorher-Nachher-Bilder, darf Zahnarzt Werbung machen, Berufsordnung Zahnärzte Werbung | compliance | `/guides/heilmittelwerbegesetz-zahnarzt-social-media` |
| P1 | Social Media Zahnarztpraxis → Instagram Ideen Zahnarzt, Zahnarzt Reels, Zahnarzt TikTok | content | `/guides/social-media-zahnarztpraxis-ideen` |
| P1 | Instagram für Zahnarztpraxis → Zahnarzt Instagram Videos | content/how-to | `/guides/instagram-videos-fuer-zahnarztpraxen` |
| P2 | Social Media Agentur Zahnarzt → Social-Media-Manager Zahnarztpraxis, Zahnarzt Marketing Agentur, Praxismarketing Zahnarzt | tool/alternative | `/guides/praxismarketing-zahnarzt-agentur-oder-selbst` |
| P2 | Patientenaufklärung Video(s) → Aufklärungsvideo Zahnarzt, Wartezimmer-TV | content | `/guides/patientenaufklaerung-videos-zahnarztpraxis` |
| P2 | Zahnarzt Werbung Österreich / Schweiz → § 35 ZÄG, Werberichtlinie ÖZÄK, MedBG Art. 40 | compliance | `/guides/zahnarzt-werbung-oesterreich-schweiz` |
| P1 | Impressum Instagram Zahnarzt → zahnarzt impressum pflichtangaben, impressum instagram pflicht (suggest, Nov 2026) | compliance | `/guides/impressum-instagram-zahnarztpraxis` (2026-11-17) |

### Spain / LatAm (es)

| Pri | Cluster | Intent | Page |
| --- | --- | --- | --- |
| P1 | publicidad sanitaria dentistas → normativa publicidad sanitaria, real decreto 1907/1996, publicidad clínica dental | compliance | `/guides/publicidad-sanitaria-dentistas` |
| P1 | ideas de publicaciones clínica dental → post instagram clínica dental, reels para dentistas, marketing para dentistas instagram | content | `/guides/ideas-contenido-instagram-clinica-dental` |
| P1 | vídeos para clínicas dentales → redes sociales clínica dental | content/how-to | `/guides/videos-para-clinicas-dentales` |
| P2 | agencia marketing dental → marketing para dentistas, community manager clínica dental | tool/alternative | `/guides/marketing-dental-agencia-o-herramienta` |
| P2 | vídeos educativos dentales → educación al paciente | content | `/guides/videos-educativos-pacientes-dentales` |
| P2 | consentimiento fotos pacientes → RGPD clínica dental redes, antes y después | compliance | `/guides/consentimiento-fotos-pacientes-clinica-dental` |
| P3 | publicidad sanitaria Madrid / Euskadi / Cataluña (autorización, registro) | compliance, regional | *to write* (one page per region with real demand) |
| P3 | publicidad servicios de salud México (COFEPRIS) | compliance, LatAm | *to write after local review* |

### France (fr)

| Pri | Cluster | Intent | Page |
| --- | --- | --- | --- |
| P1 | publicité dentiste → publicité cabinet dentaire, communication dentiste, dentiste réseaux sociaux, code de déontologie chirurgien-dentiste | compliance | `/guides/communication-chirurgien-dentiste-reseaux-sociaux` |
| P1 | contenu instagram cabinet dentaire → idées publication dentiste | content | `/guides/idees-contenu-instagram-cabinet-dentaire` |
| P1 | vidéo cabinet dentaire → vidéo dentiste, vidéo présentation cabinet dentaire | content/how-to | `/guides/videos-pour-cabinets-dentaires` |
| P2 | avant après dentiste instagram → témoignages patients dentiste, avis Google dentiste | compliance | `/guides/photos-avant-apres-temoignages-dentiste` |
| P2 | information patient dentaire → vidéo salle d'attente | content | `/guides/videos-information-patient-dentaire` |
| P2 | agence communication dentaire → marketing dentaire, community manager dentiste | tool/alternative | `/guides/marketing-dentaire-agence-ou-outil` |
| P3 | répondre aux avis Google (dentiste) | compliance/how-to | *to write* |

### US / UK (en)

| Pri | Cluster | Intent | Page |
| --- | --- | --- | --- |
| P1 | dental social media post ideas → dental posts for social media, dental office social media ideas, dental reels ideas, dental content ideas | content | `/guides/dental-social-media-post-ideas` |
| P1 | gdc advertising guidance → gdc ethical advertising, gdc social media guidance, CAP code dentist | compliance (UK) | `/guides/dental-advertising-rules-uk-gdc-asa` |
| P1 | dental advertising rules → dental advertising guidelines, ADA advertising, FTC dental testimonials | compliance (US) | `/guides/dental-advertising-rules-us` |
| P2 | dental video marketing → dental social media marketing agency, dental social media manager | tool/alternative | `/guides/dental-video-marketing-agency-or-software` |
| P2 | dental patient education videos → patient education videos waiting room | content | `/guides/patient-education-videos` |
| P2 | dental social media consent form → HIPAA social media dental, patient photo consent | compliance | `/guides/patient-consent-dental-social-media` |
| P2 | instagram videos for dentists → how to make dental videos | how-to | `/guides/instagram-videos-for-dentists` |
| P2 | dental advertising rules by country | compliance (intl.) | `/guides/dental-social-media-advertising-rules` |
| P1 | hipaa responding to online reviews → how to respond to a negative dental review, hipaa compliant review responses (suggest, Nov 2026) | compliance (US, UK note) | `/guides/how-to-respond-to-negative-dental-reviews-hipaa` (2026-11-17) |
| P3 | dental social media calendar 2027 · dental captions for instagram · dental hashtags | content | *to write* |

### Entity / brand (all markets)

| Query shape | Page |
| --- | --- |
| "DentVideo", "what is DentVideo", "DentVideo review" | `/about`, `/<l>/about`, landings |
| "AI patient education videos for dentists", "compliant dental videos" | landings + `/about` |

## 4. Internal linking map

Rules (enforced by `web/src/content/guides/guides.test.ts`):

- Every guide links to **≥ 2 other guides in the same language** and to the **landing or sign-up** in its text,
  plus: breadcrumb (DentVideo → Guides hub → guide), "Related guides" (same category first), "All guides", CTA box.
- Links never cross languages inside text. Cross-language links exist only as hreflang + the small language row
  under a guide that has true translations.
- Header and footer link to the guides hub and About page in the page's language.

Per language the shape is the same hub-and-spoke:

```
Landing (/<l>)  ──►  Guides hub (/<l>/guides)  ──►  every guide
   ▲                         ▲
   │                         │
   └── CTA in every guide ───┘
Compliance pillar  ◄──►  Post ideas  ◄──►  Instagram videos  ◄──►  Patient-education videos
       ▲                                                              │
       └──── Agency-or-software  ◄────────────────────────────────────┘
       └──── Consent / before-after (es, fr, en) and AT/CH (de), filming (tr)
```

hreflang groups (true translations only — country-specific compliance guides are deliberately *not* grouped):

| topic key | en | de | es | fr | tr |
| --- | --- | --- | --- | --- | --- |
| instagram-videos | instagram-videos-for-dentists | instagram-videos-fuer-zahnarztpraxen | videos-para-clinicas-dentales | videos-pour-cabinets-dentaires | dis-hekimleri-icin-instagram-videolari |
| post-ideas | dental-social-media-post-ideas | social-media-zahnarztpraxis-ideen | ideas-contenido-instagram-clinica-dental | idees-contenu-instagram-cabinet-dentaire | dis-hekimi-instagram-paylasim-fikirleri |
| patient-education | patient-education-videos | patientenaufklaerung-videos-zahnarztpraxis | videos-educativos-pacientes-dentales | videos-information-patient-dentaire | hasta-bilgilendirme-videolari |
| agency-or-tool | dental-video-marketing-agency-or-software | praxismarketing-zahnarzt-agentur-oder-selbst | marketing-dental-agencia-o-herramienta | marketing-dentaire-agence-ou-outil | dis-klinigi-sosyal-medya-yonetimi |

Landings, guides hubs and About pages are hreflang-linked across all five languages (+ x-default = English).

## 5. What is implemented (technical + GEO)

- **Content**: `web/src/content/guides/{tr,de,es,fr,en}.ts`; merged into `GUIDES` by one line in
  `content/dentvideo.ts` (a library guide with an existing slug replaces the short original in place, same URL).
  The 7 original short guides still sit in `content/dentvideo.ts` as `BASE_GUIDES` but are fully superseded — delete
  them once the parallel LANDING rewrite has merged, to avoid a conflict now.
- Each guide: direct, quotable answer as the first paragraph (25–110 words, tested), ≥ 900 words (tested),
  checklists/steps, FAQ (≥ 3), dated (`published`/`updated`), official sources on every compliance guide.
- **Pages**: guides hub `/guides` and `/<l>/guides`; About `/about` and `/<l>/about`; guide pages with breadcrumb,
  table of contents, updated date, reading time, "not legal advice" on rules guides, sources, translations, related.
- **Structured data**: Article (dates, author, publisher = Bulsu Labs organisation `@id`, citations, image), FAQPage,
  BreadcrumbList, HowTo (Turkish filming guide), CollectionPage + ItemList on hubs, AboutPage + Organization +
  SoftwareApplication on About. Note: Google shows FAQ/HowTo rich results only for some sites now; the markup is still
  read by other engines and LLM crawlers.
- **Entity facts**: `web/src/content/guides/entity.ts` — one definition sentence and ten facts per language, used by
  About pages, llms.txt, llms-full.txt and JSON-LD.
- **llms.txt** (entity facts, pages, every guide by language) and **llms-full.txt** (full Markdown of every guide),
  at dentvideo.com/llms.txt and /llms-full.txt.
- **Sitemap**: every landing, hub, About page and guide, with `<lastmod>` and `xhtml:link` hreflang alternates.
- **OG images**: one generated card per guide (`/guides/<slug>/opengraph-image`).
- **IndexNow**: key file at `https://dentvideo.com/e6b765322de3360e21f7c4e8fb3c2c40.txt`; submit with
  `node scripts/indexnow.mjs` (add `--dry-run` to preview).
- **Verification meta (optional)**: set `DENTVIDEO_GOOGLE_SITE_VERIFICATION` / `DENTVIDEO_BING_SITE_VERIFICATION` at
  build time to emit `google-site-verification` / `msvalidate.01` on dentvideo.com pages. DNS is preferred (below).

## 6. 90-day content calendar

Cadence: one new guide or major refresh per week, Türkiye first. Every new guide must pass the tests (≥ 900 words,
FAQ, links, sources for rules). Weeks start from the deploy date.

| Week | Market | Work | Target cluster |
| --- | --- | --- | --- |
| 1 | all | Deploy; GSC + Bing verification; submit sitemap; run IndexNow; request indexing of the 5 hubs | — |
| 2 | tr | New: **Sağlık turizminde diş kliniği tanıtımı: yurt dışı hastalara ne söylenebilir** (2025 regulation treats health tourism separately) | sağlık turizmi tanıtım |
| 3 | tr | Outreach: TDB / il odası bülten önerisi; LinkedIn post by founder summarising the reklam yasağı checklist | links |
| 4 | de | New: **Impressum, Datenschutz und Instagram: Pflichtangaben für Zahnarztpraxen** | impressum instagram zahnarzt |
| 5 | en | New: **Dental social media calendar 2027** (month-by-month, safe topics, awareness days) | dental social media calendar |
| 6 | es | New: **Autorización de publicidad sanitaria por comunidad autónoma** (start with Madrid, País Vasco, Cataluña; facts verified with each consejería) | publicidad sanitaria madrid / euskadi |
| 7 | all | **GSC review #1**: queries with impressions but position > 10 → rewrite titles/intros; add FAQ entries for real queries | — |
| 8 | fr | New: **Répondre aux avis Google quand on est chirurgien-dentiste** (secret professionnel, déontologie) | répondre avis google dentiste |
| 9 | en | New: **Dental Instagram captions and hashtags: templates that stay within the rules** | dental captions / hashtags |
| 10 | tr | New: **Diş hekimi reklam cezası: yaptırımlar ve şikâyet süreci** if GSC shows demand; else refresh reklam yasağı guide with new Bakanlık duyuruları | diş hekimi reklam cezası |
| 11 | de | New: **Zahnarzt-Videos im Wartezimmer: Aufklärungs-TV ohne GEMA- und Datenschutzfallen** (verify GEMA facts before writing) | wartezimmer tv zahnarzt |
| 12 | es | New (LatAm): **Publicidad de clínicas dentales en México: COFEPRIS** — only after review by a Mexican professional | publicidad dental méxico |
| 13 | all | **Quarterly refresh**: re-check every rules guide against official sources (TR regulation, ES RD project, ADA Code, GDC guidance); bump `updated`; re-run IndexNow; **GSC review #2** | — |

Ongoing every week: one LinkedIn/X post per market linking to a guide; answer one relevant Quora/Reddit/forum
question (EN) or ekşi/meslek grubu question (TR) with a link only where genuinely useful.

Later (after 90 days): Italian and Portuguese guide sets (the product already makes videos in both); per-guide
video embeds (a DentVideo sample answering the guide's question) with VideoObject markup.

## 7. Owner checklist (needs a human)

### Must do at deploy
1. **Set `NEXT_PUBLIC_DENTVIDEO_URL=https://dentvideo.com`** in production (canonical tags, OG URLs and JSON-LD switch to
   dentvideo.com only when it is set; the sitemap/llms files already use dentvideo.com).
2. **Google Search Console** — add a **Domain property** for `dentvideo.com`. Google shows a `google-site-verification=…`
   TXT value; send it to us and we add it as a DNS TXT record via the Hostinger API. Then submit
   `https://dentvideo.com/sitemap.xml` and use URL Inspection → "Request indexing" for `/`, `/tr`, `/de`, `/es`, `/fr`
   and the five guides hubs.
3. **Bing Webmaster Tools** — easiest: "Import from Google Search Console" after step 2. Otherwise add the site and send
   us the TXT/CNAME value (or set `DENTVIDEO_BING_SITE_VERIFICATION` for the meta tag). Submit the sitemap. Bing feeds
   ChatGPT search and Copilot, so this matters for GEO.
4. **IndexNow** — after each deploy that adds or changes pages: `node scripts/indexnow.mjs` (from the repo root,
   network access to dentvideo.com and api.indexnow.org; no account). Expect HTTP 200 or 202.
5. **http → https should be permanent** (measured 2026-12-10: `http://dentvideo.com/` answers **307**, no Server
   header, same from two networks). The app never sees that request: Coolify's Traefik answers it with the
   `redirect-to-https` redirectScheme middleware, which is temporary unless told otherwise. Owner step, in Coolify
   (not in this repo): web application `y11bhiffmpb3u2hdekwhjhdq` → Configuration → General → **Container Labels** →
   add the line `traefik.http.middlewares.redirect-to-https.redirectscheme.permanent=true` → Save → Redeploy.
   Check: `curl -sI http://dentvideo.com/` answers 308 (or 301) with `location: https://dentvideo.com/`. If Coolify
   names the middleware differently in that label list, use the name it shows on the `traefik.http.routers.http-…`
   line. www and `/de/` already answer 308.
6. **Yandex Webmaster** (optional, useful for Türkiye) — IndexNow already pings Yandex; verification gives query data.
7. **Google Business Profile** — not applicable (no physical customer location); skip.
8. Have a **native professional skim the rules guides** once (a Turkish diş hekimi or health lawyer, a German
   Medizinrecht contact, a Spanish colegio contact, a French Ordre-aware contact, a UK/US compliance person). The
   guides are hedged and sourced, but a named reviewer is worth adding to the page (E-E-A-T) once one exists —
   do not invent one.

### Backlinks and PR (ranked by fit)
- **Türkiye**: TDB and il diş hekimleri odaları (bülten/duyuru with the reklam yasağı checklist); diş hekimliği
  fakülteleri (öğrenci kulüpleri, "dijital hekimlik" seminerleri); dental trade press (Dental Tribune Türkiye);
  dişhekimi Facebook/Telegram grupları — share the checklist, not ads.
- **DACH**: zm-online / ZWP / DZW guest article "Social Media ohne HWG-Abmahnung"; Landeszahnärztekammer
  Fortbildungen (offer a free webinar); Praxisberater and Abrechnungsdienstleister blogs; ÖZÄK/SSO newsletters.
- **Spain/LatAm**: Gaceta Dental, Dental Tribune Hispanic; colegios de dentistas (charla sobre publicidad sanitaria);
  universidades (máster de gestión de clínicas).
- **France**: L'Information Dentaire, Le Fil Dentaire; syndicats (FSDL, CNSD/Les CDF) and URPS newsletters; facultés.
- **US/UK**: Dentistry.co.uk, Dental Tribune, DrBicuspid guest posts; BDA/ADA state society newsletters; dental
  podcasts; directories with real editorial (Capterra/G2 "dental marketing software", Product Hunt launch).
- Universal: a free, linkable asset per market (the pre-post checklist as a printable PDF) is the most natural link
  bait. Avoid paid link schemes.

### What to measure (monthly)
- **GSC by language folder** (`/tr`, `/de`, …, and `/guides/<slug>` grouped by locale): impressions, clicks, average
  position for each P1 cluster's primary query; pages indexed vs. submitted.
- **Bing Webmaster**: same, plus "AI performance"/Copilot citations where reported.
- **GEO spot checks** (15 min/month): ask ChatGPT (search on), Perplexity and Google (AI Overview) the P1 questions in
  each language — e.g. "diş hekimleri instagramda ne paylaşabilir", "Darf ein Zahnarzt auf Instagram werben?",
  "¿qué puede publicar una clínica dental en redes?", "un dentiste peut-il faire de la publicité sur Instagram ?",
  "what can dentists post on social media UK" — log whether dentvideo.com is cited and whether DentVideo is described
  correctly (compare with `entity.ts`).
- **Referrals** from chatgpt.com, perplexity.ai, copilot.microsoft.com, gemini.google.com in analytics (add privacy-
  friendly analytics if none is running).
- **Conversions**: sign-ups (`/start?lang=…`) by landing page and by language.

## 8. Maintenance rules

- Change a fact about the product → `content/guides/entity.ts` (and the landing copy), never ad hoc in a guide.
- Change a rule → update the guide, its `sources`, bump `updated`; the sitemap lastmod follows automatically.
- Watch list: Türkiye's 2025 tanıtım yönetmeliği (amendments, Bakanlık duyuruları); Spain's pending real decreto on
  health advertising; ADA Code advisory opinions (2025 social-media update); GDC guidance revisions; FTC reviews rule
  enforcement; France's ONCD recommendations.
- No prices, no invented statistics, no testimonials in any guide (tested).

---

## 9. Owning dent/dental video searches (2026-11-09)

The owner asked for DentVideo to come up first when people type "dent…" / "dental…". This section is the honest
map of what that can mean, with the evidence, and what was shipped for it (branch `claude/seo-own-dental-video`).

### 9.1 What is and is not achievable

- **"dent", "dental", "dentist" (head terms): not achievable, and not worth chasing.** Google Suggest for `dent`
  returns *dentist near me, dentist, dental insurance, dentaquest, dental hygienist salary, dentures…* (US), *dentolo,
  dentsply sirona…* (DE), *dentista, dentista cerca de mi…* (ES), *dentosept, dentysta…* (PL), *dental ilan,
  dentsoft…* (TR). These are local-pack, insurance, jobs and brand searches by patients; no software site ranks for
  them and the traffic would not convert. No page targets them.
- **Brand / navigational queries: achievable within weeks of indexing, and must be owned.** `dentvideo`,
  `dentvideo app/login/review/price` return **no suggestions** — the brand has no search demand yet, and a web search
  for "DentVideo" today shows unrelated pages (a University of Michigan "DENT-Video" service request page, dental
  video encyclopedias). That means there is no strong incumbent: once dentvideo.com is indexed with consistent entity
  data, the exact-match brand should rank #1 quickly. **Watch-out:** `dent video` (two words) autocompletes to *dent
  videos* — car **paintless dent repair** — and *dental videos*. The two-word spelling is shared with other intents, so
  we can be found for it but cannot expect to own it; always write the brand as one word, "DentVideo".
- **Commercial "dental video" queries: page 1 in 3–6 months is realistic for a handful, per locale, not for the
  biggest.** SERPs are held by patient-education libraries (Spear, Optio, ADA Toothflix, ViewMedica) for "dental
  patient education videos", and by **HeyGen's programmatic pages** for "dental ai video generator / dentist video
  maker". Those programmatic pages are thin and generic; a specialised page with real sample output, a rules angle and
  an FAQ can compete — but authority (links) decides the last mile. Non-English commercial SERPs are weaker.

### 9.2 Research (Google Suggest, hl/gl per market, 2026-11-09; ~130 seeds; raw output not committed)

Verbatim suggestions that matter (selection):

| Market | Brand / tool intent | Commercial intent | Informational (feeds the above) |
| --- | --- | --- | --- |
| en (us/gb) | *dentvideo* → none; *dent video app* → dental video app, dental video editing app | ai dental videos · dental ai video generator · dental video maker · dental videos ai · dental video template · dental clinic video template · dental marketing videos · dental promotional video · dental clinic marketing video · videos for dental clinic/office · canva dental templates · chatgpt for dentists · dental social media marketing/manager | dental videos for patients · … for patient education · … for waiting room · … for instagram · how to make dental videos · dental reels ideas · dental social media post ideas |
| tr | — | diş kliniği sosyal medya (yönetimi) · diş kliniği instagram · diş kliniği tanıtım videosu · diş kliniği reklam ajansı · diş hekimi yapay zeka · diş kliniği yapay zeka | diş hekimi reklam yasağı/cezası/yönetmeliği · diş tedavisi videoları |
| de | — | zahnarzt marketing (agentur) · online marketing zahnarzt · ki für/software zahnarztpraxis · zahnarzt imagefilm · wartezimmer tv zahnarzt · zahnarztpraxis video(s) | patientenaufklärung videos · zahnarzt social media · zahnarzt instagram |
| es | — | videos dentales con ia · vídeos dentales para pacientes · vídeos para dentistas · banco de videos para dentistas · ia para dentistas · agencia marketing para dentistas · marketing digital para dentistas | videos para clinicas dentales · videos educativos dentales · marketing para dentistas instagram |
| fr | — | vidéo présentation cabinet dentaire et ses traitements · video salle d'attente dentiste · marketing dentaire | dentiste reseaux sociaux · video explicative dentiste |
| ja | — | 歯科 患者説明ツール / ソフト · 歯科 患者 説明 動画 · 歯科医院 待合室 動画 · 歯科 動画コンテンツ · 歯科 sns 運用 代行 · 歯科医院 sns 運用 代行 · 歯科 インスタ代行 | 歯科 インスタ ネタ / 運用 · 歯科 ai活用 |
| ar (ae/sa) | — | فيديو عيادة اسنان · فيديوهات عيادات اسنان · تسويق عيادة اسنان · تسويق عيادات الاسنان · ذكاء اصطناعي اسنان | عيادة اسنان انستقرام |
| pl | — | marketing stomatologiczny · marketing w gabinecie stomatologicznym · marketing dla stomatologów · reklama gabinetu stomatologicznego · ai stomatologia | filmy stomatologiczne · film edukacyjny o zębach |

Skipped as wrong intent: "dentist video for kids/toddlers", "zahnarzt videos bohren schmerzen", "videos de dentistas
sacando muelas", "video dentiste humour", "فيديو اسنان للاطفال", "film o zębach dla dzieci" (patients/children),
"dental videos free download" (library seekers — answered honestly in an FAQ, not targeted), "clip dentaire" (a
denture product), "dental video camera/editor job".

### 9.3 Query map → pages (what targets what, so pages do not cannibalise each other)

| Group | Queries | Page | 3–6 month outlook |
| --- | --- | --- | --- |
| Brand | DentVideo · what is DentVideo · DentVideo price / login / app / review (all 8 languages) | `/` + `/<l>` landings (title starts "DentVideo — …"), `/about` + `/<l>/about` retitled "What is DentVideo? …" with brand FAQ (price → pricing, sign-in, mobile app, reviews) | **#1 for "DentVideo" once indexed** (needs GSC + Bing verification and a few profiles linking back). "dent video" two words: page 1 plausible, #1 not guaranteed (shared with car dent repair). |
| en commercial | ai dental videos · dental ai video generator · dental video maker · dental videos for instagram · dental clinic video template | `/videos/ai-dental-video-maker` | Page 1 for the long-tail AI variants plausible; "dental ai video generator" competes with HeyGen — needs links. |
| en comparison | dental social media marketing agency (vs) · canva dental · chatgpt for dentists | `/videos/dentvideo-vs-agency-canva-chatgpt` | "DentVideo vs …" brand-comparison queries: yes. Generic agency queries: unlikely (agencies own them); the page is for evaluation-stage visitors and answer engines. |
| tr | diş kliniği sosyal medya · diş kliniği instagram · diş kliniği tanıtım videosu · diş hekimi yapay zeka | `/videos/dis-klinigi-sosyal-medya-videolari`; comparison `/videos/dentvideo-ajans-canva-chatgpt` | Best chance of all markets (thin native SERP). Page 1 for "diş kliniği sosyal medya videoları/videosu" realistic. |
| de | zahnarzt videos · zahnarztpraxis video · ki für zahnarztpraxis · wartezimmer tv zahnarzt | `/videos/zahnarztpraxis-videos-ki`; comparison `/videos/dentvideo-agentur-canva-chatgpt` | Page 1 for "Videos für Zahnarztpraxis (KI)" variants realistic; "ki zahnarztpraxis" is dominated by phone-assistant vendors. |
| es | videos dentales con ia · vídeos dentales para pacientes · vídeos para dentistas | `/videos/videos-dentales-con-ia`; comparison `/videos/dentvideo-agencia-canva-chatgpt` | "videos dentales con ia" — weak SERP, good chance. |
| fr | vidéo présentation cabinet dentaire et ses traitements · video salle d'attente dentiste | `/videos/videos-traitements-cabinet-dentaire` | Plausible; the existing guide `videos-information-patient-dentaire` keeps the informational salle-d'attente intent. |
| ja | 歯科 患者説明 動画 / ツール / ソフト · 歯科医院 待合室 動画 · 歯科 sns 運用 代行 | `/videos/shika-kanja-setsumei-doga` | Competitive (established 患者説明ツール vendors); long-tail plausible. Needs a native reviewer before promotion. |
| ar | فيديو عيادة اسنان · فيديوهات عيادات اسنان · تسويق عيادة اسنان | `/videos/fidyohat-iyadat-al-asnan` | Very thin Arabic B2B SERP; good chance for the marketing variants. |
| pl | marketing stomatologiczny · marketing gabinetu stomatologicznego · filmy stomatologiczne | `/videos/filmy-marketing-stomatologiczny` | Agencies rank for "marketing stomatologiczny"; page 1 for the video/film variants plausible. |
| Informational long tail | the guides in §3 | each guide now links to its language's product page (or comparison for agency/tool guides) with a descriptive anchor; hubs and About pages link both | Feeds authority to the commercial pages; unchanged targets. |

Rules for these pages (tested in `web/src/content/solutions/solutions.test.ts`): one product page per language and
a comparison only in en/de/es/tr (where agency/alternative demand showed up); every page lists the suggest queries it
answers; ≥ 5 sections, ≥ 4 FAQs, 550+ words (700+ ja); title ≤ 60 incl. "DentVideo", description ≤ 155; no prices,
percentages, superlatives, "painless"-type words outside quoted examples, or market do-not-say phrases; hreflang
reciprocal per page kind; in sitemap and llms.txt; WebPage + SoftwareApplication (same `@id` as landing/About) +
FAQPage + BreadcrumbList JSON-LD; product pages embed the three real sample videos (`preload="none"`) as VideoObject.

### 9.4 Brand entity (shipped)

- One `@id` for the product (`…/dentvideo#software`), the organisation (`https://bulsulabs.com/#organization`) and a
  new **WebSite** node (`name: "DentVideo"`, `alternateName: ["Dent Video", "DentVideo app"]`) on every landing — the
  signal Google uses for the site name in results.
- `SAME_AS` in `content/guides/entity.ts` is **empty on purpose**: no profile exists yet. Add LinkedIn, Crunchbase,
  Product Hunt, G2, Wikidata URLs there once live (a test rejects placeholders).
- The "reviews" FAQ says plainly that DentVideo is new and publishes no testimonials. Update it when real third-party
  reviews (G2/Capterra/OMR) exist — link them, never quote them as testimonials on regulated-market pages.

### 9.5 Off-site actions that decide the outcome (owner)

1. Set `NEXT_PUBLIC_DENTVIDEO_URL=https://dentvideo.com` in production (until then canonicals point at the ClipForge
   host and the brand cannot consolidate).
2. Google Search Console (Domain property) + Bing Webmaster Tools (import from GSC); submit the sitemap; request
   indexing for `/`, `/about`, the 8 landings and the 12 `/videos/…` pages; run `node scripts/indexnow.mjs`.
3. Profiles that say the same one-line definition and link to dentvideo.com: LinkedIn page, Crunchbase, Product Hunt,
   G2/Capterra, OMR Reviews (DACH), AlternativeTo/SaaSHub, a YouTube channel with the demo video. Then fill `SAME_AS`.
4. **Google Business Profile: not eligible** (no staffed customer location; GBP is for local businesses). Do not create
   one with a home or virtual address.
5. Links for the commercial pages: trade-press guest articles and association newsletters listed in §7 and
   OFFSITE_PLAN, linking to the language's `/videos/…` page or the rules guide — not to the homepage only.
6. Month 2: in GSC, check "DentVideo" position (target 1), impressions for each §9.3 query; rewrite titles of
   `/videos/…` pages with impressions but position > 10.

---

## 10. Content quality pass: E-E-A-T and GEO (2026-11-10, branch `claude/seo-content-quality`)

### 10.1 What changed on every page
- **Byline and review date.** Every guide and `/videos` page shows "By the DentVideo editorial team, Bulsu Labs ·
  Last reviewed <date>" (`GUIDE_UI.byline` / `lastReviewed`, field `reviewed`, falling back to `updated`). JSON-LD:
  Article `author` and WebPage `reviewedBy` are the editorial team (`parentOrganization` = Bulsu Labs), WebPage
  `lastReviewed` = the review date. No named clinical or legal reviewer exists, so none is claimed (tested).
- **Tables.** `SectionExtras.table` renders as stacked cards on phones and a real table from `sm` up; tables go into
  llms-full.txt as Markdown. Used for "rules by country", "risky wording → safer wording", state board rules,
  awareness dates and "where to show patient-education videos".
- **Question-style H2s** on the rules guides and all new guides (what answer engines match against questions).
- **llms.txt** now has an editorial policy block and a page index per language (landing, About, `/videos` pages,
  hub, every guide with its last-reviewed date); llms-full.txt carries review dates and tables.

### 10.2 Sources verified and deep-linked (via web search of the official pages, 2026-11-10)
Fetching official sites directly was blocked from the build environment, so each citation was verified through search
results that show the official URL and text. Only facts found that way were added; generic homepages were replaced by
deep links where one was confirmed.
- UK: GDC Guidance on advertising (website details: GDC number, qualification and country, NHS/private status,
  complaints route, last-updated date); GDC Guidance on using social media (in effect 27 June 2016); CAP Code
  section 12; ASA advice on prescription-only medicines.
- US: FTC Endorsement Guides 16 CFR 255 (revised 2023, eCFR); FTC reviews and testimonials rule 16 CFR 465 (in force
  21 Oct 2024); ADA Code 2025 (Advisory Opinion 5.F.7 social media, 4.E.1 influencers); Texas 22 TAC §§ 108.50–108.63
  incl. § 108.57; Florida § 466.019 and r. 64B5-4.003; California B&P § 651; HHS OCR Elite Dental settlement (2019).
- DE/AT/CH: § 11 and § 15 HWG; BZÄK MBO-Z "Berufliche Kommunikation"; BGH I ZR 170/24 (31 July 2025, before/after
  ban covers hyaluron injections); § 35 ZÄG (RIS, Gesetzesnummer 20004372); Art. 40 MedBG (Fedlex eli/cc/2007/537).
- FR: art. R. 4127-215-1 CSP (LEGIARTI000042743767) and the ONCD recommendations (6 May 2021, amended 9 Dec 2021 and
  24 Mar 2023).
- ES: Tribunal Supremo on celebrities in dental clinic ads (Poder Judicial note); Defensor del Pueblo recommendation.
- TR: Resmî Gazete 12 Nov 2025 no. 33075 (day index) replacing 29 Jul 2023 no. 32263.
- Not stated because not verifiable here: exact article numbers of the 2025 Turkish regulation, the exact CAP rule
  number for POMs, Spanish RD 1907/1996 sub-article numbers, ADHA dental-hygiene month.

### 10.3 New pages (8)
| Topic (hreflang group) | Pages |
| --- | --- |
| content-calendar (52 weekly topics + real awareness dates per market) | en `/guides/dental-social-media-content-calendar`, de `/guides/redaktionsplan-social-media-zahnarztpraxis`, es `/guides/calendario-contenidos-clinica-dental`, fr `/guides/calendrier-editorial-cabinet-dentaire`, tr `/guides/dis-klinigi-sosyal-medya-icerik-takvimi` |
| patient-education (joins the existing en/de/es/fr/tr group) | ja `/guides/shika-kanja-setsumei-doga-theme`, ar `/guides/fidyohat-tawiyat-al-marda-iyadat-al-asnan`, pl `/guides/filmy-edukacyjne-dla-pacjentow-gabinet-stomatologiczny` |

Each is written for its market (dates, rules, address form), links to ≥ 2 guides of its language, the landing and the
preview, and is linked from that language's "what to post" guide FAQ and its `/videos` page.

### 10.4 Tests (`web/src/content/guides/quality.test.ts`, shared word lists in `content/compliance-words.ts`)
Review date between publication and today; team byline without credentials; no superlatives or do-not-say phrases in
any guide body/table/FAQ outside quoted examples (several "the best videos…" intros were rewritten); no money or
percentages on any editorial page; every link and citation https; ≥ 2 deep-link sources per rules guide; tables well
formed; FAQ answers short enough to quote; JSON-LD round-trips and matches the visible FAQ, HowTo only where declared;
hreflang identical across each topic group; every guide in the sitemap with its alternates; llms.txt per-language
index and llms-full.txt tables and review dates.

### 10.5 Still for the owner
- A named professional reviewer per market (TR, DE, ES, FR, UK/US, JA, AR, PL) — then add a real reviewer line.
- Re-check the Turkish regulation's article numbers against the official Resmî Gazete text and add them.
- Quarterly: bump `reviewed` only after actually re-checking each rules guide's sources.

---

## 11. Treatment pages, posting rhythm and GEO pass (2026-11-14, branch `claude/seo-geo-push`)

Research (Google Suggest, ~140 seeds, en/tr/de/es): per-treatment *video* queries in TR/DE/ES are mostly patient intent
("implant tedavisi videosu", "wurzelbehandlung ablauf video"); the dentist-side demand is "<treatment> patient education",
"<treatment> social media post / marketing ideas", "Parodontitis Aufklärung", "Wurzelbehandlung Angstpatienten",
"kanal tedavisi korkusu", "Bleaching Werbung". Frequency/timing ("wie oft posten instagram unternehmen", "instagram
paylaşım saatleri", "cada cuanto publicar en instagram") has strong generic demand with weak, unsourced answers.

New pages (22, category `treatments` or `ideas`, each ≥ 900 words, risky → safer wording table, ad-checker link, FAQ):

| topic (hreflang group) | en | de | tr | es |
| --- | --- | --- | --- | --- |
| treatment-implants | dental-implant-patient-education-videos | implantat-aufklaerungsvideos-zahnarztpraxis | implant-hasta-bilgilendirme-videolari | — |
| treatment-aligners | clear-aligner-patient-education-videos | aligner-aufklaerungsvideos-zahnarztpraxis | seffaf-plak-hasta-bilgilendirme-videolari | — |
| treatment-whitening | teeth-whitening-patient-education-videos | bleaching-aufklaerungsvideos-zahnarztpraxis | dis-beyazlatma-bilgilendirme-videolari | — |
| treatment-kids | pediatric-dental-patient-education-videos | kinderzahnheilkunde-videos-zahnarztpraxis | cocuk-dis-sagligi-bilgilendirme-videolari | — |
| treatment-gum-disease | gum-disease-patient-education-videos | parodontitis-aufklaerungsvideos-zahnarztpraxis | dis-eti-hastaligi-bilgilendirme-videolari | — |
| treatment-root-canal | root-canal-patient-education-videos | wurzelbehandlung-aufklaerungsvideos-zahnarztpraxis | kanal-tedavisi-bilgilendirme-videolari | — |
| posting-frequency | how-often-should-a-dental-practice-post | wie-oft-sollte-eine-zahnarztpraxis-posten | dis-klinigi-ne-siklikla-paylasim-yapmali | cada-cuanto-publicar-clinica-dental |

- `sample` on a guide embeds a real sample video **of its own language** (8 pages) and emits a VideoObject; pages without a
  matching sample get none (tested). To add one, render a sample in that language and list it in `dentvideo-samples.ts`.
- New link target `[label](checker:)` → the ad checker in the guide's language.
- Older patient-education and post-ideas guides link to the new pages from an FAQ entry (no orphans; tested).
- robots.txt (`lib/dentvid/robots.ts`) names GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot,
  Claude-User, PerplexityBot, Perplexity-User, Google-Extended, Applebot-Extended, Bingbot, CCBot, Meta-ExternalAgent,
  Amazonbot, DuckAssistBot, MistralAI-User with an explicit Allow (each group repeats the private-path Disallows).
- llms.txt / llms-full.txt open with "Quick answers" (price from billing: Starter $49 / €49 / 1.490 TL, Practice $79 / €79 / 2.490 TL, monthly, no yearly
  plan, no founding price; live preview; free ad checker; no auto-posting; no avatars; operator) and list the treatment pages.
- Next: ES and FR treatment pages (same topic keys), more samples per language, GSC review of the new queries at week 6.

---

## 12. Thin languages: ja, ar, pl, then fr/es treatments (2026-11-16, branch `claude/dentvideo-guides-ja-ar-pl`)

PR #158 found technical SEO sound and the ja/ar/pl hubs thin (3 guides each). This pass adds 8 pages, each written for
its market (address form, rules, holidays), ≥ 900 words, risky → safer wording table where it is a treatment page,
ad-checker link, FAQ, and linked from an older guide of its language (tested).

| topic (hreflang group) | new pages | group now |
| --- | --- | --- |
| posting-frequency | ja `shika-iin-sns-toko-hindo`, ar `kam-marra-tanshur-iyadat-al-asnan` | en de tr es fr pl ja ar |
| treatment-aligners | ja `mouthpiece-kyosei-kanja-setsumei-doga` (sample `mouthpiece-shokuji`) | en de tr ja |
| treatment-whitening | ar `fidyohat-tabyid-al-asnan-lil-marda` (sample `qahwa-baad-altabyid`), pl `wybielanie-zebow-filmy-edukacyjne-dla-pacjentow` (sample `wybielanie-przed-slubem`), fr `blanchiment-dentaire-videos-information-patient` (sample `blanchiment-email`), es `blanqueamiento-dental-videos-educativos-pacientes` | en de tr ar pl fr es |
| treatment-implants | pl `implanty-zebow-filmy-edukacyjne-dla-pacjentow` | en de tr pl |

Sources: MHLW 医療広告ガイドライン page and 事例解説書 (第6版) for ja (限定解除 for 自由診療, and the extra disclosures
for devices not approved in Japan: 未承認であること, 入手経路, 国内の承認品の有無, 諸外国での安全性情報); DHA social-media
advertising standards v1.1 + circular CIR-2026-00000144, MOHAP licence, Saudi MOH art. 10 news for ar; KEL art. 71
(NIL commentary) and art. 14 UDL for pl; Directive 2011/84/EU (EUR-Lex, per language) for the whitening facts
(> 0.1 to 6 per cent H2O2 only sold to dentists, first use of each cycle by or under a dentist, not under 18), plus
R. 4127-215-1 CSP / ONCD (fr) and RD 1907/1996 / CGD code (es). Official sites could not be fetched from the build
environment; facts were confirmed through search results and limited to what the existing guides already cite.

Writing notes: "free" is not used for the checker in ja/ar/pl (`no-free-trial.test.ts` bans 無料 / مجان / bezpłatn);
JA risky-wording cells use 「」 (the treatment test accepts them). Gulf weekends (Sat–Sun UAE, Fri–Sat KSA), Ramadan
and the DHA medical-director approval shape the Arabic rhythm; LINE 公式アカウント, 歯と口の健康週間 (4–10 June) and
いい歯の日 (8 Nov) the Japanese one.

Still for the owner: a native dental reviewer for the ja/ar/pl pages before promotion (wording and clinical tone),
and a check of whether DHA/MOHAP or SFDA publish whitening-product rules worth citing on the Arabic page.

## 13. GEO round: what answers clinic owners today (2026-11-20, branch `claude/dentvideo-geo-round`)

### 13.1 Measurement (free web search, one engine, 2026-11-20; results vary by engine, country and day)

| Question | Who answers / is cited | DentVideo |
|---|---|---|
| patient education videos for dental clinics | ADA Toothflix, Spear Education, ViewMedica, TuftsTube, AI-tool blogs (Scrimba, HeyGen) | not shown |
| diş kliniği için hasta bilgilendirme videosu | university consent forms (Selçuk, Ege, Dicle, İBÜ), Yandex summary pages, one clinic vlog | not shown |
| dental social media content service | Smile Marketing, My Social Practice, Wonderist, Optio, Sendible, Jetpack, Birdeye | not shown |
| Zahnarztpraxis Patientenvideos | rework.com, HeyGen DE, iww.de, zm-online, ZWP, practice examples on Vimeo | not shown |
| is this dental Instagram post allowed | ADA, ADA Australia, dentistry.co.uk, Mondaq, mysocialpractice (EN); hukukihaber, Resmî Gazete, alomaliye (TR); iww.de, zwp-online, aerzteblatt, ZKN (DE) | not shown |
| "dentvideo.com" / "DentVideo" by name | unrelated dentalvideos.com, o360, ViewMedica | not indexed for its own name |

The engine does not yet know the brand at all, so the bottleneck is discovery and authority (Search Console,
Bing Webmaster, IndexNow, genuine off-site profiles for `sameAs`), not on-page copy. The rules questions are
where DentVideo's pages are strongest (official sources, dated), and they are answered today by law-firm and
trade-press pages.

### 13.2 What changed

- One definition everywhere, with no dashes: `entity.ts` definition reworded in all eight languages and shown
  under the homepage hero facts (`data-definition`), so the homepage, About, JSON-LD, llms.txt and
  OFFSITE_PLAN quote the same sentence.
- The homepage now emits the same `SoftwareApplication` node as the About pages (`softwareNode`): one
  description, video languages, audience and offers per `@id`, instead of two different descriptions.
- llms.txt: "who it is for / not for" (the landing's fit section), "is there an iPhone app" (coming soon,
  not in the App Store, checked by iTunes lookup of `com.bulsulabs.dentvideo` on 2026-11-20), and "is this
  post allowed" (ad checker plus every EN/TR/DE rules guide).
- Sitemap lastmod: landings and About 2026-11-20, help 2026-11-17 (first-week time changed on 11-17 but the
  constant still said 11-16; About FAQ changed on 11-16 but the constant said 11-10).
- No new comparison page: EN/DE/TR "DentVideo vs agency" and "vs Canva" pages already exist (#167).
- Tests: `web/src/content/geo-entity.test.ts`.

## 14. US night pass: technical audit and three social-video guides (2026-11-29, branch `claude/night-seo`)

### 14.1 Live audit (all 228 sitemap URLs fetched from dentvideo.com, 2026-11-29)

- 228/228 return 200, one H1 each, self canonical, no accidental noindex, every JSON-LD block parses, hreflang
  reciprocal with x-default on every page that has translations, no duplicate titles or descriptions.
- The only hreflang "mismatch" is the root: the sitemap says `https://dentvideo.com/`, canonical and hreflang say
  `https://dentvideo.com`. These are the same URL (an empty path is `/`), so nothing to fix.
- Titles over 60 characters: the EN guides hub (64, fixed: "Dentist guides: social media, video and ad rules ·
  DentVideo"), the DE/ES/FR hubs (62-63) and the DE/FR landings (61, 64). The landings belong to the landing copy
  (another agent's area tonight); the non-English hubs were left for a native-speaker pass.
- Core Web Vitals, from the live guide HTML: no images above the fold (LCP is text), two preloaded woff2 fonts,
  about 135 KB of compressed JS and one 88 KB stylesheet; no render blocker beyond the CSS. Nothing to change.

### 14.2 Research (Google Suggest en/us, 2026-11-29)

| Query shape (verbatim suggestions) | Page |
|---|---|
| do you have to label ai content on instagram / tiktok / youtube / facebook; ai label tiktok; ai generated label tiktok | `/guides/do-ai-dental-videos-need-a-label` (rules) |
| music for dental videos; background music for dental video; can businesses use music on instagram (reels) / tiktok; royalty free music for instagram | `/guides/music-for-dental-videos` |
| free dental videos for patient education; dental patient education videos free download; free dental education videos | `/guides/free-dental-patient-education-videos` |

Sources were read on the official pages the same day (Meta newsroom, TikTok Community Guidelines, TikTok
newsroom and Business Help Center, YouTube Help, eCFR 16 CFR 465, ADA Code 2025 PDF, Medical Board of
California AB 3030 notice, NIDCR policies, MedlinePlus reuse page, YouTube Terms, ADA terms of use, Spotify US
terms, 17 U.S.C. §§ 105 and 110 via Cornell LII, U.S. Copyright Office fair use FAQ). help.instagram.com and the
CDC materials page could not be read from the sandbox, so neither is cited.

### 14.3 What changed

- Three guides in `web/src/content/guides/social-video-en.ts`, linked from the TikTok, YouTube Shorts,
  waiting room, no-camera, patient-education and US rules guides; three llms.txt quick answers built from
  each guide's takeaways; tests in `social-video-en.test.ts`.

## 15. Second night pass: rendered structured data, title lengths, near-duplicates (2026-11-30, branch `claude/night2-seo`)

### 15.1 How it was measured

A local production build (`next build`, standalone server, `x-forwarded-host: dentvideo.com`) was crawled from its
own sitemap: 231 URLs. For each page the rendered HTML was read, not the builder functions: status, H1 count, title,
meta description, canonical, every JSON-LD block, and the `<main>` text.

### 15.2 Structured data (Google rich-result requirements)

- 231/231 pages 200, one H1 each, every JSON-LD block parses.
- VideoObject: 110 nodes on 62 pages before the fix below (86 on 54 after), all with name, description, thumbnailUrl, contentUrl, uploadDate (with time
  zone) and an ISO duration. All 48 distinct thumbnail and video files return 200; all 330 distinct images named in
  JSON-LD or `og:image` (share cards, logo, posters) return 200 with an image content type.
- **Fixed:** the eight examples hubs (`/examples`, `/<l>/examples`) carried 24 VideoObjects for videos that do not
  play there (the hub shows posters linking to each video's own page). Google reads video markup only where the
  video is on the page, so Search Console would report "no video found" for them. The hubs now list the videos as
  an ItemList of links; the VideoObject stays on each watch page. Every other VideoObject's file is on its page.
- BreadcrumbList: on every page except the eight homepages (none needed), positions from 1, absolute URLs.
- FAQPage: 159 pages; every question and answer is visible on the page (checked against the rendered text; the help
  answers are ordered lists, so their numbers are markup, not text).
- Known and left as is: SoftwareApplication (37 pages) has offers but no `aggregateRating` or `review`, so Google
  shows no software rich result and the Search Console "Software apps" report may list the items as invalid. The
  only fix is real user ratings; none may be invented. One Turkish guide keeps a HowTo node (Google no longer shows
  HowTo results; harmless).

### 15.3 Titles and descriptions

- No duplicate title or description across the 231 pages (already enforced by `seo-tech.test.ts`).
- **Fixed, titles over 60 characters:** DE/ES/FR guide hubs (61-63) and the DE/FR homepages (61, 64):
  - `/de/guides`: "Zahnarzt-Ratgeber: Social Media, Videos, Werbung · DentVideo"
  - `/es/guides`: "Guías para dentistas: redes, vídeos y publicidad · DentVideo"
  - `/fr/guides`: "Guides pour dentistes : réseaux, vidéos, règles · DentVideo"
  - `/de`: "DentVideo: jeden Montag Aufklärungsvideos für Zahnarztpraxen"
  - `/fr`: "DentVideo : vidéos d'information patient pour dentistes"
- **Fixed, descriptions over 155 characters:** `/de/help` (160) and `/es/help` (158).
- New test: every title ≤ 60 and every description ≤ 155 characters (Japanese: a full-width character counts two,
  description budget about 90 full-width characters). Mutation-checked with the old DE title.
- Left: short but accurate legal-page titles and refund-page descriptions (51-60 characters).

### 15.4 Near-duplicates

Word 5-gram shingles of the `<main>` text (Japanese: character 5-grams), Jaccard similarity for every pair:

| Comparison | Pairs | Highest | ≥ 0.5 | 0.3-0.5 | 0.2-0.3 |
|---|---|---|---|---|---|
| Same language | 3,618 | 0.415 (two JA example pages) | 0 | 4 | 21 |
| Across languages | 22,947 | 0.097 (TR/AR examples hubs) | 0 | 0 | 0 |

All 25 pairs at 0.2 or more are example pages in one language; the shared part is the fixed disclaimer, the
"get videos like this" paragraph and the "more examples" list. The video, its summary and its on-screen text
differ on every page. No guide pair in one language reaches 0.2, and no translation is left untranslated. Nothing
is near-duplicate by the usual threshold (0.8 and above), so no consolidation or canonical change was needed.
Pages under 300 words of main text: the seven imprints, two refund pages and 13 example pages (a video page is
mostly the video).

### 15.5 Not done

The next content gap in section 6 (week 8, FR "répondre aux avis Google, chirurgien-dentiste") needs the
official French texts (CSP R.4127-206 and R.4127-215-1, Code de la consommation on fake reviews, ONCD letters)
read at source; the sandbox could not reach them tonight, so the guide was not written from search snippets.

## 16. Brand search and three US guides (2026-12-03, branch `claude/seo-brand-dec03`)

- **Measured:** all 231 sitemap URLs pass (200 for browsers and crawler user agents, canonical, one H1, hreflang with
  x-default, JSON-LD parses, no noindex, internal links resolve). Free web search returned no dentvideo.com page for
  the brand: the problem is indexing and corroboration, not on-page SEO. Details and the owner's order of actions:
  `docs/BRAND_SEARCH_PLAN.md` (it supersedes the profile text in OFFSITE_PLAN §(d)3).
- **Entity:** `ALTERNATE_NAMES` adds "DentVideo.com"; the Organization carries `alternateName` "BLS AI Automation DOO"
  and a full `Brand` node (logo, url, sameAs); the SoftwareApplication names the company as `creator`; About pages
  emit the WebSite node; the About "Publisher" fact names the company, city and contact in all eight languages.
- **Guides** (`web/src/content/guides/us-practice-en.ts`, tests in `us-practice-en.test.ts`):
  `captions-for-dental-videos-ada-accessibility`, `chatgpt-for-dental-social-media-hipaa`,
  `spanish-dental-patient-education-videos`, each with a llms.txt quick answer and inbound links from the US rules,
  review-reply, waiting room and US patient-education guides.

## 17. Comparison round: libraries and AI avatar tools (2026-12-10, branch `claude/geo-compare`)

**Why.** Search Console (28 days to 2026-12-10): 11 clicks, 933 impressions, average position 37; top queries
"dental social media", "dental patient education videos", "dental social media post ideas", "patient education
dental implants". A free web search for "dental patient education videos for clinics" returns ADA Toothflix,
Spear, O360, Dear Doctor (dentalvideos.com), HeyGen's own dental guide and agency blogs; dentvideo.com does not
appear, not even for "dentvideo.com". Answer engines quote those pages, so this round answers the same
questions with sourced, dated, fair comparisons.

**Measured first (live, 2026-12-10).** Sitemap 200 with 201 URLs; the /videos pages return 200 with a
self-canonical, one H1, reciprocal hreflang with x-default and parseable JSON-LD. On-page SEO is not the
bottleneck; indexing and corroboration are (see `docs/BRAND_SEARCH_PLAN.md`).

**Pages.**

| URL | Lang | Question it answers |
| --- | --- | --- |
| `/videos/dentvideo-vs-heygen-ai-avatar-videos` | en | HeyGen / Synthesia or DentVideo for a clinic's videos? |
| `/videos/dentvideo-oder-heygen-ki-avatar-zahnarztpraxis` | de | same |
| `/videos/dentvideo-o-heygen-avatares-ia-clinica-dental` | es | same |
| `/videos/dentvideo-ou-heygen-avatars-ia-cabinet-dentaire` | fr | same |
| `/videos/dentvideo-mu-heygen-mi-yapay-zeka-avatar` | tr | same |
| `/videos/dentvideo-heygen-ai-avatar-hikaku` | ja | same |
| `/videos/dentvideo-am-heygen-afatar-iyadat-al-asnan` | ar | same |
| `/videos/dentvideo-czy-heygen-awatary-ai-gabinet-stomatologiczny` | pl | same |
| `/videos/dental-patient-education-video-libraries-compared` (changed) | en | Toothflix, Spear, ViewMedica, Optio, O360 or Dear Doctor? Implant videos: where from? |
| `/videos/ways-to-make-dental-patient-education-videos` (changed) | en | adds a 40–60 word answer to "what should a dental clinic post on social media?" |

**Not built, on purpose.** Separate "DentVideo vs Toothflix" and "vs Spear" pages would repeat the library
comparison almost word for word: the same mistake that was merged away with 301s on 2026-12-10
(`lib/dentvid/merged-pages.ts`). The library page carries those names in its title, H1 and table instead.
Options hubs in fr/ja/ar/pl were also left out: each of those languages already has a page answering
"how do we get videos" (fr `marketing-dentaire-agence-ou-outil`, ja/ar/pl the patient-education guide and the
product page), and a second one would compete with it. The library comparison stays English-only
(`EN_ONLY_ANSWER_KINDS`): those products are sold in English with Spanish or French options.

**Brief vs. source.** The brief listed O360 as "2,100+ animations"; O360's own page, read today, no longer
gives a count (it says "two established libraries, one dental, one medical, … each covering hundreds of
procedures"), so the page states only what O360 says now.

**Google Suggest (en-US, 2026-12-10), the queries each page lists:** "heygen dentist", "heygen dental",
"synthesia dental", "dear doctor dental videos", "toothflix dental clinic", "dental implant patient education
video". Other markets: "heygen preise", "ki avatar erstellen", "synthesia kosten" (de); "heygen precio",
"avatar ia para videos" (es); "heygen ai en français", "avatar ia qui parle" (fr); "heygen nedir", "heygen
ücretli mi", "yapay zeka avatar video" (tr); "heygen 料金", "heygen 使い方", "aiアバター 動画作成" (ja);
"heygen بالعربي", "فيديو ذكاء اصطناعي يتكلم" (ar); "heygen cennik", "heygen opinie", "mówiący awatar ai" (pl).
Dental-specific avatar queries autocomplete only in English; the other languages show the brand and
"AI avatar" queries clinic owners type before choosing a tool.

### Source list: competitor claims (each one is a `CLAIMS` entry in `web/src/content/solutions/claims.ts`)

Every statement about another company on a /videos page is one of these claims, rendered with its source host
and the date read. `geo-compare.test.ts` fails if a claim quoted on the new pages is missing from this table
or its URL or date differs.

| Claim id | Company | Source (own page) | Read | What the page says |
| --- | --- | --- | --- | --- |
| `toothflix-series` | ADA Toothflix | https://www.ada.org/publications/ada-store-products/toothflix | 2026-11-16 | English complete series $699 member / $1,049 retail, 2–4 minute videos, one-time purchase |
| `toothflix-terms` | ADA Toothflix | https://www.ada.org/publications/ada-store-products/toothflix | 2026-12-05 | One-time, no subscription, one office, 34 topics, links to embed / play chairside / email, Spanish voiceovers |
| `toothflix-en-es` | ADA Toothflix | https://www.ada.org/publications/ada-store-products/toothflix | 2026-12-10 | English and Spanish complete series, 34 topics, $849 member / $1,274 retail; live actors, animations, voiceovers |
| `spear-library` | Spear Education | https://www.speareducation.com/patient-education | 2026-12-05 | Included in most memberships; 250+ videos; chairside, lobby, text and email, website; Spanish subtitles (re-read 2026-12-10: unchanged, URL now redirects to /practice-memberships/patient-education/) |
| `spear-social` | Spear Education | https://www.speareducation.com/patient-education | 2026-12-05 | Suggests sharing lobby videos on social media and adding videos to procedure pages |
| `viewmedica-dental` | ViewMedica | https://viewmedica.com/ondemand-patient-education-videos/see-videos/dental/ | 2026-12-05 | Dental videos for website, office apps, brochures; "thousands of videos" |
| `optio-library` | Optio Dentistry | https://www.optiopublishing.com/dental-videos | 2026-11-16 | Library for chairside and website, French and Spanish subtitles |
| `optio-price` | Optio Dentistry | https://optiopublishing.com/order | 2026-11-16 | $49 a month |
| `optio-subtitles` | Optio Dentistry | https://www.optiopublishing.com/dental-videos | 2026-12-11 | Embed codes, apps, slides, EN/FR/ES subtitles, in-office license |
| `o360-library` | O360 | https://o360.com/products/patient-education-videos/ | 2026-12-10 | Two libraries (dental, medical) embedded in the websites it builds; not footage of your practice; medical library is a separate subscription; pricing on request |
| `o360-social` | O360 | https://o360.com/products/patient-education-videos/ | 2026-12-10 | The library works alongside ad landing pages, social posts and email follow-ups |
| `deardoctor-library` | Dear Doctor | https://www.dentalvideos.com/ | 2026-12-10 | Website video library subscription, over 70 videos, on-screen narrators, new videos included, installed by their team (page footer says © 2018) |
| `heygen-plans` | HeyGen | https://www.heygen.com/pricing | 2026-12-10 | $0 plan: 3 watermarked videos/month up to 1 minute; Creator $29/mo; Pro $49/mo; custom avatar with own voice and likeness; 175+ languages and dialects |
| `heygen-accuracy` | HeyGen | https://www.heygen.com/blog/how-to-create-dental-patient-education-videos | 2026-12-10 | "The platform also renders whatever script you give it, so clinical accuracy stays with your team"; dentist watches a preview with sound on |
| `synthesia-ads` | Synthesia | https://www.synthesia.io/legal/acceptable-use-policy | 2026-12-10 | (Last updated 19 November 2026) Stock avatar in promoted/boosted/paid social ads needs Synthesia's written consent; custom avatar needs the person's consent |
| `synthesia-condition` | Synthesia | https://www.synthesia.io/legal/acceptable-use-policy | 2026-12-10 | Stock avatar may not imply the actor has a stated medical condition or holds stated opinions, except on enterprise plans |
| `canva-*`, `webfx-agency-range` | Canva, WebFX | see `claims.ts` | 2026-11-16 | Quoted on the options and Canva pages (unchanged this round) |

**Re-read 2026-12-11 (honesty pass before release).** Every source above was fetched again: HeyGen pricing
($0 plan 3 watermarked videos a month up to 1 minute, Creator $29/mo and Pro $49/mo billed monthly, custom
avatar, 175+ languages), HeyGen's dental guide, Synthesia's policy (still "Last Updated: November 19, 2026"),
ADA Toothflix, Spear, ViewMedica, O360, Dear Doctor, Optio and WebFX all still say what the claims say. One
fix: the Optio order page no longer lists chairside slides or the in-office license; both are on
https://www.optiopublishing.com/dental-videos, so `optio-subtitles` now cites that page (read 2026-12-11).
The avatar pages' other external statements were checked too: ADA Code of Ethics 5.F.1 (byline content
without truthful disclosure of source and authorship is misleading), Meta's labeling post (disclosure
required for photorealistic video), TikTok's integrity guidelines (label realistic AI-generated content),
YouTube help 14328491 (disclose realistic altered or synthetic content). Not re-verified: the four Canva
pages return 403 to automated requests, so the `canva-*` claims keep their 2026-11-16 reading date, which
the pages show next to each claim.

**Off-site candidates (owner decides; nothing was submitted).** Listings where a clinic owner or an answer
engine looks for alternatives to the products above: AlternativeTo (as an alternative to Toothflix/HeyGen),
SaaSHub, G2 and Capterra (category "patient education software"), Product Hunt, Crunchbase, a LinkedIn company
page (then add each live URL to `SAME_AS` in `entity.ts`). Community answers in the owner's own name: r/Dentistry
and r/DentalHygiene threads asking for patient-education video sources, Dentaltown forum, DentistryIQ comments.
Search Console and Bing Webmaster Tools: request indexing for the nine /videos URLs above.

## 18. English ad markets without a guide: Australia and Canada (2026-12-11, branch `claude/seo-en-markets`)

- **Why:** the English Meta ads run in US, CA, GB, AU, IE and NZ, but the guides covered only the US and UK. A live
  audit of all 201 sitemap URLs (status, canonical, one H1, JSON-LD, noindex, duplicate titles) found no technical
  fault, so the gap is content for four of the six markets, plus indexing and corroboration (Bing: 39 URLs indexed).
- **Guides** (`web/src/content/guides/markets-en.ts`, tests in `markets-en.test.ts`):
  `dental-advertising-rules-australia-ahpra` (s 133 National Law, Ahpra advertising guidelines, testimonials and
  reviews, before-and-after, risky wording, the 2 September 2025 cosmetic guidelines that name dental veneers) and
  `dental-advertising-rules-canada` (provincial regulators from the CDRAF list; Ontario in detail: O. Reg. 853/93
  s. 2 paras 60 and 61, the RCDSO practice advisory, patient images). Each says what DentVideo does not check for
  that market. Both are in llms.txt quick answers.
- **Hub:** the country table in `dental-social-media-advertising-rules` gains Canada, Australia, New Zealand (Dental
  Council Advertising practice standard 2020: testimonials allowed with written permission) and Ireland (Dental
  Council Code of Practice, March 2022, 15.4 to 15.6), each with its official source.
- **Entity:** LinkedIn company page added to `SAME_AS` on the owner's instruction.
- **Not verified at source:** tga.gov.au did not answer this session; the AU guide only repeats what the Ahpra
  cosmetic guideline says about TGA requirements and links the TGA FAQ. BC, Alberta and Quebec rules are not
  summarised, only pointed to.

## 19. New Zealand and Ireland rules guides (2026-12-11, branch `claude/seo-nz-ie-guides`)

- **Why:** after §18, NZ and IE were the two English ad markets with only a row in the country table.
- **Guides** (`web/src/content/guides/markets-en.ts`, tests in `markets-en.test.ts`):
  `dental-advertising-rules-new-zealand` (Dental Council Advertising practice standard of 1 September 2020, all six
  standards; the updated standards framework in effect 14 December 2026, which keeps Advertising as a practice
  standard; ASA Therapeutic and Health Advertising Code, effective 1 April / 1 July 2026, rules 1(b), 1(c), 2(a), 2(d),
  2(e), 2(f); the ASA Guidance Note on Advertising Health Services (titles, testimonials, Medicines Act s 58(1)(c)(ii)
  and (iii)); the Commerce Commission's Fair Trading Act substantiation guidance) and
  `dental-advertising-rules-ireland` (Dental Council Code of Practice, March 2022, paragraphs 6.1, 10.1, 15.4 to 15.6,
  16.2, 16.3, 16.6, 16.16; the Display of Private Fees code, April 2011; the Register of Dental Specialists: oral
  surgery and orthodontics; ASA Code 7th edition, 3.31, 4.3, 4.15 to 4.17 and Section 11; the CCPC's advertising
  guidance). Each says what DentVideo does not check for that market. Both are in llms.txt quick answers.
- **Hub correction:** the NZ row used to read as if any testimonial were fine with written permission; the ASA code and
  its guidance rule out testimonials that claim a treatment outcome. The row now says so, and both rows link the guides.
- **Not verified at source:** legislation.govt.nz refused automated requests, so the Fair Trading Act and the Medicines
  Act are cited through the Commerce Commission and the ASA, not the Acts themselves. The HPRA site was not read; the
  Irish guide only repeats the ASA code's rule on prescription-only medicines.
