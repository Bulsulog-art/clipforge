import { describe, expect, it } from "vitest";
import { APP_DARK_CHIP, logoChipBackground } from "./logo-chip";

describe("logoChipBackground: a white mark is never shown on white (review N3)", () => {
  it("the logo's own plate first, then the dark chip, then white", () => {
    expect(logoChipBackground({ treatment: "dark", plate: "#C62828" })).toBe("#C62828");
    expect(logoChipBackground({ treatment: "dark" })).toBe(APP_DARK_CHIP);
    expect(logoChipBackground({ treatment: "light" })).toBe("#FFFFFF");
    expect(logoChipBackground({ treatment: "none" })).toBe("transparent");
  });
  it("no decision known: white, as before", () => {
    expect(logoChipBackground(undefined)).toBe("#FFFFFF");
    expect(logoChipBackground({ treatment: "dark", plate: "red" })).toBe(APP_DARK_CHIP);
  });
});
