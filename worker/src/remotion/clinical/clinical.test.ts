import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { contrastRatio } from "../theme.js";
import { CLINICAL_PHOTOS_2K, PHOTOS_2K } from "../backgrounds.js";
import { MAX_SOURCE_UPSCALE, OUTPUT_SCALE as RENDER_SCALE } from "../resolution.js";
import type { ScenePlan } from "../scene-plan.js";
import { CLIPFORGE_THEMES, THEMES } from "../scene-plan.js";
import { offeredTheme } from "../plan-from-prompt.js";
import { DEFAULT_BRAND, INK, PAPER, roles, TEXT_MIN } from "./roles.js";
import { endCardSafe, EXCLUDED, frameIn, maxZoom, MAX_UPSCALE, metaOf, OUTPUT_SCALE, PHOTO_META, TOPIC_END, TOPIC_PHOTOS, upscaleOf } from "./photos.js";
import { DIAGRAMS, diagramAllowed } from "./topic.js";
import {
  clinicalBackgrounds,
  compareJudged,
  compareMarks,
  pickSide,
  SHEET,
  sheetPlace,
  estimateMeasure,
  FIRST_ITEM_MAX,
  FIT_FLOOR,
  itemTimes,
  fitLines,
  inkBox,
  lineIn,
  MIN_TEXT,
  MOTION,
  boxIn,
  outsideSafe,
  photoChangesOnlyOnCuts,
  planClinical,
  SAFE,
  T,
  textOut,
} from "./layout.js";

const here = path.dirname(fileURLToPath(import.meta.url));

/** The brand colours a clinic could hand us, from easy to hostile (spec: theme.test loop). */
const HOSTILE = ["#0F766E", "#FF6F61", "#FFD400", "#1F51FF", "#F8C8DC", "#111111", "#FFFFFF", "#00FF00", "#7F7F7F"];

describe("clinical roles: every brand colour stays readable", () => {
  for (const brand of HOSTILE) {
    it(`${brand}: onBrand on brand and brandInk on white are at least 4.5:1`, () => {
      const r = roles(brand);
      expect(contrastRatio(r.onBrand, r.brand)).toBeGreaterThanOrEqual(TEXT_MIN);
      expect(contrastRatio(r.brandInk, PAPER)).toBeGreaterThanOrEqual(TEXT_MIN);
      // The keyword tint sits behind ink text.
      expect(contrastRatio(INK, r.brandTint)).toBeGreaterThanOrEqual(TEXT_MIN);
    });
  }
  it("no brand colour falls back to the default", () => {
    expect(roles(undefined).brand.toLowerCase()).toBe(DEFAULT_BRAND.toLowerCase());
    expect(roles("not a colour").brand.toLowerCase()).toBe(DEFAULT_BRAND.toLowerCase());
  });
});

describe("clinical photos", () => {
  it("are exactly the 2K photos minus the excluded one", () => {
    expect(PHOTO_META.map((m) => m.id).sort()).toEqual([...PHOTOS_2K, ...CLINICAL_PHOTOS_2K].filter((id) => !EXCLUDED.has(id)).sort());
  });
  it("share the render scale and the upscale cap with resolution.ts", () => {
    expect(OUTPUT_SCALE).toBe(RENDER_SCALE);
    expect(MAX_UPSCALE).toBe(MAX_SOURCE_UPSCALE);
  });
  it("every topic pool names only known, non-excluded photos", () => {
    for (const ids of Object.values(TOPIC_PHOTOS)) for (const id of ids) expect(metaOf(`/dentvideo/backgrounds/${id}.jpg`), id).toBeDefined();
  });
  it("the end card never uses a stock treatment room (KM-67) or a person (KM-208)", () => {
    for (const id of [...TOPIC_PHOTOS.end, ...Object.values(TOPIC_END)]) {
      expect(metaOf(`/x/${id}.jpg`)?.room, id).toBeFalsy();
      expect(metaOf(`/x/${id}.jpg`)?.person, id).toBeFalsy();
      expect(endCardSafe(id!), id).toBe(true);
    }
  });
  it("no window, crop or push draws a source pixel above 1.1 device pixels (KM-195)", () => {
    const windows: [number, number][] = [
      [1080, 1920],
      [1080, 1000],
      [1080, 780],
      [1080, 1048],
      [1080, 560],
    ];
    for (const meta of PHOTO_META)
      for (const [w, h] of windows)
        for (const crop of ["wide", "tight"] as const)
          for (const p of [0, 0.5, 1]) {
            const f = frameIn(w, h, meta, crop, p);
            expect(upscaleOf(f)).toBeLessThanOrEqual(MAX_UPSCALE + 1e-9);
            // and the window is always covered
            expect(f.left).toBeLessThanOrEqual(0);
            expect(f.top).toBeLessThanOrEqual(0);
            expect(f.left + f.width).toBeGreaterThanOrEqual(w - 1e-6);
            expect(f.top + f.height).toBeGreaterThanOrEqual(h - 1e-6);
          }
    expect(maxZoom(1080, 1920)).toBeGreaterThan(1.06);
  });
});

