import { afterEach, describe, expect, it, vi } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import type OpenAI from "openai";
import { z } from "zod";
import { cacheHint, claudeChatClient, logUsage, requestText, toClaudeRequest, type MessagesApi } from "./claude-chat.js";
import { agentJson } from "../dental/llm.js";
import { logger } from "../logger.js";
import { scriptBrief, scriptBriefParts } from "../dental/week.js";
import type { ClinicProfile } from "../dental/profile.js";
import type { Topic } from "../dental/strategist.js";
import type { ScenePlan } from "../remotion/scene-plan.js";

/**
 * Prompt caching on Claude: where the breakpoints land, and that moving them
 * changed no text. A cache breakpoint only changes the price of the tokens
 * before it; the model reads the same characters either way. No network.
 */

type Req = Anthropic.MessageCreateParamsNonStreaming;
type Block = { type: string; text?: string; cache_control?: { type: string; ttl?: string } };

/** Every cache_control in a request, in the order the API renders them (system, then messages). */
function marks(req: Req): { where: string; ttl: string }[] {
  const out: { where: string; ttl: string }[] = [];
  for (const b of (req.system ?? []) as Block[]) if (b.cache_control) out.push({ where: "system", ttl: b.cache_control.ttl ?? "5m" });
  req.messages.forEach((m, i) => {
    if (typeof m.content === "string") return;
    for (const b of m.content as Block[]) if (b.cache_control) out.push({ where: `messages[${i}]`, ttl: b.cache_control.ttl ?? "5m" });
  });
  return out;
}

/** What the API accepts: at most 4 breakpoints, and no 1-hour entry after a 5-minute one. */
function validMarks(req: Req) {
  const m = marks(req);
  expect(m.length).toBeLessThanOrEqual(4);
  const firstShort = m.findIndex((x) => x.ttl === "5m");
  if (firstShort >= 0) expect(m.slice(firstShort).every((x) => x.ttl === "5m")).toBe(true);
}

const body = (over: Record<string, unknown> = {}) => ({
  model: "claude-sonnet-5-5",
  response_format: { type: "json_object" },
  messages: [
    { role: "system", content: "SYSTEM RULES" },
    { role: "user", content: "CLINIC RULES\nTOPIC LINE" },
  ],
  ...over,
});

describe("toClaudeRequest: cache hints", () => {
  it("without a hint: one 5-minute breakpoint on the system prompt, as before", () => {
    const req = toClaudeRequest(body());
    expect(marks(req)).toEqual([{ where: "system", ttl: "5m" }]);
    expect(req.messages[0].content).toBe("CLINIC RULES\nTOPIC LINE");
  });

  it("userPrefix: the stable start of the user message is its own cached block, and the text is unchanged", () => {
    const req = toClaudeRequest(body({ claude_cache: { userPrefix: "CLINIC RULES\n" } }));
    expect(req.messages[0].content).toEqual([
      { type: "text", text: "CLINIC RULES\n", cache_control: { type: "ephemeral" } },
      { type: "text", text: "TOPIC LINE" },
    ]);
    expect(requestText(req).messages[0]).toBe("CLINIC RULES\nTOPIC LINE");
    expect(marks(req)).toEqual([
      { where: "system", ttl: "5m" },
      { where: "messages[0]", ttl: "5m" },
    ]);
  });

  it("userPrefix equal to the whole message: one block, cached", () => {
    const req = toClaudeRequest(body({ claude_cache: { userPrefix: "CLINIC RULES\nTOPIC LINE" } }));
    expect(req.messages[0].content).toEqual([{ type: "text", text: "CLINIC RULES\nTOPIC LINE", cache_control: { type: "ephemeral" } }]);
  });

  it("a userPrefix the message does not start with is ignored (no split, no breakpoint)", () => {
    const req = toClaudeRequest(body({ claude_cache: { userPrefix: "SOMETHING ELSE" } }));
    expect(req.messages[0].content).toBe("CLINIC RULES\nTOPIC LINE");
    expect(marks(req)).toEqual([{ where: "system", ttl: "5m" }]);
  });

  it("system: false sends no breakpoint at all (a one-off prompt pays no 1.25x write)", () => {
    const req = toClaudeRequest(body({ claude_cache: { system: false } }));
    expect(marks(req)).toEqual([]);
    expect(requestText(req).system).toBe(requestText(toClaudeRequest(body())).system);
  });

  it('ttl "1h" applies to every breakpoint of the request, so the 1-hour entries come first', () => {
    const req = toClaudeRequest(body({ claude_cache: { userPrefix: "CLINIC RULES\n", ttl: "1h" } }));
    expect(marks(req)).toEqual([
      { where: "system", ttl: "1h" },
      { where: "messages[0]", ttl: "1h" },
    ]);
    validMarks(req);
  });

  it("the repair round keeps the prefix block on the first user turn only", () => {
    const req = toClaudeRequest(
      body({
        claude_cache: { userPrefix: "CLINIC RULES\n" },
        messages: [
          { role: "system", content: "SYSTEM RULES" },
          { role: "user", content: "CLINIC RULES\nTOPIC LINE" },
          { role: "assistant", content: "{}" },
          { role: "user", content: "CLINIC RULES\nThat was rejected" },
        ],
      }),
    );
    expect(marks(req).map((m) => m.where)).toEqual(["system", "messages[0]"]);
    expect(req.messages[2].content).toBe("CLINIC RULES\nThat was rejected");
  });

  it("cacheHint is only for Claude: the OpenAI seam's body never carries it", () => {
    expect(cacheHint("claude-sonnet-5-5", { system: false })).toEqual({ claude_cache: { system: false } });
    expect(cacheHint("gpt-5.4-mini", { system: false })).toEqual({});
  });
});

