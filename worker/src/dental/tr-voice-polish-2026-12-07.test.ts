/**
 * Turkish that reads like a Turkish dentist talking, never like AI or a
 * translation (docs/KNOWN_MISTAKES.md KM-173 to KM-179). Each check is pinned
 * with the line the owner read in the paid sample run on main after PR #341
 * (2026-12-07), and with the good Turkish next to it that must keep passing.
 * No network and no paid calls: the pipeline tests go through the real Claude
 * adapter with a scripted fake API.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXAMPLES } from "./examples.js";
import { loadGolden } from "./golden.js";
import { scanWorkerKnownMistakes, WORKER_KNOWN_RULES } from "./known-mistakes-worker.js";
import { SPOKEN_CUES, voiceSlipExcess, voiceSlips } from "./narrate.js";
import { lengthProblem } from "./pacing.js";
import { fakeClaude, type Sent } from "./pipeline-fake.js";
import type { ClinicProfile } from "./profile.js";
import { screenLines, type RubricScene } from "./rubric.js";
import { shootCardProblems, shootCardSystem, withSpokenCard, type ShootCard } from "./shoot-card.js";
import type { Topic } from "./strategist.js";
import { closingMoves, ctaGuide } from "./style.js";
import { trBareFactClosing, trSpokenFix, trSpokenRepair, trSpokenSlips } from "./tr-spoken.js";
import { calmFixNote, scriptBriefParts, scriptProblems, smootherVoice, softScriptProblems, spokenFixes, withSpokenRepairs } from "./week.js";
import type { ScenePlan } from "../remotion/scene-plan.js";

const fixture = (name: string) => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8")) as unknown;

// ---------------------------------------------------------------------------
// What was seen (verbatim)

const DIYE = "Diş takılmadı diye o tarafta sert bir şey çiğnemeyin.";
const PLAN = "Dişi aynı gün takmayı planlamadıysak, kaynaşma bitince takarız.";
const ISE = "İmplant ilk gün yerine oturur, iyileşince ise çiğnemeye hazır olur.";
const CARD_SERT = "Sert çiğnemeyin";
const CARD_DENE = "Bu sürede sert yiyecekleri çiğnemeyi denemeyin.";
const MIRROR = "Sabah aynaya baktınız, yanağınız şişmiş mi?";
const BARE_FACT = "Giden şey diş taşıdır.";
const REVIEWER = "Giden şey diş taşıdır, mineyi değil; o yüzden doğru yapıldığında genellikle aşınmaya yol açmaz.";

const VOICE = { language: "tr", address: "formal" as const };
const slipCodes = (text: string, language = "tr") => [...new Set(trSpokenSlips(text, language).map((s) => s.code))];
const hard = (parts: Parameters<typeof scanWorkerKnownMistakes>[0], language = "tr", script?: string) => [...new Set(scanWorkerKnownMistakes(parts, language, script).map((h) => h.code))];
const spoken = (text: string) => trSpokenRepair(text, "tr", { semicolon: true });

const TR_CLINIC: ClinicProfile = { name: "Örnek Diş Kliniği", city: "İzmir", country: "TR", language: "tr", services: ["Kanal tedavisi", "İmplant"], tone: "warm", address: "formal" };
const CROWN: Topic = { title: "Kanal tedavisinden sonra kuron", pillar: "education", question: "Kanal tedavisinden sonra neden kuron öneriliyor?", hook: "Kanal tedavisi bitti. Neden üstüne kuron öneriliyor?", service: "Kanal tedavisi" };

/** A Turkish plan that passes every check (the golden reference for this topic), for the pipeline tests. */
const GOOD_NARRATION = loadGolden("tr").topics.find((t) => t.id === "tr-root-canal-crown")!.reference.narration;
const GOOD_CTA = "Kuron takılana kadar o tarafla sert şey ısırmayın.";
const planWith = (over: { statement?: string; cta?: string; narration?: string } = {}) => ({
  title: CROWN.title,
  aspect: "9:16",
  theme: "editorial",
  music: "none",
  scenes: [
    { kind: "hook", text: CROWN.hook, seconds: 3 },
    { kind: "statement", text: "Kanallar temizlenir, doldurulur ve kapatılır.", seconds: 4 },
    { kind: "footage", source: { type: "stock", query: "dental crown model" }, caption: "Arka dişte çoğu zaman çok madde kaybı olur.", seconds: 4 },
    { kind: "statement", text: over.statement ?? "Kuron dişi sararak kırılmaya karşı korur.", seconds: 4 },
    { kind: "cta", text: over.cta ?? GOOD_CTA, seconds: 3 },
  ],
  voiceover: { text: over.narration ?? GOOD_NARRATION, voice: "nova" },
});
const asPlan = (p: ReturnType<typeof planWith>) => p as unknown as ScenePlan;

// ---------------------------------------------------------------------------

describe("KM-173: a reason said with 'diye' that is not the reason", () => {
  it("the line that shipped is a slip, with what to say instead", () => {
    const [s] = trSpokenSlips(DIYE);
    expect(s).toMatchObject({ id: "KM-173", code: "tr_diye_ters_neden" });
    expect(s.fix).toMatch(/-ene kadar/);
    expect(voiceSlips(DIYE, VOICE).join(" ")).toMatch(/KM-173/);
    for (const bad of [
      "Kaynaşma tamamlanmadı diye o tarafla sert şeyler çiğnemeyin.",
      "Dolgu daha sertleşmedi diye o tarafla bir şey çiğnemeyin.",
      "İyileşmedi diye o tarafı zorlamayın.",
      "Kalıcı diş henüz takılmamış diye sert bir şey ısırmayın.",
    ])
      expect(slipCodes(bad), bad).toEqual(["tr_diye_ters_neden"]);
  });

  it("'diye' as the excuse people really use passes: the briefs' own model and its family", () => {
    for (const ok of [
      "Kanıyor diye fırçalamayı bırakmayın.",
      "Ağrımadı diye kontrolü atlamayın.",
      "Ağrımadı diye o tarafla sert şeyler çiğnemeyin.",
      "İyileşmedi diye fırçalamayı bırakmayın.",
      "Dolgu geçici diye o tarafla sert bir şey çiğnemeyin.",
      "Diş sağlam diye o tarafla sert bir şey çiğnemeyin.",
      "Macunu yutmasın diye çocuğunuza az macun verin.",
      // Review of PR #343: the excuse use with "bitmedi", and with a medicine. Good advice, not a slip.
      "Ağrı bitmedi diye ağrı kesiciyi fazla kullanmayın.",
      "Ağrı bitmedi diye ilacı iki kat içmeyin.",
      "Dolgu sertleşmedi diye iki saat bir şey yemeyin.",
      // What the fix asks for.
      "Diş takılana kadar o tarafla sert bir şey çiğnemeyin.",
      "Diş henüz takılmadığı için o tarafla sert bir şey çiğnemeyin.",
    ])
      expect(slipCodes(ok), ok).toEqual([]);
  });

  it("never rejects a script: no hard rule fires on it", () => {
    expect(hard({ narration: DIYE, screen: [DIYE] })).toEqual([]);
    expect(scriptProblems(asPlan(planWith({ cta: DIYE })), TR_CLINIC, { openers: [], closings: [] }).join("\n")).not.toMatch(/KM-173/);
  });
});

