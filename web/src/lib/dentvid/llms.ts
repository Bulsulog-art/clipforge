import { GUIDES, GUIDE_HUB_LOCALES, LANDING, LANDING_PATH, LANGUAGE_NAME, LOCALES, guidePath, guidesFor, type Locale } from "@/content/dentvideo";
import { ENTITY, OPERATOR, PUBLISHER_NAME } from "@/content/guides/entity";
import { LEGAL, LEGAL_KINDS, legalPath, operatorAddress } from "@/content/legal";
import { guideMarkdown, reviewedDate, solutionMarkdown } from "@/content/guides/text";
import { ANSWER_KINDS, SOLUTIONS, solutionPath, solutionsFor } from "@/content/solutions";
import { findClaim } from "@/content/solutions/claims";
import { ABOUT_PATH, GUIDES_INDEX_PATH, GUIDE_UI } from "@/content/guides/ui";
import { CHECKER, CHECKER_PATH } from "@/content/dentvideo-checker";
import { HELP, HELP_PATH } from "@/content/help";
import { EXAMPLES, EXAMPLES_PATH, EXAMPLES_UI, examplePath, examplesFor, sampleOf, type ExampleVideo } from "@/content/dentvideo-examples";
import { dentvideoPublicUrl } from "./host";
import { DV_SELF_SERVE_TIERS } from "./billing";
import { DV_CURRENCIES, dvTierPrice } from "./pricing";

/**
 * llms.txt (https://llmstxt.org) and llms-full.txt for answer engines. Built
 * only from content/ so they cannot drift from the pages. Always dentvideo.com
 * URLs: these files are only served on that host.
 */
const abs = (path: string) => dentvideoPublicUrl(path, "https://dentvideo.com", "");

/** When the quick answers below were last checked against the product, billing and the pages. */
export const LLMS_UPDATED = "2026-12-11";

/**
 * The questions dentists ask before choosing (agency, Canva, a video library,
 * filming themselves), answered briefly and pointing to the English answer
 * pages, which quote the other options' own pages with dates.
 */
function decisionAnswers(): string[] {
  const page = (kind: string) => {
    const p = SOLUTIONS.find((o) => o.locale === "en" && o.kind === kind);
    return p ? abs(solutionPath(p)) : abs(LANDING_PATH.en);
  };
  // Facts about another company carry its own page and the date it was read (content/solutions/claims.ts).
  const src = (...ids: string[]) =>
    `(${ids
      .map(findClaim)
      .map((c) => `${c.url}, as of ${c.checked}`)
      .join("; ")})`;
  return [
    `- What are the ways to make patient-education or social media videos for a dental clinic? Five: film them yourself, hire a dental marketing agency, design them in an app such as Canva, license a ready-made video library (chairside and website explanations), or use software such as DentVideo that writes, narrates, captions and checks five videos a week for the dentist to approve. Comparison with sources and dates: ${page("options")}`,
    `- DentVideo or a dental marketing agency? An agency can do more (strategy, on-site filming, ads, comment replies, posting) and usually costs more because it sells people's time. DentVideo covers the weekly educational videos only, checks every script for advertising rules and clinical accuracy, and leaves approval and posting to the clinic; the two can be combined. What each fee pays for, the hidden costs and the questions to ask: ${abs(guidePath(GUIDES.find((g) => g.slug === "dental-video-marketing-agency-or-software")!))}. Published US agency prices with sources: ${page("options")}`,
    `- DentVideo or Canva? Canva is a general design app with dental video templates, an AI voice generator and auto captions ${src("canva-dental-templates", "canva-ai-voice", "canva-auto-captions")}: someone on the team makes each video and checks every claim. It is the more flexible choice for posters, flyers and graphics. DentVideo makes and checks five videos a week and suits clinics short on time. Details with sources: ${page("vs-canva")}`,
    `- Toothflix, Spear, ViewMedica, Optio, O360, Dear Doctor or DentVideo? The first six are ready-made patient education video libraries: finished explainer videos to play chairside, in the lobby, by email or on the practice website. Toothflix from the ADA is a one-time purchase per office in English with Spanish voiceovers ${src("toothflix-terms")}; Spear's library comes with most Spear memberships ${src("spear-library")}; ViewMedica serves website players, office apps and brochures ${src("viewmedica-dental")}; Optio is a monthly subscription with English, French and Spanish subtitles ${src("optio-price", "optio-subtitles")}; O360 embeds a dental library in the practice websites it builds ${src("o360-library")}; Dear Doctor sells a website library of over 70 narrated videos by subscription ${src("deardoctor-library")}. A library is the better choice for explaining a planned procedure in the chair. DentVideo is not a library: it makes five new short videos a week for social media in the clinic's own colors and logo, about treatments it offers, for the dentist to approve. Side by side, dated: ${page("vs-library")}`,
    `- DentVideo or an AI avatar tool such as HeyGen or Synthesia? An avatar tool turns a script you write into a video read by a digital presenter, in many languages ${src("heygen-plans")}; HeyGen's own dental guide says the platform renders whatever script it is given, so clinical accuracy stays with the practice ${src("heygen-accuracy")}, and Synthesia's policy restricts stock avatars in paid social ads ${src("synthesia-ads")}. An avatar tool is the better choice for a recognizable presenter, long training videos or dubbing recordings the clinic already has. DentVideo writes, checks, narrates and captions five short videos a week with no on-screen presenter, for the dentist to approve. Details with sources, in all eight site languages: ${page("vs-avatar")}`,
    `- Is there a free option? Filming yourself costs only time, and Canva has a free plan ${src("canva-plans")}. DentVideo has no free plan or trial. Before paying, a clinic sees a live preview of its own videos; the ad checker is open to anyone, without an account.`,
  ];
}

