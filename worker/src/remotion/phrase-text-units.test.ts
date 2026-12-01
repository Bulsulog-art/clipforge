import { describe, expect, it } from "vitest";
import { layoutUnits } from "./script.js";

// KM-74 (render review 2026-12-01): Japanese lines split inside words on cards and headings.
describe("layoutUnits keeps Japanese words whole", () => {
  it.each([
    ["治療中の歯では、こうしましょう", ["治療中の", "歯では、", "こうしましょう"]],
    ["ホワイトニング後のしみる感じ、実はよくあること", ["ホワイトニング後の", "しみる", "感じ、", "実はよくあること"]],
    ["噛んで不安な時のために、この動画を保存してください。", ["噛んで", "不安な", "時のために、", "この動画を", "保存してください。"]],
  ])("%s", (text, units) => {
    expect(layoutUnits(text).units).toEqual(units);
  });
});