describe("KM-174: a condition on the dentist's own plan", () => {
  it("the line that shipped, and the register's old model sentence it was copied from, are slips", () => {
    expect(slipCodes(PLAN)).toEqual(["tr_plan_kosulu"]);
    expect(slipCodes("Hekiminiz dişi aynı gün takmayı planlamadıysa, diş kaynaşma bitince takılır.")).toEqual(["tr_plan_kosulu"]);
    expect(voiceSlips(PLAN, VOICE).join(" ")).toMatch(/KM-174.*|.*KM-174/);
    expect(trSpokenSlips(PLAN)[0].fix).toMatch(/çoğu zaman/);
  });

  it("real conditions pass: a symptom, what the patient did, what the patient was told", () => {
    for (const ok of [
      "Ağrı iki gün içinde geçmediyse hekiminize gösterin.",
      "Akşam fırçalamadıysanız sabah ilk iş fırçalayın.",
      "Hekiminiz başka bir şey söylemediyse ilk gün sıcak bir şey içmeyin.",
      "İmplant ön bölgedeyse bu sürede çoğu zaman geçici bir diş kullanılıyor.",
      "Üç yaşından küçükse pirinç tanesi kadar macun yeter.",
      "Dişi çoğu zaman kaynaşma bitince takarız.",
      // Review of PR #343: what was done today is something the patient can know.
      "Bugün kanalı bitirmediysek üstünde geçici dolgu vardır.",
      "Geçici diş takmadıysak o tarafı boş bırakırız.",
    ])
      expect(slipCodes(ok), ok).toEqual([]);
  });

  it("no fix the register offers is itself a slip (the old KM-155 fix was the model sentence that got copied)", () => {
    const fix155 = WORKER_KNOWN_RULES.find((r) => r.id === "KM-155")!.fix;
    expect(fix155).not.toMatch(/planlamadıysa/);
    expect(fix155).toMatch(/Dişi çoğu zaman kaynaşma bitince takarız\./);
    for (const r of WORKER_KNOWN_RULES.filter((x) => x.languages !== "*" && x.languages.includes("tr")))
      for (const m of r.fix.matchAll(/"([^"]+)"/g)) {
        expect(slipCodes(m[1]), `${r.id}: ${m[1]}`).toEqual([]);
        expect(spoken(m[1]), `${r.id}: ${m[1]}`).toBe(m[1]);
      }
    // What the cue and the slips themselves offer is clean too.
    for (const m of SPOKEN_CUES.tr.matchAll(/değil "([^"]+)"/g)) expect(slipCodes(m[1]), m[1]).toEqual([]);
    for (const s of [...trSpokenSlips(DIYE), ...trSpokenSlips(PLAN), ...trSpokenSlips(MIRROR)])
      for (const m of s.fix.matchAll(/"([^"]{12,})"/g)) expect(slipCodes(m[1]), m[1]).toEqual([]);
  });
});

describe("KM-175: 'ise' after a converb is written register; code leaves it out", () => {
  it("the line that shipped is repaired, with nothing else changed", () => {
    expect(spoken(ISE)).toBe("İmplant ilk gün yerine oturur, iyileşince çiğnemeye hazır olur.");
    expect(spoken("Fırçalarken ise diş etine bastırmayın.")).toBe("Fırçalarken diş etine bastırmayın.");
    expect(spoken("Dişi çektirdiniz, sonra iyileşince ise implant yapılır.")).toBe("Dişi çektirdiniz, sonra iyileşince implant yapılır.");
    expect(spoken("Dolgu yapıldı. İçtiğinizde ise sızı olabilir.")).toBe("Dolgu yapıldı. İçtiğinizde sızı olabilir.");
    // Second review of PR #343: the semicolon is turned first, so what follows it is a sentence of its own.
    expect(spoken("Hassasiyet birkaç gün sürer; iyileşince ise kendiliğinden geçer.")).toBe("Hassasiyet birkaç gün sürer. İyileşince kendiliğinden geçer.");
    // On screen the semicolon stays, and so does what follows it.
    expect(trSpokenRepair("Birkaç gün sürer; iyileşince ise geçer.", "tr")).toBe("Birkaç gün sürer; iyileşince ise geçer.");
    expect(spoken("Önce temizlenir, ardından ise cilalanır.")).toBe("Önce temizlenir, ardından cilalanır.");
  });

  it("every legitimate 'ise' stays: after a noun, as a condition, as the verb of a time", () => {
    for (const ok of [
      // The golden reference tr-aligner-drinks.
      "Şekerli ya da asitli bir içecek ise plağın altında kalır ve dişe uzun süre temas eder.",
      "Kuron ise dişi dıştan sararak korur.",
      "Süt dişleri ise altı yaş civarında dökülmeye başlar.",
      // The briefs' own closing shape.
      "Sızı dakikalarca sürüyor ise hekiminize gösterin.",
      "Ağrı şiddetli ise hekiminize gösterin.",
      // "If it is in the afternoon", "if it is early", "if it is thin", a noun that ends like a converb.
      "Randevunuz öğleden sonra ise hafif bir şey yiyin.",
      "Randevunuz yemekten önce ise dişlerinizi fırçalayıp gelin.",
      "Randevunuz erken ise kahvaltıyı hafif tutun.",
      "Mine ince ise diş daha kolay sızlar.",
      "Asıl etken ise şekerin dişte kalma süresidir.",
      // Review of PR #343: "ise" is the verb of the condition; dropping it drops the condition.
      "Eğer ağrı ısırınca ise çatlak olabilir.",
      "Ağrı yalnızca soğuk bir şey içtiğinizde ise bu çoğu zaman hassasiyettir.",
      "Sızı sadece yemek yerken ise o dişi hekiminize gösterin.",
      "Kanama yalnızca fırçalarken ise fırçanızı yumuşağıyla değiştirin.",
      "Şişlik sabah uyandığınızda ise gece diş sıkıyor olabilirsiniz.",
      // Second review of PR #343: after a comma, when the clause before it is a condition, this is the second condition.
      "Ağrı sürekliyse bekleyin, ısırınca ise hekiminize gösterin.",
      "Sızı kendiliğinden başlıyorsa sinir etkilenmiş olabilir, ısırınca ise çatlak olabilir.",
      // Never with "eğer", wherever the converb stands.
      "Eğer ısırınca ise ağrı, çatlak olabilir.",
      // Not at the start of its clause: left for the reviewers (KM-169), since a pattern cannot tell it from the above.
      "Plak takılıyken ise yalnızca su için.",
      "Soğuk bir şey içtiğinizde ise sızı artar.",
    ])
      expect(spoken(ok), ok).toBe(ok);
  });
});