/** "For: … Not for: …", from the English landing's fit section, so llms.txt says exactly what the page says. */
function fitAnswer(): string {
  const f = LANDING.en.fit;
  return `${f.yesHeading}: ${f.yes.join("; ")}. ${f.noHeading}: ${f.no.join("; ")}.`;
}

/** The English channel and format guides (2026-11-22), named in one quick answer so the question "where do I post these?" has a sourced reply. */
const CHANNEL_SLUGS = [
  "instagram-videos-for-dentists",
  "tiktok-for-dentists",
  "youtube-shorts-for-dentists",
  "google-business-profile-for-dentists",
  "dental-waiting-room-tv-videos",
  "dental-instagram-captions",
  "dental-videos-without-being-on-camera",
] as const;

/**
 * The English social-video questions (2026-11-29): AI labels, music and free
 * videos, each answered from its guide's own takeaways so the answer cannot
 * drift from the page.
 */
const SOCIAL_VIDEO_QUESTIONS: { q: string; slug: string }[] = [
  { q: "Do AI-made dental videos need a label on Instagram, Facebook, TikTok or YouTube?", slug: "do-ai-dental-videos-need-a-label" },
  { q: "What music can a dental practice use in its social media videos?", slug: "music-for-dental-videos" },
  { q: "Where can a dental practice find free patient education videos, and may it repost them?", slug: "free-dental-patient-education-videos" },
  // US practice questions (2026-12-03): captions and disability law, AI chatbots and HIPAA, Spanish videos.
  { q: "Do a US dental practice's videos need captions?", slug: "captions-for-dental-videos-ada-accessibility" },
  { q: "Can dentists use ChatGPT for social media posts under HIPAA?", slug: "chatgpt-for-dental-social-media-hipaa" },
  { q: "Where can a US dental practice get patient education videos in Spanish?", slug: "spanish-dental-patient-education-videos" },
  // Markets where the English ads run without a guide until 2026-12-11: Australia and Canada.
  { q: "What may an Australian dental practice post on social media under Ahpra's advertising rules?", slug: "dental-advertising-rules-australia-ahpra" },
  { q: "What are the dental advertising rules in Canada, and in Ontario in particular?", slug: "dental-advertising-rules-canada" },
  // New Zealand and Ireland, the other two English ad markets, the same day.
  { q: "What may a New Zealand dental practice post under the Dental Council's advertising standard and the ASA code?", slug: "dental-advertising-rules-new-zealand" },
  { q: "What are the dental advertising rules in Ireland under the Dental Council's Code of Practice?", slug: "dental-advertising-rules-ireland" },
  // Organic-only phase (2026-12-12): before-and-after photos by market, and US testimonials and reviews.
  { q: "Can dentists post before-and-after photos on social media in the US, UK, Australia, Canada, New Zealand or Ireland?", slug: "dental-before-and-after-photos-rules" },
  { q: "Can a US dental practice use patient testimonials, ask for Google reviews or offer a reward for a review?", slug: "dental-patient-testimonials-reviews-ftc-rules" },
];