const brushing: Pick<ScenePlan, "title" | "scenes" | "language" | "clinic" | "backgrounds"> = {
  title: "Proper brushing technique",
  language: "English",
  clinic: "Demo Dental Studio",
  scenes: [
    { kind: "hook", text: "Your toothbrush skips one spot every morning.", seconds: 3 },
    { kind: "statement", text: "Start at the gumline, not the center of the tooth.", seconds: 3 },
    { kind: "statement", text: "Angle the brush toward the gumline.", seconds: 3 },
    { kind: "compare", left: { label: "Too hard", text: "Scrubbing fast" }, right: { label: "Better", text: "Small gentle strokes" }, seconds: 4 },
    { kind: "list", heading: "Common misses", items: ["Back molars", "Inside fronts", "Along the gums"], seconds: 4 },
    { kind: "statement", text: "Two minutes gives each area enough attention.", seconds: 3 },
    { kind: "statement", text: "Small circles reach the gumline better.", seconds: 3 },
    { kind: "cta", text: "Ask if your brushing angle looks right at your next checkup.", seconds: 3 },
  ],
} as never;

describe("planClinical", () => {
  const photos = clinicalBackgrounds(brushing as ScenePlan);
  const seeds = [0, 1, 2, 7, 0x7fffffff, 0x80000000, 0xffffffff, 123456789];

  it("stages at most four photos, the last an end-card photo", () => {
    expect(photos.length).toBeLessThanOrEqual(4);
    const last = photos[photos.length - 1].match(/([a-z]+-\d{2})\.jpg$/)![1];
    expect(endCardSafe(last)).toBe(true);
  });

  for (const seed of seeds) {
    it(`seed ${seed}: a layout for every scene, no two alike in a row, no repeated shot, end last`, () => {
      const cp = planClinical(brushing, { photos, seed, allowUnsignedDiagrams: true });
      expect(cp.scenes).toHaveLength(brushing.scenes.length);
      for (const s of cp.scenes) expect(["card", "split", "diagram", "end", "footage"]).toContain(s.layout);
      for (let i = 1; i < cp.scenes.length; i++) expect(cp.scenes[i].layout, `scene ${i}`).not.toBe(cp.scenes[i - 1].layout);
      expect(cp.scenes.filter((s) => s.layout === "diagram").length).toBeLessThanOrEqual(2);
      expect(cp.scenes[0].layout).toBe("card");
      expect(cp.scenes[0].cardAt).not.toBe("top");
      expect(cp.scenes[cp.scenes.length - 1].layout).toBe("end");
      const shots = cp.scenes.filter((s) => s.shot).map((s) => `${s.shot!.src}|${s.shot!.crop}`);
      expect(new Set(shots).size).toBe(shots.length);
      const endShot = cp.scenes[cp.scenes.length - 1].shot;
      if (endShot) expect(endCardSafe(endShot.src.match(/([a-z]+-\d{2})\.jpg$/)![1])).toBe(true);
      // The hook opens on a photo with one clear subject (KM-208).
      expect(metaOf(cp.scenes[0].shot!.src)?.hook).toBe(true);
    });
  }

  it("scenes are back to back: hard cuts, photos change only on a cut", () => {
    const cp = planClinical(brushing, { photos, seed: 3, allowUnsignedDiagrams: true });
    let at = 0;
    for (const s of cp.scenes) {
      expect(s.from).toBe(at);
      at += s.frames;
    }
    const srcAt = (f: number) => cp.scenes.find((s) => f >= s.from && f < s.from + s.frames)?.shot?.src;
    expect(photoChangesOnlyOnCuts(cp, srcAt)).toBe(true);
    // a photo that changed mid-scene is caught
    expect(photoChangesOnlyOnCuts(cp, (f) => (f === 5 ? "x" : srcAt(f)))).toBe(false);
  });

  it("draws no diagram that a dentist has not signed off, unless a review render asks", () => {
    for (const id of Object.keys(DIAGRAMS) as (keyof typeof DIAGRAMS)[]) {
      if (!DIAGRAMS[id].signedOff) expect(diagramAllowed(id, false)).toBe(false);
      expect(diagramAllowed(id, true)).toBe(true);
    }
    for (const seed of seeds) {
      const cp = planClinical(brushing, { photos, seed });
      for (const s of cp.scenes) if (s.diagram) expect(DIAGRAMS[s.diagram].signedOff).toBe(true);
    }
    const review = planClinical(brushing, { photos, seed: 1, allowUnsignedDiagrams: true });
    expect(review.scenes.some((s) => s.layout === "diagram")).toBe(true);
  });

  it("highlights the keyword when the voice says it, else after a fixed delay", () => {
    const words = [
      { w: "Your", s: 0.1, e: 0.3 },
      { w: "toothbrush", s: 0.3, e: 0.8 },
      { w: "skips", s: 0.8, e: 1.1 },
      { w: "one", s: 1.1, e: 1.3 },
      { w: "spot", s: 1.3, e: 1.6 },
      { w: "every", s: 1.6, e: 1.9 },
      { w: "morning.", s: 1.9, e: 2.4 },
    ];
    const voiced = planClinical(brushing, { photos, seed: 1, words });
    expect(voiced.scenes[0].keyword).toBeDefined();
    expect(voiced.scenes[0].highlightFrom).toBe("voice");
    const silent = planClinical(brushing, { photos, seed: 1 });
    expect(silent.scenes[0].highlightFrom).toBe("fallback");
    // after the hook's lines have landed, plus the fixed delay
    expect(silent.scenes[0].highlightAt).toBeGreaterThanOrEqual(MOTION.fallbackDelay);
  });

  it("a different seed can change the layouts but the same seed never does", () => {
    const a = planClinical(brushing, { photos, seed: 11 }).scenes.map((s) => s.layout);
    const b = planClinical(brushing, { photos, seed: 11 }).scenes.map((s) => s.layout);
    expect(a).toEqual(b);
  });
});

