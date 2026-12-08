import type OpenAI from "openai";
import { z } from "zod";
import { agentJson } from "./llm.js";
import { addressRule, type ClinicProfile } from "./profile.js";
import { captionRules, hedgingRule, marketRules, variantRule } from "./locale.js";
import type { Topic } from "./strategist.js";
import { brandsNotOffered } from "./known-mistakes-worker.js";
import { capHashtags, INSTAGRAM_MAX_HASHTAGS } from "../lib/hashtags.js";

/** The copywriter agent: the post text that goes under the video. */

export const postCopySchema = z.object({
  caption: z.string().min(10).max(1500),
  // The prompt asks for at most INSTAGRAM_MAX_HASHTAGS; a model that sends a
  // few more is trimmed by finalHashtags rather than paying for a repair round.
  hashtags: z.array(z.string().min(2).max(40)).min(3).max(12),
});
export type PostCopy = z.infer<typeof postCopySchema>;

const isTurkish = (language: string | undefined) => (language ?? "").toLowerCase().startsWith("tr");

/**
 * The caption's register, a line a language (KM-184, KM-185, KM-189). The
 * Turkish captions of the sample run on main (2026-12-07) sat a register
 * below their scripts: "-dır" definitions ("…normal bir sürecin parçasıdır"),
 * "-mak gerekir", orders softened to "kullanabilirsiniz" and "göstermeniz iyi
 * olur", semicolons, and tags without Turkish letters (#dissagligi).
 */
export function captionRegister(language: string | undefined): string {
  if (!isTurkish(language)) return "";
  return `- Turkish: tips and warning signs keep the script's imperative ("fırçalayın", "hekiminize gösterin"; never "kullanabilirsiniz", "göstermeniz iyi olur", "-mak gerekir", "kendi hekiminize"). No "-dır" definitions ("… sürecin parçasıdır"), no semicolons. Hashtags keep Turkish letters ("dişsağlığı", not "dissagligi").\n`;
}

/** Hedging, per language: the Turkish rule the script has (locale.ts hedgingRule), the general one elsewhere. */
export function captionHedging(language: string | undefined): string {
  return hedgingRule(language) || `Hedge medical statements ("can", "usually", "ask your dentist") — once per claim, not in every sentence.`;
}