function socialVideoAnswers(): string[] {
  return SOCIAL_VIDEO_QUESTIONS.map(({ q, slug }) => {
    const g = GUIDES.find((x) => x.slug === slug)!;
    return `- ${q} ${g.takeaways!.join(" ")} Details with official sources (reviewed ${reviewedDate(g)}): ${abs(guidePath(g))}`;
  });
}

/** The English buyer-intent guides (2026-11-23), each answering one question people ask before choosing. */
const BUYER_SLUGS = {
  // The four-ways and agency-vs-software guides were merged on 2026-12-10 (lib/dentvid/merged-pages).
  agencyOrSoftware: "dental-video-marketing-agency-or-software",
  smallPractices: "dental-video-marketing-for-small-practices",
  uk: "patient-education-videos-uk-dental-practices",
  us: "patient-education-videos-us-dental-practices",
} as const;

/**
 * Quick answers for the questions dentists ask just before buying: the easiest
 * way to post weekly, what the software costs and includes, whether it is worth
 * it for a small practice, and the UK and US rules. Each points to its guide.
 * Prices come from billing and plan contents from the English landing, so
 * neither can drift from the pages.
 */
function buyerAnswers(plans: string): string[] {
  const url = (slug: string) => abs(guidePath(GUIDES.find((g) => g.slug === slug)!));
  const options = SOLUTIONS.find((o) => o.locale === "en" && o.kind === "options")!;
  const waysToMake = abs(solutionPath(options));
  const [starter, practice] = LANDING.en.pricing.tiers;
  // "five narrated, captioned videos …, a ready-to-post caption …": one sentence per plan, in the landing's words.
  const list = (items: string[]) => items.map((f) => `${f[0].toLowerCase()}${f.slice(1)}`.replace(/; /g, ", ")).join("; ");
  const starterIncludes = list(starter.features);
  const practiceAdds = list(practice.features.filter((f) => !/^Everything in/.test(f)));
  return [
    `- What is the easiest way for a dentist to post patient-education videos every week? A weekly done-for-you tool, so the only regular work is watching, approving and posting. DentVideo delivers five finished, narrated, captioned vertical videos every Monday in the practice's colors and logo, only on treatments it offers, each software-checked for advertising rules and clinical accuracy; the dentist approves and posts them. Filming yourself is more personal but takes hours each week; an agency does more and usually costs more. The five ways compared, with sources and dates: ${waysToMake}`,
    `- How much does patient education video software cost? DentVideo costs ${plans} a month, excluding tax, billed monthly with no minimum term, no setup fee and no discounts. Starter includes: ${starterIncludes}. Practice adds: ${practiceAdds}. Other routes are priced differently: a stock video library is usually a subscription or a one-time license, an agency a monthly retainer for people's time, and filming yourself costs staff time, so compare the cost of each video you actually post. Agency or software, cost and effort: ${url(BUYER_SLUGS.agencyOrSoftware)}`,
    `- Is video marketing worth it for a small dental practice, and how much time does it take? It can be, if the videos are useful and regular: two to five short patient education videos a week on one or two channels, kept up for months, with no discounts or promises. Filming and editing yourself takes a few hours a week; with finished videos from a tool, the work is approving and posting. A weekly plan for small practices: ${url(BUYER_SLUGS.smallPractices)}`,
    `- What rules apply to patient education videos in the UK? The GDC's guidance on advertising (accurate and balanced information, claims backed by facts, the GDC registration number where a dental professional is named, NHS or private status, and, when a treatment is promoted on social media, a note that it depends on an assessment), the CAP Code (it covers a business's own website and social media; objective claims need evidence; prescription-only treatments may not be advertised to the public) and explicit consent before any patient appears. General information, not legal advice: ${url(BUYER_SLUGS.uk)}`,
    `- What rules apply to patient education videos in the US? A general education video that uses no patient information needs no HIPAA authorization; using a patient's image, story or records for marketing does. State dental boards set their own advertising rules, and the ADA Code (binding on members) prohibits false or misleading advertising, including health content published under a dentist's byline without truthful disclosure of source and authorship. General information, not legal advice: ${url(BUYER_SLUGS.us)}`,
  ];
}

