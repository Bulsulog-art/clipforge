import { describe, expect, it } from "vitest";
import { memoryLiman } from "./memory-liman.js";
import { DEFAULT_TOPIC_PREFS, OWN_MODE_REQUESTS, loadTopicPrefs, parseTopicPrefs, requestLimit } from "./topic-prefs.js";
import { MAX_REQUESTS_PER_WEEK } from "./topic-requests.js";

/**
 * "Who chooses the topics?" as the worker reads it: the clinic's own row
 * only, the default whenever the row, the table or the read is not there, and
 * a cap on how many chosen topics one week plans.
 */

const CLINIC = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
const OTHER = "9a9a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";

describe("parseTopicPrefs", () => {
  it("reads the mode and the cleaned list", () => {
    expect(parseTopicPrefs({ mode: "own", avoid: ["Implants", "implants", "x", 4] })).toEqual({ mode: "own", avoid: ["Implants"] });
  });

  it("falls back to the default for anything unexpected", () => {
    for (const row of [null, undefined, {}, { mode: "everything", avoid: "implants" }, "own", 7]) expect(parseTopicPrefs(row)).toEqual(DEFAULT_TOPIC_PREFS);
  });
});

describe("requestLimit", () => {
  it("is three when DentVideo chooses and five when the clinic does", () => {
    expect(requestLimit("auto", 5)).toBe(MAX_REQUESTS_PER_WEEK);
    expect(requestLimit("own", 5)).toBe(OWN_MODE_REQUESTS);
    expect(requestLimit("own", 7)).toBe(OWN_MODE_REQUESTS);
  });

  it("is never more than the videos the run makes, and never negative", () => {
    expect(requestLimit("own", 2)).toBe(2);
    expect(requestLimit("auto", 1)).toBe(1);
    expect(requestLimit("own", 0)).toBe(0);
    expect(requestLimit("own", -3)).toBe(0);
  });
});

describe("loadTopicPrefs", () => {
  it("reads this clinic's row, never another clinic's", async () => {
    const db = memoryLiman({
      dentvid_topic_prefs: [
        { clinic_id: OTHER, mode: "own", avoid: ["veneers"] },
        { clinic_id: CLINIC, mode: "own", avoid: ["implants"] },
      ],
    });
    expect(await loadTopicPrefs(db as never, CLINIC)).toEqual({ mode: "own", avoid: ["implants"] });
  });

  it("is the default for a clinic that never chose, even when another clinic did", async () => {
    const db = memoryLiman({ dentvid_topic_prefs: [{ clinic_id: OTHER, mode: "own", avoid: ["veneers"] }] });
    expect(await loadTopicPrefs(db as never, CLINIC)).toEqual(DEFAULT_TOPIC_PREFS);
  });

  it("is the default before migration 0039, and when the read throws", async () => {
    const db = memoryLiman({});
    db.opts.missingTables = ["dentvid_topic_prefs"];
    expect(await loadTopicPrefs(db as never, CLINIC)).toEqual(DEFAULT_TOPIC_PREFS);
    const broken = { from: () => { throw new Error("connection reset"); } };
    expect(await loadTopicPrefs(broken as never, CLINIC)).toEqual(DEFAULT_TOPIC_PREFS);
  });
});