describe("KM-176: 'sert çiğnemeyin' and 'çiğnemeyi denemeyin'", () => {
  it("both shoot-card lines are repaired in code", () => {
    expect(spoken(CARD_SERT)).toBe("Sert bir şey çiğnemeyin");
    expect(spoken(CARD_DENE)).toBe("Bu sürede sert yiyecekleri çiğnemeyin.");
    expect(spoken("O tarafla sert çiğnemeyiniz.")).toBe("O tarafla sert bir şey çiğnemeyiniz.");
    expect(spoken("Buz ısırmayı denemeyin.")).toBe("Buz ısırmayın.");
    expect(spoken("İlk gün sıcak çay içmeyi denemeyiniz.")).toBe("İlk gün sıcak çay içmeyiniz.");
    // Idempotent.
    for (const t of [CARD_SERT, CARD_DENE, ISE, REVIEWER]) expect(spoken(spoken(t)), t).toBe(spoken(t));
  });

  it("good Turkish next to it is not touched", () => {
    for (const ok of [
      "O tarafla sert bir şey çiğnemeyin.",
      "O taraftan sert şey çiğnemeyin.",
      "Sert fırçalamayın, yumuşak fırça kullanın.",
      "Beklerken: sert ısırmayın, temiz tutun, sigaradan uzak durun.",
      "Sert çiğnenen yiyecekleri birkaç gün erteleyin.",
      "Geçici dolguyu evde kendiniz çıkarmayı denemeyin.",
      "Düşen kuronu yapıştırmayı denemeyin.",
      // Review of PR #343: an object is already there, so "sert" is how; "bir şey" would break the sentence.
      "Sakızı sert çiğnemeyin.",
      "Lokmayı o tarafta sert çiğnemeyin.",
      "Etleri sert çiğnemeyin, çeneniz yorulur.",
      "Yemeği acele etmeden, çok sert çiğnemeden yiyin.",
      "Sert çiğnemesi zor yiyeceklerden uzak durun.",
      "Bir hafta kahve içmemeyi deneyin.",
    ]) {
      expect(spoken(ok), ok).toBe(ok);
      // Second review of PR #343: correct Turkish is never sent back either, by a slip or by a rule.
      expect(slipCodes(ok), ok).toEqual([]);
      expect(hard({ narration: ok, screen: [ok], caption: ok }), ok).toEqual([]);
    }
    // After "o tarafta / o taraftan" the bare order is repaired like after "o tarafla"; a list after a colon too.
    expect(spoken("İlk hafta o tarafta sert çiğnemeyin.")).toBe("İlk hafta o tarafta sert bir şey çiğnemeyin.");
    expect(spoken("Beklerken: sert çiğnemeyin.")).toBe("Beklerken: sert bir şey çiğnemeyin.");
    expect(spoken("Dolgudan sonra iki gün o tarafla sert çiğnemeyin.")).toBe("Dolgudan sonra iki gün o tarafla sert bir şey çiğnemeyin.");
    expect(spoken("Dolgu yapıldı. Sert çiğnemeyin.")).toBe("Dolgu yapıldı. Sert bir şey çiğnemeyin.");
    // Second review of PR #343: the order anywhere in its sentence; the object is looked for in its own clause only.
    for (const [bad, good] of [
      ["Birkaç gün sert çiğnemeyin.", "Birkaç gün sert bir şey çiğnemeyin."],
      ["Dolgudan sonra birkaç gün o tarafla sert çiğnemeyin.", "Dolgudan sonra birkaç gün o tarafla sert bir şey çiğnemeyin."],
      ["Kalıcı dolgu yapılana kadar o tarafla sert çiğnemeyin.", "Kalıcı dolgu yapılana kadar o tarafla sert bir şey çiğnemeyin."],
      ["Dişi yormayın, o tarafla sert çiğnemeyin.", "Dişi yormayın, o tarafla sert bir şey çiğnemeyin."],
      ["Akşamları o tarafla sert çiğnemeyin.", "Akşamları o tarafla sert bir şey çiğnemeyin."],
      ["İyileşirken sert çiğnemeyin.", "İyileşirken sert bir şey çiğnemeyin."],
      ["Geçici dolgu düşmesin, sert çiğnemeyin.", "Geçici dolgu düşmesin, sert bir şey çiğnemeyin."],
    ]) {
      expect(spoken(bad), bad).toBe(good);
      // Where no repair has run, it is a soft slip with the wording, never a rule.
      expect(slipCodes(bad), bad).toEqual(["tr_sert_cignemek"]);
      expect(slipCodes(good), good).toEqual([]);
      expect(hard({ narration: bad, screen: [bad], caption: bad }), bad).toEqual([]);
    }
  });

  it("the dotted capital is read (JavaScript's /i does not fold it), and a line in capitals is left alone", () => {
    expect(spoken("İçmeyi denemeyin.")).toBe("İçmeyin.");
    expect(spoken("Isırmayı denemeyin.")).toBe("Isırmayın.");
    expect(slipCodes("İçmeyi denemeyin.")).toEqual(["tr_sert_cignemek"]);
    // Second review of PR #343: these came out as "ÇİĞNEmEyın" and "SERT bir şey ÇİĞNEMEYİN".
    for (const caps of ["ÇİĞNEMEYİ DENEMEYİN", "SERT ÇİĞNEMEYİN", "O TARAFLA SERT ÇİĞNEMEYİN.", "ISIRMAYI DENEMEYİNİZ"]) {
      expect(spoken(caps), caps).toBe(caps);
      expect(slipCodes(caps), caps).toEqual([]);
    }
  });

  it("KM-176 is never a rule: no script, caption or card is sent back or rejected for it", () => {
    expect(WORKER_KNOWN_RULES.some((r) => r.id === "KM-176" || r.code === "tr_sert_cignemek")).toBe(false);
    for (const line of ["İyileşirken sert çiğnemeyin.", CARD_DENE, "Sakızı sert çiğnemeyin.", "Birkaç gün sert çiğnemeyin."]) {
      expect(hard({ caption: line, narration: line, screen: [line] }, "tr", "Kuron dişi korur."), line).toEqual([]);
      expect(scriptProblems(asPlan(planWith({ cta: line })), TR_CLINIC, { openers: [], closings: [] }).join("\n"), line).not.toMatch(/KM-176/);
    }
    // The narration and the cards: a first-draft note, where a repair could not run.
    expect(softScriptProblems(asPlan(planWith({ cta: "Birkaç gün sert çiğnemeyin." })), TR_CLINIC).join("\n")).toMatch(/KM-176/);
    expect(softScriptProblems(asPlan(planWith({ cta: "Sakızı sert çiğnemeyin." })), TR_CLINIC).join("\n")).not.toMatch(/KM-176/);
    expect(voiceSlips("Birkaç gün sert çiğnemeyin.", VOICE).join(" ")).toMatch(/KM-176/);
  });

  it("a card with both lines comes out repaired and passes the card's net, instead of using up its one retry", () => {
    const card: ShootCard = { opening: CROWN.hook, points: [CARD_SERT, CARD_DENE], closing: "Kuron takılana kadar o tarafla sert çiğnemeyin.", avoid: ["Söz vermeyin"], setup: ["Dikey çekin"], minutes: 2 };
    const script = `${GOOD_NARRATION}\nBu sürede sert yiyecekleri o tarafla çiğnemeyin.`;
    // Not checked on the card at all: the repair alone runs there.
    expect(shootCardProblems(card, script, TR_CLINIC).join("\n")).not.toMatch(/KM-176/);
    const fixed = withSpokenCard(card, "tr");
    expect(fixed.points).toEqual(["Sert bir şey çiğnemeyin", "Bu sürede sert yiyecekleri çiğnemeyin."]);
    expect(fixed.closing).toBe("Kuron takılana kadar o tarafla sert bir şey çiğnemeyin.");
    expect(shootCardProblems(fixed, script, TR_CLINIC)).toEqual([]);
    // Another language's card is the same object.
    expect(withSpokenCard(card, "en")).toEqual(card);
  });

  it("the card writer is told, in Türkiye only, and inside its budget", () => {
    expect(shootCardSystem("TR")).toMatch(/never "sert çiğnemeyin"/);
    expect(shootCardSystem("TR")).toMatch(/never a clipped note or label/);
    expect(shootCardSystem("US")).toMatch(/never a clipped note or label/);
    expect(shootCardSystem("US")).not.toMatch(/çiğne/);
    expect(shootCardSystem("TR").length).toBeLessThanOrEqual(3300);
  });
});

