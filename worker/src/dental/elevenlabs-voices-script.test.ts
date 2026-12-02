import { describe, expect, it, vi } from "vitest";
import { ELEVEN_VOICES, ELEVEN_VOICES_ES_AMERICAS } from "./elevenlabs.js";
import { CLIPFORGE_VOICES } from "../steps/tts.js";
// @ts-expect-error plain .mjs script without types
import { run, REGIONAL_VOICES, VOICES, voicesToCheck } from "../../scripts/elevenlabs-add-voices.mjs";

type Row = [string, "female" | "male", string, string];
const rows = VOICES as Row[];

describe("scripts/elevenlabs-add-voices.mjs (never run in tests against the network)", () => {
  it("lists exactly the voices the worker narrates with", () => {
    const fromCode = new Set([...Object.values(ELEVEN_VOICES).flatMap((v) => Object.values(v)), ...Object.values(CLIPFORGE_VOICES)]);
    expect(new Set(rows.map((r) => r[2]))).toEqual(fromCode);
    for (const [lang, narrator, id] of rows) expect(ELEVEN_VOICES[lang][narrator]).toBe(id);
  });

  it("checks the regional voices too (Spanish in the Americas, KM-87), and their env overrides", () => {
    const regional = REGIONAL_VOICES as Row[];
    expect(Object.fromEntries(regional.map(([, narrator, id]) => [narrator, id]))).toEqual(ELEVEN_VOICES_ES_AMERICAS);
    const ids = (voicesToCheck({}) as { id: string }[]).map((v) => v.id);
    for (const id of Object.values(ELEVEN_VOICES_ES_AMERICAS)) expect(ids).toContain(id);
    const env = voicesToCheck({ DENTVID_ELEVEN_VOICE_ES_AMERICAS_F: "LatamVoice123456" }) as { id: string; uses: string[] }[];
    expect(env.find((v) => v.id === "LatamVoice123456")?.uses).toEqual(["es-americas/female (env)"]);
  });

  it("adds env overrides and skips malformed ones", () => {
    const list = voicesToCheck({ DENTVID_ELEVEN_VOICE_IT_F: "ItalianVoice1234", DENTVID_ELEVEN_VOICE_DE_M: "../bad" }) as { id: string }[];
    expect(list.map((v) => v.id)).toContain("ItalianVoice1234");
    expect(list.map((v) => v.id)).not.toContain("../bad");
  });

  it("checks each voice, adds a missing shared one by its public owner, and confirms it", async () => {
    const added = new Set<string>();
    const missing = "ZgndNiUCwSn9oAFrs6rJ";
    const f = vi.fn(async (url: string, init: RequestInit) => {
      const u = new URL(url);
      expect((init.headers as Record<string, string>)["xi-api-key"]).toBe("k");
      const m = /^\/v1\/voices\/([^/]+)$/.exec(u.pathname);
      if (m && init.method === "GET") return new Response("{}", { status: m[1] !== missing || added.has(missing) ? 200 : 404 });
      if (u.pathname === "/v1/shared-voices") return new Response(JSON.stringify({ voices: [{ voice_id: missing, public_owner_id: "owner1", name: "Burcu" }], has_more: false }), { status: 200 });
      if (u.pathname === `/v1/voices/add/owner1/${missing}` && init.method === "POST") {
        expect(JSON.parse(String(init.body))).toEqual({ new_name: "Burcu" });
        added.add(missing);
        return new Response(JSON.stringify({ voice_id: missing }), { status: 200 });
      }
      return new Response("{}", { status: 500 });
    });
    const log: string[] = [];
    expect(await run({ env: { ELEVENLABS_API_KEY: "k" }, fetchImpl: f, log: (s: string) => log.push(s) })).toBe(0);
    expect(log.join("\n")).toMatch(/added +ZgndNiUCwSn9oAFrs6rJ/);
    expect(log.join("\n")).not.toContain("k\n");
    // No text-to-speech call: no characters spent.
    expect(f.mock.calls.some(([u]) => String(u).includes("text-to-speech"))).toBe(false);
  });

  it("--dry-run adds nothing; a voice not in the library fails the run; no key fails at once", async () => {
    const f = vi.fn(async (url: string, _init?: RequestInit) =>
      new URL(url).pathname === "/v1/shared-voices" ? new Response(JSON.stringify({ voices: [], has_more: false }), { status: 200 }) : new Response("{}", { status: 404 }),
    );
    expect(await run({ env: { ELEVENLABS_API_KEY: "k" }, fetchImpl: f, dryRun: true, log: () => {} })).toBe(1);
    expect(f.mock.calls.some(([, i]) => i?.method === "POST")).toBe(false);
    const g = vi.fn();
    expect(await run({ env: {}, fetchImpl: g, log: () => {} })).toBe(1);
    expect(g).not.toHaveBeenCalled();
  });
});
