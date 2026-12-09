import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CLAUDE } from "../../lib/claude-chat.js";
import { inspectConfig, inspectMode, inspectorReservePerVideoUsd } from "./config.js";
import { callUsd, inspectEstimate, inspectionUsd, TRANSCRIPT_USD } from "./cost.js";
import { cfgOf, evidence, fakeApi, finding, plan, reportJson } from "./fixtures.js";
import { inspectWithClaude, inspectionRequest, registerDigest, systemPrompt } from "./inspector.js";
import { KNOWN_MISTAKES_REGISTER } from "./register.js";
import { parseReport } from "./schema.js";

let dir: string;
beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "inspector-test-"));
});
afterAll(() => fs.rm(dir, { recursive: true, force: true }));
const ev = (checks = [] as ReturnType<typeof finding>[], n = 3) => evidence(dir, { plan: plan(), videoPath: path.join(dir, "v.mp4") }, checks, n);

describe("the inspector's configuration", () => {
  it("defaults: shadow mode, Sonnet, effort high, two rounds, one re-voice, a spend cap", () => {
    const c = inspectConfig({});
    expect(c).toMatchObject({ mode: "shadow", anthropicAllowed: true, model: "claude-sonnet-5-5", effort: "high", maxRounds: 2, maxRevoices: 1, usdCap: 0.9, transcriptRequired: true, scribeUsdPerHour: 0.4 });
  });

  it("holding videos is an explicit opt-in: unset or unknown is shadow, only on (or enforce) gates, off is off", () => {
    expect([undefined, "", "shadow", "SHADOW", "yes", "true", "1"].map((v) => inspectMode({ DENTVID_INSPECT: v }))).toEqual(Array(7).fill("shadow"));
    expect(["on", "ON", " on ", "enforce"].map((v) => inspectMode({ DENTVID_INSPECT: v }))).toEqual(Array(4).fill("on"));
    expect(inspectMode({ DENTVID_INSPECT: "off" })).toBe("off");
  });

  it("what the spend guard reserves per video: nothing when off, one inspection in shadow, the cap when on", () => {
    expect(inspectorReservePerVideoUsd({ DENTVID_INSPECT: "off" })).toBe(0);
    expect(inspectorReservePerVideoUsd({})).toBe(0.1);
    expect(inspectorReservePerVideoUsd({ DENTVID_INSPECT: "on" })).toBe(0.9);
    expect(inspectorReservePerVideoUsd({ DENTVID_INSPECT: "on", DENTVID_INSPECT_USD_CAP: "0.5" })).toBe(0.5);
    // It cannot call Anthropic: it spends nothing.
    expect(inspectorReservePerVideoUsd({ DENTVID_INSPECT: "on", LLM_PROVIDER: "openai" })).toBe(0);
    // The shadow reservation covers one inspection and its transcript.
    expect(0.1).toBeGreaterThanOrEqual(inspectEstimate().perInspection);
  });

  it("model and effort come from the environment; rounds never exceed two", () => {
    const c = inspectConfig({ DENTVID_INSPECT_MODEL: "claude-haiku-5-5", DENTVID_INSPECT_EFFORT: "medium", DENTVID_INSPECT_ROUNDS: "7", DENTVID_INSPECT_USD_CAP: "0.4" });
    expect(c).toMatchObject({ model: "claude-haiku-5-5", effort: "medium", maxRounds: 2, usdCap: 0.4 });
  });

  it("a model that is not Claude's, or a banned one, falls back to the default with a warning", () => {
    const warned: string[] = [];
    expect(inspectConfig({ DENTVID_INSPECT_MODEL: "gpt-4o" }, (m) => warned.push(m)).model).toBe(CLAUDE.sonnet);
    expect(inspectConfig({ DENTVID_INSPECT_MODEL: ["claude", "fable", "5-2"].join("-") }, (m) => warned.push(m)).model).toBe(CLAUDE.sonnet);
    expect(warned).toHaveLength(2);
  });

  it("LLM_PROVIDER=openai: Anthropic is not allowed", () => {
    expect(inspectConfig({ LLM_PROVIDER: "openai" }).anthropicAllowed).toBe(false);
  });
});

describe("the inspection request", () => {
  it("sends every frame as an image, the configured model and effort, and a cached system prompt with the register", async () => {
    const e = await ev([], 4);
    const req = await inspectionRequest(e, cfgOf());
    expect(req.model).toBe("claude-sonnet-5-5");
    expect((req as { output_config?: { effort?: string } }).output_config).toEqual({ effort: "high" });
    const content = req.messages[0].content as { type: string }[];
    expect(content.filter((b) => b.type === "image")).toHaveLength(4);
    const system = req.system as { text: string; cache_control?: unknown }[];
    expect(system[0].cache_control).toBeTruthy();
    expect(system[0].text).toContain("KM-");
    // No sampling parameters and no thinking budget: Sonnet 5.5 rejects them.
    expect(req).not.toHaveProperty("temperature");
    expect(req).not.toHaveProperty("thinking");
  });

  it("the prompt carries the known-mistakes register: every row for the video's language and the language-neutral ones", () => {
    const en = registerDigest("en");
    const rows = KNOWN_MISTAKES_REGISTER.filter((r) => /^(en|all|any|-|—)?$/i.test(r.lang.trim()) || r.lang.toLowerCase().includes("en") || r.lang.toLowerCase().includes("all"));
    expect(KNOWN_MISTAKES_REGISTER.length).toBeGreaterThan(150);
    expect(rows.length).toBeGreaterThan(10);
    expect(en).toContain(KNOWN_MISTAKES_REGISTER[0].id.slice(0, 3));
    expect(systemPrompt("tr")).toMatch(/audio|narration/i);
  });
});