describe("KM-177: asking the viewer what they have just seen", () => {
  it("the opening that shipped is a slip", () => {
    expect(slipCodes(MIRROR)).toEqual(["tr_gordugunu_sormak"]);
    expect(slipCodes("Aynaya baktınız ve diş etiniz kanıyor mu?")).toEqual(["tr_gordugunu_sormak"]);
    expect(voiceSlips(MIRROR, VOICE).join(" ")).toMatch(/KM-177/);
    expect(trSpokenSlips(MIRROR)[0].fix).toMatch(/as a statement/);
  });

  it("real questions and moments pass, the golden references' own among them", () => {
    for (const ok of [
      "Soğuk su içince dişiniz bir an sızlıyor mu?",
      "Beyazlatmadan sonra dişleriniz sızlıyor mu?",
      "Şeffaf plakla çay içtiniz, plak sarardı mı?",
      "Şeffaf plakla çay içtiniz ve plak sarardı mı?",
      "Çocuğunuz akşam dişini fırçaladı, sonra bir bardak süt mü istedi?",
      "Diş taşı temizliği dişleri aşındırır mı?",
      "Fırçalarken kanama mı oluyor?",
      "Sabah aynaya baktınız mı?",
      "Dişinizde bir leke fark ettiniz, çürük mü?",
      // Review of PR #343: looking cannot answer these.
      "Dişinizde koyu bir leke gördünüz, çürük başlamış mı?",
      "Diş etinizin çekildiğini fark ettiniz, bu ilerliyor mu?",
      "Aynaya baktınız, peki bu şişlik geçiyor mu?",
      // The statement the fix asks for.
      "Sabah aynaya baktınız, yanağınız şişmiş.",
      "İmplantın ertesi günü yanağınız şiştiyse şaşırmayın.",
    ])
      expect(slipCodes(ok), ok).toEqual([]);
  });
});

