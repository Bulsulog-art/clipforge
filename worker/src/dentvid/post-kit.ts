import { scanHardRules, scanMarketRules } from "../dental/compliance.js";
import { captionNotice, withoutNotice } from "../dental/mandatory-notice.js";
import { ctaProblems, BLOCKING_CTA } from "../dental/style.js";
import { closingLineFindings } from "../dental/closing-line.js";
import type { ClinicProfile } from "../dental/profile.js";
import type { ItemRow } from "./rows.js";
import { INSTAGRAM_MAX_HASHTAGS } from "../lib/hashtags.js";

/**
 * The "post kit": the text a clinic pastes under a video, ready to post with
 * no editing. Built from the copywriter's caption (already through the
 * compliance and accuracy reviews in dental/week.ts) and deterministic
 * additions only — so it costs no model call, needs no cache, sits outside
 * the spend guard by construction, and adds nothing a reviewer has not seen
 * except the fixed lines below, which are themselves checked here against
 * the same hard rules and CTA rules (tested in every language).
 *
 *   instagram  the caption + the market's required warning, if any
 *              (Türkiye: RG 33075 md. 7/1-k, mandatory-notice.ts) + a soft,
 *              non-promotional invitation to ask + "📍 Clinic · City" +
 *              at most 5 hashtags (Instagram's cap since December 2025,
 *              lib/hashtags.ts), the clinic's own first, then local ones
 *   short      one line for TikTok / YouTube Shorts: the caption's first
 *              sentence, the same invitation, the required warning, 3 hashtags
 *   title      a YouTube Shorts title of at most 100 characters (the video's
 *              title, or the caption's first sentence), cut at a word
 *
 * Stored inside dentvid_items.copy as `post` (jsonb, no migration); the web
 * app shows it and falls back to caption + hashtags for older videos.
 */

export type PostKit = {
  v: 1;
  instagram: string;
  short: string;
  /**
   * A YouTube Shorts title: at most 100 characters (YouTube's limit), cut at a
   * word, no hashtags (KM-118: the "TikTok · Shorts" text is 146-206 characters,
   * so pasted as a title it broke mid-word, "…not that something is w").
   */
  title?: string;
  /** Without "#", at most INSTAGRAM_MAX_HASHTAGS (5), the clinic's own tag first. */
  hashtags: string[];
  /** The closing invitation used in both texts. */
  cta: string;
};

type Lang = "en" | "de" | "es" | "fr" | "tr" | "ja" | "ar" | "pl";
const LANGS: Lang[] = ["en", "de", "es", "fr", "tr", "ja", "ar", "pl"];
const langOf = (l: string | undefined): Lang => (LANGS.includes(l as Lang) ? (l as Lang) : "en");

/**
 * A soft invitation to ask — never "book now", never urgency, never a
 * generic "contact us for more information" (style.ts ctaProblems). In
 * Türkiye a clinic's post may only inform (RG 33075, style.ts TR_STEERING
 * rejects "kliniğimiz", "bize yazın"…), so there it sends the viewer to their
 * own dentist's next check-up, as the videos themselves do.
 */
const CTA: Record<Lang, { formal: string; informal: string }> = {
  en: { formal: "Questions about this? You're welcome to send us a message.", informal: "Questions about this? Feel free to send us a message." },
  de: { formal: "Fragen dazu? Schreiben Sie uns gern eine Nachricht.", informal: "Fragen dazu? Schreib uns gern eine Nachricht." },
  es: { formal: "¿Tiene dudas sobre esto? Puede escribirnos cuando quiera.", informal: "¿Tienes dudas sobre esto? Puedes escribirnos cuando quieras." },
  fr: { formal: "Une question à ce sujet ? Vous pouvez nous écrire.", informal: "Une question à ce sujet ? Tu peux nous écrire." },
  tr: { formal: "Sorularınız için kliniğimize yazabilirsiniz.", informal: "Soruların için kliniğimize yazabilirsin." },
  ja: { formal: "気になることがあれば、メッセージでお気軽にご相談ください。", informal: "気になることがあれば、メッセージで気軽に相談してね。" },
  ar: { formal: "لأي سؤال عن هذا الموضوع، يسعدنا أن تراسلونا.", informal: "لأي سؤال عن هذا الموضوع، يسعدنا أن تراسلنا." },
  pl: { formal: "Mają Państwo pytania? Chętnie odpowiemy w wiadomości.", informal: "Masz pytania? Chętnie odpowiemy w wiadomości." },
};
const CTA_TR_MARKET = {
  formal: "Merak ettiğiniz bir şey varsa bir sonraki kontrolünüzde hekiminize sorabilirsiniz.",
  informal: "Merak ettiğin bir şey varsa bir sonraki kontrolünde hekimine sorabilirsin.",
};

