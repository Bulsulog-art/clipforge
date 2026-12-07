/**
 * Narration length as a hard gate, repetition, and Turkish that reads
 * translated (docs/KNOWN_MISTAKES.md KM-152 to KM-161), each pinned with the
 * text the paid eval E1 produced (2026-12-06, PR #339 and its baseline).
 * Free and deterministic: no network, no key.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXAMPLES } from "./examples.js";
import { GOLDEN_LANGUAGES, loadGolden } from "./golden.js";
import { scanWorkerKnownMistakes, trUrgencyWord } from "./known-mistakes-worker.js";
import { narrationBrief, SPOKEN_CUES, voiceSlips } from "./narrate.js";
import { lengthExcess, lengthFix, lengthOffBand, lengthProblem, NARRATION_CHARS, NARRATION_SECONDS, narrationRange, narrationTarget, pacingStats } from "./pacing.js";
import { BRUSHING, BRUSHING_NARRATION, BRUSHING_PLAN, fakeClaude, US_CLINIC, type Sent } from "./pipeline-fake.js";
import type { ClinicProfile } from "./profile.js";
import { contentWords, repeatedSentences, repetitionFix, sameWord } from "./repetition.js";
import { ctaGuide } from "./style.js";
import type { Topic } from "./strategist.js";
import { calmFixNote, fitNarration, narrationLengthProblems, scriptBriefParts, scriptProblems } from "./week.js";
import type { ScenePlan } from "../remotion/scene-plan.js";

const fixture = (name: string) => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8")) as unknown;
const rewrites = fixture("tr-rewrites-2026-12-03.json");
const published = fixture("published-samples.json");

// ---------------------------------------------------------------------------
// What was seen (verbatim)

/** tr-implant-wait, the run on PR #339: 547 characters against a ceiling of 480, the steps told twice, three calques. */
const IMPLANT_547 =
  "İmplant yerleşti ama ağzınızda hâlâ diş yok, haklı olarak merak ediyorsunuz. İmplant, dişin yerine giren titanyum bir köktür. İlk gün çene kemiğine yerleşir, asıl iş sonraki aylarda olur, çünkü kemik implantın etrafında kaynaşır. Bu yüzden diş hemen takılmaz. Önce implant yerleşir, sonra iyileşme gelir, diş en son takılır. Bu bekleme genelde birkaç ay sürer. Hekim hızlı yükleme planlamadıysa diş beklemelidir. Bir haftayı geçen şişlik ya da oynayan bir his fark ederseniz hekiminize gösterin. İyileşirken implantı çiğneme yüküne erken sokmayın.";

/** tr-cold-sensitivity, the same run: 543 characters, "soğuk kalktıktan sonra", the reviewer's "en kısa sürede". */
const COLD_543 =
  "Bir yudum soğuk su, ve dişte o kısa, keskin sızı. Minenin altında dentin diye bir katman var. Mine sağlamsa dentin örtülü kalır; diş eti çekilince, mine aşınınca ya da sert fırçalayınca açığa çıkabilir. Soğuk, dentindeki küçük kanallar yoluyla siniri uyarır ve kısa bir sızıya neden olur. Sızı soğuk kalktıktan sonra da sürüyorsa, sıcakta ağrıyorsa, geceleri uyandırıyorsa ya da kendiliğinden başlıyorsa, bunu sıradan hassasiyet saymayın. En kısa sürede diş hekiminize görünün. Sızı birkaç saniyede geçiyorsa yumuşak fırçayla hafif fırçalayın.";

/** tr-children-night, paid eval E1: about 20.9 s (the floor is 22), a filler sentence, the advice said twice at the end. */
const CHILDREN_SHORT =
  "Çocuk yatmadan önce süt istiyor ve fırça çoktan bitmiş. Süt isteği çok tanıdık. Ama fırçalamadan sonra içilen süt, dişin üzerinde uzun süre kalabilir. Geceleri tükürük azalır, süt şekeri dişte bekler ve florürün koruyucu etkisi azalabilir. O yüzden sütü, atıştırmalıkları da, fırçalamadan önce verin. Fırçalamadan sonra çocuğunuza süt vermeyin.";

/** tr-scaling, paid eval E1. */
const SCALING = "Temizlikten sonra diş eti hassas olabilir, dişler de kısa süre üşür; fırçalamaya her zamanki gibi devam edin.";
/** tr-root-canal-crown, paid eval E1. */
const CROWN = "Kuron ise dişin kalan yapısını çatlamaya karşı korumaya yardımcı olabilir.";
/** tr-implant-wait, paid eval E1 (the card and the narration). */
const IMPLANT_HEMEN = "Şişlik ya da ağrı günlerce artıyorsa hekiminize hemen gösterin.";

/** The discarded third pass of the Turkish cleaning sample: 42 words, 18.8 s at the measured rate, under the hard floor of 19.8. */
const TOO_SHORT = (published as unknown as { id: string; narration: string }[]).find((p) => p.id === "discarded/tr-cleaning-pass3")!.narration;

const codes = (parts: Parameters<typeof scanWorkerKnownMistakes>[0], language = "tr") => [...new Set(scanWorkerKnownMistakes(parts, language).map((h) => h.code))];
const said = (narration: string) => codes({ narration });

// ---------------------------------------------------------------------------