describe("KM-178: a closing that only repeats a fact", () => {
  it("the closing that shipped is seen, and asked for once as a tip", () => {
    expect(trBareFactClosing(BARE_FACT)).toBe(true);
    expect(trBareFactClosing("Asıl neden şekerdir.")).toBe(true);
    expect(trBareFactClosing("Aşınan mine değil.")).toBe(true);
    const soft = softScriptProblems(asPlan(planWith({ cta: BARE_FACT })), TR_CLINIC);
    expect(soft.join("\n")).toMatch(/closing "Giden şey diş taşıdır\." only states a fact .*KM-178/);
    // Never a hard problem: a closing a pattern misjudges cannot cost the video.
    expect(scriptProblems(asPlan(planWith({ cta: BARE_FACT })), TR_CLINIC, { openers: [], closings: [] }).join("\n")).not.toMatch(/KM-178/);
  });

  it("a tip passes, in every shape the reviewed closings use", () => {
    for (const ok of [
      "Kanıyor diye fırçalamayı bırakmayın.",
      "Beklerken: sert ısırmayın, temiz tutun, sigaradan uzak durun.",
      "Ekşi yiyecek ve içeceklere de ara verin.",
      "İyileşme boyunca sigaradan uzak durun.",
      "Ağzınızı suyla çalkalayıp plağı geri takın.",
      "Yedi yaşına kadar fırçalamaya siz yardım edin.",
      GOOD_CTA,
      "Sert fırçalamayın, yumuşak fırça kullanın.",
      "Akşam fırçasından sonra da yalnızca tükürüp bırakın.",
      "Sakız çiğnemeyin; geçici dolguyu yerinden oynatabilir.",
      // An infinitive as the advice, "yeter", a long sentence, a question.
      "Köpüğü tükürmek yeterlidir.",
      // Review of PR #343: "şart", "gerek" with their endings, and "not a reason to stop".
      "Diş ipi her akşam şarttır.",
      "Kontrol altı ayda bir gereklidir.",
      "Kanama fırçayı bırakma nedeni değil.",
      "Günde iki fırça yeterlidir.",
      "Fırçalamayı bırakmamak en doğrusudur.",
      "Beyazlatmadan sonraki ilk iki gün koyu içeceklere ara verme zamanıdır.",
    ])
      expect(trBareFactClosing(ok), ok).toBe(false);
    // Informal address: a causative order ends the same way.
    expect(trBareFactClosing("Diş taşını temizlettir.", "informal")).toBe(false);
    expect(softScriptProblems(asPlan(planWith()), TR_CLINIC).join("\n")).not.toMatch(/KM-17\d/);
    // Another language is never read as Turkish.
    expect(softScriptProblems(asPlan(planWith({ cta: BARE_FACT })), { language: "en", country: "US" }).join("\n")).not.toMatch(/KM-178/);
  });

  it("the Turkish closing guide and the takeaway move say so, and still say everything they said", () => {
    expect(ctaGuide("TR")).toMatch(/only states a fact the body already gave is not a tip \(KM-178\)/);
    expect(ctaGuide("US")).not.toMatch(/KM-178/);
    const move = closingMoves("TR", "tr").find((m) => m.startsWith("the one thing to remember"))!;
    expect(move).toMatch(/what the viewer does, keeps doing or avoids/);
    expect(move).toMatch(/as a plain statement, never opened with "in short"/);
    expect(closingMoves("US", "en").join("\n")).not.toMatch(/KM-178/);
  });
});

describe("KM-179: a reviewer's written wording (a semicolon, two qualifiers) in a spoken video", () => {
  it("a semicolon in the narration becomes a full stop, and the stiff double qualifier is a slip", () => {
    expect(spoken(REVIEWER)).toBe("Giden şey diş taşıdır, mineyi değil. O yüzden doğru yapıldığında genellikle aşınmaya yol açmaz.");
    expect(spoken("Bu arada sakız da çiğnemeyin; yapışıp dolguyu yerinden oynatabilir.")).toBe("Bu arada sakız da çiğnemeyin. Yapışıp dolguyu yerinden oynatabilir.");
    expect(spoken("İlk gün ılık için; ikinci gün normale dönün;")).toBe("İlk gün ılık için. İkinci gün normale dönün.");
    expect(spoken("Bir iki gün; 3 günü geçerse gösterin.")).toBe("Bir iki gün. 3 günü geçerse gösterin.");
    expect(slipCodes(spoken(REVIEWER))).toEqual(["tr_cifte_kayit"]);
    expect(voiceSlips(spoken(REVIEWER), VOICE).join(" ")).toMatch(/KM-179/);
    // On screen a semicolon is punctuation a reader sees; only the narration is spoken.
    expect(trSpokenRepair("Sakız çiğnemeyin; geçici dolguyu yerinden oynatabilir.", "tr")).toBe("Sakız çiğnemeyin; geçici dolguyu yerinden oynatabilir.");
  });

  it("one qualifier is how a dentist says it", () => {
    for (const ok of [
      "Diş taşı temizliği genellikle mineyi aşındırmaz.",
      "Doğru yapıldığında beyazlatma mineye zarar vermez.",
      "Kanama da genellikle bir iki haftada azalır.",
      "Doğru yapıldığında hassasiyet birkaç gün sürebilir.",
      // Review of PR #343: two claims, one qualifier each.
      "Doğru yapıldığında beyazlatma mineye zarar vermez, hassasiyet de genellikle birkaç günde geçer.",
      "Doğru yapıldığında mineye zarar vermez ve hassasiyet genellikle birkaç günde geçer.",
    ])
      expect(slipCodes(ok), ok).toEqual([]);
  });

  it("a reviewer's replacement reaches the reviser in spoken form; the quoted line stays verbatim", () => {
    const fix = `"Diş taşı temizliği mineyi aşındırmaz; güvenlidir.": absolute claim → ${REVIEWER}`;
    const [out] = spokenFixes([fix], "tr");
    expect(out).toBe(`"Diş taşı temizliği mineyi aşındırmaz; güvenlidir.": absolute claim → ${spoken(REVIEWER)}`);
    expect(out.slice(out.lastIndexOf("→"))).not.toContain(";");
    // A fix with no replacement, and another language's fix, are untouched.
    expect(trSpokenFix('remove or reword "garanti" (guarantee; absolute)', "tr")).toBe('remove or reword "garanti" (guarantee; absolute)');
    expect(spokenFixes(['"x": y → Rinse with water; then wait.'], "en")).toEqual(['"x": y → Rinse with water; then wait.']);
    // Review of PR #343: the reviewer's own English is not Turkish text ("; if unsure" came out as ". İf unsure").
    expect(trSpokenFix('"Aşındırmaz.": absolute → say "Genellikle aşındırmaz; mine korunur."; if unsure, drop the claim', "tr")).toBe(
      '"Aşındırmaz.": absolute → say "Genellikle aşındırmaz. Mine korunur."; if unsure, drop the claim',
    );
    expect(trSpokenFix('"x": y → remove the claim; if unsure, keep only the first sentence', "tr")).toBe('"x": y → remove the claim; if unsure, keep only the first sentence');
    // Second review of PR #343: a quote after "not" is what not to say, and stays as the reviewer wrote it.
    expect(trSpokenFix('"x": y → say "Sert bir şey çiğnemeyin.", not "Sert çiğnemeyin; yoksa kırılır."', "tr")).toBe('"x": y → say "Sert bir şey çiğnemeyin.", not "Sert çiğnemeyin; yoksa kırılır."');
    expect(trSpokenFix('"x": y → use "Birkaç gün sert çiğnemeyin." instead of the promise', "tr")).toBe('"x": y → use "Birkaç gün sert bir şey çiğnemeyin." instead of the promise');
    // English is read from how an instruction is worded, not from "not" or "say" alone: this is Turkish with a loan word.
    expect(trSpokenFix('"x": y → Not: ilk gün ılık için; ikinci gün normale dönün.', "tr")).toBe('"x": y → Not: ilk gün ılık için. İkinci gün normale dönün.');
    // A semicolon before a quote or a bracket: the next sentence still starts with a capital.
    expect(spoken('Hekim şunu söyler; "ilk gün ılık için".')).toBe('Hekim şunu söyler. "İlk gün ılık için".');
    expect(spoken("Bir iki gün sürer; (ılık su iyi gelir).")).toBe("Bir iki gün sürer. (Ilık su iyi gelir).");
  });

  it("the reviser is told which of the reviewer's words not to copy, in Türkiye only", () => {
    const note = calmFixNote([`"Aşındırmaz.": absolute → ${REVIEWER}`], "TR")!;
    expect(note).toMatch(/keep the correction, not those words — keep one qualifier .*\(KM-179\)/);
    expect(note).toMatch(/as one short spoken sentence in everyday words, with at most one qualifier and no semicolon/);
    const diye = calmFixNote([`"Sert çiğneyin.": wrong → ${DIYE}`], "TR")!;
    expect(diye).toMatch(/\(KM-173\)/);
    expect(calmFixNote([`"x": y → Usually fine; when done properly it rarely wears enamel.`], "US")!).not.toMatch(/semicolon|KM-179/);
  });

  it("the compliance reviewer is asked for a spoken fix, inside its budget, and flags nothing more for it", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.resetModules();
    const week = await import("./week.js");
    const adapter = await import("../lib/claude-chat.js");
    const fake = fakeClaude(adapter.requestText);
    await week.produceVideo({ client: adapter.claudeChatClient(fake.api) }, { ...TR_CLINIC, country: "US", language: "en" }, CROWN, new Set(), { openers: [], closings: [] }).catch(() => undefined);
    const system = fake.sent.find((s: Sent) => s.agent === "compliance")!.system;
    // 2026-12-10 (script guidance): "one short sentence" chopped speech; a fix is now about as long as the sentence it replaces.
    expect(system).toMatch(/a spoken sentence in everyday words, about as long as the one it replaces.*changing only the words that are the problem, with at most one qualifier .* and no semicolon/);
    expect(system.length).toBeLessThanOrEqual(3700);
    // The list of what to flag is untouched: the new line is about the form of a fix.
    expect(system).toMatch(/Only flag what a regulator would actually object to\./);
    vi.unstubAllEnvs();
    vi.resetModules();
  });
});

