/**
 * The second paid Turkish sample run on main (e8548ee, 2026-12-07, after PR
 * #343): four golden topics, all ready, and the editor still heard a
 * translation and a card read aloud (docs/KNOWN_MISTAKES.md KM-180 to
 * KM-191). Every line below is verbatim from that run's report. Each is
 * caught as a SOFT slip (one edit, the better version kept) or repaired in
 * code for free; none is a hard gate, so none can cost a clinic its video.
 * The "better" lines, the golden references, the reference narrations, the
 * reviewed rewrites and the published samples pass untouched.
 * No network and no paid calls: the pipeline tests go through the real Claude
 * adapter with a scripted fake API.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { captionHedging, captionRegister, finalHashtags, trHashtagLetters } from "./copywriter.js";
import { EXAMPLES } from "./examples.js";
import { loadGolden } from "./golden.js";
import { scanWorkerKnownMistakes, scanWorkerSoftMistakes, WORKER_KNOWN_RULES, WORKER_SOFT_RULES } from "./known-mistakes-worker.js";
import { hedgingRule } from "./locale.js";
import { cardsReadAloud, narrationBrief, READ_ALOUD_SHARE, SPOKEN_CUES, voiceSlipExcess, voiceSlips } from "./narrate.js";
import { fakeClaude, type Sent } from "./pipeline-fake.js";
import type { ClinicProfile } from "./profile.js";
import { screenLines, type RubricScene } from "./rubric.js";
import { announcingOpening, englishWordIn, shootCardProblems, shootCardSystem, withSpokenCard, type ShootCard } from "./shoot-card.js";
import type { Topic } from "./strategist.js";
import { trDefinitionOpening, trSpokenFix, trSpokenRepair, trSpokenSlips } from "./tr-spoken.js";
import { calmFixNote, captionProblems, scriptBriefParts, scriptProblems, smootherVoice, softScriptProblems, withSpokenRepairs } from "./week.js";
import { sceneSchema, type ScenePlan } from "../remotion/scene-plan.js";

const fixture = (name: string) => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8")) as unknown;
const VOICE = { language: "tr", address: "formal" as const };
const TR_CLINIC: ClinicProfile = { name: "Örnek Diş Kliniği", city: "İzmir", country: "TR", language: "tr", services: ["Kanal tedavisi", "İmplant"], tone: "warm", address: "formal" };
const soft = (text: string) => [...new Set(scanWorkerSoftMistakes({ narration: text }, "tr").map((h) => h.id))];
const hardIds = (text: string) => [...new Set(scanWorkerKnownMistakes({ narration: text }, "tr", undefined, "TR").map((h) => h.id))];
const slips = (text: string, narration = false) => [...new Set(trSpokenSlips(text, "tr", { narration }).map((s) => s.code))];
const spoken = (text: string) => trSpokenRepair(text, "tr", { semicolon: true });
/** As the caption and the shoot card are repaired. */
const read = (text: string) => trSpokenRepair(text, "tr", { semicolon: "caption" });

// ---------------------------------------------------------------------------
// The run, verbatim (report.md)

const WAIT = {
  screen: [
    "İmplant yapıldı. Diş neden hemen takılmıyor?",
    "Önce implantın kemikle kaynaşması gerekir.",
    "Üç aşama",
    "Vida kemiğe yerleştirilir",
    "Kemikle kaynaşma beklenir",
    "Üstüne diş takılır",
    "Erken yük bindirirseniz: Vida kemiğe tam tutunmadan oynayabilir.",
    "Beklerseniz: Çoğu zaman kemik implantı sarar, diş sağlam oturur.",
    "Bu bekleme çoğu zaman birkaç ay sürer.",
    "Bölgede şişlik giderek artıyor ya da implant oynuyorsa hekiminize gösterin.",
    "Diş takılana kadar, implantlı tarafta sert bir şey çiğnemeyin.",
  ],
  narration:
    "Dişinizin hemen takılmamasına şaşırdınız mı? Çünkü önce implantın kemikle kaynaşması gerekiyor. Sırayla vidayı yerleştiririz, bekleriz, dişi en son takarız. Dişi erkenden zorlarsanız vida kemiğe tam tutunmadan oynayabilir. Beklerseniz çoğu zaman kemik implantı sarar ve diş sağlam oturur. Bu bekleme çoğu zaman birkaç ay sürer. Bölgede şişlik giderek artıyor ya da implant oynuyorsa hekiminize gösterin. Diş takılana kadar, implantlı tarafta sert bir şey çiğnemeyin.",
  caption:
    "İmplant yapıldıktan sonra dişin hemen takılmaması normal bir sürecin parçasıdır: önce implantın kemikle kaynaşması gerekir. 🦷\n\nErken yük bindirirseniz vida kemiğe tam tutunmadan oynayabilir. Beklerseniz çoğu zaman kemik implantı sarar ve diş sağlam oturur.\n\nBölgede şişlik giderek artıyorsa ya da implant oynuyorsa, rutin kontrolünüzü beklemeden kendi hekiminize gösterin. Diş takılana kadar implantlı tarafta sert bir şey çiğnemeyin.",
  card: {
    opening: "İmplant yapıldı, peki diş neden hemen takılmıyor? Bunun nedenini birlikte açıklayalım.",
    points: [
      "Önce implantın kemikle kaynaşması gerekiyor, bu yüzden diş hemen takılmıyor.",
      "Süreç üç aşamada ilerliyor: önce vida kemiğe yerleştirilir, ardından kemikle kaynaşma beklenir ve en son üstüne diş takılır.",
      "Dişi erken yüklerseniz vida kemiğe tam tutunmadan oynayabilir. Beklerseniz çoğu zaman kemik implantı sarar ve diş sağlam oturur.",
      "Bu bekleme çoğu zaman birkaç ay sürer.",
      "Bölgede şişlik giderek artıyorsa ya da implant oynuyorsa, bunu kendi diş hekiminize gösterin.",
    ],
    closing: "Diş takılana kadar, implantlı tarafta sert bir şey çiğnemeyin.",
    avoid: ["Diş ne zaman takılacağına dair kesin bir süre ya da garanti vermek", "Sürenin herkes için birkaç ay olduğunu söylemek"],
    setup: ["Telefonu dikey tutun ve göz hizasında kaydedin."],
    minutes: 2,
  } satisfies ShootCard,
};

const SCALING = {
  screen: [
    "Diş taşı temizliği dişleri aşındırır mı?",
    "Temizlik diş taşını alır, minenizi değil.",
    "Diş taşı: Dişe yapışmış sert tabaka. Temizlikte çıkar.",
    "Diş minesi: Dişin dış yüzü. Yerinde kalır.",
    "Diş taşı diş etini şişirir. Şişlik inince aralar geniş görünür.",
    "Hekiminize gösterin",
    "Kanama günlerce sürüyorsa",
    "Bir diş oynuyorsa",
    "Aralar geniş hissettirse de diş ipiyle temizlemeyi bırakmayın.",
  ],
  narration:
    "Temizlikte çıkan şey mine değil, dişe yapışmış sert tabaka yani diş taşıdır. Dişin dış yüzü olan mine yerinde kalır. Diş taşı diş etini şişirdiği için, taş gidince şişlik iner ve aralar bir süre geniş görünür. Kanama günlerce sürüyorsa ya da bir diş oynuyorsa kontrolü beklemeden kendi hekiminize gösterin. Aralar geniş hissettirse de diş ipiyle temizlemeyi bırakmayın.",
  caption:
    "Diş taşı temizliği diş minesini değil, dişe yapışmış sert tabakayı alır. Aralarda gördüğünüz genişlik çoğunlukla diş etindeki şişliğin inmesiyle ilgilidir.\n\nKanama günlerce sürüyorsa ya da bir dişiniz oynuyorsa, rutin kontrolü beklemeden kendi hekiminize göstermeniz iyi olur.\n\nAralar geniş hissettirse de diş ipiyle temizliğe devam edin 🙂",
  cardOpening: "Diş taşı temizliği dişleri aşındırır mı diye merak ediyorsanız, bu soruyu birlikte açalım.",
};

const WHITENING = {
  screen: [
    "Beyazlatmadan sonra dişleriniz sızlıyor mu?",
    "Jel, dişin iç katmanını geçici olarak uyarır. Sızı genelde birkaç günde geçer.",
    "Yumuşak fırça, hassas dişler için macun.",
    "Normal: Hafif, kısa süreli sızı.",
    "Hekime gösterin: Günler sonra azalmayan ya da artan sızı.",
    "Sızı geçene kadar yumuşak kıllı fırçayla ve hassas dişler macunuyla fırçalayın.",
  ],
  narration:
    "Soğuk suyu içtiniz, diş bir anda sızladı. Beyazlatmada kullanılan jel dişin iç katmanını geçici olarak uyardığı için olur ve sızı çoğu kişide birkaç günde geçer. Hafif, kısa süren sızı normaldir. Ama günler sonra azalmıyorsa ya da artıyorsa dişinizi hekiminize gösterin. Sızı geçene kadar yumuşak kıllı bir fırçayla, hassas dişler için yapılmış macunla fırçalayın.",
  caption:
    "Beyazlatmadan sonraki hafif ve kısa süreli sızı genelde beklenen bir durumdur; çoğu kişide birkaç günde geçer.\n\nSızı günler sonra azalmıyorsa ya da artıyorsa, dişinizi kendi hekiminize göstermeniz gerekir. Beklemeden, bir sonraki rutin kontrole bırakmadan değerlendirilmesi iyi olur.\n\nSızı geçene kadar yumuşak kıllı bir fırça ve hassas dişler için yapılmış macun kullanabilirsiniz. 🦷",
  cardAvoid: 'Sızının herkeste belirli bir sürede kesin olarak geçeceğini söylemeyin; script "çoğu kişide" diyor.',
};

const AFTERCARE = {
  screen: [
    "İmplantın ertesi günü yanağınız şiştiyse şaşırmayın.",
    "Bu, ameliyata verilen olağan bir tepkidir. Yanağınıza dışarıdan soğuk kompres koyun.",
    "Asıl önemli olan, bölgedeki pıhtıyı korumaktır.",
    "İlk 24 saatte pıhtıyı oynatmayın",
    "Şiddetle çalkalamayın",
    "Tükürmeyin",
    "Pipet kullanmayın",
    "Şişlik ilk 2-3 gün artabilir, bu olağandır. 3. günden sonra da artıyorsa hekiminize gösterin.",
    "İlk 24 saat ağzınızı sakin tutun, implant bölgesindeki pıhtı yerinde kalsın.",
  ],
  narration:
    "Uyandınız, yanağınız şişmiş, ama telaşa gerek yok. Bu, ameliyata verilen olağan bir tepki, o yüzden yanağınıza dışarıdan soğuk kompres koyun. Asıl önemlisi, implant bölgesinde oluşan pıhtıyı korumak. Onu oynatmamak için ilk 24 saatte şiddetle çalkalamayın, tükürmeyin, pipet de kullanmayın. Şişlik ilk 2-3 gün artabilir, bu olağandır. Üçüncü günden sonra da artıyorsa hekiminize gösterin. İlk gün ağzınızı sakin tutun ki pıhtı yerinde kalsın.",
  caption:
    "İmplanttan sonraki ilk 24 saatte asıl mesele, implant bölgesindeki pıhtıyı yerinde tutmaktır. Bunun için şiddetle çalkalamamak, tükürmemek ve pipet kullanmamak gerekir.\n\nYanağınızdaki şişlik ameliyata verilen olağan bir tepkidir ve dışarıdan koyacağınız soğuk kompres işinize yarayabilir. Şişlik ilk 2-3 gün artabilir. Üçüncü günden sonra da artmaya devam ediyorsa bunu hekiminize gösterin; rutin kontrolünüzü beklemenize gerek yoktur.",
  hashtags: ["örnekdişkliniği", "implant", "implantsonrasi", "dissagligi", "izmir"],
  cardPoints: [
    "Bu, ameliyata verilen olağan bir tepkidir, bu yüzden yanağınıza dışarıdan soğuk kompres koyabilirsiniz.",
    "Bunun için ilk 24 saat pıhtıyı oynatmamak adına şiddetle çalkalamayın, tükürmeyin ve pipet kullanmayın.",
  ],
};

