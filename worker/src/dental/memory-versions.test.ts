import { describe, expect, it } from "vitest";
import { clinicMemory, historyFromRows, memoryBrief, type PastItemRow } from "./memory.js";

/**
 * A Practice clinic's second-language versions (kind "translation",
 * topic.translationOf) are the same topic said again. Read as history they
 * doubled every count: a service with two videos in four weeks looked like
 * four ("covered a lot recently, at most one video this week"), and half of
 * the titles the strategist is shown were the same videos in another language.
 */
const TODAY = new Date("2026-12-07");
const video = (id: string, title: string, service: string, week: string): PastItemRow & { id: string } => ({
  id,
  kind: "generated",
  title,
  topic: { hook: `${title}?`, service, pillar: "myth", question: `${title} question?` },
  week_of: week,
  status: "ready",
});
const version = (of: PastItemRow & { id: string }, title: string, kind: unknown = "translation"): PastItemRow => ({
  kind,
  title,
  topic: { ...(of.topic as object), translationOf: of.id, language: "en" },
  week_of: of.week_of,
  status: "ready",
});

describe("second-language versions in the clinic's topic history", () => {
  const a = video("11111111-1111-4111-8111-111111111111", "Beyazlatma mineye zarar verir mi", "Whitening", "2026-11-30");
  const b = video("22222222-2222-4222-8222-222222222222", "Beyazlatma sonrası hassasiyet", "Whitening", "2026-11-23");
  const c = video("33333333-3333-4333-8333-333333333333", "İmplant sonrası bakım", "Implants", "2026-11-23");
  const rows = [a, version(a, "Does whitening harm enamel"), b, version(b, "Sensitivity after whitening"), c, version(c, "Care after an implant")];

  it("keeps each video once: a version is not another topic", () => {
    expect(historyFromRows(rows).map((h) => h.title)).toEqual([b.title, c.title, a.title]);
  });

  it("counts a service by its videos, not by videos plus versions", () => {
    const mem = clinicMemory(historyFromRows(rows), TODAY);
    expect(mem.serviceCounts.get("whitening")).toBe(2);
    expect(mem.serviceCounts.get("implants")).toBe(1);
    expect(mem.recentHooks).toHaveLength(3);
  });

  it("does not tell the strategist a service is over-covered because of its versions", () => {
    const brief = memoryBrief(historyFromRows(rows), ["Whitening", "Implants", "Cleanings"], TODAY);
    expect(brief).not.toContain("Covered a lot recently");
    expect(brief).not.toContain("Does whitening harm enamel");
    expect(brief).toContain("Not covered in the last four weeks — favour these: Cleanings.");
  });

  it("knows a version by its topic alone, when the row was read without its kind", () => {
    expect(historyFromRows([a, version(a, "Does whitening harm enamel", undefined)]).map((h) => h.title)).toEqual([a.title]);
  });

  it("still reads the clinic's own recordings and every generated video", () => {
    const recording: PastItemRow = { kind: "recording", title: "Our hygienist on flossing", topic: { service: "Cleanings" }, week_of: "2026-11-30", status: "ready" };
    expect(historyFromRows([a, recording]).map((h) => h.title).sort()).toEqual([a.title, recording.title].sort());
  });
});