// ---------------------------------------------------------------------------

describe("the narrator's one extra pass (success and failure)", () => {
  it("success: a narration with a slip is rewritten once, and the cleaner one is kept", async () => {
    const bad = GOOD_NARRATION.replace("Kuron takılana kadar o tarafla sert bir şey ısırmayın", "Kuron takılmadı diye o tarafla sert bir şey ısırmayın");
    expect(voiceSlipExcess(bad, VOICE)).toBe(1);
    const asked: string[] = [];
    const out = await smootherVoice(bad, async (fix) => (asked.push(fix), GOOD_NARRATION), VOICE);
    expect(out).toBe(GOOD_NARRATION);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/KM-173/);
  });

  it("failure: a rewrite that keeps the slip, or fails, leaves the narration as it was and costs nothing more", async () => {
    const bad = `${MIRROR} ${GOOD_NARRATION}`;
    let calls = 0;
    expect(await smootherVoice(bad, async () => (calls++, bad), VOICE)).toBe(bad);
    expect(await smootherVoice(bad, async () => (calls++, Promise.reject(new Error("api down"))), VOICE)).toBe(bad);
    expect(calls).toBe(2);
    // A clean narration is not sent anywhere.
    expect(await smootherVoice(GOOD_NARRATION, async () => (calls++, "x"), VOICE)).toBe(GOOD_NARRATION);
    expect(calls).toBe(2);
  });
});