export async function writePostCopy(
  client: OpenAI,
  profile: ClinicProfile,
  topic: Topic,
  fixes: string[] = [],
  /** The approved video script. The caption may only state facts it contains. */
  facts?: string,
): Promise<PostCopy> {
  const copy = await agentJson(client, {
    system: `You write the Instagram/TikTok caption under an educational dental video.
- Clinic's language, clinic's tone. 2-4 short paragraphs, plain words, at most 2 emoji.
- Open with the one thing to remember, then at most one line of context or the "why". The viewer just heard the narration: do not paste its sentences again.
- ${
      profile.country.toUpperCase() === "TR"
        ? `End by pointing the viewer to their dentist ("hekiminiz", never "kendi hekiminiz") for what applies to them. Türkiye's rules (RG 33075) allow information only: never invite them to book, plan an appointment or examination, or contact this clinic ("randevu alın/planlayın", "muayene planlayın", "bize yazın/ulaşın").`
        : `Do not end with an invitation to book, ask or message the practice, and do not write a link or "link in bio": the post adds the clinic's own closing line and booking link under your caption, so yours would be the second or third (KM-76). End on the takeaway or one practical point.`
    }
- When the video names a warning sign (pain or swelling that gets worse, bleeding that keeps coming back, a cracked or loose tooth), the caption ends the way the video does: ${
      profile.country.toUpperCase() === "TR"
        ? "have it looked at by their dentist soon, without waiting for the routine check-up"
        : "have it checked soon, without waiting for the routine check-up (not \"your own dentist\": the practice is the one posting)"
    }, in a calm tone (never write the words "calm" or "calmly", in Turkish "sakin bir şekilde" or "sakince" (KM-151), and no closing platitude such as "staying calm is the best approach") — never "at your next check-up" for that sign, never "book as soon as possible", never this clinic's name.${variantRule(profile) ? `\n- ${variantRule(profile)}` : ""}
- Never reassure that a symptom means nothing is wrong ("not that something is wrong with you"): bleeding or puffy gums are common AND a sign to act on (KM-103).
- No prices, discounts, guarantees, superlatives, before/after promises, testimonials or cure claims. ${captionHedging(profile.language)}
- Every sentence in ${profile.language}, including the first: never open in another language or mix in English words the clinic's patients would not use.
- About the practice you know ONLY its name, city and services. Never claim it has anything else (an after-hours or emergency line, opening hours, equipment, a child-friendly room, games, rewards, languages, parking, payment plans).
- Plain, warm wording a dentist would sign: no slang ("folks", "funky", "dodge"), no stock openers ("Did you know", "Wissen Sie was").
${captionRegister(profile.language)}${marketRules(profile.country) ? `- ${marketRules(profile.country)}\n` : ""}${captionRules(profile.country) ? `- ${captionRules(profile.country)}\n` : ""}- hashtags: at most ${INSTAGRAM_MAX_HASHTAGS} (Instagram's limit), the most relevant first, lowercase, no '#', topic and local (city) tags, in the clinic's language and script (Japanese and Arabic tags stay in their own script). Do NOT make a hashtag of the clinic's name or translate it; the clinic's own tag is added automatically.
Return JSON: { "caption", "hashtags": [] }`,
    user:
      `Clinic: ${profile.name}${profile.city ? `, ${profile.city}` : ""}. Language: ${profile.language}. Tone: ${profile.tone}. ${addressRule(profile)}\n` +
      `Video: "${topic.title}" — answers: ${topic.question}\n` +
      (facts ? `The video says exactly this — state only facts that appear here, add no new numbers, ages, timings or medical claims:\n${facts}\n` : "") +
      (fixes.length ? `A reviewer required these changes: ${fixes.join(" | ")}\n` : ""),
    schema: postCopySchema,
    temperature: 0.7,
  });
  return { caption: copy.caption.trim(), hashtags: finalHashtags(copy.hashtags, profile) };
}

/**
 * Clean the model's tags and put the clinic's real tag first. The model was
 * seen inventing a half-translated brand tag (the clinic's name partly in Turkish);
 * a clinic that spots a made-up tag for itself stops trusting the tool.
 * At most INSTAGRAM_MAX_HASHTAGS (Instagram's cap), in the model's order.
 */
/**
 * KM-189: "#dissagligi", "#implantsonrasi" under a Turkish video. A tag
 * typed without Turkish letters gets them back, for the whole tags dental posts
 * are made of. "dis" only where the tag is about a tooth ("dishekimi",
 * "agizvedis"): "disiplin" and "disk" are other words.
 */
const TR_TAGS: Readonly<Record<string, string>> = {
  dissagligi: "dişsağlığı",
  agizsagligi: "ağızsağlığı",
  agizvedissagligi: "ağızvedişsağlığı",
  agizdissagligi: "ağızdişsağlığı",
  cocukdissagligi: "çocukdişsağlığı",
  agizbakimi: "ağızbakımı",
  agizhijyeni: "ağızhijyeni",
  dishekimi: "dişhekimi",
  dishekimligi: "dişhekimliği",
  cocukdishekimi: "çocukdişhekimi",
  cocukdishekimligi: "çocukdişhekimliği",
  disfircasi: "dişfırçası",
  disfircalama: "dişfırçalama",
  dismacunu: "dişmacunu",
  disipi: "dişipi",
  diseti: "dişeti",
  disetikanamasi: "dişetikanaması",
  disetihastaligi: "dişetihastalığı",
  disetisagligi: "dişetisağlığı",
  distasi: "diştaşı",
  distasitemizligi: "diştaşıtemizliği",
  disbeyazlatma: "dişbeyazlatma",
  disbakimi: "dişbakımı",
  discurugu: "dişçürüğü",
  disagrisi: "dişağrısı",
  discekimi: "dişçekimi",
  dishassasiyeti: "dişhassasiyeti",
  disteli: "dişteli",
  disklinigi: "dişkliniği",
  disler: "dişler",
  sagliklidisler: "sağlıklıdişler",
  cocukdisleri: "çocukdişleri",
  sutdisleri: "sütdişleri",
  implantsonrasi: "implantsonrası",
  implantsonrasibakim: "implantsonrasıbakım",
  gulumseme: "gülümseme",
  saglikligulusler: "sağlıklıgülüşler",
  gulustasarimi: "gülüştasarımı",
};
/** A whole tag or nothing: a tag that is not in the list stays exactly as written (a half-converted tag is worse than an ASCII one). */
export function trHashtagLetters(tag: string): string {
  return Object.hasOwn(TR_TAGS, tag) ? TR_TAGS[tag] : tag;
}

export function finalHashtags(raw: string[], profile: Pick<ClinicProfile, "name" | "handle"> & { services?: string[]; language?: string }): string[] {
  const norm = (h: string) => h.replace(/^#/, "").toLowerCase().replace(/[\s.]+/g, "");
  // Accents folded for the comparison only: "#korfezdispoliklinigi" is the
  // clinic's name ("Körfez Diş Polikliniği") whatever the model did with ö/ş.
  const fold = (h: string) => h.replace(/İ/g, "i").toLowerCase().replace(/ı/g, "i").replace(/ß/g, "ss").normalize("NFD").replace(/\p{M}/gu, "");
  const own = norm(profile.handle ?? profile.name).replace(/[^\p{L}\p{N}_]/gu, "");
  const nameWords = fold(profile.name).split(/\s+/).filter((w) => w.length > 3);
  const cleaned = raw
    .map(norm)
    .filter((h) => h.length >= 2 && /^[\p{L}\p{N}_]+$/u.test(h))
    // Drop the model's own attempts at the clinic's tag.
    .filter((h) => h !== own && !nameWords.some((w) => fold(h).includes(w.replace(/[^\p{L}\p{N}]/gu, ""))))
    // A brand the practice does not offer is not its tag either (KM-77: #invisalign under a "Clear aligners" practice's video).
    .filter((h) => brandsNotOffered(h, profile.services ?? []).length === 0)
    // After the clinic's own tag is taken out: its handle is whatever the clinic typed.
    .map((h) => (isTurkish(profile.language) ? trHashtagLetters(h) : h));
  return capHashtags([own, ...cleaned], INSTAGRAM_MAX_HASHTAGS);
}
