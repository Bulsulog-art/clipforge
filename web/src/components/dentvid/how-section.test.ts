import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * "How it works" shows the part of a real app screen each step is about, readable, with no device frame.
 * A phone frame shrunk to a 7.5rem column read as a grey capsule on phones and its words were unreadable
 * (owner, 2026-12-03). Pinned on the source so it cannot creep back.
 */
const src = readFileSync(new URL("./landing.tsx", import.meta.url), "utf8");
const how = src.slice(src.indexOf("function How("), src.indexOf("/* §7"));

describe("How it works section", () => {
  it("uses the screen crop, never the phone frame", () => {
    expect(how).toContain("<ScreenCrop");
    expect(how).not.toMatch(/<Screen\b|<PhoneFrame\b/);
  });

  it("shows the crop at a readable width on phones (no narrow side column)", () => {
    expect(how).not.toMatch(/grid-cols-\[minmax\(0,1fr\)_(?:6|7\.5)rem\]/);
    expect(how).toMatch(/max-w-\[22rem\]/);
  });

  it("fades the crop's bottom edge so a cut line reads as deliberate in every language", () => {
    const crop = src.slice(src.indexOf("function ScreenCrop("), src.indexOf("function Screen("));
    expect(crop).toMatch(/bg-gradient-to-t from-\[#f9f5ef\]/);
  });
});