describe("agentJson passes the hint through", () => {
  function capture() {
    const bodies: Record<string, unknown>[] = [];
    const client = {
      chat: { completions: { create: async (b: Record<string, unknown>) => (bodies.push(b), { choices: [{ message: { content: '{"n":1}' } }] }) } },
    } as unknown as OpenAI;
    return { client, bodies };
  }

  it("on Claude, the request carries the hint; on the OpenAI seam it does not", async () => {
    const a = capture();
    await agentJson(a.client, { system: "s", user: "u", schema: z.object({ n: z.number() }), model: "claude-sonnet-5-5", cache: { ttl: "1h" } });
    expect(a.bodies[0].claude_cache).toEqual({ ttl: "1h" });
    expect(marks(toClaudeRequest(a.bodies[0] as never))).toEqual([{ where: "system", ttl: "1h" }]);

    const b = capture();
    await agentJson(b.client, { system: "s", user: "u", schema: z.object({ n: z.number() }), model: "gpt-5.4-mini", cache: { ttl: "1h" } });
    expect(b.bodies[0]).not.toHaveProperty("claude_cache");

    const c = capture();
    await agentJson(c.client, { system: "s", user: "u", schema: z.object({ n: z.number() }), model: "claude-sonnet-5-5" });
    expect(c.bodies[0]).not.toHaveProperty("claude_cache");
  });
});

describe("usage log", () => {
  it("logs reads, writes and the hit rate per agent, without clinic data", () => {
    const req = toClaudeRequest({ model: "claude-sonnet-5-5", messages: [{ role: "system", content: "You are the dentist at Live Oak Family Dentistry" }, { role: "user", content: "u" }] });
    const lines: [object, string][] = [];
    logUsage(
      req,
      {
        model: "claude-sonnet-5-5",
        usage: { input_tokens: 300, output_tokens: 500, cache_read_input_tokens: 2400, cache_creation_input_tokens: 300, cache_creation: { ephemeral_1h_input_tokens: 300, ephemeral_5m_input_tokens: 0 } },
      } as unknown as Anthropic.Message,
      (o, m) => lines.push([o, m]),
    );
    expect(lines).toEqual([[{ model: "claude-sonnet-5-5", agent: "You are the dentist", uncached: 300, read: 2400, write: 300, write1h: 300, output: 500, hit: 0.8 }, "claude usage"]]);
  });

  it("a failing log never costs the answer", async () => {
    const spy = vi.spyOn(logger, "info").mockImplementation(() => {
      throw new Error("log sink down");
    });
    try {
      const api: MessagesApi = { messages: { create: async () => reply({ n: 1 }) } };
      const res = await claudeChatClient(api).chat.completions.create({ model: "claude-sonnet-5-5", messages: [{ role: "user", content: "u" }] });
      expect(spy).toHaveBeenCalled();
      expect(res.choices[0].message.content).toBe('{"n":1}');
    } finally {
      spy.mockRestore();
    }
  });
});

// ---------------------------------------------------------------------------
// The script brief: same lines, clinic rules first

/**
 * The reorder was checked byte for byte when it was made: 42 briefs (en, de,
 * tr, ja; with and without takeaway, fixes, week, change request) from
 * origin/main 10448f5, rebuilt from the two parts with the topic lines put back
 * at lines 2, 4 and 5, gave the same SHA-256 as before (PR description). A
 * frozen copy is not kept here: it would fail on every intended wording change.
 */
