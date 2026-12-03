import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES } from "@/content/dentvideo-locales";
import { HOW_SHOT_SIZES } from "@/content/landing/how-shots";

/**
 * "How it works" shows, per step, the one element of a real app screen the step is about, whole and sharp.
 *
 * History: a phone frame shrunk to a 7.5rem column read as a grey capsule on phones (owner, 2026-12-03); its
 * replacement cropped rows of the 540x960 full-screen captures, which an independent review found blurry (540 px shown
 * at ~352 CSS px), cutting text lines in some languages and leaving empty bands in others, with nested borders, a
 * "How it works" help link inside the section of that name, a CTA-looking button, "1 of 6 approved" under "Five videos
 * every Monday", a "Needs a look" card leading step 3 and a smudge for a thumbnail. The shots are now element captures
 * (scripts/dentvideo-landing-shots.mjs) from the dev harness's five-video week. Pinned on the source and the files.
 */
const src = readFileSync(new URL("./landing.tsx", import.meta.url), "utf8");
const how = src.slice(src.indexOf("function How("), src.indexOf("/* §7"));
const shot = src.slice(src.indexOf("function StepShot("), src.indexOf("function Screen("));
const PUBLIC = path.resolve(__dirname, "../../../public/dentvideo/landing");
const SHOTS = ["setup", "week", "card"] as const;

/** Width and height of a WebP (VP8, VP8L or VP8X with alpha), read from its header. */
function webpSize(file: string): [number, number] {
  const b = readFileSync(file);
  expect(b.subarray(0, 4).toString()).toBe("RIFF");
  expect(b.subarray(8, 12).toString()).toBe("WEBP");
  const kind = b.subarray(12, 16).toString();
  if (kind === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === "VP8L") {
    const bits = b.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

describe("How it works section", () => {
  it("shows each step's element whole: no phone frame, no crop, no fade", () => {
    expect(how).toContain("<StepShot");
    expect(how).not.toMatch(/<Screen\b|<PhoneFrame\b|<ScreenCrop\b/);
    expect(src).not.toMatch(/CROP_TOP|CROP_H|bg-gradient-to-t from-\[#f9f5ef\]/);
    expect(shot).not.toMatch(/overflow-hidden|aspectRatio|ring-1/);
  });

  it("sizes every shot from its file and never shows it wider than half its pixels (>= 2x)", () => {
    expect(shot).toMatch(/width=\{w\}/);
    expect(shot).toMatch(/height=\{h\}/);
    expect(shot).toMatch(/maxWidth: `\$\{w \/ 2\}px`/);
    expect(shot).toContain('loading="lazy"');
  });

  it("lines the three steps up from lg whatever each language's element measures (subgrid)", () => {
    expect(how).toMatch(/lg:grid-rows-subgrid/);
    expect(how).toMatch(/lg:row-span-2/);
  });

  it.each(LOCALES)("%s: the files match their recorded sizes, are 2x captures of a phone-width element, and stay small", (l) => {
    let total = 0;
    for (const s of SHOTS) {
      const file = path.join(PUBLIC, l, `how-${s}.webp`);
      const [w, h] = webpSize(file);
      expect([w, h], `${l} ${s}`).toEqual([...HOW_SHOT_SIZES[l][s]]);
      // Laid out at 344-360 CSS px and captured at device scale 2.
      expect(w, `${l} ${s}`).toBeGreaterThanOrEqual(688);
      expect(w, `${l} ${s}`).toBeLessThanOrEqual(720);
      // Tall enough to hold a card, never a whole long screen again.
      expect(h / w, `${l} ${s}`).toBeGreaterThan(0.5);
      expect(h / w, `${l} ${s}`).toBeLessThan(1.6);
      const bytes = statSync(file).size;
      expect(bytes, `${l} ${s}`).toBeLessThan(45_000);
      total += bytes;
    }
    expect(total).toBeLessThan(110_000);
  });

  it("keeps the full screens the help center and the review phone use", () => {
    for (const l of LOCALES) for (const s of [...SHOTS, "review"]) expect(webpSize(path.join(PUBLIC, l, `${s}.webp`))).toEqual([540, 960]);
  });
});

/** The dev harness week the shots are captured from: five videos, all ready to approve, no versions doubling the count. */
describe("dev harness: the five-video week", () => {
  const page = readFileSync(path.resolve(__dirname, "../../app/dentvideo/dev/app/page.tsx"), "utf8");
  const five = page.slice(page.indexOf('state === "five"'), page.indexOf('state === "updating"'));
  it("is Starter, five items from the demo week, each a ready, pending video", () => {
    expect(five).toContain('demoPlan("active", "starter")');
    expect(five).toMatch(/demoWeek\(locale\)\.map/);
    expect(five).toContain('i.id === "t1"');
    expect(page).toMatch(/\{ \.\.\.base\("t1", 1, thisWeek\) \}/);
  });
});
