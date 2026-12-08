import { afterEach, describe, expect, it, vi } from "vitest";
import { textHash } from "@/lib/dentvid/caption-limits";
import { putCaption } from "./caption-editor";

afterEach(() => vi.unstubAllGlobals());

describe("putCaption (second review of PR #349)", () => {
  it("sends the fingerprint of the text the editor opened, so the server can refuse a save over a changed text", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ ok: true, texts: { instagram: "New.", short: "S" }, edited: ["instagram"], message: "Saved." })));
    vi.stubGlobal("fetch", fetch);
    const r = await putCaption("item", "instagram", "New.", "Not saved.", "Opened text.");
    expect(r.ok).toBe(true);
    const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(String(init.body))).toEqual({ instagram: "New.", was: { instagram: textHash("Opened text.") } });
  });

  it("a 409 'stale' answer is shown as the server's sentence, nothing is taken as saved", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "This text changed.", code: "stale" }), { status: 409 })));
    expect(await putCaption("item", "short", null, "Not saved.", "x")).toEqual({ ok: false, error: "This text changed." });
  });
});