describe("list items", () => {
  it("follow the voice, but the first never leaves its card empty for long", () => {
    const words = [
      { w: "Back", s: 2.0, e: 2.3 },
      { w: "molars", s: 2.3, e: 2.7 },
      { w: "Inside", s: 2.8, e: 3.1 },
      { w: "Along", s: 3.4, e: 3.6 },
    ];
    const at = itemTimes(["Back molars", "Inside fronts", "Along the gums"], 0, 150, words);
    expect(at[0]).toBeLessThanOrEqual(FIRST_ITEM_MAX);
    expect(at[1]).toBe(Math.round(2.8 * 30));
    expect(at[2]).toBe(Math.round(3.4 * 30));
  });
});

describe("KM-213 box entrance", () => {
  it("a card or sheet is solid within a few frames, never a slow ghost box over the photo", () => {
    expect(boxIn(0).opacity).toBe(0);
    expect(boxIn(2).opacity).toBeGreaterThan(0.8);
    expect(boxIn(MOTION.boxIn).opacity).toBe(1);
    expect(MOTION.boxIn).toBeLessThanOrEqual(5);
    const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "ClinicalVideo.tsx"), "utf8");
    expect(src).not.toMatch(/const enter = lineIn\(/);
    expect(src).not.toMatch(/opacity: a\(0\)\.opacity/);
  });
});

describe("KM-212 pending rows", () => {
  it("rows still to come show as a faint preview, never a blank reserved space", () => {
    const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "ClinicalVideo.tsx"), "utf8");
    const m = src.match(/export const GHOST = ([0-9.]+);/);
    expect(m).not.toBeNull();
    const ghost = Number(m![1]);
    // Visible enough to fill the sheet, faint enough to read as "coming".
    expect(ghost).toBeGreaterThanOrEqual(0.2);
    expect(ghost).toBeLessThanOrEqual(0.45);
    expect(src).toMatch(/Math\.max\(GHOST \* ghost\.opacity, own\.opacity\)/);
  });
});