/** The editor's "Better" versions and what the briefs now offer: all of it has to pass every new check. */
const BETTER = [
  "Aralar geniş gelse de diş ipiyle temizlemeyi bırakmayın.",
  "İlk gün ağzınızı çalkalamayın, tükürmeyin ki pıhtı yerinde kalsın.",
  "Sızı birkaç gün geçtiği hâlde azalmıyorsa dişinizi hekiminize gösterin.",
  "İlk 24 saat ağzınızı çalkalamayın, tükürmeyin, pipet de kullanmayın.",
  "Dişi erken takarsak vida kemiğe tam tutunmadan oynayabilir.",
  "Kaynaşma çoğu zaman birkaç ay sürer.",
  "O tarafta şişlik giderek artıyorsa ya da dişiniz sallanıyorsa hekiminize gösterin.",
  "Şişlik ilk iki üç gün artabilir, bu normal.",
  "Yanağınıza dışarıdan soğuk kompres yapın.",
  "Dişi kaynaşma bitince takarız.",
  "Soğuk su içtiniz, dişiniz bir anda sızladı.",
  "Sızı geçene kadar yumuşak bir fırça ve hassasiyet macunu kullanın.",
  "Önce implantın kemikle kaynaşması gerekiyor.",
];

/** Everything reviewed or shipped in Turkish. */
type Sc = RubricScene;
type Pub = { id: string; status: string; language: string; narration?: string; scenes?: Sc[] };
const GOLDEN = loadGolden("tr").topics.map((t) => ({ id: `golden:${t.id}`, scenes: t.reference.scenes as Sc[], narration: t.reference.narration }));
const TR_EXAMPLES = EXAMPLES.filter((e) => e.language === "tr").map((e) => ({ id: `example:${e.id}`, scenes: e.scenes as unknown as Sc[], narration: e.narration }));
const REWRITES = (fixture("tr-rewrites-2026-12-03.json") as { slug: string; scenes: Sc[]; narration: string }[]).map((r) => ({ id: `rewrite:${r.slug}`, scenes: r.scenes, narration: r.narration }));
const PUBLISHED = (fixture("published-samples.json") as Pub[]).filter((p) => p.language === "tr" && p.status === "published").map((p) => ({ id: `published:${p.id}`, scenes: p.scenes ?? [], narration: p.narration ?? "" }));
const REVIEWED = [...GOLDEN, ...TR_EXAMPLES, ...REWRITES];

// ---------------------------------------------------------------------------

