import { describe, expect, it } from "vitest";
import { TR_STEERING, ctaProblems, trSteering, trSteeringAll } from "./closing-line.js";

/**
 * Turkish capitals (review of PR #349): "KLİNİĞİMİZE GELİN" and "BİZE ULAŞIN"
 * slipped past the steering check, because the "i" flag does not fold "İ".
 */
describe("closing line: Turkish capitals", () => {
  it("trSteering finds steering written in capitals", () => {
    expect(trSteering("Sorularınız için KLİNİĞİMİZE GELİN.")).toBe("KLİNİĞİMİZE");
    expect(trSteering("BİZE ULAŞIN")).toBe("BİZE ULAŞIN");
    expect(trSteering("Diş taşı hakkında bilgi.")).toBeUndefined();
  });

  it("trSteeringAll lists every steering phrase, as written", () => {
    expect(trSteeringAll("Bize ulaşın. Kliniğimize gelin. RANDEVU ALIN.")).toEqual(["Bize ulaşın", "Kliniğimize", "RANDEVU ALIN"]);
    expect(TR_STEERING).toBeInstanceOf(RegExp);
  });

  it("the CTA check sees it too", () => {
    expect(ctaProblems("BİZE ULAŞIN", "TR").map((f) => f.code)).toContain("steering");
    expect(ctaProblems("ŞİMDİ ARAYIN", "TR").map((f) => f.code)).toContain("pressure");
  });
});