/**
 * More ways to say the same soft invitation. A dentist reviewing a sample
 * week noticed that every post ended on the identical line; the kit now
 * rotates by video (the first variant is the one above, so a kit built
 * without a seed reads as before). Each variant is held to the same rules in
 * the tests: hard rules, CTA rules, no steering in Türkiye.
 */
const CTA_MORE: Partial<Record<Lang, { formal: string; informal: string }[]>> = {
  en: [
    { formal: "If this raised a question for you, send us a message and we'll answer it.", informal: "If this raised a question for you, send us a message and we'll answer it." },
    { formal: "Wondering how this applies to you? Ask us at your next visit.", informal: "Wondering how this applies to you? Ask us at your next visit." },
  ],
  de: [
    { formal: "Wenn Sie dazu eine Frage haben, schreiben Sie uns gern.", informal: "Wenn du dazu eine Frage hast, schreib uns gern." },
    { formal: "Wie das bei Ihnen aussieht, besprechen wir gern beim nächsten Termin.", informal: "Wie das bei dir aussieht, besprechen wir gern beim nächsten Termin." },
  ],
  es: [
    { formal: "Si le ha surgido alguna duda, puede preguntarnos en su próxima visita.", informal: "Si te ha surgido alguna duda, puedes preguntarnos en tu próxima visita." },
    { formal: "¿Quiere saber cómo aplica a su caso? Escríbanos y se lo explicamos.", informal: "¿Quieres saber cómo aplica a tu caso? Escríbenos y te lo explicamos." },
  ],
  fr: [{ formal: "Si cela vous pose une question, parlons-en lors de votre prochain rendez-vous.", informal: "Si ça te pose une question, parlons-en lors de ton prochain rendez-vous." }],
  pl: [{ formal: "Jeśli to rodzi pytania, porozmawiajmy o tym przy następnej wizycie.", informal: "Jeśli to rodzi pytania, porozmawiajmy o tym przy następnej wizycie." }],
};
const CTA_TR_MORE = [
  // "Hekiminiz", never "kendi hekiminiz" (owner decision 2026-12-07, KM-191). Not "en iyi diş hekiminiz" either: without "kendi" that reads "your best dentist", a superlative the hard rules reject.
  { formal: "Sizin için ne geçerli olduğunu hekiminiz söyleyebilir.", informal: "Senin için ne geçerli olduğunu hekimin söyleyebilir." },
  { formal: "Bu konuda aklınıza takılanı bir sonraki muayenenizde hekiminize danışabilirsiniz.", informal: "Bu konuda aklına takılanı bir sonraki muayenende hekimine danışabilirsin." },
];

/** A stable index for a text: the same video always gets the same variant. */
function pick(seed: string, n: number): number {
  if (!seed || n <= 1) return 0;
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return (h >>> 0) % n;
}

export function ctaVariants(profile: Pick<ClinicProfile, "language" | "country" | "address">): string[] {
  const form = profile.address === "informal" ? "informal" : "formal";
  if ((profile.country ?? "").toUpperCase() === "TR") return [CTA_TR_MARKET, ...CTA_TR_MORE].map((c) => c[form]);
  const l = langOf(profile.language);
  return [CTA[l], ...(CTA_MORE[l] ?? [])].map((c) => c[form]);
}

/**
 * The kit's closing invitation. A clinic's own closing line
 * (profile.closingLine) is used when it passes the same rules as ours (hard
 * rules, market rules, the CTA rules; in Türkiye nothing that steers to the
 * clinic); otherwise one of ours, chosen by `seed` (the video's caption).
 */
export function softCta(
  profile: Pick<ClinicProfile, "language" | "country" | "address"> & { closingLine?: string },
  seed = "",
  /**
   * The video's place in its week and the week (KM-112). A hash of each
   * caption is not a rotation: with three lines and five posts, the same line
   * closed v1, v2 and v4 of the paid quality week (2026-12-03). By position,
   * neighbours always differ and no line is used more than twice in five.
   */
  slot?: { index: number; week?: string },
): string {
  const own = profile.closingLine?.trim();
  if (own && closingLineProblems(own, profile.country).length === 0) return own;
  const all = ctaVariants(profile);
  if (slot && Number.isInteger(slot.index) && slot.index >= 0) return all[(pick(slot.week ?? "", all.length) + slot.index) % all.length];
  return all[pick(seed, all.length)];
}