describe("KM-152: narration length is a hard gate in every language", () => {
  it("the narrations that were only logged are outside the gate", () => {
    expect(lengthProblem(IMPLANT_547, "tr")).toMatchObject({ code: "over", chars: 547 });
    expect(lengthProblem(COLD_543, "tr")).toMatchObject({ code: "over", chars: 543 });
    // 48 words: 20.9 s at the old flat 2.3 words a second, 21.5 s at the measured 2.23 (KM-171). Under the band, so it
    // gets the one repair; inside the tenth the estimate is trusted to, so it is not rejected for it.
    const short = lengthOffBand(CHILDREN_SHORT, "tr");
    expect(short).toMatchObject({ code: "under", seconds: 21.5 });
    expect(short!.seconds).toBeLessThan(NARRATION_SECONDS[0]);
    expect(lengthProblem(CHILDREN_SHORT, "tr")).toBeUndefined();
    expect(lengthProblem(TOO_SHORT, "tr")).toMatchObject({ code: "under", units: 42, seconds: 18.8 });
  });

  it.each(GOLDEN_LANGUAGES)("%s: every reviewed reference is inside the gate", (language) => {
    for (const t of loadGolden(language).topics) expect(lengthProblem(t.reference.narration, language), t.id).toBeUndefined();
  });

  it("the rewritten Turkish samples are inside the gate", () => {
    for (const r of rewrites as unknown as { id?: string; narration: string }[]) expect(lengthProblem(r.narration, "tr"), r.narration.slice(0, 40)).toBeUndefined();
  });

  it("over and under in the other languages, each in its own unit", () => {
    const en = "Brush gently in small circles and let the bristles do the work. ";
    expect(lengthProblem(en.repeat(3).trim(), "en")).toMatchObject({ code: "under" });
    expect(lengthProblem(en.repeat(6).trim(), "en")).toBeUndefined();
    expect(lengthProblem(en.repeat(8).trim(), "en")).toMatchObject({ code: "over" });
    const de = "Putzen Sie sanft in kleinen Kreisen und lassen Sie die Borsten arbeiten. ";
    expect(lengthProblem(de.repeat(2).trim(), "de")).toMatchObject({ code: "under" });
    expect(lengthProblem(de.repeat(7).trim(), "de")).toMatchObject({ code: "over" });
    // Arabic is counted in words too; the same character ceiling applies.
    const ar = "نظفوا أسنانكم بلطف بحركات دائرية صغيرة ودعوا الشعيرات تقوم بالعمل. ";
    expect(lengthProblem(ar.repeat(2).trim(), "ar")).toMatchObject({ code: "under" });
    expect(lengthProblem(ar.repeat(9).trim(), "ar")).toMatchObject({ code: "over" });
    // Japanese: characters without spaces and punctuation, a ceiling of 220.
    const ja = "歯ブラシは軽く持って、小さく動かしましょう。";
    expect(lengthProblem(ja.repeat(3), "ja")).toMatchObject({ code: "under" });
    expect(lengthProblem(ja.repeat(8), "ja")).toBeUndefined();
    expect(lengthProblem(ja.repeat(12), "ja")).toMatchObject({ code: "over" });
    // The published Japanese reference narration is inside its (provisional) band.
    const jaRef = EXAMPLES.find((e) => e.language === "ja")!.narration;
    expect(lengthProblem(jaRef, "ja")).toBeUndefined();
  });

  it("a short narration that is long enough spoken passes: the floor is seconds, not characters", () => {
    // The published French "détartrage" sample: 277 characters, 22.2 s spoken.
    const fr = (published as unknown as { id: string; narration: string }[]).find((p) => p.id === "fr/detartrage")!.narration;
    expect(pacingStats(fr, "fr").chars).toBeLessThan(NARRATION_CHARS[0]);
    expect(pacingStats(fr, "fr").seconds).toBeGreaterThanOrEqual(NARRATION_SECONDS[0]);
    expect(lengthProblem(fr, "fr")).toBeUndefined();
  });

  it("the range a writer is given: the character ceiling binds first in Turkish", () => {
    // 22 s at the measured rates (KM-171): Turkish 2.23 words a second, English 2.61.
    expect(narrationRange("tr")).toEqual({ min: 50, max: 68, unit: "words", chars: 480 });
    expect(narrationRange("en")).toEqual({ min: 58, max: 85, unit: "words", chars: 480 });
    expect(narrationRange("ja")).toEqual({ min: 121, max: 220, unit: "characters", chars: 220 });
    // A 35-second plan used to ask a Turkish narrator for about 82 words (570 characters).
    expect(narrationTarget(35.5, "tr")).toBeLessThanOrEqual(narrationRange("tr").max - 2);
    expect(narrationTarget(12, "tr")).toBeGreaterThanOrEqual(narrationRange("tr").min + 2);
    expect(narrationTarget(28, "en")).toBe(73);
  });

  it("the narrator's brief asks for a length inside the gate and names the character ceiling", () => {
    const tr: ClinicProfile = { ...US_CLINIC, country: "TR", language: "tr", address: "formal" };
    const long: ScenePlan = { ...(BRUSHING_PLAN as unknown as ScenePlan), scenes: [...BRUSHING_PLAN.scenes, ...BRUSHING_PLAN.scenes.slice(1, 3), ...BRUSHING_PLAN.scenes.slice(1, 3)] as ScenePlan["scenes"] };
    const brief = narrationBrief(tr, BRUSHING, long);
    const asked = /Write about (\d+) words — never fewer than (\d+) and never more than (\d+), and never more than (\d+) characters/.exec(brief)!;
    expect(asked.slice(1).map(Number)).toEqual([narrationTarget(33, "tr"), 50, 68, 480]);
    expect(Number(asked[1])).toBeLessThan(68);
    // Japanese counts characters and has no separate character line.
    const ja = narrationBrief({ ...tr, country: "JP", language: "ja" }, BRUSHING, long);
    expect(ja).toMatch(/never fewer than 121 and never more than 220\. Count/);
  });

  it("the instruction is deterministic and precise: the length now, the range to land in, what to cut first", () => {
    const fix = lengthFix(IMPLANT_547, "tr")!;
    expect(fix).toBe(lengthFix(IMPLANT_547, "tr"));
    expect(fix).toMatch(/too long: \d+ words, 547 characters, about 35\.4 s spoken/);
    expect(fix).toMatch(/the limit is 50 to 68 words and at most 480 characters/);
    const [lo, hi] = /Rewrite it to (\d+)-(\d+) words/.exec(fix)!.slice(1).map(Number);
    expect(lo).toBeGreaterThan(50);
    expect(hi).toBeLessThan(68);
    expect(fix.indexOf("repeats an earlier one")).toBeLessThan(fix.indexOf("least useful detail"));
    expect(fix).toMatch(/KM-152/);
    const short = lengthFix(CHILDREN_SHORT, "tr")!;
    expect(short).toMatch(/too short: \d+ words, \d+ characters, about 21\.5 s spoken/);
    expect(short).toMatch(/No filler, no repeated point, nothing that is not on screen/);
    expect(lengthFix(loadGolden("tr").topics[0].reference.narration, "tr")).toBeUndefined();
    expect(lengthFix("", "tr")).toBeUndefined();
  });

  it("how far outside: the repair that lands closer wins", () => {
    expect(lengthExcess(loadGolden("tr").topics[0].reference.narration, "tr")).toBe(0);
    expect(lengthExcess(IMPLANT_547, "tr")).toBeGreaterThan(lengthExcess(IMPLANT_547.slice(0, 500), "tr"));
    expect(lengthExcess(CHILDREN_SHORT, "tr")).toBeGreaterThan(0);
  });

  it("the check sends a narration outside the gate back, and passes one inside", () => {
    const plan = (text: string) => ({ ...BRUSHING_PLAN, voiceover: { text, voice: "nova" } }) as unknown as ScenePlan;
    expect(narrationLengthProblems(plan(IMPLANT_547), "tr")).toHaveLength(1);
    expect(narrationLengthProblems(plan(TOO_SHORT), "tr")[0]).toMatch(/too short/);
    // Under the band but inside the estimate's tolerance: repaired once (fitNarration), never rejected for it.
    expect(narrationLengthProblems(plan(CHILDREN_SHORT), "tr")).toEqual([]);
    expect(narrationLengthProblems(plan(BRUSHING_NARRATION), "en")).toEqual([]);
    expect(narrationLengthProblems({ ...BRUSHING_PLAN, voiceover: undefined } as unknown as ScenePlan, "en")).toEqual([]);
  });
});

