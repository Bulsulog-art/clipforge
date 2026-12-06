import { describe, expect, it } from "vitest";
import { bounceDetail, MAX_TO_ENTRY, recipients } from "./resend-webhook";
import { clipCodePoints, redactAddresses } from "./email-issues";

describe("recipients()", () => {
  it("reads bare and named addresses, lower-cased, without ours or Resend's test sinks", () => {
    expect(recipients({ data: { to: ["Dr A <DR@a.example>", "b@b.example", "delivered@resend.dev", 7] } })).toEqual(["dr@a.example", "b@b.example"]);
    expect(recipients({ data: { to: "c@c.example" } })).toEqual(["c@c.example"]);
  });
  it(`skips an entry longer than ${MAX_TO_ENTRY} characters before parsing it`, () => {
    const long = "x".repeat(MAX_TO_ENTRY - 12) + " <a@a.example>";
    expect(long.length).toBeGreaterThan(MAX_TO_ENTRY);
    expect(recipients({ data: { to: [long, "b@b.example"] } })).toEqual(["b@b.example"]);
  });
  it("stays fast on hostile input (many '<', 60 KB)", () => {
    const evil = "<".repeat(60_000);
    const t = performance.now();
    expect(recipients({ data: { to: [evil, "<".repeat(300)] } })).toEqual([]);
    expect(performance.now() - t).toBeLessThan(50);
  });
});

describe("redactAddresses / bounceDetail", () => {
  it("replaces every address in a bounce reason", () => {
    expect(redactAddresses("550 5.1.1 <owner@clinic.com>: Recipient address rejected")).toBe("550 5.1.1 <<address>>: Recipient address rejected");
    expect(redactAddresses("a@b.c and x.y+z@q.example")).toBe("<address> and <address>");
    expect(redactAddresses("no address here")).toBe("no address here");
  });
  it("withholds the whole reason when an '@' survives (never stores half an address)", () => {
    expect(redactAddresses("weird @ sign")).toBe("(reason withheld: it contained an address)");
  });
  it("is linear on hostile input", () => {
    const t = performance.now();
    redactAddresses("a".repeat(1000) + "@".repeat(1000));
    redactAddresses(("x@").repeat(1000));
    expect(performance.now() - t).toBeLessThan(50);
  });
  it("bounceDetail redacts before anything stores it", () => {
    const d = bounceDetail({ data: { bounce: { type: "Permanent", subType: "General", message: "550 5.1.1 <owner@clinic.com>: Recipient address rejected" } } });
    expect(d).toBe("Permanent · General · 550 5.1.1 <<address>>: Recipient address rejected");
    expect(d).not.toMatch(/[^\s<>@]+@[^\s<>@]+/);
  });
});

describe("truncation by code point (0037 stores at most 300 characters)", () => {
  const wellFormed = (s: string) => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);
  it("never cuts an emoji in half", () => {
    const s = "a".repeat(299) + "😀😀";
    expect(s.slice(0, 300)).not.toSatisfy(wellFormed); // what a UTF-16 cut would have stored
    const clipped = clipCodePoints(s, 300);
    expect(clipped).toBe("a".repeat(299) + "😀");
    expect([...clipped]).toHaveLength(300);
    expect(clipCodePoints("short", 300)).toBe("short");
  });
  it("bounceDetail with an emoji at the cut stays valid text, ≤ 300 code points", () => {
    const d = bounceDetail({ data: { bounce: { message: "x".repeat(296) + "📧📧📧" } } })!;
    expect(d).toSatisfy(wellFormed);
    expect([...d].length).toBeLessThanOrEqual(300);
    expect(d.endsWith("📧")).toBe(true);
  });
});