/** Why a clinic's own closing line cannot go out as written (empty: it can). */
export function closingLineProblems(line: string, country: string | undefined): string[] {
  return closingLineFindings(line, country).map((f) => f.detail);
}

/** Topic tags that fit any dental education video, used to top a short list up to five. */
const GENERIC_TAGS: Record<Lang, string[]> = {
  en: ["dentist", "oralhealth", "dentaltips", "healthyteeth"],
  de: ["zahnarzt", "zahngesundheit", "zahnpflege", "mundgesundheit"],
  es: ["dentista", "saludbucal", "saluddental", "higienedental"],
  fr: ["dentiste", "santebuccodentaire", "hygienedentaire", "soinsdentaires"],
  tr: ["dishekimi", "agizvedissagligi", "disbakimi", "agizsagligi"],
  ja: ["歯医者", "歯科", "歯の健康", "オーラルケア"],
  ar: ["طبيب_أسنان", "صحة_الفم", "العناية_بالأسنان", "صحة_الأسنان"],
  pl: ["dentysta", "stomatologia", "zdrowiezebow", "higienajamyustnej"],
};

/** "İzmir" → "izmir", "Kraków" → "krakow" (Turkish and Polish tags are usually written without diacritics). */
export function tagWord(s: string, language?: string): string {
  let t = s.trim();
  const l = langOf(language);
  if (l === "tr") t = t.replace(/İ/g, "i").replace(/I/g, "ı").replace(/ı/g, "i");
  t = t.toLocaleLowerCase(l === "tr" ? "tr" : l);
  if (l === "tr" || l === "pl") t = t.replace(/ł/g, "l").normalize("NFD").replace(/\p{M}/gu, "");
  // Arabic tags join words with "_"; elsewhere words run together.
  return l === "ar" ? t.replace(/[\s-]+/g, "_").replace(/[^\p{L}\p{N}_]/gu, "") : t.replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * The city as a tag, and "dentist in <city>" the way people search it in that
 * language. English puts the city first ("#columbusdentist", as US and UK
 * accounts tag it; "#dentistcolumbus" read non-native, KM-114).
 */
export function localTags(profile: Pick<ClinicProfile, "city" | "language">): string[] {
  const l = langOf(profile.language);
  const city = profile.city ? tagWord(profile.city, l) : "";
  if (city.length < 2) return [];
  const combo: Record<Lang, string> = {
    en: `${city}dentist`,
    de: `zahnarzt${city}`,
    es: `dentista${city}`,
    fr: `dentiste${city}`,
    tr: `${city}dishekimi`,
    ja: `${city}歯医者`,
    ar: `طبيب_أسنان_${city}`,
    pl: `stomatolog${city}`,
  };
  return [city, combo[l]];
}

const TAG_OK = /^[\p{L}\p{N}_]{2,40}$/u;
const cleanTag = (h: string) => h.replace(/^#/, "").trim().toLowerCase();
/** A tag the hard rules would reject ("#painless", "#garanti") never goes out, whatever produced it. */
const tagCompliant = (h: string) => scanHardRules(h.replace(/_/g, " ")).length === 0;

/**
 * At most five tags (Instagram's cap, INSTAGRAM_MAX_HASHTAGS), most relevant
 * first: the clinic's own (first, as finalHashtags put it), the local ones,
 * the copywriter's topic tags, then generic dental tags if still short.
 * Duplicates are dropped and the order is kept.
 */
export function postHashtags(raw: string[], profile: Pick<ClinicProfile, "city" | "language">): string[] {
  // Turkish and Polish tags are written without diacritics, like the local
  // and generic ones ("#izmirdishekimi"): one spelling per post, not
  // "#sütdişi" next to "#dishekimi".
  const l = langOf(profile.language);
  const spell = (h: string) => (l === "tr" || l === "pl" ? tagWord(cleanTag(h), l) : cleanTag(h));
  const own = raw.slice(0, 1).map(cleanTag);
  const rest = raw.slice(1).map(spell);
  const local = localTags(profile);
  // KM-114 (paid quality week 2026-12-03): every post led with "#columbus
  // #dentistcolumbus", and the copywriter's "#columbusohio" was cut by the cap
  // on all five. A bare city is ambiguous (Columbus GA, IN, the explorer); the
  // copywriter's city-qualified tag ("columbusohio") replaces it when given.
  const city = local[0];
  const qualified = city ? rest.find((h) => h.startsWith(city) && h.length - city.length >= 3 && !/dent|zahn|dish|stomat/.test(h.slice(city.length))) : undefined;
  const places = qualified ? [local[1], qualified] : local;
  // The same place tag in the other word order ("dentistcolumbus" next to
  // "columbusdentist") is one tag said twice.
  const sameAs = (a: string, b: string) => a === b || (!!city && a.length === b.length && a.includes(city) && b.includes(city) && a.replace(city, "") === b.replace(city, ""));
  const all = [...own, ...places, ...rest, ...GENERIC_TAGS[langOf(profile.language)]];
  const out: string[] = [];
  for (const h of all) {
    if (!h || !TAG_OK.test(h) || !tagCompliant(h) || out.some((o) => sameAs(o, h))) continue;
    out.push(h);
    if (out.length >= INSTAGRAM_MAX_HASHTAGS) break;
  }
  return out;
}

/** Everything up to the end of the first sentence, at most `max` characters (cut at a word). */
export function firstSentence(text: string, max = 120): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const m = flat.match(/^.+?(?:[.!?](?=\s|$)|[。！？])/u);
  const s = (m ? m[0] : flat).trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > max / 2 ? cut.slice(0, at) : cut).replace(/[\s,;:–—-]+$/u, "")}…`;
}

/**
 * The copywriter is asked to end on "a soft call to book a check-up". The
 * kit has its own closing line, so a last paragraph that only does that is
 * dropped rather than doubled — unless it carries a link (the clinic's
 * booking URL), or the caption is Japanese (where the last paragraph is the
 * 自由診療 note the rules require).
 *
 * KM-76 (US week review 2026-12-01): every one of five US captions still
 * ended with two or three invitations, because the copywriter put the booking
 * link in its closing ("…or book a visit using the link in our bio:
 * https://…/book") and the kit added its own line under it ("If this raised a
 * question for you, send us a message…"); one caption had its invitation
 * second to last, above the warning-sign line, where the old trim never
 * looked. So, outside Türkiye and Japan, when the kit knows the clinic's
 * booking link (it adds that link itself), every sentence after the first
 * paragraph that invites the viewer (book, ask us, message us, the link, "at
 * your next check-up") is dropped, with a question that only leads into it
 * ("Curious which kind would suit you?"). A warning-sign sentence ("have it
 * looked at soon, without waiting…") always stays. A paragraph left empty
 * goes; the first paragraph is never touched.
 */
const BOOKING = /\b(book|appointment|check-?up|randevu|kontrol|termin|cita|revisión|rendez-vous|rdv|wizyt|umów)|موعد|زيارت|زيارة/iu;
/** An invitation to the practice (KM-76), on top of BOOKING. */
const INVITE =
  /\b(link in (our|the) bio|ask us|message us|send us|dm us|call us|contact us|reach out|get in touch|feel free|happy to (talk|help|answer)|next (visit|cleaning|appointment)|schedule)\b|kontaktieren sie|schreiben sie uns|escríbenos|contáctanos|contactez|écrivez-nous|napisz|zadzwoń|اتصل|راسلونا/iu;
/**
 * A warning-sign sentence: safety advice, never dropped (copywriter.ts, KM-61).
 * Turkish and Arabic too (KM-110, review round 1): "rutin kontrolü beklemeden
 * hekiminize gösterin" names the check-up, so BOOKING matched it and the
 * sentence the Turkish copywriter brief asks for was cut.
 */
const KEEP_SOON =
  /\b(soon|promptly|without waiting|rather than waiting|instead of waiting|don'?t wait|right away)\b|\b(bald|zeitnah|ohne zu warten|pronto|sin esperar|rapidement|sans attendre|wkrótce|bez czekania)\b|\b(nie czekając|beklemeden|gecikmeden|ertelemeden|vakit kaybetmeden|senza aspettare|al più presto|sem esperar|o quanto antes|em breve|beklemeyin|beklemeyiniz|en kısa (?:sürede|zamanda)|vakit geçirmeden)(?![\p{L}])|(?:دون|بدون) انتظار|لا تنتظر|في أقرب وقت|قريب(?:ا|ًا|اً)/iu;
/** Sentences end at . ! ? before a space (a URL's dots do not end one). */
const sentencesIn = (para: string) => para.trim().split(/(?<=[.!?。！？])\s+/u).filter(Boolean);

export function trimClosing(caption: string, language?: string, bookingUrl?: string): string {
  const paras = caption.trim().split(/\n\s*\n/);
  if (langOf(language) === "ja" || paras.length < 2) return caption.trim();
  if (bookingUrl && langOf(language) !== "tr") {
    const invites = (x: string) => !KEEP_SOON.test(x) && (x.includes(bookingUrl) || BOOKING.test(x) || INVITE.test(x));
    const kept = [paras[0]];
    for (const para of paras.slice(1)) {
      const ss = sentencesIn(para);
      const drop = ss.map(invites);
      // A question that only leads into a dropped invitation goes with it.
      for (let i = ss.length - 2; i >= 0; i--) if (drop[i + 1] && /[?？]\s*$/.test(ss[i]) && !KEEP_SOON.test(ss[i])) drop[i] = true;
      // An emoji left on its own belongs to the sentence before it.
      for (let i = 1; i < ss.length; i++) if (!/[\p{L}\p{N}]/u.test(ss[i])) drop[i] = drop[i - 1];
      const left = ss.filter((_, i) => !drop[i]);
      // Nothing but an emoji or punctuation left over is no paragraph.
      if (left.length && /[\p{L}\p{N}]/u.test(left.join(" "))) kept.push(left.join(" "));
    }
    return kept.join("\n\n").trim();
  }
  const last = paras[paras.length - 1];
  // A warning-sign sentence always stays (KM-61), with or without a booking
  // link (KM-110): "If pain or swelling keeps getting worse, have it checked
  // soon, without waiting for your routine checkup." names a check-up, and the
  // kit cut it from the posts of both warning-sign videos of the paid quality
  // week (2026-12-03), whose clinic had no booking link.
  if (/https?:\/\//i.test(last) || !BOOKING.test(last) || KEEP_SOON.test(last) || last.length > 220) return caption.trim();
  return paras.slice(0, -1).join("\n\n").trim();
}

/**
 * The caption already ends by sending the viewer to ask (KM-111): "…so it's a
 * good question for your dentist." with the kit's "Wondering how this applies to
 * you? Ask us at your next visit." under it (US root-canal post, paid quality week
 * 2026-12-03) is two invitations in a row, by two different parties. The kit's
 * own line is then left out of the Instagram text.
 */
const ENDS_ASKING =
  /\b(question for (your|the) dentist|ask (us|your dentist|the dentist)|talk to (us|your dentist)|check with (us|your dentist)|send us|message us|dm us|let us know|your dentist can tell you)\b[^.!?]*[.!?]?\s*\p{Extended_Pictographic}*\s*$/iu;
export function endsAsking(body: string, language?: string): boolean {
  if (langOf(language) !== "en") return false;
  const last = sentencesIn(body.trim().split(/\n\s*\n/).pop() ?? "").pop() ?? "";
  return ENDS_ASKING.test(last);
}

/** A YouTube Shorts title: at most 100 characters, cut at a word, no hashtags (KM-118). */
export const SHORTS_TITLE_MAX = 100;
export function shortsTitle(text: string): string {
  const clean = text.replace(/#[\p{L}\p{N}_]+/gu, "").replace(/\s+/g, " ").trim();
  return firstSentence(clean, SHORTS_TITLE_MAX);
}

export type KitOptions = {
  /** The video's title (the topic), used as the YouTube title when it fits. */
  title?: string;
  /** The video's place in its week, for the closing rotation (KM-112). */
  slot?: { index: number; week?: string };
};

export function buildPostKit(
  copy: { caption: string; hashtags: string[] },
  profile: Pick<ClinicProfile, "name" | "city" | "language" | "country" | "address"> & { closingLine?: string; bookingUrl?: string },
  opts: KitOptions = {},
): PostKit {
  const cta = softCta(profile, copy.caption, opts.slot);
  const hashtags = postHashtags(copy.hashtags, profile);
  // A required warning is a fixed line of the kit, never cut with the body.
  const notice = captionNotice(profile.country);
  const body = trimClosing(notice ? withoutNotice(copy.caption, notice) : copy.caption, profile.language, profile.bookingUrl);
  const place = [profile.name, profile.city].map((s) => s?.replace(/\s+/g, " ").trim()).filter(Boolean).join(" · ");
  const tags = (list: string[]) => list.map((h) => `#${h}`).join(" ");
  // Instagram allows 2,200 characters; the body gives way, never the closing lines.
  // Where a viewer books, outside Türkiye (RG 33075: information only), when
  // the clinic gave a link and the caption does not already carry it.
  const booking =
    profile.bookingUrl && (profile.country ?? "").toUpperCase() !== "TR" && !body.includes(profile.bookingUrl) ? `🔗 ${profile.bookingUrl}` : "";
  const asked = endsAsking(body, profile.language);
  const tail = [notice ?? "", asked ? "" : cta, booking, place ? `📍 ${place}` : "", tags(hashtags)].filter(Boolean).join("\n\n");
  const room = 2200 - tail.length - 2;
  const instagram = `${body.length > room ? `${body.slice(0, room - 1).trimEnd()}…` : body}\n\n${tail}`;
  // Short: the opening sentence, the invitation and three tags: the practice's
  // own, the local "dentist" one, then the topic (KM-114: the practice's tag was left out).
  const dentistTag = localTags(profile)[1];
  const shortTags = [...hashtags.slice(0, 1), ...hashtags.filter((h) => h === dentistTag), ...hashtags.slice(1)].filter((h, i, a) => a.indexOf(h) === i).slice(0, 3);
  const short = `${firstSentence(body)} ${cta}${notice ? `\n${notice}` : ""}\n${tags(shortTags)}`.trim();
  const wanted = opts.title?.trim();
  const title = shortsTitle(wanted && wanted.length <= SHORTS_TITLE_MAX ? wanted : body);
  return { v: 1, instagram, short, title, hashtags, cta };
}