describe("KM-152: one repair, then the usual reject path; paid calls are bounded and counted", () => {
  const inside = loadGolden("tr").topics[0].reference.narration;

  it("a narration inside the gate that does not repeat itself costs no call", async () => {
    let n = 0;
    expect(await fitNarration(inside, async () => (n++, "x"), "tr")).toBe(inside);
    expect(n).toBe(0);
  });

  it("over the limit: one edit with the precise instruction; the edit is kept when it is inside", async () => {
    const asked: string[] = [];
    const repairs: unknown[] = [];
    const out = await fitNarration(IMPLANT_547, async (fix) => (asked.push(fix), inside), "tr", (r) => repairs.push(r));
    expect(out).toBe(inside);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/^narration: the narration is too long: .*547 characters/);
    // The steps told twice go into the same edit.
    expect(asked[0]).toMatch(/the order of events is told twice/);
    expect(repairs).toEqual([{ before: "547 characters (at most 480), repeats itself", after: "inside the limits", kept: true }]);
  });

  it("an edit that is no closer is not kept, and a failed call keeps the narration: still one call", async () => {
    let n = 0;
    expect(await fitNarration(IMPLANT_547, async () => (n++, `${IMPLANT_547} Bir de bunu ekleyelim.`), "tr")).toBe(IMPLANT_547);
    expect(await fitNarration(IMPLANT_547, async () => (n++, Promise.reject(new Error("api down"))), "tr")).toBe(IMPLANT_547);
    expect(await fitNarration(IMPLANT_547, async () => (n++, "  "), "tr")).toBe(IMPLANT_547);
    expect(n).toBe(3);
  });

  it("an edit that is closer but still outside is kept: the check, not this pass, decides", async () => {
    const closer = IMPLANT_547.replace(" Bu yüzden diş hemen takılmaz.", "");
    expect(lengthProblem(closer, "tr")?.code).toBe("over");
    expect(await fitNarration(IMPLANT_547, async () => closer, "tr")).toBe(closer);
  });

  it("repetition alone gets the edit; an edit that leaves the gate is refused", async () => {
    // tr-children-night with its filler sentence replaced by a real one: long enough, and still ending on the same advice twice.
    const repeats = CHILDREN_SHORT.replace("Süt isteği çok tanıdık.", "Akşam sütü birçok evde uykudan önceki son alışkanlıktır.");
    expect(lengthProblem(repeats, "tr")).toBeUndefined();
    expect(repeatedSentences(repeats, "tr").map((r) => r.kind)).toEqual(["closing"]);
    const fixed = repeats.replace("Fırçalamadan sonra çocuğunuza süt vermeyin.", "Gece susarsa yanında yalnızca su olsun.");
    expect(lengthProblem(fixed, "tr")).toBeUndefined();
    const asked: string[] = [];
    expect(await fitNarration(repeats, async (fix) => (asked.push(fix), fixed), "tr")).toBe(fixed);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/the last two sentences say the same thing/);
    expect(asked[0]).not.toMatch(/too long|too short/);
    // The same repetition "fixed" by cutting the narration under the floor: refused.
    expect(await fitNarration(repeats, async () => "Sütü fırçalamadan önce verin.", "tr")).toBe(repeats);
    // And an edit that still repeats is no better: the first one stays.
    expect(await fitNarration(repeats, async () => repeats.replace("çocuğunuza", "ona"), "tr")).toBe(repeats);
  });

  describe("through produceVideo (the real Claude adapter, a scripted fake API)", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.resetModules();
    });

    async function run(narrator: unknown[]) {
      vi.stubEnv("LLM_PROVIDER", "anthropic");
      vi.resetModules();
      const week = await import("./week.js");
      const adapter = await import("../lib/claude-chat.js");
      const fake = fakeClaude(adapter.requestText, { narrator: narrator.map((text) => ({ text })) });
      const logs: { msg: string; extra?: Record<string, unknown> }[] = [];
      const pkg = await week.produceVideo({ client: adapter.claudeChatClient(fake.api), log: (msg, extra) => logs.push({ msg, extra }) }, US_CLINIC, BRUSHING, new Set(), { openers: [], closings: [] });
      const of = (agent: string) => fake.sent.filter((s: Sent) => s.agent === agent);
      return { pkg, logs, of };
    }

    const LONG = `${BRUSHING_NARRATION} ${"And remember that small circles with soft bristles are what cleans the tooth surface near the gum. ".repeat(3)}`.trim();

    it("failure: a narrator that never gets inside the gate loses the video, with the length as the reason, in a bounded number of calls", async () => {
      expect(lengthProblem(LONG, "en")?.code).toBe("over");
      const { pkg, logs, of } = await run([LONG]);
      expect(pkg.status).toBe("rejected");
      if (pkg.status !== "rejected") return;
      expect(pkg.stage).toBe("script");
      expect(pkg.reasons.join("\n")).toMatch(/the narration is too long: .*KM-152/);
      // Three drafts, each one narration and one length repair: never more.
      expect(of("planner")).toHaveLength(3);
      expect(of("narrator")).toHaveLength(6);
      // No reviewer and no later stage was paid for a script that cannot ship.
      for (const agent of ["compliance", "accuracy", "copywriter", "shoot-card-from-script"]) expect(of(agent), agent).toHaveLength(0);
      expect(logs.find((l) => l.msg === "script calls")?.extra).toMatchObject({ drafts: 3, narrator: 6, lengthRepairs: 3 });
      expect(logs.filter((l) => l.msg === "script length repair")).toHaveLength(3);
      // The repair and the second draft were both told the measured length.
      expect(of("narrator")[1].user).toMatch(/too long: \d+ words, \d+ characters/);
      expect(of("planner")[1].user).toMatch(/the narration is too long/);
    });

    it("success: an over-length first narration is repaired once and the video is ready", async () => {
      const { pkg, logs, of } = await run([LONG, BRUSHING_NARRATION]);
      expect(pkg.status).toBe("ready");
      if (pkg.status !== "ready") return;
      expect(pkg.plan.voiceover?.text).toBe(BRUSHING_NARRATION);
      expect(of("planner")).toHaveLength(1);
      expect(of("narrator")).toHaveLength(2);
      expect(logs.find((l) => l.msg === "script calls")?.extra).toMatchObject({ drafts: 1, narrator: 2, lengthRepairs: 1 });
      expect(logs.find((l) => l.msg === "script length repair")?.extra).toMatchObject({ kept: true, after: "inside the limits" });
    });

    it("a narration inside the gate pays for no repair", async () => {
      const { pkg, logs, of } = await run([BRUSHING_NARRATION]);
      expect(pkg.status).toBe("ready");
      expect(of("narrator")).toHaveLength(1);
      expect(logs.find((l) => l.msg === "script calls")?.extra).toMatchObject({ drafts: 1, narrator: 1, lengthRepairs: 0 });
    });
  });
});

