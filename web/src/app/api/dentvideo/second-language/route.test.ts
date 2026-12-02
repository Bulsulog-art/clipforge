import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";

/**
 * POST /api/dentvideo/second-language: Practice's second language. Through the real route and
 * handler with an in-memory Liman holding two clinics: success, removal, every refusal, the
 * pre-0031 guard (23514 → service role, same owner filter), and that one owner's request never
 * reads or writes another clinic, whatever the body says.
 */

const A = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const B = "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f";

type Row = { id: string; owner_id: string; profile: Record<string, unknown> };
let rows: Row[];
let sessionUser: { id: string } | null;
/** The database's profile guard before 0031: an owner write with "secondLanguage" is refused. */
let oldGuard: boolean;
let readFails: boolean;
let limited: boolean;
const ownerFilters: [string, unknown][] = [];
const adminFilters: [string, unknown][] = [];

function table(as: "owner" | "admin") {
  return {
    select: () => {
      const filters: [string, unknown][] = [];
      const q = {
        eq: (col: string, val: unknown) => (filters.push([col, val]), q),
        maybeSingle: async () => {
          if (readFails) return { data: null, error: { message: "liman down" } };
          // RLS: the owner's client only ever sees the owner's row.
          const visible = rows.filter((r) => as === "admin" || r.owner_id === sessionUser?.id);
          const hit = visible.find((r) => filters.every(([c, v]) => (r as Record<string, unknown>)[c] === v));
          return { data: hit ? structuredClone(hit) : null, error: null };
        },
      };
      return q;
    },
    update: (patch: { profile: Record<string, unknown> }) => ({
      eq: async (col: string, val: unknown) => {
        (as === "owner" ? ownerFilters : adminFilters).push([col, val]);
        if (as === "owner" && oldGuard && "secondLanguage" in patch.profile) return { error: { code: "23514", message: "dentvid: clinic profile rejected" } };
        for (const r of rows) if ((r as Record<string, unknown>)[col] === val && (as === "admin" || r.owner_id === sessionUser?.id)) r.profile = patch.profile;
        return { error: null };
      },
    }),
  };
}

vi.mock("@/lib/dentvid/auth", () => ({ dvSession: async () => ({ user: sessionUser, db: { from: () => table("owner") } }) }));
vi.mock("@/lib/dentvid/supabase", () => ({ BUCKET: "dentvid", dvAdmin: () => ({ from: () => table("admin") }) }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async (_k: unknown, msg: () => string) => (limited ? new Response(JSON.stringify({ error: msg() }), { status: 429 }) : null) }));

const { POST } = await import("./route");

const post = (body: unknown) => POST(new Request("https://app.dentvideo.com/api/dentvideo/second-language", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

beforeEach(() => {
  rows = [
    { id: "clinic-a", owner_id: A, profile: { name: "Sample Dental Practice", country: "US", language: "en", services: ["Cleanings"], narratorVoice: "male" } },
    { id: "clinic-b", owner_id: B, profile: { name: "Diş Kliniği", country: "TR", language: "tr", services: ["İmplant"], secondLanguage: "en" } },
  ];
  sessionUser = { id: A };
  oldGuard = false;
  readFails = false;
  limited = false;
  ownerFilters.length = 0;
  adminFilters.length = 0;
});

describe("POST /api/dentvideo/second-language", () => {
  it("sets the second language on the caller's clinic and keeps every other profile field", async () => {
    const res = await post({ language: "es" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, secondLanguage: "es" });
    expect(rows[0].profile).toEqual({ name: "Sample Dental Practice", country: "US", language: "en", services: ["Cleanings"], narratorVoice: "male", secondLanguage: "es" });
  });

  it("null removes it", async () => {
    sessionUser = { id: B };
    const res = await post({ language: null });
    expect(res.status).toBe(200);
    expect(rows[1].profile).not.toHaveProperty("secondLanguage");
  });

  it("refuses a pair that is not allowed: the videos' own language, a language without a native voice, nonsense", async () => {
    for (const language of ["en", "it", "pt", "xx", "EN"]) {
      const res = await post({ language });
      expect(res.status, language).toBe(400);
    }
    expect(rows[0].profile).not.toHaveProperty("secondLanguage");
  });

  it("refuses a malformed body (extra keys too)", async () => {
    expect((await post({})).status).toBe(400);
    expect((await post({ language: 3 })).status).toBe(400);
    expect((await post({ language: "es", clinicId: "clinic-b" })).status).toBe(400);
    expect(rows[1].profile.secondLanguage).toBe("en");
  });

  it("signed out: 401, nothing read or written", async () => {
    sessionUser = null;
    expect((await post({ language: "es" })).status).toBe(401);
    expect(ownerFilters).toEqual([]);
  });

  it("no clinic yet: 400 (set up first)", async () => {
    sessionUser = { id: "4e1d6f9b-4a5c-4d8e-8f1a-2b3c4d5e6f7a" };
    const res = await post({ language: "es" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(APP_TEXT.en.errors.setupFirst);
  });

  it("the database cannot be read: 503, nothing written", async () => {
    readFails = true;
    expect((await post({ language: "es" })).status).toBe(503);
    expect(ownerFilters).toEqual([]);
  });

  it("rate limited: 429", async () => {
    limited = true;
    expect((await post({ language: "es" })).status).toBe(429);
  });

  it("before migration 0031 (guard refuses the key): saved with the service role, filtered by the caller's own id", async () => {
    oldGuard = true;
    const res = await post({ language: "de" });
    expect(res.status).toBe(200);
    expect(rows[0].profile.secondLanguage).toBe("de");
    expect(adminFilters).toEqual([["owner_id", A]]);
    expect(rows[1].profile.secondLanguage).toBe("en");
  });

  it("cross-clinic: owner A can never change clinic B, whatever the body names", async () => {
    await post({ language: "ja" });
    expect(rows[1].profile.secondLanguage).toBe("en");
    expect(ownerFilters.every(([c, v]) => c === "owner_id" && v === A)).toBe(true);
    // And B's request changes B only.
    sessionUser = { id: B };
    await post({ language: "de" });
    expect(rows[1].profile.secondLanguage).toBe("de");
    expect(rows[0].profile.secondLanguage).toBe("ja");
  });
});