/** What the fixed parts of a kit would get wrong: hard-rule hits and blocking CTA findings (tests run this for every market). */
export function postKitProblems(
  kit: PostKit,
  country: string | undefined,
  /** The reviewed caption: every warning-sign sentence in it must reach the Instagram text (KM-110). */
  caption?: string,
): string[] {
  const fixed = `${kit.cta}\n${kit.hashtags.join(" ")}`;
  const out = [...scanHardRules(fixed), ...scanMarketRules(fixed, country)].map((h) => `${h.rule}: "${h.match}"`);
  // The market's required warning must be in both texts, word for word.
  const notice = captionNotice(country);
  if (notice && !(kit.instagram.includes(notice) && kit.short.includes(notice))) out.push(`notice missing: "${notice}"`);
  for (const p of ctaProblems(kit.cta, country)) if (BLOCKING_CTA.has(p.code) || p.code === "generic" || p.code === "exclamation") out.push(`cta ${p.code}: ${p.detail}`);
  if (caption)
    for (const para of caption.split(/\n\s*\n/).slice(1))
      for (const sentence of sentencesIn(para)) if (KEEP_SOON.test(sentence) && !kit.instagram.includes(sentence)) out.push(`warning-sign sentence dropped: "${sentence}"`);
  if (kit.title !== undefined && (kit.title.length > SHORTS_TITLE_MAX || kit.title.includes("#"))) out.push(`title over ${SHORTS_TITLE_MAX} characters or with a hashtag: "${kit.title}"`);
  return out;
}

/**
 * A stored row with its post kit added under copy.post. Rows without a
 * caption (rejected topics) are returned as they are; a kit that cannot be
 * built never costs the clinic the video.
 */
export function withPostKit(
  row: ItemRow,
  profile: Pick<ClinicProfile, "name" | "city" | "language" | "country" | "address"> & { closingLine?: string; bookingUrl?: string },
  /** The video's place in its week (the week job), for the closing rotation (KM-112). */
  slot?: { index: number; week?: string },
): ItemRow {
  const copy = row.copy as { caption?: unknown; hashtags?: unknown } | undefined;
  if (!copy || typeof copy.caption !== "string" || !copy.caption.trim()) return row;
  try {
    const hashtags = Array.isArray(copy.hashtags) ? copy.hashtags.filter((h): h is string => typeof h === "string") : [];
    return { ...row, copy: { ...copy, post: buildPostKit({ caption: copy.caption, hashtags }, profile, { title: row.title, slot }) } };
  } catch {
    return row;
  }
}