/** The rules guides in the markets people ask about most (US/UK in English, Türkiye, Germany), with their URLs. */
function rulesGuides(): string {
  return (["en", "tr", "de"] as const)
    .flatMap((l) => guidesFor(l).filter((g) => g.category === "rules"))
    .map((g) => `${g.h1} (${abs(guidePath(g))})`)
    .join("; ");
}

/**
 * Short, self-contained answers to the questions people ask answer engines
 * about DentVideo, each quotable on its own. Prices come from billing so they
 * cannot drift; everything else restates ENTITY and the product pages.
 */
function quickAnswers(): string[] {
  // "$49 / €49 / 1.490 TL": every list currency (pricing.ts), so no market reads a converted guess.
  const price = (t: (typeof DV_SELF_SERVE_TIERS)[number]) => DV_CURRENCIES.map((c) => dvTierPrice("en", t, c)).join(" / ");
  const plans = DV_SELF_SERVE_TIERS.map((t) => `${t[0].toUpperCase()}${t.slice(1)} ${price(t)}`).join(", ");
  const treatmentGuides = guidesFor("en").filter((g) => g.category === "treatments");
  return [
    `## Quick answers (checked ${LLMS_UPDATED})`,
    `- What does DentVideo cost? ${plans} a month, excluding tax: US dollars in most countries, euros in the euro area, Turkish lira in Türkiye (the billing country decides). Billed monthly with no minimum term, cancel anytime. There is no yearly plan, no introductory price and no discount or discount code. Groups and multi-location practices: priced per location, via ${OPERATOR.productEmail}. Tax is added at checkout by Dodo Payments, the merchant of record.`,
    "- Can I see it before paying? Yes, in two steps. On the homepage, with no account, a clinic types its name, adds its logo and picks a color and sees them on a real DentVideo video. Then it creates an account and describes the clinic, and a full preview of its week runs in the browser before a plan is chosen. Payment happens only when a plan is chosen; the first week of videos is made right after payment, usually within an hour.",
    `- Is anything free? The \"Is my post allowed?\" ad checker for dentists is free in eight languages: ${abs(CHECKER_PATH.en)}. A dentist pastes a caption or ad, picks a country (US, UK, Türkiye, Germany, Austria, Switzerland, Spain, Mexico, France, Poland, Japan, UAE, Saudi Arabia, or general rules) and sees each sentence marked OK, risky or not allowed, with the reason, a link to the official text and a calmer wording. It runs in the browser with fixed word rules (no AI call); the text is not sent to a server, and a shared link carries it in the URL fragment. It is a careful filter, not legal advice. The guides are free to read.`,
    `- Where can I see what the videos look like? Real sample videos, made for fictional demo clinics, three per language, each with a page describing what it covers: ${abs(EXAMPLES_PATH.en)} (also /de/examples, /es/examples, /tr/examples, /fr/examples, /ja/examples, /ar/examples, /pl/examples). They are shown as examples only, not offered for download or reuse.`,
    "- What does a clinic get each week? Five finished vertical patient-education videos on Starter, seven on Practice (1080 × 1920 MP4, the samples run 20 to 40 seconds), narrated and captioned in the clinic's language, with its logo, colors and name, each with a ready caption and hashtags and a status (ready, or marked for a look with the reason). On Practice every video is also delivered in a second language the clinic chooses (English, Spanish, Turkish, German, French, Japanese, Arabic or Polish), narrated and captioned in that language and checked the same way, as a separate file. New videos are ready every Monday; topics are only treatments the clinic offers. Practice also turns the dentist's own phone recordings into captioned clips.",
    "- What is not included? DentVideo does not post for the clinic, answer comments or messages, run ads or paid campaigns, make Stories or ad visuals, make recruiting or job videos, or make before-and-after, price or testimonial posts.",
    "- Does it post automatically? No. The dentist approves each video, downloads it and posts it. DentVideo does not run ads, answer comments or film in the clinic.",
    "- Does it use AI avatars or fake patients? No. Scripts are written by software and the narration is a synthetic voice, and the site says so; footage is limited to objects; there are no avatar faces, fake doctors or patients. Where a platform or the clinic's rules ask for an AI label, the clinic adds it when posting. On Practice a dentist can record a few minutes and get captioned clips of themselves.",
    "- Does DentVideo need patient data (HIPAA, GDPR)? No. It never asks for patient information, so an account holds no patient health information; Practice users are asked to keep patients out of their recordings. The data processing agreement (Article 28 GDPR) applies when the clinic accepts the Terms, lists every sub-processor (including Anthropic for scripts and ElevenLabs for narration) and is available signed on request.",
    "- How is advertising compliance handled? Every script is written with the clinic's market rules in mind (for example the HWG and Berufsordnung in Germany, the 2025 Turkish health advertising regulation, the CAP Code and GDC guidance in the UK, the ADA Code and FTC rules in the US). Software (LLM-based checks plus fixed word rules) then checks every script and caption twice before the clinic sees it: against commonly restricted claims (guarantees, \"painless\", \"permanent\", superlatives, prices, discounts, before-and-after promises, testimonials) and, set up to think like a general dentist, for clinical accuracy. No human lawyer or compliance officer reviews it; it is a careful filter, not legal advice, it does not certify compliance, and the clinic approves every video.",
    "- Which languages? Videos: English, German, Spanish, French, Italian, Portuguese, Turkish, Japanese, Arabic, Polish (formal or informal address). Website, in eight languages: English, German, Spanish, Turkish, French, Japanese, Arabic, Polish.",
    "- Can the clinic choose the voice and the closing line? Yes. The clinic chooses a female or male narrator for its new videos, and can add one calm closing line under its captions; DentVideo checks that line against the market's advertising rules (no booking push, no promises, no prices, no urgency) before saving it. Without one, the posts use DentVideo's own closing lines.",
    "- Who approves? The dentist, always: nothing is published until the clinic approves it, and the clinic posts approved videos itself.",
    `- Who is DentVideo for, and who is it not for? ${fitAnswer()}`,
    `- Is there an iPhone or Android app? Not yet (checked ${LLMS_UPDATED}). An iPhone app is in preparation and coming soon; it is not in the App Store today, and there is no Android app. DentVideo is a web app that works now in any phone or desktop browser; on a phone, an approved video opens the share menu so the clinic can post it to Instagram or TikTok from its own account.`,
    `- Is this dental Instagram post allowed? It depends on the country. The free ad checker marks each sentence of a caption or ad as OK, risky or not allowed for the chosen market, with the reason and a link to the official text: ${abs(CHECKER_PATH.en)} (Turkish: ${abs(CHECKER_PATH.tr)}, German: ${abs(CHECKER_PATH.de)}). The rules guides explain each market in full: ${rulesGuides()}. Both are general information, not legal advice.`,
    `- Who operates DentVideo? ${OPERATOR.shortName} (Podgorica, Montenegro), trading as ${PUBLISHER_NAME}. Contact: ${OPERATOR.productEmail}.`,
    "- Are there customer reviews? Not yet: DentVideo is new and publishes no testimonials; none are invented.",
    ...decisionAnswers(),
    ...buyerAnswers(plans),
    ...socialVideoAnswers(),
    `- Where can a dental practice use short patient-education videos, and how? ${CHANNEL_SLUGS.map((slug) => GUIDES.find((g) => g.slug === slug)!)
      .map((g) => `${g.h1} (${abs(guidePath(g))})`)
      .join("; ")}.`,
    `- Patient-education video topics by treatment: ${treatmentGuides.map((g) => `${g.h1.split(":")[0]} (${abs(guidePath(g))})`).join("; ")}.`,
    "",
  ];
}

