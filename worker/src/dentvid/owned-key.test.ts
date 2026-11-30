import { describe, expect, it, vi } from "vitest";

/**
 * ownedKey (jobs.ts): the worker's last check before a service-role storage
 * call on a clinic's file (recording source, old video/thumb removal, upload
 * clean-up). Security round 2026-11-29 (night): it refused a literal ".."
 * segment only, while the URL parser turns "%2e%2e" into ".." before the
 * storage request leaves. The web routes only queue exact-shape paths
 * (web/src/lib/dentvid/paths.ts), so this was defence in depth, not an open
 * door; the check now refuses encoded and URL-special characters as well.
 */

vi.mock("openai", () => ({ default: class {} }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({}) }));

const { ownedKey } = await import("./jobs.js");

const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const OTHER = "2d0c5e8a-3f4b-4c7d-9e0f-1a2b3c4d5e6f";

describe("ownedKey", () => {
  it("accepts keys inside the owner's folder", () => {
    for (const k of [`${OWNER}/recordings/1764000000000.mp4`, `${OWNER}/videos/week-1/a.mp4`, `${OWNER}/logo-1764000000000.png`]) expect(ownedKey(k, OWNER), k).toBe(true);
  });

  it("security: refuses keys that reach another folder once the URL parser has normalised them", () => {
    for (const k of [
      `${OWNER}/../${OTHER}/recordings/1.mp4`,
      `${OWNER}/recordings/%2e%2e/%2e%2e/${OTHER}/recordings/1.mp4`,
      `${OWNER}/recordings/.%2E/.%2e/${OTHER}/recordings/1.mp4`,
      `${OWNER}/x?/../../${OTHER}/a.mp4`,
      `${OWNER}/x#frag`,
      `${OWNER}/a\\..\\..\\${OTHER}`,
      `${OWNER}//a.mp4`,
      `${OTHER}/recordings/1.mp4`,
      "",
      null,
    ]) {
      expect(ownedKey(k, OWNER), String(k)).toBe(false);
    }
    // Why: what the storage server would have received for the encoded form.
    expect(new URL(`https://liman.example/storage/v1/object/dentvid/${OWNER}/recordings/%2e%2e/%2e%2e/${OTHER}/recordings/1.mp4`).pathname).toBe(
      `/storage/v1/object/dentvid/${OTHER}/recordings/1.mp4`,
    );
  });

  // Security night 2026-11-30: the URL parser also DROPS tab, LF and CR anywhere in the
  // input, so ".\t." is not ".." to the segment check but becomes ".." in the request.
  it("security: refuses tab, newline and other control characters (the URL parser drops them)", () => {
    for (const k of [
      `${OWNER}/recordings/.\t./.\t./${OTHER}/recordings/1.mp4`,
      `${OWNER}/recordings/.\n./.\r./${OTHER}/recordings/1.mp4`,
      `${OWNER}/recordings/1.mp4\u0000`,
      `${OWNER}/recordings/1\u007f.mp4`,
    ]) {
      expect(ownedKey(k, OWNER), JSON.stringify(k)).toBe(false);
    }
    expect(new URL(`https://liman.example/storage/v1/object/dentvid/${OWNER}/recordings/.\t./.\n./${OTHER}/recordings/1.mp4`).pathname).toBe(
      `/storage/v1/object/dentvid/${OTHER}/recordings/1.mp4`,
    );
  });
});