describe("text fitting", () => {
  it("never goes below the floor or the 38 px minimum, and says when it overflows", () => {
    for (const role of Object.values(T)) {
      expect(role.size).toBeGreaterThanOrEqual(MIN_TEXT);
      expect(Math.floor(role.size * FIT_FLOOR)).toBeGreaterThanOrEqual(Math.min(MIN_TEXT, role.size) - 8);
    }
    const ok = fitLines("Angle the brush toward the gumline.", T.statement, SAFE.x1 - SAFE.x0, estimateMeasure);
    expect(ok.overflow).toBe(false);
    expect(ok.lines.length).toBeLessThanOrEqual(T.statement.maxLines);
    const long = fitLines("word ".repeat(80).trim(), T.hook, 700, estimateMeasure);
    expect(long.overflow).toBe(true);
    expect(long.size).toBeGreaterThanOrEqual(Math.round(T.hook.size * FIT_FLOOR) - 2);
  });

  it("flags ink outside the safe area", () => {
    const inside = inkBox(SAFE.x0, SAFE.y0 + 10, [400], 92, 1.08, "in");
    const below = inkBox(SAFE.x0, SAFE.y1 - 20, [400], 92, 1.08, "below");
    expect(outsideSafe([inside])).toHaveLength(0);
    expect(outsideSafe([below]).map((r) => r.what)).toEqual(["below"]);
  });
});

describe("motion", () => {
  it("KM-209: text holds, whole, up to the hard cut and the next text arrives after it", () => {
    const frames = 90;
    for (let f = frames - 10; f < frames; f++) {
      expect(textOut(f, frames, false)).toEqual({ opacity: 1, y: 0 });
      expect(textOut(f, frames, true)).toEqual({ opacity: 1, y: 0 });
    }
    // first line of the next scene starts invisible at the cut
    expect(lineIn(0, 0, 0).opacity).toBe(0);
    expect(lineIn(MOTION.lineIn + 1, 0, 0).opacity).toBe(1);
  });
});

describe("the clinical theme stays DentVideo's", () => {
  it("is a theme, but not one ClipForge offers", () => {
    expect(THEMES).toContain("clinical");
    expect(CLIPFORGE_THEMES).not.toContain("clinical");
  });
  it("a plan that picks it unasked goes back to the default theme", () => {
    const plan = { theme: "clinical" } as ScenePlan;
    expect(offeredTheme(plan, undefined).theme).toBe("midnight");
    expect(offeredTheme(plan, "clinical").theme).toBe("clinical");
    expect(offeredTheme({ theme: "candy" } as ScenePlan, undefined).theme).toBe("candy");
  });
  it("the clinical template carries no scrim, text over photo or tinted photo", () => {
    const src = fs.readFileSync(path.join(here, "ClinicalVideo.tsx"), "utf8");
    expect(src).not.toMatch(/scrimBox|TextScrim|PHOTO_TINT/);
  });
});

describe("KM-205 compare marks follow the labels, not the position", () => {
  const c = (l: string, r: string) => compareJudged({ label: l }, { label: r });
  it("draws no cross or check on the cards seen in the 2026-12-10 render review", () => {
    expect(c("Common", "Not typical")).toBe(false); // check beside "Enamel thinning"
    expect(c("Brush", "Skip")).toBe(false); // cross beside "Soft brush, cool water"
    expect(c("Yerleştirme", "Sonra")).toBe(false); // cross beside implant placement
    expect(c("Before", "After")).toBe(false);
    expect(c("Suyla çalkalamak", "Sadece tükürmek")).toBe(false);
  });
  it("keeps them when the labels say avoid / better", () => {
    expect(c("Too hard", "Better")).toBe(true);
    expect(c("Myth", "Fact")).toBe(true);
    expect(c("Avoid", "Instead")).toBe(true);
    expect(c("Yanlış", "Doğru")).toBe(true);
    expect(c("Falsch", "Richtig")).toBe(true);
  });
  it("never puts a check on a right side that is itself a thing to avoid", () => {
    expect(c("Too hard", "Not better")).toBe(false);
    expect(c("Better", "Too hard")).toBe(false);
  });
  it("the renderer asks compareJudged before drawing a mark", () => {
    const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "ClinicalVideo.tsx"), "utf8");
    expect(src).toMatch(/judged \? <Mark/);
  });
});

