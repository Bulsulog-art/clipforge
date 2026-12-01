import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PhraseText } from "./primitives.js";

// KM-74: card text in Japanese wrapped inside a word ("みが / いて落とせます") because
// `word-break: auto-phrase` is not honoured by every renderer Chromium.
describe("PhraseText", () => {
  it("draws Japanese as unbreakable phrases, never splitting a verb", () => {
    const html = renderToStaticMarkup(<PhraseText text="やわらかい汚れ。みがいて落とせます" />);
    const spans = [...html.matchAll(/<span[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]);
    expect(spans.length).toBeGreaterThan(1);
    expect(spans.join("")).toBe("やわらかい汚れ。みがいて落とせます");
    expect(spans.some((s) => s.includes("みがいて") || s.includes("みがいて落とせます"))).toBe(true);
    expect(spans.some((s) => s === "みが")).toBe(false);
  });

  it("leaves spaced scripts as plain text", () => {
    expect(renderToStaticMarkup(<PhraseText text="Soğuk gidince kaybolur." />)).toBe("Soğuk gidince kaybolur.");
  });
});
