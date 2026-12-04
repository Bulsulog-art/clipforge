import { describe, expect, it } from "vitest";
import { shootCardBrief, shootCardProblems, shootCardSystem, type ShootCard } from "./shoot-card.js";

/**
 * The shoot card's deterministic net (KM-140): the card is derived from the
 * approved script and not reviewed again, so everything that could make it
 * say more than the script, or break a hard rule, is caught here.
 */

const card = (points: string[], closing = "Keep the circles small and gentle.", opening = "Scrubbing hard?"): ShootCard => ({
  opening,
  points,
  closing,
  avoid: ["promises"],
  setup: ["Film vertically"],
  minutes: 2,
});

const EN = { language: "en", country: "US" } as const;
const SCRIPT_EN = "Scrubbing hard? Gentle circles with soft bristles clean well. Most people need about 2 minutes, twice a day.";

describe("shoot card: the net", () => {
  it("a card inside the script passes", () => {
    expect(shootCardProblems(card(["Gentle circles with soft bristles clean well.", "About 2 minutes, twice a day."]), SCRIPT_EN, EN)).toEqual([]);
  });

  it("a number the script does not have, in digits or in words", () => {
    expect(shootCardProblems(card(["Brush for 4 minutes.", "Soft bristles."]), SCRIPT_EN, EN).join(" ")).toMatch(/4 is not in the approved script/);
    expect(shootCardProblems(card(["Brush for three minutes.", "Soft bristles."]), SCRIPT_EN, EN).join(" ")).toMatch(/3 is not in the approved script/);
    const tr = { language: "tr", country: "TR" } as const;
    expect(shootCardProblems(card(["Kaynaşma üç ila altı ay sürer.", "Sabırlı olun."], "Plağı takmaya devam edin."), "Kaynaşma 3-6 ay sürer.", tr)).toEqual([]);
    expect(shootCardProblems(card(["Kaynaşma dokuz ay sürer.", "Sabırlı olun."], "Plağı takmaya devam edin."), "Kaynaşma 3-6 ay sürer.", tr).join(" ")).toMatch(/9 is not/);
  });

  it("a medication, ingredient or brand the script does not name; allowed when the script names it", () => {
    expect(shootCardProblems(card(["If it is sore, take ibuprofen.", "Soft bristles."]), SCRIPT_EN, EN).join(" ")).toMatch(/"ibuprofen" is not in the approved script/);
    expect(shootCardProblems(card(["A chlorhexidine rinse helps.", "Soft bristles."]), SCRIPT_EN, EN).join(" ")).toMatch(/chlorhexidine/);
    expect(shootCardProblems(card(["Sensodyne works well.", "Soft bristles."]), SCRIPT_EN, EN).join(" ")).toMatch(/Sensodyne/);
    expect(shootCardProblems(card(["Use the rinse with chlorhexidine as we told you.", "Soft bristles."]), `${SCRIPT_EN} Use the chlorhexidine rinse as told.`, EN)).toEqual([]);
  });

  it("a hard compliance rule (a guarantee)", () => {
    expect(shootCardProblems(card(["Results are guaranteed.", "Soft bristles."]), SCRIPT_EN, EN).length).toBeGreaterThan(0);
  });

  it("Türkiye: a closing that steers to the clinic is sent back", () => {
    const tr = { language: "tr", country: "TR" } as const;
    const s = "Plağı günde uzun süre takın. Sadece suyla takın.";
    expect(shootCardProblems(card(["Plağı uzun süre takın.", "Sadece su için."], "Hemen randevu alın."), s, tr).join(" ")).toMatch(/RG 33075/);
  });
});

describe("shoot card: prompts", () => {
  it("the system prompt names no clinic and is the same for every clinic of a market", () => {
    expect(shootCardSystem("US")).toBe(shootCardSystem("us"));
    expect(shootCardSystem("US").startsWith("You turn an approved video script into a filming card")).toBe(true);
    expect(shootCardSystem("TR")).toMatch(/RG 33075/);
    expect(shootCardSystem("US")).not.toMatch(/RG 33075/);
  });

  it("the brief carries the approved script and the previous findings", () => {
    const b = shootCardBrief({ language: "en", tone: "warm", address: "informal" } as const, { title: "Brushing", hook: "Scrubbing hard?" }, SCRIPT_EN, ["the number 4 is not in the approved script"]);
    expect(b).toContain(SCRIPT_EN);
    expect(b).toContain("sent back: the number 4");
  });
});