describe("KM-153: a narration that says a thing twice", () => {
  const kinds = (n: string, l: string) => repeatedSentences(n, l).map((r) => r.kind);

  it("tr-implant-wait: the order of the treatment told twice, with one 'önce' (KM-131 counted the word)", () => {
    const found = repeatedSentences(IMPLANT_547, "tr");
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ kind: "order", first: expect.stringMatching(/^İlk gün çene kemiğine yerleşir/), second: expect.stringMatching(/^Önce implant yerleşir/) });
    expect(repetitionFix(IMPLANT_547, "tr")).toMatch(/the order of events is told twice .* tell it once.*KM-153/);
  });

  it("tr-children-night: the closing says the sentence before it again, as a prohibition", () => {
    const found = repeatedSentences(CHILDREN_SHORT, "tr");
    expect(found).toEqual([{ kind: "closing", first: "O yüzden sütü, atıştırmalıkları da, fırçalamadan önce verin.", second: "Fırçalamadan sonra çocuğunuza süt vermeyin." }]);
  });

  it.each(GOLDEN_LANGUAGES)("%s: no reviewed reference repeats itself", (language) => {
    for (const t of loadGolden(language).topics) expect(repeatedSentences(t.reference.narration, language), t.id).toEqual([]);
  });

  it("the rewritten Turkish samples and the reference narrations of every language do not repeat themselves", () => {
    for (const r of rewrites as unknown as { narration: string }[]) expect(repeatedSentences(r.narration, "tr"), r.narration.slice(0, 40)).toEqual([]);
    for (const e of EXAMPLES) expect(repeatedSentences(e.narration, e.language), `${e.language}: ${e.narration.slice(0, 40)}`).toEqual([]);
  });

  it.each([
    ["en", "Plaque hardens into tartar along the gumline within a few days. Brushing twice a day keeps it soft. Within a few days plaque along the gumline hardens into tartar. So keep the brush at the gumline."],
    ["de", "Zahnstein entsteht, wenn Beläge am Zahnfleischrand verhärten. Mit der Bürste bekommt man ihn nicht mehr weg. Beläge am Zahnfleischrand verhärten und werden zu Zahnstein. Deshalb entfernen wir ihn in der Praxis."],
    ["es", "El sarro se forma cuando la placa se endurece junto a la encía. El cepillo ya no lo quita. Cuando la placa se endurece junto a la encía, se forma el sarro. Por eso lo retiramos en la consulta."],
    ["fr", "Le tartre se forme quand la plaque durcit près de la gencive. La brosse ne l'enlève plus. Quand la plaque durcit près de la gencive, le tartre se forme. C'est pourquoi on le retire au cabinet."],
    ["it", "Il tartaro si forma quando la placca indurisce vicino alla gengiva. Lo spazzolino non lo toglie più. Quando la placca indurisce vicino alla gengiva, si forma il tartaro. Per questo lo togliamo in studio."],
    ["pt", "O tártaro forma-se quando a placa endurece junto à gengiva. A escova já não o tira. Quando a placa endurece junto à gengiva, forma-se o tártaro. Por isso retiramo-lo no consultório."],
    ["pl", "Kamień powstaje, gdy płytka twardnieje przy dziąśle. Szczoteczka już go nie usunie. Gdy płytka twardnieje przy dziąśle, powstaje kamień nazębny. Dlatego usuwamy go w gabinecie."],
    ["ar", "يتكون الجير عندما تتصلب اللويحة قرب اللثة. الفرشاة لا تزيله بعد ذلك. عندما تتصلب اللويحة قرب اللثة يتكون الجير. لذلك نزيله في العيادة."],
    ["ja", "歯石は、歯ぐきの近くで歯垢が固まってできます。歯ブラシではもう取れません。歯ぐきの近くで歯垢が固まると、歯石ができます。だから歯科医院で取り除きます。"],
  ])("%s: the same sentence in other words is found", (language, narration) => {
    expect(kinds(narration, language)).toEqual(["same"]);
  });

  it.each([
    ["en", "First the implant goes into the bone, then it heals for a few months. Chew on the other side meanwhile. First we place the implant, and then the crown goes on after the bone has healed. Keep the area clean."],
    ["de", "Zuerst kommt das Implantat in den Knochen, dann heilt es einige Monate ein. Kauen Sie solange auf der anderen Seite. Zuerst setzen wir das Implantat, danach kommt die Krone, wenn der Knochen verheilt ist. Halten Sie die Stelle sauber."],
    ["es", "Primero el implante se coloca en el hueso y luego cicatriza unos meses. Mastique por el otro lado. Primero colocamos el implante y después va la corona, cuando el hueso ha cicatrizado. Mantenga la zona limpia."],
    ["fr", "D'abord l'implant est posé dans l'os, puis il cicatrise quelques mois. Mâchez de l'autre côté. D'abord nous posons l'implant, ensuite vient la couronne, quand l'os a cicatrisé. Gardez la zone propre."],
    ["pl", "Najpierw implant trafia do kości, potem goi się kilka miesięcy. Proszę gryźć drugą stroną. Najpierw wszczepiamy implant, następnie przychodzi korona, gdy kość się zagoi. Proszę dbać o czystość."],
  ])("%s: the order of events told twice is found", (language, narration) => {
    expect(kinds(narration, language)).toEqual(["order"]);
  });

  it("what is not a repeat: an answer that takes up the question, an outcome and its warning sign, a reason and its instruction, two different orders", () => {
    // A discarded English sample: the answer uses the question's words.
    expect(kinds("Think whitening wears your enamel down? When you use it the way your dentist tells you to, whitening usually doesn't wear enamel down.", "en")).toEqual([]);
    // The reviewed English reference (en-bleeding-gums).
    expect(kinds("With that routine, the bleeding usually settles within one to two weeks. If it's still bleeding after two weeks, have it checked.", "en")).toEqual([]);
    // The reviewed German reference (de-wurzelbehandlung-danach).
    expect(kinds("Die provisorische Füllung ist weicher als die endgültige. Kauen Sie deshalb bis zur endgültigen Füllung auf der anderen Seite.", "de")).toEqual([]);
    // "Önce" after an ablative is a time, not an order (KM-131), and two orders about different things are two orders.
    expect(kinds("Yemekten önce plağı çıkarın, yemekten sonra dişlerinizi fırçalayın. Önce ağzınızı çalkalayın, sonra plağı takın.", "tr")).toEqual([]);
    expect(kinds("First brush the outer surfaces, then the inner ones. At first the gums may bleed a little, and later that settles.", "en")).toEqual([]);
    expect(repetitionFix(loadGolden("tr").topics[0].reference.narration, "tr")).toBeUndefined();
  });

  it("content words and stems", () => {
    expect(contentWords("O yüzden sütü, atıştırmalıkları da, fırçalamadan önce verin.", "tr")).toEqual(["sütü", "atıştırmalıkları", "fırçalamadan", "verin"]);
    // A Turkish suffix after an apostrophe is dropped; a French elided article is.
    expect(contentWords("İzmir'de implant", "tr")).toEqual(["izmir", "implant"]);
    expect(contentWords("L'implant est posé dans l'os.", "fr")).toEqual(["implant", "posé"]);
    // A timeframe said twice is not a repeat: number words are not content.
    expect(contentWords("It settles within one to two weeks.", "en")).toEqual(["settles", "within", "weeks"]);
    expect(sameWord("süt", "sütü")).toBe(true);
    expect(sameWord("verin", "vermeyin", "tr")).toBe(true);
    expect(sameWord("verin", "vermeyin", "en")).toBe(false);
    expect(sameWord("takılır", "takılmaz")).toBe(true);
    expect(sameWord("brush", "brushing")).toBe(true);
    expect(sameWord("kanal", "kanama")).toBe(false);
    expect(sameWord("diş", "dişlerinizi")).toBe(false);
  });
});

