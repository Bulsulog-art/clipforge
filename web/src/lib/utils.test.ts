import { describe, expect, it } from "vitest";
import { startOfMonthUtc } from "./utils";

describe("startOfMonthUtc", () => {
  it("returns midnight UTC on the first of the month", () => {
    expect(startOfMonthUtc(new Date("2026-11-29T03:40:00Z")).toISOString()).toBe("2026-11-01T00:00:00.000Z");
  });

  it("handles the first instant of a month and year boundaries", () => {
    expect(startOfMonthUtc(new Date("2026-12-01T00:00:00Z")).toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(startOfMonthUtc(new Date("2027-01-31T23:59:59Z")).toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
});
