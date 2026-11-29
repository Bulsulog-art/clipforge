import { describe, expect, it } from "vitest";
import { outOfCreditsMessage } from "./credits-copy.js";

describe("outOfCreditsMessage", () => {
  it("asks a free user to upgrade", () => {
    expect(outOfCreditsMessage("free")).toMatch(/free clip set.*Upgrade to Plus/);
    expect(outOfCreditsMessage(undefined)).toMatch(/Upgrade to Plus/);
  });

  it("never tells a paying member they used their free clip", () => {
    for (const tier of ["starter", "pro", "agency"]) {
      const m = outOfCreditsMessage(tier);
      expect(m).not.toMatch(/free/i);
      expect(m).toMatch(/credit pack/);
    }
  });

  it("names no stale allowance", () => {
    expect(outOfCreditsMessage("free")).not.toMatch(/\d+ credits/);
  });
});