describe("KM-180: English under the Turkish words (soft)", () => {
  it.each([
    ["Aralar geniş hissettirse de diş ipiyle temizlemeyi bırakmayın.", "geniş hissettirse"],
    ["İlk 24 saat ağzınızı sakin tutun, implant bölgesindeki pıhtı yerinde kalsın.", "ağzınızı sakin tutun"],
    ["İlk gün ağzınızı sakin tutun ki pıhtı yerinde kalsın.", "ağzınızı sakin tutun"],
    ["Ama günler sonra azalmıyorsa ya da artıyorsa dişinizi hekiminize gösterin.", "günler sonra azalmıyorsa"],
    ["Hekime gösterin: Günler sonra azalmayan ya da artan sızı.", "Günler sonra azalmayan"],
    ["Onu oynatmamak için ilk 24 saatte şiddetle çalkalamayın, tükürmeyin, pipet de kullanmayın.", "şiddetle çalkalamayın"],
    ["Şiddetle çalkalamayın", "Şiddetle çalkalamayın"],
    ["Bu bekleme çoğu zaman birkaç ay sürer.", "Bu bekleme"],
    ["Bölgede şişlik giderek artıyor ya da implant oynuyorsa hekiminize gösterin.", "Bölgede"],
    ["Asıl önemli olan, bölgedeki pıhtıyı korumaktır.", "bölgedeki"],
  ])("%s", (line, match) => {
    const hits = scanWorkerSoftMistakes({ narration: line }, "tr");
    expect(hits.map((h) => h.id)).toEqual(["KM-180"]);
    expect(hits[0].match.trim().replace(/^,\s*/, "")).toBe(match);
    // Soft: the hard gate of the script, the caption and the card never sees it.
    expect(hardIds(line)).toEqual([]);
  });

  it("the Turkish next to it passes", () => {
    for (const ok of [
      ...BETTER,
      "Fırçalamak kendinizi iyi hissettirir.",
      "Dolgu ilk gün yüksek hissettirebilir.",
      "Ağzınızı temiz tutun.",
      "O tarafı temiz tutun.",
      "Sızı birkaç gün sonra azalır.",
      "Günler sonra kontrole geldiğinizde bakarız.",
      "İmplant bölgesini yumuşak bir fırçayla temizleyin.",
      "Ön bölgede bu sürede çoğu zaman geçici diş kullanılır.",
      "Bu bekleme süresi kemiğe göre değişir.",
      "Ağzınızı bol suyla çalkalamayın.",
      "Şiddetli ağrı olursa hekiminize gösterin.",
    ])
      expect(soft(ok), ok).toEqual([]);
    // Turkish only.
    expect(scanWorkerSoftMistakes({ narration: "Bu bekleme çoğu zaman birkaç ay sürer." }, "en")).toEqual([]);
  });

  it("'bu olağandır', 'olağan bir tepki' and '-mamak adına' are put right in code, for free", () => {
    expect(spoken("Şişlik ilk 2-3 gün artabilir, bu olağandır.")).toBe("Şişlik ilk 2-3 gün artabilir, bu normal.");
    expect(spoken("Bu olağandır.")).toBe("Bu normal.");
    expect(spoken("Bu, ameliyata verilen olağan bir tepkidir.")).toBe("Bu, ameliyata verilen normal bir tepkidir.");
    expect(spoken(AFTERCARE.cardPoints[1])).toBe("Bunun için ilk 24 saat pıhtıyı oynatmamak için şiddetle çalkalamayın, tükürmeyin ve pipet kullanmayın.");
    expect(spoken("Dikişleri zorlamamak adına o tarafla çiğnemeyin.")).toBe("Dikişleri zorlamamak için o tarafla çiğnemeyin.");
    // The reviewer's replacement that put "bu olağandır" on the card reaches the reviser repaired (KM-179's path).
    const fix = '"Şişlik azalmak yerine artıyorsa hekiminize gösterin.": ilk günlerde artar → Şişlik ilk 2-3 gün içinde artabilir, bu olağandır.';
    expect(trSpokenFix(fix, "tr")).toMatch(/→ Şişlik ilk 2-3 gün içinde artabilir, bu normal\.$/);
    expect(trSpokenFix(fix, "tr")).toContain('"Şişlik azalmak yerine artıyorsa hekiminize gösterin."');
  });

  it("other words that look like them stay", () => {
    for (const ok of [
      "Bu olağanüstü bir sonuç değil, beklenen bir şey.",
      "Olağan dışı bir ağrı olursa hekiminize gösterin.",
      "Çocuğunuz adına karar verirken acele etmeyin.",
      "Hasta adına randevu alınmaz.",
      "BU OLAĞANDIR.",
    ])
      expect(spoken(ok), ok).toBe(ok);
    expect(trSpokenRepair("This is expected; bu olağandır.", "en", { semicolon: true })).toBe("This is expected; bu olağandır.");
  });

  it("a reviewer's wording with a soft calque is named for the reviser", () => {
    const note = calmFixNote(['"x": y → Erken yük bindirirseniz vida oynayabilir.'], "TR");
    expect(note).toMatch(/A reviewer's wording below says "yük bindirirseniz": keep the meaning, not those words/);
    expect(calmFixNote(['"x": y → Dişi erken takarsak vida oynayabilir.'], "TR")).not.toMatch(/keep the meaning, not those words/);
  });
});

describe("KM-181: 'yük bindirmek', and the dentist's decision said as the patient's choice (soft)", () => {
  it("the card and the shoot-card line are slips; the noun stays the hard rule it was (KM-155)", () => {
    expect(soft("Erken yük bindirirseniz: Vida kemiğe tam tutunmadan oynayabilir.")).toEqual(["KM-181"]);
    expect(soft("Dişi erken yüklerseniz vida kemiğe tam tutunmadan oynayabilir.")).toEqual(["KM-181"]);
    expect(hardIds("Erken yük bindirirseniz vida oynayabilir.")).toEqual([]);
    expect(hardIds("Hekim erken yükleme planlamadıysa diş beklemelidir.")).toContain("KM-155");
    expect(soft("Hekim erken yükleme planlamadıysa diş beklemelidir.")).toEqual([]);
  });

  it("'we' passes, and so does leaning on a side", () => {
    for (const ok of ["Dişi erken takarsak vida kemiğe tam tutunmadan oynayabilir.", "O tarafa yüklenmeyin.", "Fotoğrafı sisteme yükleyin."]) expect(soft(ok), ok).toEqual([]);
  });

  it("the Turkish brief and the cue say whose decision it is", () => {
    const { clinic } = scriptBriefParts(TR_CLINIC, { title: "İmplant aşamaları", pillar: "education", question: "x?", hook: "İmplant yapıldı. Diş neden hemen takılmıyor?", service: "İmplant" });
    expect(clinic).toMatch(/What the dentist decides is said as "we", never as the patient's choice: "dişi erken takarsak" \(never "erken yük bindirirseniz", "beklerseniz"\)/);
    expect(SPOKEN_CUES.tr).toContain('Hekimin kararını hasta vermez: "beklerseniz", "yük bindirirseniz" değil "dişi erken takarsak".');
  });
});

describe("KM-182: the narration reads the cards aloud; one frequency word twice running (soft)", () => {
  it("tr-implant-wait after its revision: four of eight sentences are a card word for word (a fifth differs by one verb ending)", () => {
    const read = cardsReadAloud(WAIT.narration, WAIT.screen);
    expect(read.sentences).toBe(8);
    expect(read.copied).toHaveLength(4);
    expect(read.copied).toContain("Beklerseniz çoğu zaman kemik implantı sarar ve diş sağlam oturur.");
    expect(read.copied.length / read.sentences).toBeGreaterThan(READ_ALOUD_SHARE);
    const said = voiceSlips(WAIT.narration, VOICE, WAIT.screen).join("\n");
    expect(said).toMatch(/4 of 8 sentences read a card aloud.*say the same fact in your own spoken words.*KM-182/);
    // Without the screen (older callers) the copy is not measured, and nothing else changes.
    expect(voiceSlips(WAIT.narration, VOICE).join("\n")).not.toMatch(/read a card aloud/);
  });

  it("the other three narrations of the run share at most a third with their cards, and are not flagged for it", () => {
    for (const s of [SCALING, WHITENING, AFTERCARE]) {
      const read = cardsReadAloud(s.narration, s.screen);
      expect(read.copied.length / read.sentences, s.narration.slice(0, 30)).toBeLessThanOrEqual(READ_ALOUD_SHARE);
      expect(voiceSlips(s.narration, VOICE, s.screen).join("\n")).not.toMatch(/read a card aloud/);
    }
  });

  it("the closing said as the card says it is not a slip on its own (one sentence of five or more)", () => {
    const narration = "Soğuk su içince dişiniz sızlıyorsa çoğu zaman kök yüzeyi açıktadır. Diş eti çekilince kök açılır ve soğuk sinire kolayca ulaşır. Hassasiyet macununu her gün kullanın, etkisi birkaç haftada çıkar. Sızı geçmiyorsa hekiminize gösterin. Dişlerinizi yumuşak bir fırçayla, bastırmadan fırçalayın.";
    const screen = ["Soğuk su içince dişiniz sızlıyor mu?", "Dişlerinizi yumuşak bir fırçayla, bastırmadan fırçalayın."];
    expect(cardsReadAloud(narration, screen).copied).toHaveLength(1);
    expect(voiceSlips(narration, VOICE, screen).join("\n")).not.toMatch(/read a card aloud/);
  });

  it("Turkish only: another language's narration is not measured", () => {
    const screen = ["Gentle circles with a soft toothbrush usually clean better than scrubbing.", "Tilt the brush toward the gumline and keep the pressure light."];
    const narration = "Gentle circles with a soft toothbrush usually clean better than scrubbing. Tilt the brush toward the gumline and keep the pressure light.";
    expect(voiceSlips(narration, { language: "en", address: "informal" }, screen).join("\n")).not.toMatch(/read a card aloud/);
    expect(cardsReadAloud(narration, screen).copied).toHaveLength(2);
  });

  it("on a revision the narrator is told the replacement sentence is the card's", () => {
    const plan = { title: "t", aspect: "9:16", scenes: [{ kind: "hook", text: "İmplant yapıldı. Diş neden hemen takılmıyor?", seconds: 3 }, { kind: "cta", text: "Diş takılana kadar o tarafla sert bir şey çiğnemeyin.", seconds: 3 }] } as unknown as ScenePlan;
    const topic: Topic = { title: "İmplant aşamaları", pillar: "education", question: "İmplant yapıldı, dişim neden hemen takılmıyor?", hook: "İmplant yapıldı. Diş neden hemen takılmıyor?", service: "İmplant" };
    const revised = narrationBrief(TR_CLINIC, topic, plan, ['"Beklerseniz kemik implantı sarar": kesin sonuç → Beklerseniz çoğu zaman kemik implantı sarar ve diş sağlam oturur.'], WAIT.narration);
    expect(revised).toMatch(/A reviewer's replacement sentence \(after "→"\) is written for the card\. Take the correction, and say the same fact in your own spoken words, never the card's sentence word for word\./);
    // Before the previous narration, which stays the brief's last block.
    expect(revised.indexOf("written for the card")).toBeLessThan(revised.indexOf("Your previous narration"));
    // A first narration, and a narrator's own repair pass without a previous text, do not carry it.
    expect(narrationBrief(TR_CLINIC, topic, plan)).not.toMatch(/written for the card/);
    expect(narrationBrief(TR_CLINIC, topic, plan, ["narration: too long"])).not.toMatch(/written for the card/);
  });

  it("'çoğu zaman' opening two sentences running is a slip", () => {
    const pasted = "Beklerseniz çoğu zaman kemik implantı sarar ve diş sağlam oturur. Bu bekleme çoğu zaman birkaç ay sürer.";
    expect(slips(pasted)).toContain("tr_ayni_kayit_art_arda");
    expect(trSpokenSlips(pasted).find((s) => s.code === "tr_ayni_kayit_art_arda")).toMatchObject({ id: "KM-182", match: "çoğu zaman" });
    expect(voiceSlips(WAIT.narration, VOICE).join("\n")).toMatch(/"çoğu zaman" in two sentences running/);
    expect(slips("Sızı genellikle birkaç günde geçer. Şişlik genellikle üç günde iner.")).toContain("tr_ayni_kayit_art_arda");
  });

  it("said once, in sentences apart, or deep in the second sentence (the owner-approved rewrite) passes", () => {
    for (const ok of [
      "Beklersek çoğu zaman kemik implantı sarar ve diş sağlam oturur. Kaynaşma birkaç ay sürer.",
      "Sızı çoğu zaman birkaç günde geçer. Bu arada yumuşak bir fırça kullanın. Şişlik çoğu zaman üç günde iner.",
      "Bu kaynaşma çoğu zaman üç ila altı ay sürüyor, kalıcı diş de ondan sonra takılıyor. İmplant ön bölgedeyse bu sürede çoğu zaman geçici bir diş kullanılıyor.",
      "Sızı genellikle birkaç günde geçer. Şişlik çoğu zaman üç günde iner.",
    ])
      expect(slips(ok), ok).not.toContain("tr_ayni_kayit_art_arda");
    // Two cards are not two sentences running.
    expect(slips("Sızı çoğu zaman birkaç günde geçer.\nŞişlik çoğu zaman üç günde iner.")).not.toContain("tr_ayni_kayit_art_arda");
  });
});

describe("KM-183: connectors with no logic (soft)", () => {
  it("'Çünkü' after a yes-or-no question", () => {
    const [s] = trSpokenSlips("Dişinizin hemen takılmamasına şaşırdınız mı? Çünkü önce implantın kemikle kaynaşması gerekiyor.");
    expect(s).toMatchObject({ id: "KM-183", code: "tr_soru_cunku" });
    expect(s.fix).toMatch(/without "Çünkü"/);
    expect(voiceSlips(WAIT.narration, VOICE).join("\n")).toMatch(/KM-183/);
  });

  it("'Çünkü' after a 'neden' question is its answer, and 'çünkü' inside a sentence is a reason", () => {
    for (const ok of [
      "İmplantınız yapıldı ama üstüne diş neden hemen takılmıyor? Çünkü implantın önce çene kemiğiyle kaynaşması gerekiyor.",
      "Diş eti niye kanar? Çünkü diş taşı onu iltihaplandırır.",
      "Sigaradan da uzak durun, çünkü sigara kaynaşmayı zorlaştırabilir.",
      "Dişiniz sızlıyor mu? Önce nedenine bakalım.",
      "Dişleriniz sızlıyor mu?\nÇünkü jel dişin iç katmanını uyarır.",
    ])
      expect(slips(ok), ok).not.toContain("tr_soru_cunku");
  });

  it("'o yüzden' after 'it is normal'", () => {
    const narration = "Bu, ameliyata verilen olağan bir tepki, o yüzden yanağınıza dışarıdan soğuk kompres koyun.";
    expect(slips(narration)).toEqual(["tr_bos_baglac"]);
    expect(slips(AFTERCARE.cardPoints[0])).toEqual(["tr_bos_baglac"]);
    // Still seen after the free repair has made "olağan" "normal".
    expect(slips(spoken(narration))).toEqual(["tr_bos_baglac"]);
    expect(slips("Şişlik normaldir, bu yüzden buz koyun.")).toEqual(["tr_bos_baglac"]);
  });

  it("a real result keeps its connector", () => {
    for (const ok of [
      "Diş eti iltihaplı, o yüzden kanıyor.",
      "Arka dişte çoğu zaman çok madde kaybı olur. Bu yüzden diş çiğneme yükü altında kırılabilir.",
      "Üstünde çoğu zaman geçici bir dolgu var, o yüzden kalıcısı yapılana kadar o taraftan sert şey çiğnemeyin.",
      "Önce implantın kemikle kaynaşması gerekiyor, bu yüzden diş hemen takılmıyor.",
      "Bu normal. Yanağınıza dışarıdan soğuk kompres yapın.",
      "Normal bir fırça yetmez, o yüzden arayüz fırçası kullanın.",
    ])
      expect(slips(ok), ok).toEqual([]);
  });

  it("the narrator's cue says both, in Turkish", () => {
    expect(SPOKEN_CUES.tr).toContain('ardından "Çünkü" gelmez');
    expect(SPOKEN_CUES.tr).toContain('"O yüzden" yalnızca gerçek sonuç için ("normal, o yüzden kompres yapın" olmaz)');
    // The cue still offers the connectors themselves.
    expect(SPOKEN_CUES.tr).toContain('("çünkü", "o yüzden", "ama", "-ince", "-diği için")');
  });
});

describe("KM-187: a narration that opens on a definition (soft)", () => {
  it("the tr-scaling opening is a slip of the narration, never of a card", () => {
    const first = "Temizlikte çıkan şey mine değil, dişe yapışmış sert tabaka yani diş taşıdır.";
    expect(trDefinitionOpening(SCALING.narration)).toBe(first);
    expect(slips(SCALING.narration, true)).toContain("tr_tanimla_acilis");
    expect(voiceSlips(SCALING.narration, VOICE).join("\n")).toMatch(/opens on a definition.*KM-187/);
    // A card may define ("Diş minesi: Dişin dış yüzü."), and the same sentence later in a narration is not an opening.
    expect(slips(first)).toEqual([]);
    expect(slips(`Temizlikten sonra dişlerinizin arası açılmış gibi mi geldi? ${first}`, true)).not.toContain("tr_tanimla_acilis");
  });

  it("openings that speak to the viewer pass: a moment, a question, an order", () => {
    for (const ok of [
      WAIT.narration,
      WHITENING.narration,
      AFTERCARE.narration,
      "Temizlikten sonra dişlerinizin arası açılmış gibi geldiyse bu normaldir.",
      "Kanıyor diye fırçalamayı bırakmayın.",
      "Diş taşı temizliği dişleri aşındırır mı?",
      "Soğuk su içince dişiniz bir an sızlıyorsa bu çoğu zaman açıkta kalan diş kökünden olur.",
      "Dişler fırçalanır.",
    ])
      expect(trDefinitionOpening(ok), ok).toBeUndefined();
    // The informal address ends an order the same way ("Kontrolünü yaptır."): not read.
    expect(trDefinitionOpening("Kontrolünü bu ay yaptır.", "informal")).toBeUndefined();
    expect(trSpokenSlips("The stuff that comes off is tartar.", "en", { narration: true })).toEqual([]);
  });
});

describe("KM-191 (owner decision 2026-12-07): 'hekiminize', never 'kendi hekiminize'", () => {
  it("every line of the run that said it is repaired in code", () => {
    expect(spoken("Kanama günlerce sürüyorsa ya da bir diş oynuyorsa kontrolü beklemeden kendi hekiminize gösterin.")).toBe("Kanama günlerce sürüyorsa ya da bir diş oynuyorsa kontrolü beklemeden hekiminize gösterin.");
    expect(spoken(WAIT.card.points[4])).toBe("Bölgede şişlik giderek artıyorsa ya da implant oynuyorsa, bunu diş hekiminize gösterin.");
    for (const c of [WAIT.caption, SCALING.caption, WHITENING.caption]) {
      expect(c).toMatch(/kendi hekiminize/);
      const fixed = spoken(c);
      expect(fixed).not.toMatch(/kendi/);
      expect(fixed).toMatch(/hekiminize göster/);
    }
    expect(spoken("Kanama günlerce sürüyorsa ya da bir diş oynuyorsa, kontrolü beklemeden kendi hekiminize gösterin.")).toBe("Kanama günlerce sürüyorsa ya da bir diş oynuyorsa, kontrolü beklemeden hekiminize gösterin.");
  });

  it("every form, with and without 'diş', and the capital moves to the next word", () => {
    for (const [from, to] of [
      ["Size neyin uygun olduğunu kendi hekiminiz söyler.", "Size neyin uygun olduğunu hekiminiz söyler."],
      ["Bunu kendi hekiminizi görünce sorun.", "Bunu hekiminizi görünce sorun."],
      ["Bunu kendi hekiminizle konuşun.", "Bunu hekiminizle konuşun."],
      ["Reçeteyi kendi hekiminizden alın.", "Reçeteyi hekiminizden alın."],
      ["Bunu kendi hekiminizin önerisiyle yapın.", "Bunu hekiminizin önerisiyle yapın."],
      ["Kendi hekiminize gösterin.", "Hekiminize gösterin."],
      ["Kendi diş hekiminize danışın.", "Diş hekiminize danışın."],
      ["Şişlik bir haftayı geçerse kendi diş hekiminize danışın.", "Şişlik bir haftayı geçerse diş hekiminize danışın."],
      ["KENDİ HEKİMİNİZE GÖSTERİN.", "HEKİMİNİZE GÖSTERİN."],
      ["Sızı geçmezse kendi hekimine göster.", "Sızı geçmezse hekimine göster."],
      ["Aklına takılanı kendi diş hekimine sorabilirsin.", "Aklına takılanı diş hekimine sorabilirsin."],
    ] as const)
      expect(spoken(from), from).toBe(to);
    // On a card too (no semicolon option), so the screen, the caption and the shoot card all get it.
    expect(trSpokenRepair("Sızı artıyorsa kendi hekiminize gösterin.", "tr")).toBe("Sızı artıyorsa hekiminize gösterin.");
  });

  it("'kendi' in every other sense is untouched", () => {
    for (const ok of [
      "Kendi fırçanızı kullanın.",
      "Sızı kendiliğinden geçer.",
      "Çocuğunuz kendi başına iyi fırçalayana kadar siz üstünden geçin.",
      "Diş eti kendi kendine iyileşmez.",
      "Kendi dişiniz kadar sağlam olur.",
      "Kendinizi iyi hissetmiyorsanız hekiminize gösterin.",
      "Herkes kendi hekimine gösterir.",
      "Hastalar kendi hekimlerine sorabilir.",
      "Çocuğun kendi hekimi vardır.",
      "Kendi isteğinizle ilacı bırakmayın, hekiminize sorun.",
      "Hekiminize gösterin.",
    ])
      expect(spoken(ok), ok).toBe(ok);
    expect(trSpokenRepair("Show it to kendi hekiminize.", "en")).toBe("Show it to kendi hekiminize.");
  });

  it("through the plan: screen lines and narration", () => {
    const plan = {
      title: "t",
      aspect: "9:16",
      scenes: [
        { kind: "hook", text: "Diş taşı temizliği dişleri aşındırır mı?", seconds: 3 },
        { kind: "list", heading: "Kendi hekiminize gösterin", items: ["Kanama günlerce sürüyorsa", "Bir diş oynuyorsa"], seconds: 4 },
        { kind: "compare", left: { label: "Normal", text: "Hafif sızı." }, right: { label: "Değil", text: "Artan sızıyı kendi hekiminize gösterin." }, seconds: 4 },
        { kind: "cta", text: "Aralar geniş gelse de diş ipini bırakmayın.", seconds: 3 },
      ],
      voiceover: { text: SCALING.narration, voice: "nova" },
    } as unknown as ScenePlan;
    const out = withSpokenRepairs(plan, "tr");
    const lines = screenLines(out.scenes as unknown as RubricScene[]);
    expect(lines).toContain("Hekiminize gösterin");
    expect(lines).toContain("Değil: Artan sızıyı hekiminize gösterin.");
    expect(out.voiceover?.text).toContain("kontrolü beklemeden hekiminize gösterin.");
    expect(JSON.stringify(out)).not.toMatch(/kendi/i);
    expect(withSpokenRepairs(plan, "en")).toBe(plan);
  });

  it("no prompt asks for 'own', no rule or check needs it, and the post kit's closings do not say it", async () => {
    const brief = scriptBriefParts(TR_CLINIC, { title: "t", pillar: "education", question: "q?", hook: "h?", service: "İmplant" });
    expect(brief.clinic).not.toMatch(/their own dentist/);
    expect(brief.clinic).toMatch(/"… ise hekiminize gösterin\.", never "kendi hekiminize": owner decision 2026-12-07/);
    expect(SPOKEN_CUES.tr).toContain('"… ise hekiminize gösterin" ("kendi hekiminize" değil)');
    expect(shootCardSystem("TR")).toMatch(/"hekiminize" not "kendi hekiminize"/);
    expect(shootCardSystem("TR")).not.toMatch(/own dentist/);
    expect(captionRegister("tr")).toMatch(/"kendi hekiminize"\)/);
    // The line without "kendi" passes everything the line with it passed: hard rules, known mistakes, the caption checks.
    const line = "Kanama günlerce sürüyorsa ya da bir diş oynuyorsa, rutin kontrolü beklemeden hekiminize gösterin.";
    expect(hardIds(line)).toEqual([]);
    expect(captionProblems(`Diş taşı temizliği mineyi değil, diş taşını alır. ${line}`, undefined, "TR", TR_CLINIC)).toEqual([]);
    for (const r of [...WORKER_KNOWN_RULES, ...WORKER_SOFT_RULES]) expect(`${r.fix} ${r.why}`, r.id).not.toMatch(/kendi (?:diş )?hekim/);
    const { ctaVariants } = await import("../dentvid/post-kit.js");
    for (const address of ["formal", "informal"] as const) for (const v of ctaVariants({ language: "tr", country: "TR", address })) expect(v, v).not.toMatch(/kendi/);
  });
});

describe("KM-190: 'Diş ne zaman takılacağına'", () => {
  it("the avoid line gets its genitive, in code", () => {
    expect(trSpokenRepair(WAIT.card.avoid[0], "tr")).toBe("Dişin ne zaman takılacağına dair kesin bir süre ya da garanti vermek");
    expect(spoken("Ağrı ne kadar süreceğini kimse bilemez.")).toBe("Ağrının ne kadar süreceğini kimse bilemez.");
    expect(spoken("Geçici diş ne zaman değiştirileceğini söyleriz.")).toBe("Geçici dişin ne zaman değiştirileceğini söyleriz.");
  });
  it("a sentence that is already right stays", () => {
    for (const ok of ["Dişin ne zaman takılacağını kaynaşma belirler.", "Diş ne zaman takılır?", "Diş eti ne zaman iyileşeceğini gösterir.", "Dişi ne zaman takacağımızı kaynaşma belirler.", "DİŞ NE ZAMAN TAKILACAĞINA DAİR"])
      expect(spoken(ok), ok).toBe(ok);
  });
});

describe("the shoot card (KM-184, KM-186, KM-188): repaired for free, the net behind it", () => {
  const script = (s: { screen: string[]; narration: string }) => [...s.screen, s.narration].join("\n");
  const card = (over: Partial<ShootCard>): ShootCard => ({ opening: "Beyazlatmadan sonra dişleriniz sızlıyor mu?", points: ["Bu sızı çoğu kişide birkaç günde geçer.", "Hafif ve kısa süren bir sızı normaldir."], closing: "Sızı geçene kadar yumuşak kıllı bir fırçayla fırçalayın.", avoid: ["Söz vermeyin"], setup: ["Dikey çekin"], minutes: 1, ...over });

  it("KM-186: an opening that announces is seen", () => {
    expect(announcingOpening(WAIT.card.opening, "tr")).toBe("birlikte açıklayalım");
    expect(announcingOpening(SCALING.cardOpening, "tr")).toBe("birlikte açalım");
    for (const bad of ["Bu videoda size implantı anlatacağım.", "Bunu birlikte inceleyeceğiz."]) expect(announcingOpening(bad, "tr"), bad).toBeTruthy();
    for (const ok of ["İmplantın ertesi günü yanağınız şiştiyse şaşırmayın.", "Beyazlatmadan sonra dişleriniz sızlıyor mu?", "Çocuğunuzla birlikte fırçalayın.", "Ağzınızı açın.", "Birlikte karar veririz.", "Aynaya birlikte bakalım: diş etiniz kanıyor mu?", "Gelin buna birlikte bakalım."]) expect(announcingOpening(ok, "tr"), ok).toBeUndefined();
    // Turkish only.
    expect(announcingOpening("Let's take a look at why.", "en")).toBeUndefined();
    expect(announcingOpening("Bunun nedenini birlikte açıklayalım.", "en")).toBeUndefined();
    expect(announcingOpening("Scrubbing hard with your toothbrush?", "en")).toBeUndefined();
  });

  it("KM-186: the announcing sentence is dropped, or the script's own hook stands in, with no retry", () => {
    const wait = withSpokenCard(WAIT.card, "tr", script(WAIT));
    expect(wait.opening).toBe("İmplant yapıldı, peki diş neden hemen takılmıyor?");
    const scaling = withSpokenCard(card({ opening: SCALING.cardOpening }), "tr", script(SCALING));
    expect(scaling.opening).toBe("Diş taşı temizliği dişleri aşındırır mı?");
    // Where no repair ran (no script at hand), the net asks once.
    const raw = card({ opening: SCALING.cardOpening });
    expect(withSpokenCard(raw, "tr")).toBe(raw);
    expect(shootCardProblems(raw, script(SCALING), TR_CLINIC).join("\n")).toMatch(/announces instead of opening \("birlikte açalım"\)/);
    expect(shootCardProblems(scaling, script(SCALING), TR_CLINIC).join("\n")).not.toMatch(/announces/);
  });

  it("KM-184: '-ebilirsiniz' on a card is never rewritten or failed in code (it is as often a real permission); the other repairs still run", () => {
    const c = card({ points: AFTERCARE.cardPoints });
    const fixed = withSpokenCard(c, "tr", script(AFTERCARE));
    expect(fixed.points[0]).toBe("Bu, ameliyata verilen normal bir tepkidir, bu yüzden yanağınıza dışarıdan soğuk kompres koyabilirsiniz.");
    expect(fixed.points[1]).toBe("Bunun için ilk 24 saat pıhtıyı oynatmamak için şiddetle çalkalamayın, tükürmeyin ve pipet kullanmayın.");
    for (const x of [c, fixed]) expect(shootCardProblems(x, script(AFTERCARE), TR_CLINIC).join("\n")).not.toMatch(/soften|koyabilirsiniz/);
  });

  it("KM-188: 'script' in a Turkish card becomes 'metin', and what is left is seen", () => {
    expect(englishWordIn(WHITENING.cardAvoid, "tr")).toBe("script");
    const fixed = withSpokenCard(card({ avoid: [WHITENING.cardAvoid] }), "tr", script(WHITENING));
    expect(fixed.avoid[0]).toBe('Sızının herkeste belirli bir sürede kesin olarak geçeceğini söylemeyin; metin "çoğu kişide" diyor.');
    expect(shootCardProblems(card({ avoid: [WHITENING.cardAvoid] }), script(WHITENING), TR_CLINIC).join("\n")).toMatch(/"script" is English/);
    expect(shootCardProblems(fixed, script(WHITENING), TR_CLINIC).join("\n")).not.toMatch(/is English/);
    expect(shootCardProblems(card({ setup: ["Hook cümlesini ezberlemeyin."] }), script(WHITENING), TR_CLINIC).join("\n")).toMatch(/"Hook" is English/);
    // "Script" is a word of French and German working language, and English cards are English.
    for (const l of ["fr", "de", "it", "en", "es", "pt", "pl"]) expect(englishWordIn("Le script dit « souvent ».", l), l).toBeUndefined();
    expect(englishWordIn("Diş taşı temizliği mineyi aşındırmaz.", "tr")).toBeUndefined();
    expect(englishWordIn("Deskriptif bir metin.", "tr")).toBeUndefined();
  });

  it("the whole tr-implant-wait card comes out clean in one pass, and the card the run shipped for whitening is untouched", () => {
    const fixed = withSpokenCard(WAIT.card, "tr", script(WAIT));
    expect(fixed.points[4]).toBe("Bölgede şişlik giderek artıyorsa ya da implant oynuyorsa, bunu diş hekiminize gösterin.");
    expect(fixed.avoid[0]).toMatch(/^Dişin ne zaman takılacağına/);
    expect(JSON.stringify(fixed)).not.toMatch(/kendi|birlikte açıkla/);
    const mine = shootCardProblems(fixed, script(WAIT), TR_CLINIC).filter((p) => /announces|is English/.test(p));
    expect(mine).toEqual([]);
    const good = card({});
    expect(withSpokenCard(good, "tr", script(WHITENING))).toBe(good);
    expect(shootCardProblems(good, script(WHITENING), TR_CLINIC)).toEqual([]);
  });

  it("the soft calques never fail a card: it says what the approved script says", () => {
    const c = card({ points: ["Bu bekleme çoğu zaman birkaç ay sürer.", "Erken yük bindirirseniz vida kemiğe tam tutunmadan oynayabilir."], closing: "Aralar geniş hissettirse de diş ipiyle temizlemeyi bırakmayın." });
    const s = `${c.points.join("\n")}\n${c.closing}\nBeyazlatmadan sonra dişleriniz sızlıyor mu?`;
    expect(shootCardProblems(c, s, TR_CLINIC).join("\n")).not.toMatch(/KM-18\d/);
  });

  it("the card writer is told, inside its budget, and other markets get the general lines only", () => {
    const tr = shootCardSystem("TR");
    expect(tr).toMatch(/the script's hook or its moment, never an announcement \("birlikte açıklayalım"\)/);
    expect(tr).toMatch(/Keep the script's orders as orders\. In Turkish/);
    expect(tr).toMatch(/"koyun" not "koyabilirsiniz"/);
    expect(tr).toMatch(/avoid and setup too \(no English: "script"\)/);
    expect(tr.length).toBeLessThanOrEqual(3300);
    const us = shootCardSystem("US");
    // Another market's card prompt is what it was before this change.
    expect(us).toContain("Everything in the script's language. Plain, spoken sentences");
    expect(us).toContain("- opening: the first sentence to say, built on the script's hook.");
    expect(us).not.toMatch(/birlikte|koyun|hekiminize|announcement|orders as orders|no English/);
  });
});

describe("the caption (KM-184, KM-185, KM-189)", () => {
  it("the copywriter gets the script's Turkish hedging rule and a register line; other languages keep the general one", () => {
    expect(captionHedging("tr")).toBe(hedgingRule("tr"));
    expect(captionHedging("tr")).not.toMatch(/Hedge medical statements/);
    expect(captionHedging("en")).toMatch(/^Hedge medical statements \("can", "usually", "ask your dentist"\)/);
    expect(captionHedging("de")).toBe(captionHedging("en"));
    const line = captionRegister("tr");
    for (const said of ["keep the script's imperative", '"kullanabilirsiniz"', '"göstermeniz iyi olur"', '"-mak gerekir"', 'No "-dır" definitions', "no semicolons", 'Hashtags keep Turkish letters ("dişsağlığı", not "dissagligi")']) expect(line, said).toContain(said);
    expect(line.length).toBeLessThanOrEqual(360);
    expect(captionRegister("en")).toBe("");
    expect(captionRegister(undefined)).toBe("");
  });

  it("the prompt that is sent carries them (TR), and an English clinic's prompt is what it was", async () => {
    const systems: string[] = [];
    const client = {
      chat: { completions: { create: async (req: { messages: { role: string; content: string }[] }) => (systems.push(req.messages[0].content), { choices: [{ message: { content: JSON.stringify({ caption: "Diş taşı temizliği mineyi aşındırmaz.", hashtags: ["dissagligi", "izmir", "distasi"] }) } }] }) } },
    } as never;
    const { writePostCopy } = await import("./copywriter.js");
    const topic: Topic = { title: "Diş taşı temizliği", pillar: "myth", question: "Aşındırır mı?", hook: "Aşındırır mı?", service: "İmplant" };
    const copy = await writePostCopy(client, TR_CLINIC, topic);
    expect(systems[0]).toContain(hedgingRule("tr"));
    expect(systems[0]).toContain(captionRegister("tr"));
    expect(systems[0]).not.toMatch(/Hedge medical statements/);
    expect(copy.hashtags).toEqual(["örnekdişkliniği", "dişsağlığı", "izmir", "diştaşı"]);
    await writePostCopy(client, { ...TR_CLINIC, name: "Bright Dental", country: "US", language: "en" }, topic);
    expect(systems[1]).toMatch(/cure claims\. Hedge medical statements \("can", "usually", "ask your dentist"\) — once per claim, not in every sentence\./);
    expect(systems[1]).not.toMatch(/dişsağlığı|-dır|kullanabilirsiniz/);
  });

  it("KM-185: a semicolon in a Turkish caption becomes a full stop (the run's two captions)", () => {
    expect(spoken(WHITENING.caption)).toContain("genelde beklenen bir durumdur. Çoğu kişide birkaç günde geçer.");
    expect(spoken(AFTERCARE.caption)).toContain("bunu hekiminize gösterin. Rutin kontrolünüzü beklemenize gerek yoktur.");
    expect(spoken(AFTERCARE.caption)).toContain("normal bir tepkidir");
    for (const c of [WAIT.caption, SCALING.caption, WHITENING.caption, AFTERCARE.caption]) expect(spoken(c)).not.toMatch(/;|kendi hekim/);
    // Paragraphs and emoji are kept.
    expect(spoken(WAIT.caption).split("\n\n")).toHaveLength(3);
    expect(spoken(WAIT.caption)).toContain("🦷");
    const source = fs.readFileSync(path.join(__dirname, "week.ts"), "utf8");
    expect(source).toMatch(/caption: trSpokenRepair\(c\.caption, profile\.language, \{ semicolon: "caption" \}\)/);
    expect(fs.readFileSync(path.join(__dirname, "translate.ts"), "utf8")).toMatch(/caption: trSpokenRepair\(c\.caption\.trim\(\), to\.language, \{ semicolon: "caption" \}\)/);
  });

  it("KM-189: ASCII-folded tags get their Turkish letters back, in Turkish only", () => {
    expect(finalHashtags(AFTERCARE.hashtags, TR_CLINIC)).toEqual(["örnekdişkliniği", "implant", "implantsonrası", "dişsağlığı", "izmir"]);
    for (const [from, to] of [
      ["dissagligi", "dişsağlığı"],
      ["agizsagligi", "ağızsağlığı"],
      ["agizvedissagligi", "ağızvedişsağlığı"],
      ["dishekimi", "dişhekimi"],
      ["cocukdishekimi", "çocukdişhekimi"],
      ["distasitemizligi", "diştaşıtemizliği"],
      ["implantsonrasi", "implantsonrası"],
      ["disler", "dişler"],
      ["sagliklidisler", "sağlıklıdişler"],
      ["disipi", "dişipi"],
    ] as const)
      expect(trHashtagLetters(from), from).toBe(to);
    // Already right, or another word altogether.
    for (const same of ["dişsağlığı", "implant", "izmir", "disiplin", "disk", "kanaltedavisi", "beyazlatma", "paradise", "ağızbakımı"]) expect(trHashtagLetters(same), same).toBe(same);
    // Another language's tags and the clinic's own handle are left as typed.
    expect(finalHashtags(["dissagligi", "dentist"], { name: "Bright Dental", handle: "brightdental", language: "en" })).toEqual(["brightdental", "dissagligi", "dentist"]);
    expect(finalHashtags(["dissagligi"], { name: "Dis Klinik", handle: "disklinik", language: "tr" })).toEqual(["disklinik", "dişsağlığı"]);
    // A tag that becomes one already there is not said twice.
    expect(finalHashtags(["dişsağlığı", "dissagligi", "izmir"], TR_CLINIC)).toEqual(["örnekdişkliniği", "dişsağlığı", "izmir"]);
  });
});

describe("the writers are told up front (prompts, inside their budgets)", () => {
  it("the Turkish brief glosses the English aftercare reference; other languages do not carry it", () => {
    const topic: Topic = { title: "İmplant sonrası ilk günler", pillar: "aftercare", question: "q?", hook: "İmplantın ertesi günü yanağınız şiştiyse şaşırmayın.", service: "İmplant" };
    const tr = scriptBriefParts(TR_CLINIC, topic);
    expect(tr.clinic).toMatch(/How a Turkish dentist says the reference above \(never translate its English phrases word for word\)/);
    for (const said of ['"ağzınızı çalkalamayın, tükürmeyin"', '"dişi kaynaşma bitince takarız"', '"soğuk kompres yapın"', '"hassasiyet macunu"', '"o taraf", never a bare "bölgede"', '"normal", never "olağan"', 'no "Çünkü" right after a yes-or-no question', "does not read the cards aloud"]) expect(tr.clinic, said).toContain(said);
    // In the cached clinic part, after the reference it glosses.
    expect(tr.clinic.indexOf("How a Turkish dentist says")).toBeGreaterThan(tr.clinic.indexOf("Aftercare and instructions:"));
    expect(tr.video).not.toMatch(/How a Turkish dentist says/);
    expect((tr.clinic + tr.video).length).toBeLessThanOrEqual(22_000);
    const us = scriptBriefParts({ ...TR_CLINIC, country: "US", language: "en" }, topic);
    expect(us.clinic + us.video).not.toMatch(/How a Turkish dentist says|kompres/);
  });

  it("the narrator's cue has the small pairs, and none of its 'good' sides is itself a slip", () => {
    const cue = SPOKEN_CUES.tr;
    for (const said of ['"hassasiyet macunu"', '"dişiniz sallanıyorsa"', '"Soğuk su içtiniz"', '"kompres yapın"', '"bölge" değil "o taraf"', '"olağan" değil "normal"', '"geniş hissettirir" değil "geniş gelir"', '"çalkalamayın, tükürmeyin"', '"günler sonra" değil "birkaç gün geçtiği hâlde"', '"çoğu zaman"ı da art arda iki cümlede']) expect(cue, said).toContain(said);
    for (const m of cue.matchAll(/değil "([^"]+)"/g)) {
      expect(soft(m[1]), m[1]).toEqual([]);
      expect(slips(m[1]), m[1]).toEqual([]);
    }
  });
});

describe("the narrator's one extra pass (success and failure)", () => {
  const GOOD = "Dişinizin hemen takılmaması sizi şaşırtmasın, önce implantın kemikle kaynaşması gerekiyor. Vidayı yerleştiririz, kaynaşmayı bekleriz, dişi en son takarız. Dişi erken takarsak vida kemiğe tam tutunmadan oynayabilir. Kaynaşma birkaç ay sürer. O tarafta şişlik giderek artıyorsa ya da implant sallanıyorsa hekiminize gösterin. Diş takılana kadar o tarafla sert bir şey çiğnemeyin.";

  it("success: the narration that read the cards is rewritten once, and the cleaner one is kept", async () => {
    expect(voiceSlipExcess(GOOD, VOICE, WAIT.screen)).toBe(0);
    const asked: string[] = [];
    const out = await smootherVoice(WAIT.narration, async (fix) => (asked.push(fix), GOOD), VOICE, WAIT.screen);
    expect(out).toBe(GOOD);
    expect(asked).toHaveLength(1);
    for (const km of ["KM-180", "KM-182", "KM-183"]) expect(asked[0], km).toContain(km);
  });

  it("failure: a rewrite that is no better, or fails, leaves the narration as it was, with one call each", async () => {
    let calls = 0;
    expect(await smootherVoice(WAIT.narration, async () => (calls++, WAIT.narration), VOICE, WAIT.screen)).toBe(WAIT.narration);
    expect(await smootherVoice(WAIT.narration, async () => (calls++, Promise.reject(new Error("api down"))), VOICE, WAIT.screen)).toBe(WAIT.narration);
    expect(await smootherVoice(WAIT.narration, async () => (calls++, "  "), VOICE, WAIT.screen)).toBe(WAIT.narration);
    expect(calls).toBe(3);
    // A partly better one is kept: fewer slips, never more.
    const partly = WAIT.narration.replace("mı? Çünkü önce", "mı? Önce");
    expect(await smootherVoice(WAIT.narration, async () => partly, VOICE, WAIT.screen)).toBe(partly);
    // A clean narration is sent nowhere.
    expect(await smootherVoice(GOOD, async () => (calls++, "x"), VOICE, WAIT.screen)).toBe(GOOD);
    expect(calls).toBe(3);
  });
});

describe("through produceVideo: a slip never rejects (the real Claude adapter, a scripted fake API)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  const TOPIC: Topic = { title: "İmplant aşamaları", pillar: "education", question: "İmplant yapıldı, dişim neden hemen takılmıyor?", hook: WAIT.screen[0], service: "İmplant" };
  const CLEAN = "Dişinizin hemen takılmaması sizi şaşırtmasın, önce implantın kemikle kaynaşması gerekiyor. Vidayı yerleştiririz, kaynaşmayı bekleriz, dişi en son takarız. Dişi erken takarsak vida kemiğe tam tutunmadan oynayabilir. Kaynaşma birkaç ay sürer. O tarafta şişlik giderek artıyorsa ya da implant sallanıyorsa hekiminize gösterin. Diş takılana kadar o tarafla sert bir şey çiğnemeyin.";
  /** The plan the run shipped (its cards carry KM-180 and KM-181), and the same plan as the brief now asks for it. */
  const plan = (clean: boolean, narration: string) => ({
    title: TOPIC.title,
    aspect: "9:16",
    theme: "editorial",
    music: "none",
    scenes: [
      { kind: "hook", text: TOPIC.hook, seconds: 3 },
      { kind: "footage", source: { type: "stock", query: "dental implant model" }, caption: "Önce implantın kemikle kaynaşması gerekir.", seconds: 4 },
      { kind: "list", heading: "Üç aşama", items: ["Vida kemiğe yerleştirilir", "Kemikle kaynaşma beklenir", "Üstüne diş takılır"], seconds: 5 },
      clean
        ? { kind: "compare", left: { label: "Dişi erken takarsak", text: "Vida kemiğe tam tutunmadan oynayabilir." }, right: { label: "Kaynaşma bitince", text: "Çoğu zaman diş sağlam oturur." }, seconds: 5 }
        : { kind: "compare", left: { label: "Erken yük bindirirseniz", text: "Vida kemiğe tam tutunmadan oynayabilir." }, right: { label: "Beklerseniz", text: "Çoğu zaman kemik implantı sarar, diş sağlam oturur." }, seconds: 5 },
      { kind: "statement", text: clean ? "Kaynaşma çoğu zaman birkaç ay sürer." : "Bu bekleme çoğu zaman birkaç ay sürer.", seconds: 4 },
      { kind: "statement", text: clean ? "O tarafta şişlik giderek artıyorsa hekiminize gösterin." : "Bölgede şişlik giderek artıyor ya da implant oynuyorsa hekiminize gösterin.", seconds: 4 },
      { kind: "cta", text: "Diş takılana kadar, implantlı tarafta sert bir şey çiğnemeyin.", seconds: 3 },
    ],
    voiceover: { text: narration, voice: "nova" },
  });
  const COPY = { caption: WAIT.caption, hashtags: ["implant", "implantasamalari", "agizsagligi", "dishekimi"] };

  async function run(script: Parameters<typeof fakeClaude>[1]) {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.resetModules();
    const week = await import("./week.js");
    const adapter = await import("../lib/claude-chat.js");
    const fake = fakeClaude(adapter.requestText, { copywriter: [COPY], "shoot-card-from-script": [WAIT.card], ...script });
    const logs: { msg: string; extra?: Record<string, unknown> }[] = [];
    const pkg = await week.produceVideo({ client: adapter.claudeChatClient(fake.api), log: (msg, extra) => logs.push({ msg, extra }) }, TR_CLINIC, TOPIC, new Set(), { openers: [], closings: [] });
    const of = (agent: string) => fake.sent.filter((s: Sent) => s.agent === agent);
    return { pkg, logs, of, sent: fake.sent as Sent[] };
  }

  it("the clean plan is ready on its first draft with one narrator call: the new checks cost a good video nothing", async () => {
    const { pkg, of, logs } = await run({ planner: [plan(true, CLEAN)], narrator: [{ text: CLEAN }] });
    expect(pkg.status).toBe("ready");
    expect(of("planner")).toHaveLength(1);
    expect(of("narrator")).toHaveLength(1);
    expect(logs.filter((l) => l.msg === "script structure")).toHaveLength(0);
  });

  it("success: the run's own draft is asked for once and the better script ships", async () => {
    const { pkg, of, logs } = await run({ planner: [plan(false, WAIT.narration), plan(true, CLEAN)], narrator: [{ text: WAIT.narration }, { text: CLEAN }] });
    expect(pkg.status).toBe("ready");
    if (pkg.status !== "ready") return;
    // The narrator's one extra pass was told what was heard, and its clean answer was kept.
    expect(of("narrator")[1].user).toMatch(/read a card aloud/);
    expect(of("narrator")[1].user).toMatch(/KM-183/);
    // The cards' calques went back to the writer once, as a wording note.
    const structure = logs.filter((l) => l.msg === "script structure");
    expect(structure).toHaveLength(1);
    expect(JSON.stringify(structure[0].extra)).toMatch(/KM-180/);
    expect(JSON.stringify(structure[0].extra)).toMatch(/KM-181/);
    expect(of("planner")).toHaveLength(2);
    expect(of("planner")[1].user).toMatch(/Dişi erken takarsak/);
    expect(screenLines(pkg.plan.scenes as unknown as RubricScene[])).toContain("Kaynaşma çoğu zaman birkaç ay sürer.");
    expect(pkg.plan.voiceover?.text).toBe(CLEAN);
  });

  it("failure: writers that keep every slip still get a ready video, with bounded calls", async () => {
    // The planner and the narrator answer the same draft every time (the fake repeats its last answer).
    const { pkg, of, logs } = await run({ planner: [plan(false, WAIT.narration)], narrator: [{ text: WAIT.narration }] });
    expect(pkg.status).toBe("ready");
    if (pkg.status !== "ready") return;
    // Sent back once on the first draft, never again: the second draft goes to the reviewers as it is.
    expect(logs.filter((l) => l.msg === "script structure")).toHaveLength(1);
    expect(of("planner")).toHaveLength(2);
    // Two drafts, each one narration and one extra pass: four narrator calls, no more.
    expect(of("narrator")).toHaveLength(4);
    expect(of("compliance").filter((s) => s.user.includes("Diş neden hemen takılmıyor"))).not.toHaveLength(0);
    // What shipped is the writers' text: nothing was rejected for wording.
    expect(pkg.plan.voiceover?.text).toBe(WAIT.narration);
    // The caption and the card were still put right in code, for free.
    expect(pkg.copy.caption).not.toMatch(/kendi hekim|;/);
    expect(pkg.copy.hashtags).toEqual(["örnekdişkliniği", "implant", "implantasamalari", "ağızsağlığı", "dişhekimi"]);
    expect(of("copywriter")).toHaveLength(1);
    expect(of("shoot-card-from-script")).toHaveLength(1);
    expect(pkg.shootCard?.opening).toBe("İmplant yapıldı, peki diş neden hemen takılmıyor?");
    expect(JSON.stringify(pkg.shootCard)).not.toMatch(/kendi/);
  });

  it("failure: a narrator that fails on its extra pass costs nothing more, and the video is ready", async () => {
    const { pkg, of } = await run({ planner: [plan(true, CLEAN)], narrator: [{ text: WAIT.narration }, new Error("api down")] });
    expect(pkg.status).toBe("ready");
    expect(of("planner").length).toBeLessThanOrEqual(2);
    expect(of("narrator").length).toBeLessThanOrEqual(4);
  });

  it("no hard check knows the new slips: scriptProblems is silent on the run's four scripts", () => {
    for (const s of [WAIT, SCALING, WHITENING, AFTERCARE]) {
      const p = { title: "t", aspect: "9:16", scenes: [{ kind: "hook", text: s.screen[0], seconds: 3 }, ...s.screen.slice(1, -1).map((text) => ({ kind: "statement", text, seconds: 4 })), { kind: "cta", text: s.screen[s.screen.length - 1], seconds: 3 }], voiceover: { text: s.narration, voice: "nova" } } as unknown as ScenePlan;
      expect(scriptProblems(p, TR_CLINIC).join("\n"), s.screen[0]).not.toMatch(/KM-1(?:8\d|9[01])/);
      // The first draft's wording note has them.
      expect(softScriptProblems(p, TR_CLINIC).join("\n"), s.screen[0]).toMatch(/KM-18[0-7]/);
    }
  });
});

describe("nothing that was reviewed or shipped is touched", () => {
  it("covers the eight golden references, the two reference narrations, the three reviewed rewrites and the published samples", () => {
    expect(GOLDEN).toHaveLength(8);
    expect(TR_EXAMPLES).toHaveLength(2);
    expect(REWRITES).toHaveLength(3);
    expect(PUBLISHED.length).toBeGreaterThanOrEqual(3);
  });

  it.each(REVIEWED.map((r) => [r.id, r] as const))("%s: no new slip, no repair, no soft problem, the narration does not read its cards", (_id, r) => {
    const lines = screenLines(r.scenes);
    expect(trSpokenSlips(r.narration, "tr", { narration: true })).toEqual([]);
    for (const l of lines) expect(trSpokenSlips(l), l).toEqual([]);
    expect(scanWorkerSoftMistakes({ screen: lines, narration: r.narration }, "tr")).toEqual([]);
    expect(spoken(r.narration)).toBe(r.narration);
    for (const l of lines) expect(trSpokenRepair(l, "tr"), l).toBe(l);
    const read = cardsReadAloud(r.narration, lines);
    expect(read.copied.length / Math.max(1, read.sentences)).toBeLessThanOrEqual(READ_ALOUD_SHARE);
    expect(voiceSlips(r.narration, VOICE, lines).join("\n")).not.toMatch(/KM-1(?:8\d|9[01])/);
    const plan = { title: r.id, aspect: "9:16", scenes: r.scenes.map((s) => ({ ...s, seconds: 4 })), voiceover: { text: r.narration, voice: "nova" } } as unknown as ScenePlan;
    expect(withSpokenRepairs(plan, "tr")).toBe(plan);
    expect(softScriptProblems(plan, TR_CLINIC).join("\n")).not.toMatch(/KM-1(?:8\d|9[01])/);
  });

  it.each(PUBLISHED.map((r) => [r.id, r] as const))("%s: no new slip and no repair of a card", (_id, r) => {
    const lines = screenLines(r.scenes);
    for (const l of lines) {
      expect(trSpokenSlips(l), l).toEqual([]);
      expect(trSpokenRepair(l, "tr"), l).toBe(l);
    }
    expect(scanWorkerSoftMistakes({ screen: lines }, "tr")).toEqual([]);
    // Their narrations shipped before these rules: only what code would change without a semicolon is pinned.
    expect(trSpokenRepair(r.narration, "tr")).toBe(r.narration);
    expect(trSpokenSlips(r.narration, "tr").filter((s) => s.code === "tr_soru_cunku" || s.code === "tr_bos_baglac")).toEqual([]);
  });

  it("the better versions pass everything", () => {
    for (const b of BETTER) {
      expect(soft(b), b).toEqual([]);
      expect(slips(b), b).toEqual([]);
      expect(spoken(b), b).toBe(b);
      expect(hardIds(b), b).toEqual([]);
    }
  });

  it("every other language is left exactly as it was", () => {
    for (const l of ["en", "de"] as const)
      for (const t of loadGolden(l).topics) {
        expect(trSpokenSlips(t.reference.narration, l, { narration: true })).toEqual([]);
        expect(scanWorkerSoftMistakes({ narration: t.reference.narration }, l)).toEqual([]);
        expect(trSpokenRepair(t.reference.narration, l, { semicolon: true })).toBe(t.reference.narration);
        const lines = screenLines(t.reference.scenes as Sc[]);
        expect(voiceSlips(t.reference.narration, { language: l, address: "formal" }, lines).join("\n"), t.id).not.toMatch(/read a card aloud/);
      }
  });
});

describe("the register (docs/KNOWN_MISTAKES.md)", () => {
  it("has a row for each of KM-180 to KM-191, naming this file", () => {
    const doc = fs.readFileSync(path.join(__dirname, "..", "..", "..", "docs", "KNOWN_MISTAKES.md"), "utf8");
    for (let n = 180; n <= 191; n++) {
      const row = doc.split("\n").find((l) => l.startsWith(`| KM-${n} |`));
      expect(row, `KM-${n}`).toBeTruthy();
      expect(row, `KM-${n}`).toContain("tr-sample-2026-12-07.test.ts");
    }
  });
  it("the soft rules are not in the hard list", () => {
    const hardCodes = new Set(WORKER_KNOWN_RULES.map((r) => r.code));
    for (const r of WORKER_SOFT_RULES) expect(hardCodes.has(r.code), r.code).toBe(false);
    expect(WORKER_SOFT_RULES.map((r) => r.id)).toEqual(["KM-180", "KM-181"]);
  });
});

/**
 * The independent review of PR #344 at 8dab148: a code repair must never
 * write wrong Turkish. When in doubt the text stays as it is; the soft checks
 * and the prompts carry the rest. Every input below is from that review.
 */
describe("review of PR #344: a repair never writes wrong Turkish", () => {
  const card = (over: Partial<ShootCard>): ShootCard => ({ opening: "Beyazlatmadan sonra dişleriniz sızlıyor mu?", points: ["Bu sızı çoğu kişide birkaç günde geçer.", "Hafif ve kısa süren bir sızı normaldir."], closing: "Sızı geçene kadar yumuşak kıllı bir fırçayla fırçalayın.", avoid: ["Söz vermeyin"], setup: ["Dikey çekin"], minutes: 1, ...over });

  it.each([
    ["Dilerseniz çay içebilirsiniz.", "Diş eti için yumuşak bir fırça kullanın."],
    ["Aklınıza takılanı hekiminize sorabilirsiniz.", "Bu bir sorun değil."],
    ["O gün evde kalabilirsiniz.", "Kalın saplı bir fırça seçin."],
    ["İsterseniz florürlü gargara da kullanabilirsiniz.", "Florürlü gargara kullanın."],
    ["Sonra ılık kompres de koyabilirsiniz.", "Yanağınıza soğuk kompres koyun."],
    // Third review (0e8f6b6): the repair is gone, so these come out exactly as written too.
    ["İkinci günden sonra sıcak kompres koyabilirsiniz.", "İlk gün yanağınıza soğuk kompres koyun."],
    ["Yemekten sonra ağzınızı suyla çalkalayabilirsiniz.", "İlk gün ağzınızı suyla çalkalayın demeyin.\nErtesi gün suyla çalkalayın."],
    ["Gerekirse kompres koyabilirsiniz.", "Yanağınıza soğuk kompres koyun."],
    ["Süre kesebilirsiniz demeyin.", "Süre kesin değil.\nİpi süre kesin."],
    ["Yanağınıza soğuk kompres koyabilirsiniz.", "Yanağınıza soğuk kompres koyun."],
    ["Hassasiyet macunu sürebilirsiniz.", "Hassasiyet macunu sürün."],
  ])("a card's '-ebilirsiniz' comes out exactly as written, and costs no retry: %s", (line, script) => {
    const c = card({ points: [line, "Hafif ve kısa süren bir sızı normaldir."] });
    for (const p of [c.points, [c.points[1], line]]) {
      const x = { ...c, points: p };
      expect(withSpokenCard(x, "tr", script)).toBe(x);
      expect(withSpokenCard({ ...x, closing: line }, "tr", script).closing).toBe(line);
    }
    expect(shootCardProblems(c, `${script}\n${c.opening}\n${c.points[1]}\n${c.closing}`, TR_CLINIC).join("\n")).not.toMatch(/soften|order/);
  });

  it("no code path knows softened orders any more: only the prompt asks", async () => {
    const source = fs.readFileSync(path.join(__dirname, "shoot-card.ts"), "utf8");
    expect(source).not.toMatch(/softenedOrders|softens what the approved script/);
    expect(Object.keys(await import("./shoot-card.js"))).not.toContain("softenedOrders");
    expect(shootCardSystem("TR", "tr")).toContain("Keep the script's orders as orders.");
  });

  it("the Turkish card lines follow the script's language, the advertising rule the country", () => {
    const trInDe = shootCardSystem("DE", "tr");
    expect(trInDe).toMatch(/"koyun" not "koyabilirsiniz"/);
    expect(trInDe).toMatch(/never an announcement \("birlikte açıklayalım"\)/);
    expect(trInDe).toMatch(/no English: "script"/);
    expect(trInDe).not.toMatch(/RG 33075/);
    const enInTr = shootCardSystem("TR", "en");
    expect(enInTr).not.toMatch(/koyun|birlikte|no English|çiğne/);
    expect(enInTr).toMatch(/RG 33075/);
    expect(shootCardSystem("TR", "tr")).toBe(shootCardSystem("TR"));
    expect(shootCardSystem("US", "en")).toBe(shootCardSystem("US"));
    expect(shootCardSystem("TR", "tr").length).toBeLessThanOrEqual(3300);
  });

  it("hashtags: a whole tag from the list, or exactly as written", () => {
    for (const [from, to] of [
      ["disetikanamasi", "dişetikanaması"],
      ["dishekimligi", "dişhekimliği"],
      ["agizbakimi", "ağızbakımı"],
      ["disfircasi", "dişfırçası"],
      ["dismacunu", "dişmacunu"],
      ["diseti", "dişeti"],
      ["implantsonrasibakim", "implantsonrasıbakım"],
      ["disbeyazlatma", "dişbeyazlatma"],
      ["cocukdissagligi", "çocukdişsağlığı"],
      ["gulumseme", "gülümseme"],
    ] as const)
      expect(trHashtagLetters(from), from).toBe(to);
    // Not in the list: never half-converted.
    for (const same of ["sagliginiz", "hadisler", "disetikanamasitedavisi", "dishekimligifakultesi", "disiplin", "disko", "paradis", "saglik", "agiz", "toString", "constructor"]) expect(trHashtagLetters(same), same).toBe(same);
    expect(finalHashtags(["sagliginiz", "hadisler", "disetikanamasi", "dishekimligi"], TR_CLINIC)).toEqual(["örnekdişkliniği", "sagliginiz", "hadisler", "dişetikanaması", "dişhekimliği"]);
  });

  it("genitive: an object clause is left alone (the viewer is the subject)", () => {
    for (const ok of [
      "Protez nasıl temizleyeceğinizi hekiminiz gösterir.",
      "Diş nasıl fırçalayacağınızı anlatalım.",
      "Plak ne zaman takacağınızı hekiminiz söyler.",
      "Protez nasıl temizleyeceğini bilmeyen çok kişi var.",
      "Diş nasıl fırçalayacağını çocuğunuza gösterin.",
      "Tel ne zaman çıkaracağınızı sorun.",
      "Dolgu ne zaman yaptıracağınıza siz karar verin.",
      "Diş ne zaman çekileceğinizi söyleriz.",
      "Protez nasıl sileceğini bilmeyen çok kişi var.",
      "Diş ne kadar bileceğini sormayın.",
      "Plak nasıl çizeceğini anlatmayın.",
      "Dolgu nasıl deleceğini anlatmayın.",
    ])
      expect(spoken(ok), ok).toBe(ok);
  });

  it("genitive: a passive or an intransitive verb still gets it", () => {
    for (const [from, to] of [
      ["Diş ne zaman takılacağına dair kesin bir süre vermeyin.", "Dişin ne zaman takılacağına dair kesin bir süre vermeyin."],
      ["Protez nasıl temizleneceğini anlatmayın.", "Protez nasıl temizleneceğini anlatmayın."],
      ["Tel ne zaman çıkarılacağını hekiminiz söyler.", "Telin ne zaman çıkarılacağını hekiminiz söyler."],
      ["Ağrı ne kadar süreceğini kimse bilemez.", "Ağrının ne kadar süreceğini kimse bilemez."],
      ["Şişlik ne zaman ineceğini söylemeyin.", "Şişliğin ne zaman ineceğini söylemeyin."],
      ["Sızı ne zaman geçeceğine dair söz vermeyin.", "Sızının ne zaman geçeceğine dair söz vermeyin."],
    ] as const)
      expect(spoken(from), from).toBe(to);
  });

  it("genitive: a card line over 80 characters gets it too, so the voice and the screen say the same", () => {
    const long = "Diş ne zaman takılacağına dair kesin bir tarih vermek doğru olmaz, kaynaşmayı bekleriz.";
    expect(long.length).toBeGreaterThan(80);
    const plan = { title: "t", aspect: "9:16", scenes: [{ kind: "hook", text: "İmplant yapıldı. Diş neden hemen takılmıyor?", seconds: 3 }, { kind: "statement", text: long, seconds: 4 }, { kind: "cta", text: "O tarafla sert bir şey çiğnemeyin.", seconds: 3 }], voiceover: { text: long, voice: "nova" } } as unknown as ScenePlan;
    const out = withSpokenRepairs(plan, "tr");
    expect(screenLines(out.scenes as unknown as RubricScene[])[1]).toBe(`Dişin${long.slice(3)}`);
    expect(out.voiceover?.text).toBe(`Dişin${long.slice(3)}`);
    // Each field's own limit in the plan schema: a line a repair would make invalid stays as written.
    const label = "Diş ne zaman takılacağına dair kesin bir tarih vermek doğru olmaz, bekleyeceğiz";
    const heading = "Diş ne zaman takılacağına dair kesin bir tarih yok, kaynaşma bitmeli.";
    const item = "Diş ne zaman takılacağına dair kesin bir tarih vermek doğru olmaz, önce kaynaşma bitmeli.";
    const side = "Diş ne zaman takılacağına dair kesin bir tarih vermek doğru olmaz, önce kaynaşmanın bitmesini bekler, sonra ölçü alırız";
    expect([label.length, heading.length, item.length, side.length]).toEqual([79, 69, 89, 119]);
    const tight = {
      title: "t",
      aspect: "9:16",
      scenes: [
        { kind: "hook", text: item, seconds: 3 },
        { kind: "stat", value: "3-6 ay", label, seconds: 4 },
        { kind: "list", heading, items: [item, "Kaynaşma beklenir"], seconds: 5 },
        { kind: "compare", left: { label: "Erken", text: side }, right: { label: "Zamanında", text: "Diş sağlam oturur." }, seconds: 5 },
        { kind: "cta", text: item, seconds: 3 },
      ],
    } as unknown as ScenePlan;
    const valid = (p: ScenePlan) => p.scenes.map((sc) => sceneSchema.safeParse(sc).error?.message ?? "ok");
    expect(new Set(valid(tight))).toEqual(new Set(["ok"]));
    const kept = withSpokenRepairs(tight, "tr");
    expect(kept).toBe(tight);
    // Two characters shorter, each fits its field after the repair, gets it, and is still a valid plan.
    const roomy = JSON.parse(JSON.stringify(tight).replaceAll("kesin ", "tam ")) as ScenePlan;
    const fixed = withSpokenRepairs(roomy, "tr");
    expect(new Set(valid(fixed))).toEqual(new Set(["ok"]));
    expect(JSON.stringify(fixed).match(/Dişin ne zaman takılacağına/g)).toHaveLength(6);
    expect(JSON.stringify(fixed)).not.toMatch(/"Diş ne zaman/);
    // A repair that adds whole words to a long card is still left for the wording note (KM-176).
    const chew = { ...plan, scenes: [{ kind: "cta", text: "Kalıcı dolgunuz yapılana kadar, hekiminiz aksini söylemedikçe o tarafla sert çiğnemeyin.", seconds: 3 }], voiceover: undefined } as unknown as ScenePlan;
    expect(withSpokenRepairs(chew, "tr")).toBe(chew);
  });

  it("'o yüzden' before reassurance follows from 'it is normal'", () => {
    for (const ok of [
      "İlk günlerde hafif sızı normal, o yüzden endişelenmeyin.",
      "İlk günlerde hafif sızı normal, bu yüzden paniğe kapılmayın.",
      "Bu doğal bir süreç, o yüzden sabırlı olun.",
      "Şişlik normal, o yüzden telaşlanmayın.",
      "Bu beklenen bir durum, bu yüzden korkmayın.",
      "Hafif kanama normaldir, o yüzden merak etmeyin.",
      "Bu normal, o yüzden içiniz rahat olsun.",
      "Hafif kanama normal, o yüzden fırçalamayı bırakmayın.",
      "Diş eti kanaması ilk günlerde normal, bu yüzden diş ipini bırakmayın.",
      "Aralar geniş görünür, bu normal, o yüzden şaşırmayın.",
      "Bu beklenen bir durum, o yüzden üzülmeyin.",
      "Hafif sızı normal, bu yüzden kaygılanmayın.",
      "Şişlik normal, o yüzden bir şey yapmanıza gerek yok.",
      "Bu doğal bir süreç, bu yüzden ayrıca ilaç kullanmanız gerekmez.",
    ])
      expect(slips(ok), ok).toEqual([]);
    // What it was made for is still heard.
    expect(slips("Bu normal bir tepki, o yüzden yanağınıza soğuk kompres koyun.")).toEqual(["tr_bos_baglac"]);
  });

  it("'Çünkü' after any question that asks for the reason is its answer", () => {
    for (const ok of [
      "Sebebi ne? Çünkü diş taşı diş etini iltihaplandırır.",
      "Bunun nedeni ne? Çünkü kök yüzeyi açıkta kalır.",
      "Peki bu neyden olur? Çünkü mine incelmiştir.",
      "Hangi sebeple kanıyor? Çünkü diş eti iltihaplı.",
      "Bu ne yüzden olur? Çünkü plak birikir.",
    ])
      expect(slips(ok), ok).not.toContain("tr_soru_cunku");
    expect(slips("Dişiniz sızlıyor mu? Çünkü mine incelmiştir.")).toContain("tr_soru_cunku");
  });

  it("a title keeps its capitals", () => {
    expect(spoken("Bu Olağandır")).toBe("Bu Normal");
    expect(spoken("Unutmamak Adına")).toBe("Unutmamak İçin");
    expect(spoken("Şişlik artabilir, bu olağandır.")).toBe("Şişlik artabilir, bu normal.");
    expect(spoken("Dikişleri zorlamamak adına o tarafla çiğnemeyin.")).toBe("Dikişleri zorlamamak için o tarafla çiğnemeyin.");
  });

  it("'script' inside an address or a file name is not rewritten", () => {
    for (const ok of ["Kaynak: https://example.com/script/123", "Dosya adı script.js olarak kalsın.", "www.example.com/script adresini okumayın."]) {
      const c = card({ avoid: [ok] });
      expect(withSpokenCard(c, "tr", "Beyazlatmadan sonra dişleriniz sızlıyor mu?")).toBe(c);
    }
    expect(withSpokenCard(card({ setup: ["Script elinizde olsun, script.pdf dosyasını açmayın."] }), "tr", "x").setup[0]).toBe("Metin elinizde olsun, script.pdf dosyasını açmayın.");
  });

  it("a semicolon stays inside brackets and between the items of a list", () => {
    for (const ok of [
      "Ağrı; şişlik; kızarıklık görülürse hekiminize gösterin.",
      "Şişlik birkaç gün sürer (2-3 gün; bazen 4).",
      "Şunlara dikkat edin: ağrı; şişlik; ateş.",
      "Yumuşak fırça; hassasiyet macunu kullanın.",
    ])
      expect(read(ok), ok).toBe(ok);
    // Between two full clauses it is a full stop, as before.
    expect(read("Sızı çoğu kişide birkaç günde geçer; bu arada yumuşak bir fırça kullanın.")).toBe("Sızı çoğu kişide birkaç günde geçer. Bu arada yumuşak bir fırça kullanın.");
    expect(read("Kaynaşma birkaç ay sürer; “dişi ondan sonra takarız” deriz.")).toBe("Kaynaşma birkaç ay sürer. “Dişi ondan sonra takarız” deriz.");
    expect(read("Sızı çoğu kişide birkaç günde geçer;")).toBe("Sızı çoğu kişide birkaç günde geçer.");
    // The narration is heard, so there every semicolon is still a full stop (KM-179, as merged).
    expect(spoken("Genellikle aşındırmaz; mine korunur.")).toBe("Genellikle aşındırmaz. Mine korunur.");
    // The run's captions through the caption path.
    for (const c of [WAIT.caption, SCALING.caption, WHITENING.caption, AFTERCARE.caption]) expect(read(c)).not.toMatch(/;|kendi hekim/);
    // A sentence with a colon before the semicolon, or with two or more semicolons, is a list: every one stays.
    for (const ok of [
      "Şu durumlarda beklemeden hekiminize gösterin: giderek artan ağrı; yanağa yayılan şişlik; geçmeyen ateş.",
      "Üç şey önemli: yumuşak bir fırça; florürlü bir macun; günde bir kez diş ipi.",
      "Ağrı; şişlik görülürse hekiminize gösterin; kontrolü beklemenize gerek yok.",
      "Şunu unutmayın: sızı çoğu kişide birkaç günde geçer; bu arada yumuşak bir fırça kullanın.",
      "Sabah yumuşak bir fırça kullanın; öğlen ağzınızı suyla çalkalayın; akşam diş ipini unutmayın.",
    ])
      expect(read(ok), ok).toBe(ok);
    // The next sentence is read on its own.
    expect(read("Üç şey önemli: fırça; macun; ip. Sızı çoğu kişide birkaç günde geçer; bu arada yumuşak bir fırça kullanın.")).toBe("Üç şey önemli: fırça; macun; ip. Sızı çoğu kişide birkaç günde geçer. Bu arada yumuşak bir fırça kullanın.");
  });

  it("scope: only Turkish is read by the new checks", () => {
    const en = { ...TR_CLINIC, name: "Bright Dental", country: "US", language: "en" as const };
    const c = card({ opening: "Let's take a look at why teeth feel sensitive after whitening.", points: ["The gel briefly irritates the inner layer of the tooth.", "A short, mild twinge is normal."], closing: "Use a soft brush until it settles.", avoid: ["Do not read the script word for word"] });
    const script = "Teeth sensitive after whitening?\nThe gel briefly irritates the inner layer of the tooth.\nA short, mild twinge is normal.\nUse a soft brush until it settles.";
    expect(shootCardProblems(c, script, en).join("\n")).not.toMatch(/announces|is English|soften/);
    expect(withSpokenCard(c, "en", script)).toBe(c);
    for (const l of ["en", "de", "es", "pt", "pl", "ar", "ja", "fr", "it"]) {
      expect(announcingOpening("In this video, we'll look at it. Bunu birlikte açıklayalım.", l), l).toBeUndefined();
      expect(englishWordIn("El script dice hook.", l), l).toBeUndefined();
    }
    const es = "Cepillarse fuerte no limpia mejor que hacerlo con suavidad. Incline el cepillo hacia la encía y no apriete demasiado.";
    expect(voiceSlips(es, { language: "es", address: "formal" }, es.split(/(?<=\.)\s+/)).join("\n")).not.toMatch(/read a card aloud/);
  });
});