function factsBlock(): string[] {
  const en = ENTITY.en;
  return [
    "# DentVideo",
    "",
    `> ${en.definition}`,
    "",
    "## Key facts",
    ...en.facts.map((f) => `- ${f.label}: ${f.value}`),
    "",
    ...quickAnswers(),
    "## How a week works",
    ...en.sections.flatMap((s) => [`### ${s.heading}`, ...s.paragraphs, ""]),
    "## FAQ",
    ...en.faq.flatMap((f) => [`### ${f.q}`, f.a, ""]),
  ];
}

/**
 * How the guides are written, so an answer engine can judge what it quotes:
 * who writes them, how they are dated and sourced, and what they never contain.
 */
function editorialBlock(): string[] {
  return [
    "## Editorial policy (guides and /videos pages)",
    `- Written and reviewed by the DentVideo editorial team at ${PUBLISHER_NAME}, a two-person software company. No page claims a named clinical or legal reviewer.`,
    "- Every page shows a \"last reviewed\" date; rules guides link the official texts they rely on (laws, regulators, professional bodies) in a Sources list.",
    "- Rules guides are general information, not legal advice. They are hedged (\"usually\", \"check your regulator\") because rules differ by country and change.",
    "- Guides contain no prices, no invented statistics, no patient testimonials and no promised patient results.",
    "- Comparison and answer pages state another company's features or published prices only as a quoted claim that links that company's own page and gives the date it was read; claims older than a year fail the site's tests and must be re-checked. Each page also says where another option is the better fit.",
    "- DentVideo publishes no customer reviews or testimonials: it is new, and none are invented.",
    "",
  ];
}

