/**
 * A scripted fake of the Claude Messages API for pipeline tests (the routing
 * and cost-model tests): every request is answered by the agent its system
 * prompt names (cost-model.ts agentOf) and recorded, so a test can read the
 * exact call sequence of a video. No network, no key: the requests go
 * through the real adapter (lib/claude-chat.ts), so the models, efforts and
 * cache breakpoints are the ones production sends.
 */
import type Anthropic from "@anthropic-ai/sdk";
import type { MessagesApi } from "../lib/claude-chat.js";
import { agentOf, type Agent } from "./cost-model.js";
import type { ClinicProfile } from "./profile.js";
import type { Topic } from "./strategist.js";

type Req = Anthropic.MessageCreateParamsNonStreaming;

/** An answer: JSON to return, an Error to throw (an API failure), or a refusal. */
export type FakeAnswer = unknown;
export const REFUSAL = Symbol("refusal");

export type Sent = { agent: Agent | "unknown"; model: string; system: string; user: string };

export const US_CLINIC: ClinicProfile = {
  name: "Live Oak Family Dentistry",
  city: "Austin",
  country: "US",
  language: "en",
  services: ["Check-ups", "Hygienist cleaning", "Teeth whitening"],
  tone: "warm",
  address: "informal",
  handle: "liveoakdental",
};

export const BRUSHING: Topic = { title: "Brushing too hard", pillar: "myth", question: "Can I brush too hard?", hook: "Scrubbing hard with your toothbrush?", service: "Check-ups" };

export const BRUSHING_NARRATION =
  // Inside the length gate (pacing.ts lengthProblem, KM-152): about 26 seconds spoken.
  "Pressing hard with your toothbrush feels thorough, but it usually is not. Gentle circles with soft bristles clean the surface and are kinder to your gums. Tilt the brush toward the gumline, keep the circles small, and let the bristles do the work. When the bristles splay outwards after a short while, that is a sign you are pressing harder than you need to.";

export const BRUSHING_PLAN = {
  title: BRUSHING.title,
  aspect: "9:16",
  theme: "editorial",
  music: "none",
  scenes: [
    { kind: "hook", text: BRUSHING.hook, seconds: 3 },
    { kind: "statement", text: "Gentle circles with a soft toothbrush usually clean better than scrubbing.", seconds: 4 },
    { kind: "list", heading: "At the sink", items: ["Soft bristles", "Small circles", "Angle at the gumline"], seconds: 5 },
    { kind: "cta", text: "Ask us about a softer brush at your next cleaning.", seconds: 3 },
  ],
  voiceover: { text: BRUSHING_NARRATION, voice: "nova" },
};

const DEFAULTS: Record<Agent, FakeAnswer> = {
  planner: BRUSHING_PLAN,
  narrator: { text: BRUSHING_NARRATION },
  compliance: { verdict: "pass", issues: [] },
  accuracy: { verdict: "pass", issues: [] },
  copywriter: { caption: "Soft bristles and small circles clean well without wearing the gums.", hashtags: ["dentist", "austin", "brushing"] },
  "shoot-card-writer": { opening: "Do you scrub hard?", points: ["Soft bristles usually clean well.", "Small circles at the gumline."], closing: "Ask us at your next check-up.", avoid: ["promises"], setup: ["vertical"], minutes: 3 },
  "shoot-card-from-script": {
    opening: "Scrubbing hard with your toothbrush?",
    points: ["Gentle circles with soft bristles clean the surface and are kinder to your gums.", "Tilt the brush toward the gumline and keep the circles small."],
    closing: "Ask us about a softer brush at your next cleaning.",
    avoid: ["promises"],
    setup: ["Film vertically at eye level"],
    minutes: 2,
  },
  strategist: { topics: [BRUSHING] },
  "hook-editor": { hooks: [] },
};

function message(model: string, body: FakeAnswer): Anthropic.Message {
  const refusal = body === REFUSAL;
  return {
    id: "msg",
    type: "message",
    role: "assistant",
    model,
    content: refusal ? [] : [{ type: "text", text: JSON.stringify(body), citations: null }],
    stop_reason: refusal ? "refusal" : "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  } as unknown as Anthropic.Message;
}

/**
 * `script[agent]`: answers in order (the last one repeats), or a function of
 * the request. Anything not scripted gets the default answer above.
 */
export function fakeClaude(
  requestText: (req: Req) => { system: string; messages: string[] },
  script: Partial<Record<Agent, FakeAnswer[] | ((user: string, n: number) => FakeAnswer)>> = {},
): { api: MessagesApi; sent: Sent[]; agents: () => string[] } {
  const sent: Sent[] = [];
  const count: Partial<Record<Agent, number>> = {};
  const api: MessagesApi = {
    messages: {
      create: async (req: Req) => {
        const text = requestText(req);
        const agent = agentOf(text.system);
        sent.push({ agent: agent ?? "unknown", model: req.model, system: text.system, user: text.messages.join("\n") });
        if (!agent) throw new Error(`unexpected agent: ${text.system.slice(0, 60)}`);
        const n = (count[agent] = (count[agent] ?? 0) + 1) - 1;
        const s = script[agent];
        const answer = typeof s === "function" ? s(text.messages.join("\n"), n) : s ? s[Math.min(n, s.length - 1)] : DEFAULTS[agent];
        if (answer instanceof Error) throw answer;
        return message(req.model, answer);
      },
    } as MessagesApi["messages"],
  };
  return { api, sent, agents: () => sent.map((s) => s.agent) };
}
