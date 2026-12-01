/**
 * Topic drift (docs/KNOWN_MISTAKES.md KM-72).
 *
 * The TR sample of the 2026-12-01 render review was planned as "Kış soğuğunda
 * diş sızısı ne zaman dikkat gerektirir?" (cold) and came out as "Sıcak çayın
 * ilk yudumunda dişinize giren o sızı…" (hot), with a narration that never
 * said cold. Short pain to cold is the classic sign of exposed dentine; pain
 * to heat points more to the pulp, so the drift also changed the medicine,
 * and the accuracy reviewer passed it.
 *
 * What a pattern can see: the topic's title names a temperature trigger, and
 * the video either never names it or opens on the opposite one.
 */

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

export type Trigger = "cold" | "hot";
const OPPOSITE: Record<Trigger, Trigger> = { cold: "hot", hot: "cold" };

const B = "(?<![\\p{L}])";
const words = (stems: string, unspaced = false) => new RegExp(unspaced ? `(?:${stems})` : `${B}(?:${stems})`, "iu");

/** Word starts per language (a stem matches its inflections). */
export const TRIGGER_WORDS: Record<string, Record<Trigger, RegExp>> = {
  en: { cold: words("cold|icy|ice|iced|chilled|frozen|freezing|winter"), hot: words("hot|heat|warm") },
  tr: { cold: words("soğu|buz|kış|dondurma"), hot: words("sıca|kaynar|ılık") },
  de: { cold: words("kalt|kält|eis|eisig|winter|kühl"), hot: words("heiß|heiss|hitze|warm|wärm") },
  es: { cold: words("frí|fri[oa]|helad|hielo|invierno"), hot: words("calient|calor|tibi") },
  fr: { cold: words("froid|glac|hiver"), hot: words("chaud|chaleur|brûlant") },
  it: { cold: words("fredd|ghiacc|invern|gelat"), hot: words("cald|calor|bollent") },
  pt: { cold: words("fri[oa]|gelad|gelo|inverno"), hot: words("quent|calor") },
  pl: { cold: words("zimn|lod|zim[aąieęy]|mroź|mróz|chłod"), hot: words("gorąc|ciepł") },
  ar: { cold: words("بارد|البرد|برد|الشتاء|شتاء|مثلج|ثلج"), hot: words("ساخن|حار|الحرارة|حرارة") },
  ja: { cold: words("冷た|冷え|冷|冬|アイス|氷", true), hot: words("熱い|熱|温か|ホット", true) },
};

/** The temperature triggers a text names. */
export function triggersIn(text: string, language: string | undefined): Set<Trigger> {
  const w = TRIGGER_WORDS[lang2(language)] ?? TRIGGER_WORDS.en;
  const out = new Set<Trigger>();
  for (const t of ["cold", "hot"] as Trigger[]) if (w[t].test(text)) out.add(t);
  return out;
}

/** The one trigger the topic's title states, or undefined when it states none or both. */
export function statedTrigger(title: string, language: string | undefined): Trigger | undefined {
  const t = [...triggersIn(title, language)];
  return t.length === 1 ? t[0] : undefined;
}

/**
 * Whether a hook leaves the title's trigger: it names the opposite one and not
 * the stated one. Used by the hook editor and the strategist's own filter.
 */
export function hookDrifts(title: string, hook: string, language: string | undefined): boolean {
  const stated = statedTrigger(title, language);
  if (!stated) return false;
  const said = triggersIn(hook, language);
  return said.has(OPPOSITE[stated]) && !said.has(stated);
}

/**
 * Fixes for the writer when the video drifts from the title's trigger: the
 * hook opens on the opposite one, or the whole video never names the stated one.
 */
export function topicDrift(
  topic: { title: string },
  parts: { hook: string; screen: string; narration: string },
  language: string | undefined,
): string[] {
  const stated = statedTrigger(topic.title, language);
  if (!stated) return [];
  const out: string[] = [];
  const name = stated === "cold" ? "cold" : "heat";
  if (hookDrifts(topic.title, parts.hook, language))
    out.push(`hook: "${parts.hook}" is about ${OPPOSITE[stated] === "hot" ? "heat" : "cold"}, but the topic "${topic.title}" is about ${name} — keep the topic's trigger in the hook (known mistake KM-72)`);
  if (!triggersIn(`${parts.hook}\n${parts.screen}\n${parts.narration}`, language).has(stated))
    out.push(`the topic "${topic.title}" is about ${name}, but the video never mentions it — answer the topic that was planned, not a neighbouring one (known mistake KM-72)`);
  return out;
}