describe("one inspection", () => {
  it("a clean report with no check finding is clean, and its cost is counted from the usage", async () => {
    const { api, calls } = fakeApi([reportJson(3)]);
    const r = await inspectWithClaude(api, await ev(), cfgOf());
    expect(r).toMatchObject({ clean: true, findings: [] });
    expect(r.error).toBeUndefined();
    expect(calls).toHaveLength(1);
    expect(r.usd).toBeCloseTo(callUsd("claude-sonnet-5-5", { input_tokens: 30_000, output_tokens: 3_000 }), 6);
    expect(r.usd).toBeCloseTo(0.09, 6);
  });

  it("the model's findings come back, and the video is not clean", async () => {
    const { api } = fakeApi([reportJson(3, [finding("repick_photo", "The photo shows a different treatment than the text")])]);
    const r = await inspectWithClaude(api, await ev(), cfgOf());
    expect(r.clean).toBe(false);
    expect(r.findings[0]).toMatchObject({ source: "model", fix: { action: "repick_photo" } });
  });

  it("a deterministic finding holds the verdict even when the model says clean", async () => {
    const { api } = fakeApi([reportJson(3)]);
    const r = await inspectWithClaude(api, await ev([finding("revoice", "The narration does not say the approved script", { category: "audio", severity: "blocker", source: "check" })]), cfgOf());
    expect(r.clean).toBe(false);
    expect(r.findings).toHaveLength(1);
  });

  it.each([
    ["not JSON", "The video looks fine to me."],
    ["a schema miss", JSON.stringify({ verdict: "clean", framesSeen: 3 })],
    ["an unknown action", reportJson(3, [{ ...finding("repick_photo", "x"), fix: { action: "delete_everything", instruction: "x" } } as never])],
    ["frames not all looked at", reportJson(2)],
    ['"clean" next to a blocking finding', reportJson(3, [finding("rewrite", "Typo on the card")], "clean")],
    ["an empty object", "{}"],
  ])("malformed model output (%s) is not clean", async (_name, reply) => {
    const { api } = fakeApi([reply]);
    const r = await inspectWithClaude(api, await ev(), cfgOf());
    expect(r.clean).toBe(false);
    expect(r.error).toBeTruthy();
  });

  it("JSON wrapped in a code fence still parses", async () => {
    const { api } = fakeApi(["```json\n" + reportJson(3) + "\n```"]);
    expect((await inspectWithClaude(api, await ev(), cfgOf())).clean).toBe(true);
  });

  it.each([
    ["an API error", new Error("529 overloaded")],
    ["a refusal", { stop_reason: "refusal" }],
    ["a cut-off reply", { stop_reason: "max_tokens", text: '{"verdict":"cle' }],
    ["an empty reply", { stop_reason: "end_turn", text: "" }],
  ])("%s: not inspected, never clean, never thrown", async (_name, reply) => {
    const { api } = fakeApi([reply as never]);
    const r = await inspectWithClaude(api, await ev(), cfgOf());
    expect(r.clean).toBe(false);
    expect(r.error).toBeTruthy();
  });

  it("LLM_PROVIDER=openai: no Anthropic call is made and the video is not clean", async () => {
    const { api, calls } = fakeApi([reportJson(3)]);
    const r = await inspectWithClaude(api, await ev(), cfgOf({ LLM_PROVIDER: "openai" }));
    expect(calls).toHaveLength(0);
    expect(r.clean).toBe(false);
    expect(r.error).toMatch(/Claude-only/);
    expect(r.usd).toBe(0);
  });

  it("no frames: nothing to look at is not clean, and no call is paid for", async () => {
    const { api, calls } = fakeApi([reportJson(0)]);
    const r = await inspectWithClaude(api, await ev([], 0), cfgOf());
    expect(r.clean).toBe(false);
    expect(calls).toHaveLength(0);
  });
});

describe("parseReport", () => {
  it("accepts a well-formed report and keeps minor notes next to a clean verdict", () => {
    const p = parseReport(reportJson(5, [finding("none", "A slightly long pause before the last card", { severity: "minor", category: "polish" })]), 5);
    expect(p.ok && p.report.verdict).toBe("clean");
  });
});

describe("the cost estimate (official pricing, see docs/VIDEO_INSPECTOR.md)", () => {
  it("Sonnet: about 8 cents an inspection, under 45 cents a typical clinic-week, under 4 dollars at the worst", () => {
    const e = inspectEstimate();
    expect(inspectionUsd() + TRANSCRIPT_USD).toBeCloseTo(e.perInspection, 2);
    expect(e.perInspection).toBeGreaterThan(0.05);
    expect(e.perInspection).toBeLessThan(0.1);
    expect(e.typicalWeek).toBeLessThan(0.46);
    expect(e.worstVideo).toBeLessThanOrEqual(0.9);
    expect(e.worstWeek).toBeLessThan(4.1);
  });

  it("the default cap covers the worst repaired video and nothing beyond it", () => {
    expect(inspectConfig({}).usdCap).toBeGreaterThanOrEqual(inspectEstimate().worstVideo);
  });
});