describe("KM-205 marks in either order", () => {
  const m = (l: string, r: string) => compareMarks({ label: l }, { label: r });
  it("a check on the side to do, a cross on the side to skip, whichever comes first", () => {
    expect(m("Use", "Skip")).toEqual(["good", "bad"]); // aligners: soft brush and cool water / toothpaste
    expect(m("Skip", "Instead")).toEqual(["bad", "good"]); // brushing: fast scrubbing / gentle strokes
    expect(m("Too hard", "Better")).toEqual(["bad", "good"]);
    expect(m("Önce", "Ardından")).toBeUndefined(); // implant steps: neither is wrong
    expect(m("You may notice", "Usually")).toBeUndefined();
    expect(m("Common", "Not typical")).toBeUndefined();
  });
  it("the renderer takes the mark of each side from compareMarks", () => {
    const src = fs.readFileSync(path.join(here, "ClinicalVideo.tsx"), "utf8");
    expect(src).toMatch(/compareMarks\(compare\.left, compare\.right\)/);
    expect(src).toMatch(/marks\?\.\[i\] === "good"/);
  });
});

describe("KM-208 topic photos", () => {
  const plan = (title: string, scenes: ScenePlan["scenes"]) => ({ title, scenes, backgrounds: ["/dentvideo/backgrounds/hygiene-45.jpg", "/dentvideo/backgrounds/clinic-44.jpg"] }) as unknown as ScenePlan;
  const videos = {
    aligners: plan("Keeping clear aligners fresh", [{ kind: "hook", text: "Aligners smelling off?", seconds: 3 }] as never),
    whitening: plan("Does whitening thin your enamel?", [{ kind: "hook", text: "Does whitening thin enamel?", seconds: 3 }] as never),
    implant: plan("İmplant Tedavisinin Aşamaları", [{ kind: "hook", text: "İmplant yapıldı.", seconds: 3 }] as never),
    brushing: plan("Brushing the spots most people miss", [{ kind: "hook", text: "Brush at the gumline.", seconds: 3 }] as never),
  };
  const ids = (p: ScenePlan) => clinicalBackgrounds(p).map((src) => src.match(/([a-z]+-\d{2})\.jpg$/)![1]);
  for (const [topic, p] of Object.entries(videos)) {
    it(`${topic}: every staged photo is one of the topic's own, the first a hook photo, none a plan's off-topic pick`, () => {
      const got = ids(p);
      expect(got.length).toBeGreaterThanOrEqual(3);
      for (const id of got) expect([...TOPIC_PHOTOS[topic as keyof typeof TOPIC_PHOTOS], TOPIC_END[topic as keyof typeof TOPIC_END]], id).toContain(id);
      expect(metaOf(`/x/${got[0]}.jpg`)?.hook, got[0]).toBe(true);
      expect(got).not.toContain("hygiene-45");
      expect(got).not.toContain("clinic-44");
    });
  }
  it("the four sample topics share no photo", () => {
    const all = Object.values(videos).flatMap(ids);
    expect(new Set(all).size).toBe(all.length);
  });
  it("KM-207: the brush with toothpaste on it is in no topic pool", () => {
    for (const pool of Object.values(TOPIC_PHOTOS)) expect(pool).not.toContain("hygiene-45");
  });
  it("a card goes where it hides less of the subject", () => {
    const low = { focal: { x: 0.5, y: 0.5 }, subject: { x0: 0, y0: 0.6, x1: 1, y1: 0.95 } };
    const high = { focal: { x: 0.5, y: 0.5 }, subject: { x0: 0, y0: 0.05, x1: 1, y1: 0.4 } };
    const top = { y0: 380, y1: 800 };
    const bottom = { y0: 1074, y1: 1494 };
    expect(pickSide(low, "wide", top, bottom)).toBe("top");
    expect(pickSide(high, "wide", top, bottom)).toBe("bottom");
  });
});

describe("KM-211 no empty panel", () => {
  it("a sheet is its content plus padding, ends inside the safe area's foot, and never runs to the frame's bottom", () => {
    for (const contentH of [120, 300, 600]) {
      const p = sheetPlace(contentH, { topY: SAFE.y0 + 124, yMax: SAFE.y1 });
      expect(p.h).toBe(SHEET.rule + 2 * SHEET.pad + contentH);
      // content bottom (sheet bottom minus padding) inside the safe area, with room for descenders
      expect(p.bottom + p.h - SHEET.pad).toBeLessThanOrEqual(SAFE.y1 - 10);
      // the sheet ends well above the frame's foot: the photo shows below it
      expect(p.bottom + p.h).toBeLessThan(1920 - 300);
      expect(p.top).toBeGreaterThanOrEqual(SAFE.y0);
    }
  });
  it("no layout paints a panel from its text to the bottom of the frame", () => {
    const src = fs.readFileSync(path.join(here, "ClinicalVideo.tsx"), "utf8");
    expect(src).not.toMatch(/top: panelTop, bottom: 0/);
  });
});