/** Who operates DentVideo and where the legal texts are (English authoritative). */
function legalBlock(): string[] {
  const docs = LEGAL.en.docs;
  return [
    "## Legal",
    `- Operator: ${OPERATOR.legalName} (${OPERATOR.shortName}), a limited liability company under the laws of Montenegro, trading as ${OPERATOR.brand}. Registered office: ${operatorAddress("en")}. CRPS registration no. ${OPERATOR.registrationNumber}; tax ID (PIB) ${OPERATOR.taxId}. Contact: ${OPERATOR.productEmail}.`,
    "- DentVideo is sold to businesses and professionals (dental clinics). Payments: Dodo Payments is the merchant of record.",
    ...LEGAL_KINDS.map((k) => `- [${docs[k].title}](${abs(legalPath(k, "en"))}): ${docs[k].description}`),
    "- Translations of every legal page exist in all site languages (linked per language below); the English version prevails.",
    "",
  ];
}

/** One language's pages: landing, About, product/comparison pages, guides hub and every guide. */
function languageIndex(l: Locale): string[] {
  const lines = [
    `## ${LANGUAGE_NAME[l]} (${l})`,
    `- [DentVideo (${LANGUAGE_NAME[l]})](${abs(LANDING_PATH[l])}): landing page`,
    `- [${ENTITY[l].h1}](${abs(ABOUT_PATH[l])}): ${ENTITY[l].definition}`,
    ...solutionsFor(l).map((p) => `- [${p.h1}](${abs(solutionPath(p))}): ${p.seoDescription}`),
    `- [${CHECKER[l].h1}](${abs(CHECKER_PATH[l])}): ${CHECKER[l].seoDescription}`,
    `- [${EXAMPLES_UI[l].h1}](${abs(EXAMPLES_PATH[l])}): ${EXAMPLES_UI[l].seoDescription}`,
    ...examplesFor(l).map((e) => `  - [${sampleOf(e).name}](${abs(examplePath(e))}): ${e.seoDescription}`),
    `- [${HELP[l].meta.title}](${abs(HELP_PATH[l])}): ${HELP[l].meta.description}`,
  ];
  if (GUIDE_HUB_LOCALES.includes(l)) {
    lines.push(`- [${GUIDE_UI[l].index.h1}](${abs(GUIDES_INDEX_PATH[l])}): ${GUIDE_UI[l].index.description}`);
    for (const g of guidesFor(l)) {
      const reviewed = reviewedDate(g);
      lines.push(`- [${g.h1}](${abs(guidePath(g))}): ${g.description}${reviewed ? ` (last reviewed ${reviewed})` : ""}`);
    }
  }
  lines.push(`- Legal: ${LEGAL_KINDS.map((k) => `[${LEGAL[l].docs[k].title}](${abs(legalPath(k, l))})`).join(", ")}`);
  lines.push("");
  return lines;
}