describe("through produceVideo (the real Claude adapter, a scripted fake API)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  const COPY = { caption: "Kanal tedavisinden sonra arka dişte çoğu zaman çok madde kaybı olur, kuron da dişi dıştan sararak korur.", hashtags: ["dişhekimi", "izmir", "kanaltedavisi"] };
  const CARD = { opening: CROWN.hook, points: ["Kanallar temizlenir, doldurulur ve kapatılır.", "Kuron dişi dıştan sararak korur."], closing: "Kuron takılana kadar o tarafla sert çiğnemeyin.", avoid: ["Söz vermeyin"], setup: ["Dikey çekin"], minutes: 2 };

  async function run(script: Parameters<typeof fakeClaude>[1]) {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.resetModules();
    const week = await import("./week.js");
    const adapter = await import("../lib/claude-chat.js");
    const fake = fakeClaude(adapter.requestText, { copywriter: [COPY], "shoot-card-from-script": [CARD], ...script });
    const logs: { msg: string; extra?: Record<string, unknown> }[] = [];
    const pkg = await week.produceVideo({ client: adapter.claudeChatClient(fake.api), log: (msg, extra) => logs.push({ msg, extra }) }, TR_CLINIC, CROWN, new Set(), { openers: [], closings: [] });
    const of = (agent: string) => fake.sent.filter((s: Sent) => s.agent === agent);
    return { pkg, logs, of };
  }

  it("the reference plan is ready on its first draft, with one narrator call (the new checks cost a good video nothing)", async () => {
    const { pkg, of } = await run({ planner: [planWith()], narrator: [{ text: GOOD_NARRATION }] });
    expect(pkg.status).toBe("ready");
    if (pkg.status !== "ready") return;
    expect(pkg.plan.voiceover?.text).toBe(GOOD_NARRATION);
    expect(of("planner")).toHaveLength(1);
    expect(of("narrator")).toHaveLength(1);
    // The card's clipped closing was repaired, not sent back: one card call.
    expect(of("shoot-card-from-script")).toHaveLength(1);
    expect(pkg.shootCard?.closing).toBe("Kuron takılana kadar o tarafla sert bir şey çiğnemeyin.");
  });

  it("repairs: 'ise', 'sert çiğnemeyin' and a semicolon are put right in code, with no extra draft and no extra call", async () => {
    const narration = GOOD_NARRATION.replace("kuron da onu dıştan sararak korur.", "takılınca ise kuron onu dıştan sararak korur.").replace(
      "ısırmayın, çünkü kırılan diş",
      "ısırmayın; kırılan diş",
    );
    expect(narration).toMatch(/takılınca ise/);
    expect(narration).toMatch(/;/);
    const { pkg, of } = await run({
      planner: [planWith({ statement: "Takılınca ise kuron dişi sararak kırılmaya karşı korur.", cta: "Kuron takılana kadar o tarafla sert çiğnemeyin." })],
      narrator: [{ text: narration }],
    });
    expect(pkg.status).toBe("ready");
    if (pkg.status !== "ready") return;
    const lines = screenLines(pkg.plan.scenes as unknown as RubricScene[]);
    expect(lines).toContain("Takılınca kuron dişi sararak kırılmaya karşı korur.");
    expect(lines).toContain("Kuron takılana kadar o tarafla sert bir şey çiğnemeyin.");
    const text = pkg.plan.voiceover!.text;
    expect(text).not.toMatch(/;|\sise\s/);
    expect(text).toMatch(/kırılabilir, takılınca kuron onu dıştan sararak korur\./);
    expect(text).toMatch(/ısırmayın\. Kırılan diş her zaman kurtarılamaz\./);
    expect(lengthProblem(text, "tr")).toBeUndefined();
    expect(of("planner")).toHaveLength(1);
    expect(of("narrator")).toHaveLength(1);
  });

  it("a slip: the narrator is asked once and the clean narration ships (success)", async () => {
    const bad = GOOD_NARRATION.replace("Kuron takılana kadar o tarafla", "Kuron takılmadı diye o tarafla");
    const { pkg, of } = await run({ planner: [planWith()], narrator: [{ text: bad }, { text: GOOD_NARRATION }] });
    expect(pkg.status).toBe("ready");
    if (pkg.status !== "ready") return;
    expect(pkg.plan.voiceover?.text).toBe(GOOD_NARRATION);
    expect(of("narrator")).toHaveLength(2);
    expect(of("narrator")[1].user).toMatch(/KM-173/);
    expect(of("planner")).toHaveLength(1);
  });

  it("a slip the writers keep never costs the video: asked once more on the first draft, then the reviewers judge (failure)", async () => {
    const bad = GOOD_NARRATION.replace("Kuron takılana kadar o tarafla", "Kuron takılmadı diye o tarafla");
    const { pkg, of, logs } = await run({ planner: [planWith()], narrator: [{ text: bad }] });
    expect(pkg.status).toBe("ready");
    // The first draft goes back once with the note; the second is reviewed as it is.
    expect(of("planner")).toHaveLength(2);
    expect(of("planner")[1].user).toMatch(/KM-173/);
    expect(logs.filter((l) => l.msg === "script structure")).toHaveLength(1);
    // Two drafts, each one narration and one extra pass: bounded.
    expect(of("narrator")).toHaveLength(4);
    expect(of("compliance").length).toBeGreaterThanOrEqual(1);
  });

  it("a compliance fix written with a semicolon reaches the reviser without it, and the revised script ships", async () => {
    const { pkg, of } = await run({
      planner: [planWith()],
      narrator: [{ text: GOOD_NARRATION }],
      compliance: [{ verdict: "revise", issues: [{ quote: "Kuron dişi sararak kırılmaya karşı korur.", problem: "absolute effect claim", fix: "Kuron dişi sarar; doğru yapıldığında genellikle kırılmaya karşı korumaya yardımcı olur." }] }, { verdict: "pass", issues: [] }],
    });
    expect(pkg.status).toBe("ready");
    const second = of("planner")[1].user;
    expect(second).toMatch(/→ Kuron dişi sarar\. Doğru yapıldığında genellikle kırılmaya karşı korumaya yardımcı olur\./);
    expect(second).toMatch(/"Kuron dişi sararak kırılmaya karşı korur\.": absolute effect claim/);
    expect(second).toMatch(/keep the correction, not those words .*\(KM-179\)/);
    expect(second.slice(second.indexOf("A compliance or clinical reviewer required"))).not.toContain(";");
    // The narrator is given the same spoken fix.
    expect(of("narrator").at(-1)!.user).toMatch(/→ Kuron dişi sarar\. Doğru yapıldığında/);
  });
});

// ---------------------------------------------------------------------------

describe("the writers are told up front (prompts)", () => {
  it("the Turkish brief names the patterns; another language's brief does not carry them", () => {
    const tr = scriptBriefParts(TR_CLINIC, CROWN);
    expect(tr.clinic).toMatch(/Spoken Turkish, on the cards and in the narration \(KM-173 to KM-179\)/);
    for (const said of ['"-ene kadar"', "planlamadıysak", '"sert bir şey çiğnemeyin"', "what they have just seen", "no semicolon in the narration"]) expect(tr.clinic, said).toContain(said);
    // In the cached clinic part (the same for every video of the week), never in the video part.
    expect(tr.video).not.toMatch(/KM-173/);
    const us = scriptBriefParts({ ...TR_CLINIC, country: "US", language: "en" }, CROWN);
    expect(us.clinic + us.video).not.toMatch(/KM-173|planlamadıysak/);
  });

  it("the Turkish cue says the same in Turkish, and no longer asks for what code now does", () => {
    const cue = SPOKEN_CUES.tr;
    for (const said of ['"takılmadı diye" değil "takılana kadar"', '"planlamadıysak"', "az önce gördüğünü sormayın", "noktalı virgül yok"]) expect(cue, said).toContain(said);
    expect(cue).not.toMatch(/sert çiğnemeyin/);
  });

  it("the Turkish reference narrations carry no semicolon for the narrator to copy", () => {
    for (const e of EXAMPLES.filter((x) => x.language === "tr")) expect(e.narration, e.id).not.toContain(";");
  });
});

// ---------------------------------------------------------------------------

