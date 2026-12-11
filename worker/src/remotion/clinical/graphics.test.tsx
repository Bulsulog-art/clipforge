import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "../theme.js";
import { roles, PAPER } from "./roles.js";
import { Diagram } from "./diagrams.js";
import { Mark } from "./ClinicalVideo.js";

/**
 * KM-210 (KM-203 extended to graphics): diagram strokes, badges and the compare
 * check were drawn in the raw brand colour, so on a yellow or pale clinic colour
 * the arch lines and the check vanished on the white card (render review
 * 2026-12-10, hostile.jpg). Every solid colour a graphic draws with must stand
 * out from the white card at 3:1 at least (WCAG 1.4.11, non-text contrast).
 * Light tints (the gum, the ridge) are areas, not lines: they are allowed, and
 * so are the neutral tooth colours, which are outlined.
 */
const HOSTILE = ["#0F766E", "#FF6F61", "#FFD400", "#1F51FF", "#F8C8DC", "#FFFFFF", "#00FF00", "#7F7F7F"];
const NEUTRAL = new Set(["#FFFFFF", "#FBFCFC", "#E2E8E6", "#B9C4C2", "#7F918E", "#0E1A1A", "#3E4B4B"]);
const GRAPHIC_MIN = 3;

function colours(markup: string): string[] {
  const out: string[] = [];
  for (const m of markup.matchAll(/(?:fill|stroke)="(#[0-9A-Fa-f]{6})([0-9A-Fa-f]{2})?"/g)) {
    // A colour under half opacity is a tint area (the gum), not a line or a mark.
    if (m[2] && parseInt(m[2], 16) < 0x80) continue;
    out.push(m[1].toUpperCase());
  }
  return out;
}

describe("KM-210 graphics use the darkened brand", () => {
  for (const brand of HOSTILE) {
    const r = roles(brand);
    const tint = r.brandTint.toUpperCase();
    it(`${brand}: every diagram and the check mark clear 3:1 on the white card`, () => {
      const markups = [
        renderToStaticMarkup(<Diagram id="arch" roles={r} frame={200} zones={["molars", "lingual", "gumline"]} at={[0, 0, 0]} width={800} />),
        renderToStaticMarkup(<Diagram id="brush45" roles={r} frame={200} at={[0]} width={800} />),
        renderToStaticMarkup(<Diagram id="floss" roles={r} frame={200} at={[0]} width={800} />),
        renderToStaticMarkup(<Mark good r={r} />),
      ];
      for (const markup of markups) {
        const used = colours(markup).filter((c) => !NEUTRAL.has(c) && c !== tint);
        expect(used.length).toBeGreaterThan(0);
        for (const c of used) expect(contrastRatio(c, PAPER), `${brand} draws ${c}`).toBeGreaterThanOrEqual(GRAPHIC_MIN);
      }
    });
  }
  it("the raw brand is never a stroke in the diagrams source", () => {
    const fs = require("node:fs") as typeof import("node:fs");
    const src = fs.readFileSync(new URL("./diagrams.tsx", import.meta.url), "utf8");
    expect(src).not.toMatch(/stroke=\{roles\.brand\}/);
    expect(src).not.toMatch(/fill=\{roles\.brand\}/);
  });
});