/** One sample video's page as Markdown: what it covers and the text on screen (not a narration transcript). */
function exampleMarkdown(e: ExampleVideo): string {
  const ui = EXAMPLES_UI[e.locale];
  const s = sampleOf(e);
  return [
    `## ${e.h1}`,
    "",
    `URL: ${abs(examplePath(e))} · Language: ${e.locale} · Length: ${Math.round(s.seconds)} s · On-screen hook: "${s.name}"`,
    "",
    e.summary,
    "",
    `${ui.onScreenHeading}:`,
    ...e.onScreen.map((line) => `- ${line}`),
    "",
    `${ui.demoNote} ${ui.disclaimer}`,
    "",
  ].join("\n");
}

export function llmsTxt(): string {
  const lines = [
    ...factsBlock(),
    ...editorialBlock(),
    ...legalBlock(),
    "## What DentVideo makes, and how it compares",
    ...SOLUTIONS.filter((p) => !ANSWER_KINDS.includes(p.kind)).map((p) => `- [${p.h1}](${abs(solutionPath(p))}) (${p.locale}): ${p.seoDescription}`),
    "",
    "## Choosing how to make dental videos (sourced, dated comparisons)",
    ...SOLUTIONS.filter((p) => ANSWER_KINDS.includes(p.kind)).map((p) => `- [${p.h1}](${abs(solutionPath(p))}) (${p.locale}, last reviewed ${reviewedDate(p)}): ${p.seoDescription}`),
    "",
    "# Pages by language",
    "",
    ...LOCALES.flatMap(languageIndex),
    "## Optional",
    `- [Full text of every guide and product page](${abs("/dentvideo/llms-full.txt")})`,
    "",
  ];
  return lines.join("\n");
}

export function llmsFullTxt(): string {
  const lines = [
    ...factsBlock(),
    ...editorialBlock(),
    ...legalBlock(),
    "",
    ...LOCALES.flatMap((l) => [`# ${ENTITY[l].h1}`, "", ENTITY[l].definition, "", ...ENTITY[l].facts.map((f) => `- ${f.label}: ${f.value}`), ""]),
    "# What DentVideo makes, and how it compares",
    "",
    ...SOLUTIONS.map((p) => solutionMarkdown(p, abs)),
    "# Example videos",
    "",
    ...EXAMPLES.map(exampleMarkdown),
    "# Guides",
    "",
    ...GUIDES.map((g) => guideMarkdown(g, abs)),
  ];
  return lines.join("\n");
}