describe("nothing that was reviewed or shipped is touched", () => {
  type Sc = RubricScene;
  type Pub = { id: string; status: string; language: string; narration?: string; scenes?: Sc[]; known?: string[] };
  const golden = loadGolden("tr").topics.map((t) => ({ id: `golden:${t.id}`, scenes: t.reference.scenes as Sc[], narration: t.reference.narration }));
  const examples = EXAMPLES.filter((e) => e.language === "tr").map((e) => ({ id: `example:${e.id}`, scenes: e.scenes as unknown as Sc[], narration: e.narration }));
  const rewrites = (fixture("tr-rewrites-2026-12-03.json") as { slug: string; scenes: Sc[]; narration: string }[]).map((r) => ({ id: `rewrite:${r.slug}`, scenes: r.scenes, narration: r.narration }));
  const reviewed = [...golden, ...examples, ...rewrites];

  it("covers the eight golden references, the two reference narrations and the three reviewed rewrites", () => {
    expect(golden).toHaveLength(8);
    expect(examples).toHaveLength(2);
    expect(rewrites).toHaveLength(3);
  });

  it.each(reviewed.map((r) => [r.id, r] as const))("%s: no slip, no repair, no closing note, no new soft problem", (_id, r) => {
    const lines = screenLines(r.scenes);
    expect(trSpokenSlips([...lines, r.narration].join("\n"))).toEqual([]);
    expect(voiceSlips(r.narration, VOICE).join(" ")).not.toMatch(/KM-17\d/);
    expect(spoken(r.narration)).toBe(r.narration);
    for (const l of lines) expect(trSpokenRepair(l, "tr"), l).toBe(l);
    expect(trBareFactClosing(r.scenes.find((s) => s.kind === "cta")?.text)).toBe(false);
    const plan = { title: r.id, aspect: "9:16", scenes: r.scenes.map((s) => ({ ...s, seconds: 4 })), voiceover: { text: r.narration, voice: "nova" } } as unknown as ScenePlan;
    expect(withSpokenRepairs(plan, "tr")).toBe(plan);
    expect(softScriptProblems(plan, TR_CLINIC).join("\n")).not.toMatch(/KM-17\d/);
    expect(hard({ screen: lines, narration: r.narration })).toEqual([]);
  });

  it("the published Turkish samples: no slip and no card repair (their semicolons are in narrations that shipped before the rule)", () => {
    const published = (fixture("published-samples.json") as Pub[]).filter((p) => p.language === "tr" && p.status === "published");
    expect(published.length).toBeGreaterThanOrEqual(3);
    for (const p of published) {
      const lines = screenLines(p.scenes ?? []);
      expect(trSpokenSlips([...lines, p.narration ?? ""].join("\n")), p.id).toEqual([]);
      for (const l of lines) expect(trSpokenRepair(l, "tr"), l).toBe(l);
    }
  });

  it("every other language is left exactly as it was", () => {
    for (const l of ["en", "de"] as const)
      for (const t of loadGolden(l).topics) {
        const plan = { title: t.id, aspect: "9:16", scenes: t.reference.scenes, voiceover: { text: `${t.reference.narration}; and so on.`, voice: "nova" } } as unknown as ScenePlan;
        expect(withSpokenRepairs(plan, l)).toBe(plan);
        expect(trSpokenSlips(t.reference.narration, l)).toEqual([]);
      }
    for (const e of EXAMPLES.filter((x) => x.language !== "tr")) {
      expect(trSpokenRepair(e.narration, e.language, { semicolon: true }), e.id).toBe(e.narration);
      expect(trSpokenSlips(e.narration, e.language), e.id).toEqual([]);
    }
    expect(trSpokenSlips(DIYE, "en")).toEqual([]);
    expect(trBareFactClosing(undefined)).toBe(false);
  });
});

// ---------------------------------------------------------------------------

describe("review of PR #343: the paths the repair did not reach", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("a caption with the calque is repaired before its check, so it cannot reject the video at 'copy'", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.resetModules();
    const week = await import("./week.js");
    const adapter = await import("../lib/claude-chat.js");
    const caption = "Kanal tedavisinden sonra arka dişte çoğu zaman çok madde kaybı olur. Kuron takılana kadar o tarafla sert çiğnemeyin.";
    // Nothing checks a caption for it (second review of PR #343): the repair alone runs.
    expect(week.captionProblems(caption, GOOD_NARRATION, "TR", TR_CLINIC).join("\n")).not.toMatch(/KM-176/);
    const fake = fakeClaude(adapter.requestText, {
      planner: [planWith()],
      narrator: [{ text: GOOD_NARRATION }],
      copywriter: [{ caption, hashtags: ["dişhekimi", "izmir", "kanaltedavisi"] }],
      "shoot-card-from-script": [{ opening: CROWN.hook, points: ["Kanallar temizlenir, doldurulur ve kapatılır.", "Kuron dişi dıştan sararak korur."], closing: GOOD_CTA, avoid: ["Söz vermeyin"], setup: ["Dikey çekin"], minutes: 2 }],
    });
    const pkg = await week.produceVideo({ client: adapter.claudeChatClient(fake.api) }, TR_CLINIC, CROWN, new Set(), { openers: [], closings: [] });
    expect(pkg.status).toBe("ready");
    if (pkg.status !== "ready") return;
    expect(pkg.copy.caption).toContain("o tarafla sert bir şey çiğnemeyin.");
    expect(fake.sent.filter((s: Sent) => s.agent === "copywriter")).toHaveLength(1);
  });

  it("the shoot card is not failed for a soft slip: it says what the approved script says", () => {
    const script = `${GOOD_NARRATION}\n${DIYE}\n${MIRROR}`;
    const card: ShootCard = { opening: MIRROR, points: [DIYE, "Kuron dişi dıştan sararak korur."], closing: GOOD_CTA, avoid: ["Söz vermeyin"], setup: ["Dikey çekin"], minutes: 2 };
    expect(shootCardProblems(card, script, TR_CLINIC).join("\n")).not.toMatch(/KM-17[3479]/);
  });

  it("Turkish as the second language gets the repairs the first language gets", async () => {
    const source = fs.readFileSync(path.join(__dirname, "translate.ts"), "utf8");
    expect(source).toMatch(/withSpokenRepairs\(applyFields\(source\.plan, fitted\), to\.language\)/);
    expect(source).toMatch(/caption: trSpokenRepair\(c\.caption\.trim\(\), to\.language, \{ semicolon: "caption" \}\)/);
    // What that call does to a translated plan, and that an English one is the same object.
    const translated = asPlan(planWith({ cta: "Kuron takılana kadar o tarafla sert çiğnemeyin.", narration: GOOD_NARRATION.replace("ısırmayın, çünkü", "ısırmayın; çünkü") }));
    const out = withSpokenRepairs(translated, "tr");
    expect(screenLines(out.scenes as unknown as RubricScene[])).toContain("Kuron takılana kadar o tarafla sert bir şey çiğnemeyin.");
    expect(out.voiceover?.text).toBe(GOOD_NARRATION.replace("ısırmayın, çünkü", "ısırmayın. Çünkü"));
    expect(softScriptProblems(translated, TR_CLINIC).join("\n")).toMatch(/KM-176/);
    expect(softScriptProblems(out, TR_CLINIC).join("\n")).not.toMatch(/KM-176/);
    expect(withSpokenRepairs(translated, "en")).toBe(translated);
  });
});