describe("KM-154 to KM-158: Turkish that reads translated, and filler", () => {
  it("each phrase from the paid eval is caught where it stood", () => {
    expect(said(COLD_543)).toContain("tr_soguk_kalkmak");
    expect(said(IMPLANT_547)).toEqual(expect.arrayContaining(["tr_hizli_yukleme", "tr_yuke_sokmak"]));
    expect(said(SCALING)).toContain("tr_dis_usumek");
    expect(said(CHILDREN_SHORT)).toContain("tr_cok_tanidik");
    // On a card too: the implant video showed two of them on screen.
    expect(codes({ screen: ["Bu bekleme genelde birkaç ay sürer. Hekim hızlı yükleme planlamadıysa diş beklemelidir.", "İyileşirken implantı çiğneme yüküne erken sokmayın."] })).toEqual(
      expect.arrayContaining(["tr_hizli_yukleme", "tr_yuke_sokmak"]),
    );
    // "Diş beklemelidir" alone, without the term.
    expect(said("Kaynaşma bitene kadar diş beklemelidir.")).toEqual(["tr_hizli_yukleme"]);
  });

  it("every fix offers Turkish a dentist would say, and that wording passes the same checks", () => {
    for (const code of ["tr_soguk_kalkmak", "tr_hizli_yukleme", "tr_yuke_sokmak", "tr_dis_usumek"]) {
      const hit = scanWorkerKnownMistakes({ narration: `${COLD_543} ${IMPLANT_547} ${SCALING}` }, "tr").find((h) => h.code === code)!;
      const offered = [...hit.fix.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      expect(offered.length, code).toBeGreaterThan(0);
      for (const o of offered) expect(said(o), `${code}: ${o}`).toEqual([]);
    }
  });

  it("legitimate Turkish is left alone", () => {
    for (const ok of [
      "Etken ortadan kalkınca sızı da geçer.",
      "Soğuk bir şey içtikten sonra da sürüyorsa hekiminize gösterin.",
      "Sıcak çayı yavaş yavaş için.",
      "Sabah kalktıktan sonra dişlerinizi fırçalayın.",
      "Kaynaşma bitene kadar o tarafa yük bindirmeyin.",
      "Hekiminiz dişi aynı gün takmayı planlamadıysa, diş kaynaşma bitince takılır.",
      "Bu videoyu yüklemeden önce hekiminize danıştık.",
      "Kışın üşüyünce dişleriniz sızlayabilir.",
      "Dişleriniz soğukta sızlar.",
      "Bu his size çok tanıdık gelecek, çünkü çoğumuz aynı şeyi yaşıyoruz.",
      "Tanıdık geldi mi?",
      "Çocuğunuz dişçiyi tanıdıkça korkusu azalır.",
      "Randevuyu beklerken o tarafla çiğnemeyin.",
    ])
      expect(said(ok), ok).toEqual([]);
    // Only Turkish text is read by these rules.
    expect(codes({ narration: "Der Zahn muss warten." }, "de")).toEqual([]);
  });

  it("the reviewed references, the rewritten samples and the Turkish reference narrations have none of them", () => {
    const mine = /^tr_(soguk_kalkmak|hizli_yukleme|yuke_sokmak|dis_usumek|cok_tanidik|hekime_acele)$/;
    const texts = [
      ...loadGolden("tr").topics.map((t) => ({ narration: t.reference.narration, screen: t.reference.scenes.flatMap((s) => [s.text ?? "", ...(s.items ?? [])]).filter(Boolean) })),
      ...(rewrites as unknown as { narration: string }[]).map((r) => ({ narration: r.narration, screen: [] as string[] })),
      ...EXAMPLES.filter((e) => e.language === "tr").map((e) => ({ narration: e.narration, screen: [] as string[] })),
    ];
    for (const t of texts) expect(codes(t).filter((c) => mine.test(c)), t.narration.slice(0, 50)).toEqual([]);
  });

  it("a script with one of them is sent back to the writer (scriptProblems)", () => {
    const plan = {
      ...BRUSHING_PLAN,
      scenes: [
        { kind: "hook", text: "İmplant yapıldı. Diş neden hemen takılmıyor?", seconds: 3 },
        { kind: "statement", text: "Kemik implantın etrafında kaynaşır.", seconds: 4 },
        { kind: "cta", text: "İyileşirken implantı çiğneme yüküne erken sokmayın.", seconds: 3 },
      ],
      voiceover: { text: IMPLANT_547, voice: "nova" },
    } as unknown as ScenePlan;
    const problems = scriptProblems(plan, { language: "tr", country: "TR" }).join("\n");
    expect(problems).toMatch(/KM-155/);
    expect(problems).toMatch(/KM-156/);
    expect(problems).toMatch(/O tarafla sert bir şey çiğnemeyin/);
  });
});

describe("KM-159: 'yardımcı olabilir' hedges twice", () => {
  const tr = { language: "tr", address: "formal" as const };
  it("the crown line goes to the narrator's extra pass with the plain alternative", () => {
    const slips = voiceSlips(CROWN, tr);
    expect(slips).toHaveLength(1);
    expect(slips[0]).toMatch(/"yardımcı olabilir" hedges twice .* "yardımcı olur".*KM-159/);
  });
  it("'yardımcı olur' and other languages are left alone", () => {
    expect(voiceSlips("Kuron, dişin kalan yapısını çatlamaya karşı korumaya yardımcı olur.", tr)).toEqual([]);
    expect(voiceSlips("A crown can help protect what is left of the tooth.", { language: "en", address: "informal" })).toEqual([]);
  });
});

describe("KM-160: urgency in a Turkish referral, outside the closing line too", () => {
  it("the two lines from the paid eval are caught, in the narration and on a card", () => {
    expect(said(IMPLANT_HEMEN)).toEqual(["tr_hekime_acele"]);
    expect(said(COLD_543)).toContain("tr_hekime_acele");
    expect(codes({ screen: ["Şişlik ya da ağrı günlerce artıyorsa, hekiminize hemen gösterin."] })).toEqual(["tr_hekime_acele"]);
    for (const bad of ["Sızı geçmezse bir an önce diş hekiminize başvurun.", "Vakit kaybetmeden bir diş hekimine gidin.", "Ağrı artarsa hiç beklemeden hekiminize gösterin.", "Derhal hekiminize danışın."])
      expect(said(bad), bad).toEqual(["tr_hekime_acele"]);
  });

  it("the calm wording the briefs ask for passes, and so does the fix the rule offers", () => {
    for (const ok of [
      "Şişlik ya da ağrı günlerce artıyorsa hekiminize gösterin.",
      "Sızı geçmiyorsa rutin kontrolü beklemeden hekiminize gösterin.",
      "Bir sonraki kontrol randevunuzu beklemeden hekiminize gösterin.",
      // The briefs ask for "without waiting for the routine check-up"; the short form is the same advice.
      "Şişlik bir haftayı geçerse ya da gittikçe artarsa, beklemeden kendi hekiminize gösterin.",
      // A trigger, not urgency: "if it does not pass straight away".
      "Sızı hemen geçmezse hekiminize gösterin.",
      // "Hemen" that is not about seeing the dentist (the hook of the implant video; brushing right after an acidic drink).
      "İmplant yapıldı. Diş neden hemen takılmıyor?",
      "Asitli içecekten hemen sonra dişlerinizi fırçalamayın; hekiminiz de bunu söyler.",
    ])
      expect(said(ok), ok).toEqual([]);
    const fix = scanWorkerKnownMistakes({ narration: IMPLANT_HEMEN }, "tr")[0].fix;
    expect(fix).toMatch(/rutin kontrolü beklemeden hekiminize gösterin/);
  });

  it("a real emergency keeps its 'hemen': the rule is off for the whole script", () => {
    expect(said("Diş yerinden çıktıysa süt içinde saklayın. Hemen diş hekiminize gidin.")).toEqual([]);
    expect(said("Şişlik yüze yayılıyorsa ya da yutkunmak zorlaşıyorsa hemen hekiminize başvurun.")).toEqual([]);
    expect(said("Kanama durmuyorsa hemen hekiminize gösterin.")).toEqual([]);
    // "Acilen" is an urgency word, not an emergency.
    expect(said("Sızı sürerse acilen hekiminize gösterin.")).toEqual(["tr_hekime_acele"]);
  });

  it("the caption is checked against the approved script's situation", () => {
    expect(codes({ caption: "Ağrı artarsa hemen hekiminize gösterin." })).toEqual([]); // a caption alone is not judged
    expect([...new Set(scanWorkerKnownMistakes({ caption: "Ağrı artarsa hemen hekiminize gösterin." }, "tr", "Soğukta dişiniz sızlıyor.").map((h) => h.code))]).toEqual(["tr_hekime_acele"]);
  });

  it("the first urgency word of a reviewer's wording is named", () => {
    expect(trUrgencyWord("En kısa sürede diş hekiminize görünün.")).toMatch(/^en kısa sürede$/i);
    expect(trUrgencyWord("Rutin kontrolü beklemeden hekiminize gösterin.")).toBeUndefined();
  });
});

describe("KM-161: no model sentence with a timeframe in what the writers are told", () => {
  const TR_CLINIC: ClinicProfile = { name: "Örnek Diş Kliniği", city: "İzmir", country: "TR", language: "tr", services: ["İmplant"], tone: "warm", address: "formal" };
  const COLD: Topic = { title: "Soğukta diş sızlaması", pillar: "education", question: "Soğuk su içince dişim neden sızlıyor?", hook: "Bir yudum soğuk su, bir anlık sızı?", service: "Genel muayene" };
  const REVIEWER_FIX =
    '"Sızı sürüyorsa kontrolde söyleyin.": geç kalınabilir → Sızı soğuk geçtikten sonra da sürüyorsa bunu sıradan hassasiyet saymayın. En kısa sürede diş hekiminize görünün.';
  const TIMEFRAME = /iki hafta|bir hafta|birkaç gün içinde|\d+\s*(?:gün|hafta|saat)/iu;

  it("the reviser's note gives no timeframe of its own, and names the reviewer's urgency words", () => {
    const note = calmFixNote([REVIEWER_FIX], "TR")!;
    expect(note).not.toMatch(TIMEFRAME);
    expect(note).toMatch(/the trigger the reviewer gives/);
    expect(note).toMatch(/says "En kısa sürede": keep the advice, not those words/);
    expect(note).toMatch(/rutin kontrolü beklemeden hekiminize gösterin/);
    // Every wording the note offers passes the urgency rule; every word it forbids there is caught by it or by the closing-line check.
    expect(said("Sızı sürüyorsa rutin kontrolü beklemeden hekiminize gösterin.")).toEqual([]);
    for (const banned of ["hemen", "en kısa sürede", "bir an önce", "vakit kaybetmeden"]) {
      expect(note, banned).toContain(`"${banned}"`);
      expect(said(`Sızı sürüyorsa ${banned} hekiminize gösterin.`), banned).toEqual(["tr_hekime_acele"]);
    }
    // It is still part of the reviser's brief, before the fixes.
    const video = scriptBriefParts(TR_CLINIC, COLD, [REVIEWER_FIX]).video;
    expect(video).toContain(note);
    expect(video.endsWith(`A compliance or clinical reviewer required these changes: ${REVIEWER_FIX}`)).toBe(true);
  });

  it("a reviewer's fix that carries a caught calque is named to the reviser, with the natural wording (E1 2026-12-07, tr-cold-sensitivity)", () => {
    // The dentist-reviewer wrote the calque in its own fix, the writer copied it on screen, KM-154 sent it back three times: topic lost.
    const fix =
      '"Soğuk içerken sızı bir haftadan uzun sürüyorsa hekiminize gösterin.": Bir haftalık bekleme eşiği yanlış → Sızı soğuk kalktıktan sonra da sürüyorsa, sıcakta da ağrı oluyorsa, geceleri uyandırıyorsa hekiminize görünün.';
    const note = calmFixNote([fix], "TR")!;
    expect(note).toMatch(/says "soğuk kalktıktan": keep the meaning, not those words/);
    expect(note).toContain("soğuk geçtikten sonra da sızlıyorsa");
    // A calque the reviewer only quotes as the mistake (before the arrow) is not named: the writer does not copy that side.
    const quoted = '"Sızı soğuk kalktıktan sonra da sürüyorsa hekiminize gösterin.": çeviri kokuyor → Sızı soğuk geçtikten sonra da sürüyorsa hekiminize gösterin.';
    expect(calmFixNote([quoted], "TR")!).not.toMatch(/keep the meaning/);
    // Other markets get no Turkish wording.
    expect(calmFixNote([fix], "US")!).not.toMatch(/soğuk/);
  });

  it("the Turkish writer's brief, the closing guide and the spoken cue carry no model timeframe either", () => {
    const parts = scriptBriefParts(TR_CLINIC, COLD);
    // The clinical reference (AFTERCARE_GUIDE) is English and holds the real timeframes; the Turkish model sentences are what get copied.
    for (const text of [parts.clinic, parts.video, ctaGuide("TR"), SPOKEN_CUES.tr]) {
      expect(text).not.toMatch(/İki haftada azalmazsa/i);
      expect(text).not.toMatch(/Bir haftayı geçerse/i);
    }
    expect(parts.clinic).toMatch(/never a timeframe borrowed from another topic/);
  });

  describe("the prompts a Turkish video really sends", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.resetModules();
    });
    it("planner and narrator: no 'iki haftada azalmazsa', and the natural-Turkish guidance is there", async () => {
      vi.stubEnv("LLM_PROVIDER", "anthropic");
      vi.resetModules();
      const week = await import("./week.js");
      const adapter = await import("../lib/claude-chat.js");
      const fake = fakeClaude(adapter.requestText);
      await week.produceVideo({ client: adapter.claudeChatClient(fake.api) }, TR_CLINIC, COLD, new Set(), { openers: [], closings: [] }).catch(() => undefined);
      const narrator = fake.sent.find((s) => s.agent === "narrator")!;
      const planner = fake.sent.find((s) => s.agent === "planner")!;
      for (const s of [narrator, planner]) {
        expect(`${s.system}\n${s.user}`, s.agent).not.toMatch(/iki haftada azalmazsa/i);
        expect(`${s.system}\n${s.user}`, s.agent).not.toMatch(/bir haftayı geçerse/i);
      }
      expect(narrator.system).toMatch(/yıllardır hasta gören bir Türk diş hekimi/);
      expect(narrator.system).toMatch(/"hemen", "en kısa sürede", "bir an önce"/);
      expect(narrator.user).toMatch(/never more than 480 characters/);
    });
  });

  it("the Turkish spoken cue names the calques with what to say instead, and keeps its tested rules", () => {
    const cue = SPOKEN_CUES.tr;
    for (const pair of [/"soğuk kalktıktan sonra" değil/, /"diş beklemelidir" değil/, /"hızlı yükleme" değil/, /"çiğneme yüküne sokmayın" değil/, /"Yardımcı olabilir" iki kez yumuşatır/, /diş "üşümez", sızlar/]) expect(cue).toMatch(pair);
    expect(cue).toMatch(/size neyin uygun olduğunu/);
    expect(cue).toMatch(/yalnızca sonucun kişiden kişiye/);
    // What the cue offers instead is itself clean.
    for (const m of cue.matchAll(/değil "([^"]+)"/g)) expect(said(m[1]), m[1]).toEqual([]);
  });
});