const G: { profile: ClinicProfile; topic: Topic } = {
  profile: { name: "Live Oak Family Dentistry", city: "Austin", country: "US", language: "en", services: ["Check-ups"], tone: "warm", address: "informal", handle: "liveoakdental" },
  topic: { title: "Topic about Check-ups", pillar: "myth", question: "Question about Check-ups?", hook: "Hook about Check-ups", service: "Check-ups", takeaway: "Takeaway about Check-ups" } as Topic,
};

describe("scriptBrief: the clinic's rules first, then this video", () => {
  it.each([
    ["en", G.profile],
    ["de", { ...G.profile, name: "Zahnpraxis am Viktualienmarkt", city: "München", country: "DE", language: "de", address: "formal" } as ClinicProfile],
    ["ja", { ...G.profile, name: "さくら歯科", city: "東京", country: "JP", language: "ja", address: "formal" } as ClinicProfile],
  ])("%s: the brief is the two parts, and the video part starts with the topic, takeaway and hook", (_l, profile) => {
    const fixes = ["fix one"];
    const week = { openers: ["Opened like this."], closings: ["Closed like that."] };
    const { clinic, video } = scriptBriefParts(profile, G.topic, fixes, week, undefined, { seed: "s", index: 1 });
    expect(scriptBrief(profile, G.topic, fixes, week, undefined, { seed: "s", index: 1 })).toBe(`${clinic}\n${video}`);
    const v = video.split("\n");
    expect(v[0]).toBe(`Topic: ${G.topic.title}. It answers the patient question: "${G.topic.question}".`);
    expect(v[1]).toMatch(/^The ONE takeaway/);
    expect(v[2]).toMatch(/^The hook scene's text must be this line/);
    expect(clinic.split("\n")[0]).toMatch(/^An educational .* video for the dental clinic/);
    expect(video).toMatch(/A compliance or clinical reviewer required these changes: fix one$/);
  });

  it("the clinic part holds nothing of the topic, the week or the fixes", () => {
    const g = { ...G, fixes: ["a reviewer fix"], week: { openers: ["Opened like this."], closings: ["Closed like that."] } };
    const { clinic, video } = scriptBriefParts(g.profile, g.topic, g.fixes, g.week, undefined, { seed: "s", index: 2 });
    for (const s of [g.topic.title, g.topic.question, g.topic.hook, g.topic.takeaway!, ...g.fixes, ...g.week.openers]) {
      expect(clinic).not.toContain(s);
      expect(video).toContain(s);
    }
  });

  it("the clinic part is the same for every topic, attempt and closing of a clinic's week", () => {
    const g = G;
    const topics: Topic[] = ["Check-ups", "Teeth whitening", "Gum care"].map((s) => ({ ...g.topic, title: `About ${s}`, service: s, hook: `Hook ${s}` }));
    const clinics = new Set(
      topics.flatMap((t, i) => [
        scriptBriefParts(g.profile, t, [], { openers: [], closings: [] }, undefined, { seed: "w", index: i }).clinic,
        scriptBriefParts(g.profile, t, ["a reviewer fix"], { openers: ["x"], closings: ["y"] }, undefined, { seed: "w", index: i }).clinic,
      ]),
    );
    expect(clinics.size).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// One real video through the Claude adapter: where every breakpoint lands

const US: ClinicProfile = {
  name: "Live Oak Family Dentistry",
  city: "Austin",
  country: "US",
  language: "en",
  services: ["Check-ups", "Hygienist cleaning", "Teeth whitening"],
  tone: "warm",
  address: "informal",
  handle: "liveoakdental",
};
const TOPIC: Topic = { title: "Brushing too hard", pillar: "myth", question: "Can I brush too hard?", hook: "Scrubbing hard with your toothbrush?", service: "Check-ups" };
const NARRATION =
  "Pressing hard with your toothbrush feels thorough, but it usually is not. Gentle circles with soft bristles clean the surface and are kinder to your gums. Tilt the brush toward the gumline, keep the circles small, and let the bristles do the work. When the bristles splay outwards after a short while, that is a sign you are pressing harder than you need to.";
const PLAN = {
  title: TOPIC.title,
  aspect: "9:16",
  theme: "editorial",
  music: "none",
  scenes: [
    { kind: "hook", text: TOPIC.hook, seconds: 3 },
    { kind: "statement", text: "Gentle circles with a soft toothbrush usually clean better than scrubbing.", seconds: 4 },
    { kind: "list", heading: "At the sink", items: ["Soft bristles", "Small circles", "Angle at the gumline"], seconds: 5 },
    { kind: "cta", text: "Ask us about a softer brush at your next cleaning.", seconds: 3 },
  ],
  voiceover: { text: NARRATION, voice: "nova" },
} as unknown as ScenePlan;

function reply(json: unknown): Anthropic.Message {
  return {
    id: "msg",
    type: "message",
    role: "assistant",
    model: "claude-sonnet-5-5",
    content: [{ type: "text", text: JSON.stringify(json), citations: null }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  } as unknown as Anthropic.Message;
}

describe("produceVideo on Claude: breakpoints by agent", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("planner: system + the clinic's rules, 1 hour; reviewers 1 hour; writers 5 minutes; never more than 4", async () => {
    // The models are read when llm.ts loads: load it fresh with Claude as the provider.
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.resetModules();
    const week = await import("../dental/week.js");
    const adapter = await import("./claude-chat.js");
    const sent: Req[] = [];
    const api: MessagesApi = {
      messages: {
        create: async (req) => {
          sent.push(req);
          const s = adapter.requestText(req).system;
          if (s.startsWith("You write scene plans")) return reply(PLAN);
          if (s.startsWith("You review") || s.startsWith("You are a careful general dentist")) return reply({ verdict: "pass", issues: [] });
          if (s.startsWith("You are the dentist")) return reply({ text: NARRATION });
          if (s.startsWith("You write the Instagram")) return reply({ caption: "Soft bristles and small circles clean well without wearing the gums.", hashtags: ["dentist", "austin", "brushing"] });
          if (s.startsWith("You turn an approved video script into a filming card"))
            return reply({ opening: "Do you scrub hard?", points: ["Soft bristles usually clean well.", "Keep the circles small along the gumline."], closing: "Ask us at your next check-up.", avoid: ["promises"], setup: ["vertical"], minutes: 3 });
          throw new Error(`unexpected agent: ${s.slice(0, 40)}`);
        },
      },
    };
    const pkg = await week.produceVideo({ client: adapter.claudeChatClient(api) }, US, TOPIC, new Set(), { openers: [], closings: [] });
    expect(pkg.status).toBe("ready");
    // The card passes the schema and the net, so its breakpoints below are a real card's.
    expect(pkg.status === "ready" && pkg.shootCard?.points).toHaveLength(2);

    const by = (prefix: string) => sent.filter((r) => adapter.requestText(r).system.startsWith(prefix));
    for (const r of sent) validMarks(r);

    const planner = by("You write scene plans");
    expect(planner.length).toBeGreaterThan(0);
    const parts = week.scriptBriefParts(US, TOPIC, [], { openers: [], closings: [] }, undefined, undefined);
    for (const r of planner) {
      expect(marks(r)).toEqual([
        { where: "system", ttl: "1h" },
        { where: "messages[0]", ttl: "1h" },
      ]);
      const first = r.messages[0].content as Block[];
      expect(first[0].text).toBe(`Make a video about: ${parts.clinic}\n`);
      // The planner reads the same characters as before: "Make a video about: " + the brief + the theme lines.
      expect(adapter.requestText(r).messages[0].startsWith(`Make a video about: ${scriptBrief(US, TOPIC, [], { openers: [], closings: [] })}`)).toBe(true);
    }

    for (const prefix of ["You review", "You are a careful general dentist"]) {
      const rs = by(prefix);
      expect(rs.length).toBeGreaterThan(0);
      for (const r of rs) expect(marks(r)).toEqual([{ where: "system", ttl: "1h" }]);
    }
    for (const prefix of ["You are the dentist", "You write the Instagram", "You turn an approved video script into a filming card"]) {
      const rs = by(prefix);
      expect(rs.length).toBeGreaterThan(0);
      for (const r of rs) expect(marks(r)).toEqual([{ where: "system", ttl: "5m" }]);
    }
  });

  it("strategist and hook editor (once a week): no breakpoint", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.resetModules();
    const strategist = await import("../dental/strategist.js");
    const adapter = await import("./claude-chat.js");
    const sent: Req[] = [];
    const api: MessagesApi = {
      messages: {
        create: async (req) => {
          sent.push(req);
          const s = adapter.requestText(req).system;
          if (s.startsWith("You plan short")) return reply({ topics: [TOPIC] });
          return reply({ hooks: [] });
        },
      },
    };
    const client = adapter.claudeChatClient(api);
    await strategist.planWeek(client, US, { count: 1 }).catch(() => undefined);
    await strategist.sharpenHooks(client, US, [TOPIC]);
    expect(sent.length).toBeGreaterThanOrEqual(2);
    for (const r of sent) expect(marks(r)).toEqual([]);
  });
});
