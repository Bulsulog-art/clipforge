/**
 * The register's worker-only rules (known-mistakes-worker.ts): each pinned
 * with the text that was seen, its good counterpart passing, and run over
 * everything that is already known to be good (hook bank, reference and
 * baseline scripts, published samples, the web's live preview library) so
 * a rule that would reject good scripts fails here first.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { WORKER_KNOWN_RULES, scanWorkerKnownMistakes } from "./known-mistakes-worker.js";
import { captionProblems, scriptProblems, SCREEN_LINE_MAX_UNSPACED } from "./week.js";
import { screenLines, type RubricScene } from "./rubric.js";
import { EXAMPLES, HOOK_BANK } from "./examples.js";
import { AFTERCARE_GUIDE } from "./accuracy.js";
import type { ScenePlan } from "../remotion/scene-plan.js";

const ids = (parts: Parameters<typeof scanWorkerKnownMistakes>[0], lang: string) => [...new Set(scanWorkerKnownMistakes(parts, lang).map((h) => h.id))];

describe("KM-46: bleeding that keeps coming back called normal", () => {
  const ctx = "Ce saignement quand vous vous brossez, ça vous arrive ?";
  it.each([
    ["fr", "Normal si cela revient souvent."],
    ["en", "Bleeding gums are normal, even if it happens often."],
    ["de", "Zahnfleischbluten ist normal, auch wenn es häufig vorkommt."],
    ["es", "Es normal que sangren las encías a menudo."],
    ["tr", "Diş eti sık sık kanıyorsa bu normaldir."],
  ])("%s: %s", (lang, line) => {
    expect(ids({ hook: ctx, screen: [line] }, lang)).toEqual(["KM-46"]);
  });

  it.each([
    ["fr", "Pas normal si cela revient souvent."],
    ["fr", "Si vos gencives saignent souvent, parlez-en au prochain contrôle."],
    ["en", "Bleeding that keeps coming back is not normal."],
    ["en", "A little bleeding when you start flossing is normal and usually settles."],
    ["de", "Häufiges Zahnfleischbluten ist nicht normal."],
    ["es", "No es normal que sangren a menudo."],
    ["tr", "Sık kanama normal değildir."],
  ])("passes %s: %s", (lang, line) => {
    expect(ids({ hook: ctx, screen: [line] }, lang)).toEqual([]);
  });

  it("needs bleeding in the script (\"normal\" and \"often\" about something else pass)", () => {
    expect(ids({ screen: ["Sensibilité : normal si cela revient souvent après le blanchiment ?"] }, "fr")).toEqual([]);
  });
});

describe("KM-192: a hook whose premise contradicts its answer", () => {
  it("catches the spoken hook of the EN homepage hero (en/whitening-myths-debunked)", () => {
    const narration =
      "Thinking about whitening because it might wear down enamel? Usually, when you use it the way your dentist tells you, it doesn’t thin enamel.";
    expect(ids({ narration }, "en")).toEqual(["KM-192"]);
    expect(ids({ hook: "Thinking about whitening because it might wear down enamel?" }, "en")).toEqual(["KM-192"]);
  });
  it.each([
    ["en", "Considering aligners because they could damage your teeth?"],
    ["en", "Planning to get veneers because they may weaken your teeth?"],
    ["de", "Überlegen Sie ein Bleaching, weil es den Zahnschmelz schädigen könnte?"],
    ["es", "¿Pensando en blanquear porque podría desgastar el esmalte?"],
    ["fr", "Vous pensez au blanchiment parce qu'il pourrait abîmer l'émail ?"],
  ])("%s: %s", (lang, line) => {
    expect(ids({ hook: line }, lang)).toEqual(["KM-192"]);
  });
  it.each([
    ["en", "Worried whitening might wear down enamel?"], // the fix
    ["en", "Skipping whitening because it might wear down enamel?"],
    ["en", "Putting off whitening because it might hurt?"],
    ["en", "Thinking about whitening? It might wear down enamel, so ask first."],
    ["en", "Thinking about whitening because your teeth look yellow?"],
    ["de", "Verzichten Sie auf Bleaching, weil es den Zahnschmelz schädigen könnte?"],
    ["es", "¿Evitas blanquear porque podría desgastar el esmalte?"],
    ["fr", "Vous hésitez à blanchir parce que cela pourrait abîmer l'émail ?"],
  ])("passes %s: %s", (lang, line) => {
    expect(ids({ hook: line }, lang)).toEqual([]);
  });
});

describe("KM-53: \"strong colours\" in other languages", () => {
  it("catches the Arabic whitening sample's line", () => {
    expect(ids({ narration: "السبب بسيط: السطح يكون في هذه المرحلة أكثر حساسية للتصبغات، لذلك ننصح بتأجيل الألوان القوية لفترة قصيرة." }, "ar")).toEqual(["KM-53"]);
  });
  it.each([
    ["de", "Meiden Sie starke Farben für ein, zwei Tage."],
    ["de", "Kräftige Farben sind kurz danach oft ungünstig."], // de/bleaching-zahnschmelz narration
    ["de", "Nach dem Bleaching sind stark gefärbte Getränke kurz eher ungünstig."], // its card until 29.11.2026
    ["fr", "Évitez les couleurs fortes pendant 48 heures."],
    ["es", "Evita los colores fuertes un par de días."],
    ["tr", "Güçlü renkli içeceklerden kaçının."],
  ])("%s: %s", (lang, line) => {
    expect(ids({ screen: [line] }, lang)).toEqual(["KM-53"]);
  });
  it.each([
    ["ar", "خففوا القهوة والشاي والمشروبات ذات الألوان القوية ليوم أو يومين."],
    ["ar", "قهوة، شاي، ومشروبات ملونة"],
    ["fr", "Évitez le café, le thé et le vin rouge pendant 48 heures."],
    ["de", "Meiden Sie stark färbende Getränke wie Kaffee, Tee und Rotwein."],
    ["de", "Verzichten Sie nach dem Bleaching ein, zwei Tage auf Kaffee, Tee und Rotwein."], // its card now
    ["en", "Avoid strong colours briefly."], // English is KM-13 (known-mistakes.ts), not this rule
  ])("passes %s: %s", (lang, line) => {
    expect(ids({ screen: [line] }, lang)).toEqual([]);
  });
});

describe("KM-47: water only with aligners, for the staining alone", () => {
  const de = {
    hook: "Kaffee macht Aligner schneller gelb als gedacht.",
    screen: ["Getränke färben und belasten den Kunststoff.", "Mit Schiene nur Wasser"],
    narration: "Darum mit Schiene nur Wasser, vor dem Einsetzen ausspülen, nach dem Essen putzen.",
  };
  it("catches the published German aligner script (once, however many lines say it)", () => {
    const hits = scanWorkerKnownMistakes(de, "de");
    expect(hits.map((h) => h.id)).toEqual(["KM-47"]);
    expect(hits[0].fix).toMatch(/decay/);
  });
  it("passes once the decay or erosion reason is given anywhere in the script", () => {
    expect(ids({ ...de, narration: `${de.narration} Zucker und Säure unter der Schiene fördern Karies.` }, "de")).toEqual([]);
    expect(ids({ ...de, screen: [...de.screen, "Zucker bleibt unter der Schiene."] }, "de")).toEqual([]);
  });
  it.each([
    ["en", "With aligners in, drink only water.", "Coffee stains the trays."],
    ["tr", "Şeffaf plak takılıyken yalnızca su için.", "Çay plağı lekeler."],
    ["es", "Con los alineadores puestos, solo agua.", "El café los mancha."],
    ["pl", "W nakładkach pij tylko wodę.", "Kawa je przebarwia."],
    ["ar", "مع التقويم الشفاف اشربوا الماء فقط.", "القهوة تلون المصفف."],
  ])("%s, staining only", (lang, water, stain) => {
    expect(ids({ screen: [stain, water] }, lang)).toEqual(["KM-47"]);
  });
  it.each([
    ["en", "With aligners in, drink only water.", "Sugary drinks trapped under the tray raise the risk of decay."],
    ["tr", "Şeffaf plak takılıyken yalnızca su için.", "Şekerli içecek plağın altında kalırsa çürük riski artar."],
    ["ar", "مع التقويم الشفاف اشربوا الماء فقط.", "السكر تحت المصفف يزيد خطر التسوس."],
  ])("%s, with the reason", (lang, water, why) => {
    expect(ids({ screen: [water, why] }, lang)).toEqual([]);
  });
  it("only applies to aligner scripts", () => {
    expect(ids({ screen: ["After whitening, only water for an hour."] }, "en")).toEqual([]);
  });
  it("the clinical guide the writers get says it, so a script in its words passes", () => {
    const guide = AFTERCARE_GUIDE.split("\n").find((l) => /aligners 20-22 hours/.test(l))!;
    expect(guide).toBeTruthy();
    expect(ids({ narration: guide }, "en")).toEqual([]);
  });
  it("the caption counts the approved script's reasons", () => {
    const narration = "Mit Schiene nur Wasser: Zucker unter der Schiene fördert Karies.";
    expect(captionProblems("Mit Aligner nur Wasser, dann bleibt alles klar.", narration, "DE", { language: "de" }).join(" ")).not.toMatch(/KM-47/);
    expect(captionProblems("Mit Aligner nur Wasser, dann bleibt alles klar.", "Kaffee färbt die Schiene.", "DE", { language: "de" }).join(" ")).toMatch(/KM-47/);
  });
});

describe("the worker-only rules run in the post-check", () => {
  const plan = (screen: string[], narration: string, language = "fr") =>
    ({
      title: "t",
      aspect: "9:16",
      scenes: [
        { kind: "hook", text: "Ce saignement au brossage, ça vous arrive ?", seconds: 3 },
        ...screen.map((text) => ({ kind: "statement", text, seconds: 3 })),
        { kind: "cta", text: "Si vos gencives saignent souvent, parlez-en au prochain contrôle.", seconds: 3 },
      ],
      voiceover: { text: narration, voice: "nova" },
      language,
    }) as unknown as ScenePlan;
  it("scriptProblems sends KM-46 back with its register id", () => {
    const p = scriptProblems(plan(["Normal si cela revient souvent."], "Ce saignement au brossage, ça vous arrive ? Une gencive irritée peut saigner."), { language: "fr", country: "FR" });
    expect(p.join("\n")).toMatch(/screen: "Normal si cela revient souvent\." — .*\(known mistake KM-46\)/);
    expect(scriptProblems(plan(["Pas normal si cela revient souvent."], "Ce saignement au brossage, ça vous arrive ? Une gencive irritée peut saigner."), { language: "fr", country: "FR" }).join("\n")).not.toMatch(/KM-46/);
  });
});

describe("KM-58: a Japanese on-screen line has a length limit too", () => {
  const ja = (line: string) =>
    ({
      title: "t",
      aspect: "9:16",
      scenes: [
        { kind: "hook", text: "冷たい水だけしみます", seconds: 3 },
        { kind: "statement", text: line, seconds: 4 },
        { kind: "cta", text: "しみたら、気軽にご相談ください", seconds: 3 },
      ],
      voiceover: { text: "冷たい水だけしみます。", voice: "nova" },
    }) as unknown as ScenePlan;
  it("sends back a card far over the brief's 50 characters", () => {
    const long = "しみる原因は、強く磨くクセだけとは限りません。むし歯や歯ぎしりでも起こるので、気になるときは診察で確認します。念のため早めにご相談ください。";
    expect([...long].length).toBeGreaterThan(SCREEN_LINE_MAX_UNSPACED);
    expect(scriptProblems(ja(long), { language: "ja", country: "JP" }).join(" ")).toMatch(/too long to read/);
  });
  it("leaves the cards of the live Japanese preview library alone", () => {
    const dir = path.join(__dirname, "../../../web/public/dentvideo/preview/ja");
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
      const p = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as { scenes: RubricScene[] };
      for (const l of screenLines(p.scenes)) expect([...l].length, `${f}: ${l}`).toBeLessThanOrEqual(SCREEN_LINE_MAX_UNSPACED);
    }
  });
});

describe("no false positives on what is known to be good", () => {
  it("the hook bank, the reference scripts and the baseline scripts trip nothing", () => {
    for (const [lang, hooks] of Object.entries(HOOK_BANK)) for (const h of hooks) expect(scanWorkerKnownMistakes({ hook: h }, lang), `${lang}: ${h}`).toEqual([]);
    for (const e of EXAMPLES) {
      const hook = e.scenes.find((s) => s.kind === "hook")?.text ?? "";
      const lines = screenLines(e.scenes as unknown as RubricScene[]);
      expect(scanWorkerKnownMistakes({ hook, screen: lines.filter((l) => l !== hook), narration: e.narration }, e.language), e.language).toEqual([]);
    }
    const base = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/baseline-scripts.json"), "utf8")) as { language: string; scenes: RubricScene[]; narration?: string; caption?: string }[];
    // The baseline records what the November 2026 pipeline wrote (docs/PREVIEW_RERENDER.md
    // "Not changed on purpose"). One German script says the vague line KM-53 is for
    // ("Vermeiden Sie stark gefärbte Lebensmittel."), caught since the German pattern
    // learnt "stark gefärbt" (29.11.2026). Pinned here so nothing else slips in.
    // KM-126 (2026-12-03): three Turkish baseline lines are the stock filler the rule is for
    // ("…kullanmayı unutmayın.", "Unutmayın, doğru bakım…", "…diş sağlığınız için önemlidir.").
    const BASELINE_HITS: Record<string, string[]> = {
      "Bleaching schwächt den Zahnschmelz? Der Mythos.": ["KM-53"],
      "Diş implantları 10 yıl ve daha fazlasını sürebilir.": ["KM-126"],
      "Beyazlatma sonrası 48 saat dikkat etmelisiniz.": ["KM-126"],
      "Diş taşı diş etlerinizi sessizce nasıl tehdit eder?": ["KM-126"],
    };
    for (const b of base) {
      const hook = b.scenes.find((s) => s.kind === "hook")?.text ?? "";
      const hits = scanWorkerKnownMistakes({ hook, screen: screenLines(b.scenes).filter((l) => l !== hook), narration: b.narration, caption: b.caption }, b.language);
      expect([...new Set(hits.map((h) => h.id))], hook).toEqual(BASELINE_HITS[hook] ?? []);
    }
  });

  // The live preview library (screen text only; its narration is audio). A
  // hit here is a flaw on dentvideo.com: it must be a row marked live in the
  // register, and the list below changes only together with that row.
  const LIVE = new Map<string, string[]>([
    ["ar/whitening-qahwa-baad-altabyid.json", ["KM-53"]],
    ["de/aligners-warum-aligner-sich-verfaerben.json", ["KM-47"]],
    // The Turkish samples the owner called illogical and unnecessary (2026-12-03), live until re-rendered.
    ["tr/cleaning-dis-tasi-ve-dis-eti-kanamasi.json", ["KM-125", "KM-126", "KM-127"]],
    ["tr/implant-implant-tedavisinin-asamalari.json", ["KM-125"]],
    ["tr/whitening-beyazlatma-sonrasi-hassasiyet.json", ["KM-125"]],
  ]);
  it("the web's live preview library: only the live flaws the register lists", () => {
    const root = path.join(__dirname, "../../../web/public/dentvideo/preview");
    const found = new Map<string, string[]>();
    for (const lang of fs.readdirSync(root).filter((d) => /^[a-z]{2}$/.test(d))) {
      for (const f of fs.readdirSync(path.join(root, lang)).filter((x) => x.endsWith(".json"))) {
        const p = JSON.parse(fs.readFileSync(path.join(root, lang, f), "utf8")) as { scenes: RubricScene[] };
        const hook = p.scenes.find((s) => s.kind === "hook")?.text ?? "";
        const hit = [...new Set(scanWorkerKnownMistakes({ hook, screen: screenLines(p.scenes).filter((l) => l !== hook) }, lang).map((h) => h.id))];
        if (hit.length) found.set(`${lang}/${f}`, hit);
      }
    }
    expect(Object.fromEntries(found)).toEqual(Object.fromEntries(LIVE));
  });

  it("every rule has a row in the register", () => {
    const doc = fs.readFileSync(path.join(__dirname, "../../../docs/KNOWN_MISTAKES.md"), "utf8");
    for (const r of WORKER_KNOWN_RULES) {
      const row = doc.split("\n").find((l) => l.startsWith(`| ${r.id} |`));
      expect(row, r.id).toBeTruthy();
      expect(row, r.id).toMatch(/known-mistakes-worker/);
    }
    expect(doc).toMatch(/^\| KM-58 \|/m);
  });
});
