import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";
import { CAPTION_EDIT_TEXT } from "@/content/dentvideo-caption-edit";
import { samplePostTexts } from "@/lib/dentvid/posting-samples";
import { textHash } from "@/lib/dentvid/caption-limits";
import { captionBase, TR_CAPTION_NOTICE } from "@/lib/dentvid/caption-edit";
import { loadCaptionEdits } from "@/lib/dentvid/caption-edits";

/**
 * PUT /api/dentvideo/items/[id]/caption end to end, through the real handler
 * and the real Supabase store code, against an in-memory Liman that enforces
 * row-level security like 0042 (a user's client reads only its own rows and
 * cannot write the edits table; the service role can). Signed out,
 * rate-limited, clinic A against clinic B's video, success, every refusal,
 * reset, and the table not applied yet. No model, no network.
 */

const A = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const B = "2d0c5e8a-3f4b-4c7d-9e0f-1a2b3c4d5e6f";
const CLINIC_A = "aaaaaaaa-0000-4000-8000-00000000000a";
const CLINIC_B = "bbbbbbbb-0000-4000-8000-00000000000b";
const ITEM_A = "9d1e2f3a-4b5c-4d6e-8f7a-1b2c3d4e5f6a";
const ITEM_B = "8c0d1e2f-3a4b-4c5d-9e6f-0a1b2c3d4e5f";
const NO_TEXT_A = "9d1e2f3a-4b5c-4d6e-8f7a-1b2c3d4e5f6c";

type Row = Record<string, unknown>;
let db: Record<string, Row[]>;
let missing: Set<string>;
let me: string | null;
let limited: boolean;
let writeFails: boolean;
/** The edits read returns nothing (another tab saved after this request read). */
let staleRead: boolean;

function query(table: string, owner: string | null) {
  const filters: ((r: Row) => boolean)[] = [];
  let op: "select" | "upsert" | "delete" = "select";
  let payload: Row = {};
  let conflict = "id";
  let single = false;
  const visible = (r: Row) => owner === null || r.owner_id === owner;
  const run = () => {
    if (missing.has(table)) return { data: null, error: { code: "42P01", message: `relation "public.${table}" does not exist` } };
    const rows = (db[table] ??= []);
    const hit = () => rows.filter((r) => visible(r) && filters.every((f) => f(r)));
    if (op === "upsert" || op === "delete") {
      // 0042 has no write policy: only the service role writes.
      if (owner !== null) return { data: null, error: { code: "42501", message: "row-level security" } };
      if (writeFails) return { data: null, error: { code: "XX000", message: "boom" } };
      if (op === "delete") {
        const m = hit();
        db[table] = rows.filter((r) => !m.includes(r));
        return { data: null, error: null };
      }
      const old = rows.find((r) => r[conflict] === payload[conflict]);
      if (old) Object.assign(old, payload);
      // Columns left out of an insert take their default, as in Postgres (null for the two texts).
      else rows.push(table === "dentvid_caption_edits" ? { instagram: null, short: null, ...payload } : { ...payload });
      return { data: null, error: null };
    }
    if (staleRead && table === "dentvid_caption_edits" && owner !== null) return { data: single ? null : [], error: null };
    const m = hit();
    return { data: single ? (m[0] ? { ...m[0] } : null) : m.map((r) => ({ ...r })), error: null };
  };
  const q = {
    select: () => q,
    upsert: (row: Row, o?: { onConflict?: string }) => ((op = "upsert"), (payload = row), (conflict = o?.onConflict ?? "id"), q),
    delete: () => ((op = "delete"), q),
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
    is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), q),
    in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
    order: () => q,
    limit: () => q,
    maybeSingle: async () => ((single = true), run()),
    then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, bad),
  };
  return q;
}
const client = (owner: string | null) => ({ from: (t: string) => query(t, owner) });

vi.mock("@/lib/dentvid/auth", () => ({ dvSession: async () => ({ db: client(me ?? "nobody"), user: me ? { id: me } : null }) }));
vi.mock("@/lib/dentvid/supabase", () => ({ BUCKET: "dentvid", dvAdmin: () => client(null) }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors }));
vi.mock("@/lib/rate-limit-server", () => ({
  rateLimited: async (checks: { key: string }[]) => (limited && checks.some((c) => c.key.startsWith("rl:caption:")) ? Response.json({ error: "Too many" }, { status: 429 }) : null),
}));

const en = samplePostTexts("en");
const tr = samplePostTexts("tr");
const kit = (t: { instagram: string; short: string }) => ({ caption: "c", hashtags: ["a"], post: { v: 1, instagram: t.instagram, short: t.short } });

beforeEach(() => {
  me = A;
  limited = false;
  writeFails = false;
  staleRead = false;
  missing = new Set();
  db = {
    dentvid_clinics: [
      { id: CLINIC_A, owner_id: A, profile: { country: "GB", language: "en", name: "Sample Dental Practice", city: "Bristol" } },
      { id: CLINIC_B, owner_id: B, profile: { country: "TR", language: "tr", name: "Örnek Diş Kliniği", city: "İzmir" } },
    ],
    dentvid_items: [
      { id: ITEM_A, owner_id: A, clinic_id: CLINIC_A, copy: kit(en) },
      { id: NO_TEXT_A, owner_id: A, clinic_id: CLINIC_A, copy: null },
      { id: ITEM_B, owner_id: B, clinic_id: CLINIC_B, copy: kit({ ...tr, instagram: `${tr.instagram}\n\n${TR_CAPTION_NOTICE}` }) },
    ],
    dentvid_caption_edits: [],
  };
});

async function put(id: string, body: unknown) {
  const { PUT } = await import("./route");
  const res = await PUT(new Request(`https://dentvideo.com/api/dentvideo/items/${id}/caption`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), {
    params: Promise.resolve({ id }),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const mine = `${en.instagram.split("\n\n")[0]}\n\nAsk us at your next check-up.\n\n#dentist #bristol`;

describe("PUT /api/dentvideo/items/[id]/caption", () => {
  it("needs a signed-in clinic", async () => {
    me = null;
    expect((await put(ITEM_A, { instagram: mine })).status).toBe(401);
    expect(db.dentvid_caption_edits).toEqual([]);
  });

  it("is rate-limited before anything is read or written", async () => {
    limited = true;
    expect((await put(ITEM_A, { instagram: mine })).status).toBe(429);
    expect(db.dentvid_caption_edits).toEqual([]);
  });

  it("saves a clean text: stored with the owner and clinic from the video row, ours kept untouched", async () => {
    const r = await put(ITEM_A, { instagram: mine });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, texts: { instagram: mine, short: en.short }, edited: ["instagram"], message: CAPTION_EDIT_TEXT.en.saved });
    expect(db.dentvid_caption_edits).toEqual([expect.objectContaining({ item_id: ITEM_A, owner_id: A, clinic_id: CLINIC_A, instagram: mine, short: null, base: captionBase(en) })]);
    // Our generated text is where it was, so "Back to our text" can bring it back.
    expect((db.dentvid_items[0].copy as { post: { instagram: string } }).post.instagram).toBe(en.instagram);
  });

  it("the library reads the edit back for the owner only", async () => {
    await put(ITEM_A, { instagram: mine });
    expect((await loadCaptionEdits(client(A) as never, A, [ITEM_A]))?.get(ITEM_A)).toMatchObject({ instagram: mine });
    expect((await loadCaptionEdits(client(B) as never, B, [ITEM_A]))?.size).toBe(0);
    missing.add("dentvid_caption_edits");
    expect(await loadCaptionEdits(client(A) as never, A, [ITEM_A])).toBeNull();
  });

  it("refuses a text that breaks the ad rules, names the phrase in the clinic's language, and saves nothing", async () => {
    const r = await put(ITEM_A, { instagram: "The best dentist in Bristol. 20% off this month." });
    expect(r.status).toBe(422);
    expect(r.body.code).toBe("best");
    expect(String(r.body.error)).toMatch(/^"The best dentist" /);
    expect(String(r.body.error)).toMatch(/Health-advertising rules do not allow that/);
    expect(db.dentvid_caption_edits).toEqual([]);
  });

  it("a refused field keeps the other field's earlier edit as it was", async () => {
    await put(ITEM_A, { short: "Floss once a day. #dentist" });
    const r = await put(ITEM_A, { instagram: "Guaranteed results.", short: "Something else" });
    expect(r.status).toBe(422);
    expect(db.dentvid_caption_edits[0]).toMatchObject({ short: "Floss once a day. #dentist", instagram: null });
  });

  it("refuses over the limits: 2,200 characters, 5 hashtags on Instagram", async () => {
    expect((await put(ITEM_A, { instagram: "a".repeat(2201) })).body).toMatchObject({ code: "tooLong" });
    expect((await put(ITEM_A, { instagram: "Tips.\n\n#a #b #c #d #e #f" })).body).toMatchObject({ code: "tooManyTags" });
    expect(db.dentvid_caption_edits).toEqual([]);
  });

  it("clinic A can neither read nor edit clinic B's video", async () => {
    const r = await put(ITEM_B, { instagram: "Hello" });
    expect(r.status).toBe(404);
    expect(db.dentvid_caption_edits).toEqual([]);
    // B's own edit is not visible to A either.
    me = B;
    const notice = `Diş taşı hakkında bilgi.\n\n${TR_CAPTION_NOTICE}`;
    expect((await put(ITEM_B, { instagram: notice })).status).toBe(200);
    expect((await loadCaptionEdits(client(A) as never, A, [ITEM_B]))?.size).toBe(0);
    me = A;
    expect((await put(ITEM_B, { instagram: null })).status).toBe(404);
    expect(db.dentvid_caption_edits).toHaveLength(1);
  });

  it("Türkiye: steering to book is refused, and the required sentence cannot be edited away (in Turkish)", async () => {
    me = B;
    const steer = await put(ITEM_B, { instagram: `Diş taşı neden oluşur? Kontrol için randevu alın.\n\n${TR_CAPTION_NOTICE}` });
    expect(steer.status).toBe(422);
    expect(steer.body.code).toBe("booking");
    expect(String(steer.body.error)).toMatch(/Türkiye'deki kurallar yalnızca bilgilendirmeye izin veriyor/);
    const noNotice = await put(ITEM_B, { instagram: "Diş taşı neden oluşur?" });
    expect(noNotice.body).toMatchObject({ code: "notice" });
    expect(String(noNotice.body.error)).toContain(TR_CAPTION_NOTICE);
  });

  it("null, or our own text sent back, puts ours back and deletes the row", async () => {
    await put(ITEM_A, { instagram: mine });
    const r = await put(ITEM_A, { instagram: null });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ texts: en, edited: [], message: CAPTION_EDIT_TEXT.en.resetDone });
    expect(db.dentvid_caption_edits).toEqual([]);
    await put(ITEM_A, { short: "Floss daily. #dentist" });
    expect((await put(ITEM_A, { short: en.short })).body).toMatchObject({ edited: [] });
    expect(db.dentvid_caption_edits).toEqual([]);
  });

  it("bad requests: unknown keys, nothing sent, wrong types, a malformed id", async () => {
    expect((await put(ITEM_A, { instagram: mine, owner_id: B })).status).toBe(400);
    expect((await put(ITEM_A, {})).status).toBe(400);
    expect((await put(ITEM_A, { instagram: 42 })).status).toBe(400);
    expect((await put(ITEM_A, null)).status).toBe(400);
    expect((await put("not-a-uuid", { instagram: mine })).status).toBe(404);
    expect(db.dentvid_caption_edits).toEqual([]);
  });

  it("a video without our text has nothing to edit", async () => {
    expect((await put(NO_TEXT_A, { instagram: mine })).status).toBe(409);
  });

  it("before 0042 is applied: 503 'not available yet', nothing breaks", async () => {
    missing.add("dentvid_caption_edits");
    const r = await put(ITEM_A, { instagram: mine });
    expect(r.status).toBe(503);
    expect(r.body).toMatchObject({ code: "unavailable", error: CAPTION_EDIT_TEXT.en.unavailable });
  });

  it("a failed write is an error, never 'saved'", async () => {
    writeFails = true;
    await expect(put(ITEM_A, { instagram: mine })).rejects.toThrow(/caption edit/);
    expect(db.dentvid_caption_edits).toEqual([]);
  });

  it("the user's own client cannot write the edits table directly (no write policy), so the checks cannot be skipped", async () => {
    const r = await (client(A).from("dentvid_caption_edits").upsert({ item_id: ITEM_A, owner_id: A, instagram: "Best dentist", base: captionBase(en) }) as unknown as Promise<{ error: unknown }>);
    expect(r.error).toBeTruthy();
    expect(db.dentvid_caption_edits).toEqual([]);
  });
});

describe("PUT caption: review of PR #349", () => {
  const short = "Flossing in one minute. Ask us at your next check-up.";

  it("each save writes only its own field: a stale read in another tab never drops the other edit", async () => {
    expect((await put(ITEM_A, { instagram: mine })).status).toBe(200);
    // The second tab read the row before the first saved.
    staleRead = true;
    expect((await put(ITEM_A, { short })).status).toBe(200);
    staleRead = false;
    expect(db.dentvid_caption_edits).toHaveLength(1);
    expect(db.dentvid_caption_edits[0]).toMatchObject({ instagram: mine, short });
  });

  it("putting one field back keeps the other; putting both back removes the row", async () => {
    await put(ITEM_A, { instagram: mine, short });
    expect((await put(ITEM_A, { instagram: null })).status).toBe(200);
    expect(db.dentvid_caption_edits[0]).toMatchObject({ instagram: null, short });
    expect((await put(ITEM_A, { short: null })).status).toBe(200);
    expect(db.dentvid_caption_edits).toEqual([]);
  });

  it("an edit of an older version of our text is cleared, not kept beside the new one", async () => {
    db.dentvid_caption_edits.push({ item_id: ITEM_A, clinic_id: CLINIC_A, owner_id: A, instagram: "Old edit.", short: null, base: "0000000000000000" });
    expect((await put(ITEM_A, { short })).status).toBe(200);
    expect(db.dentvid_caption_edits[0]).toMatchObject({ instagram: null, short, base: captionBase(en) });
  });

  it("a body over the size cap is refused before it is parsed", async () => {
    const { PUT } = await import("./route");
    const big = JSON.stringify({ instagram: "a".repeat(200_000) });
    const res = await PUT(new Request(`https://dentvideo.com/api/dentvideo/items/${ITEM_A}/caption`, { method: "PUT", headers: { "content-type": "application/json" }, body: big }), {
      params: Promise.resolve({ id: ITEM_A }),
    });
    expect(res.status).toBe(413);
    expect(db.dentvid_caption_edits).toEqual([]);
  });

  it("a Turkish clinic whose country is not set still gets Türkiye's rules", async () => {
    me = B;
    (db.dentvid_clinics[1].profile as Record<string, unknown>).country = undefined;
    const r = await put(ITEM_B, { instagram: `Diş taşı. BİZE ULAŞIN.\n\n${TR_CAPTION_NOTICE}` });
    expect(r.status).toBe(422);
    expect(r.body.code).toBe("booking");
  });
});

describe("PUT caption: second review of PR #349", () => {
  it("a save typed against a text that changed since the editor opened it is refused (409), and nothing is written", async () => {
    expect((await put(ITEM_A, { instagram: mine, was: { instagram: textHash(en.instagram) } })).status).toBe(200);
    // A second tab still shows our text and saves over it.
    const r = await put(ITEM_A, { instagram: "Floss daily.", was: { instagram: textHash(en.instagram) } });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ code: "stale", field: "instagram", error: CAPTION_EDIT_TEXT.en.stale });
    expect(db.dentvid_caption_edits[0]).toMatchObject({ instagram: mine });
    // Opened on what is shown now: saved.
    expect((await put(ITEM_A, { instagram: "Floss daily.", was: { instagram: textHash(mine) } })).status).toBe(200);
  });

  it("the video was remade while the editor was open: refused, the new text is not overwritten", async () => {
    const r = await put(ITEM_A, { short: "Floss daily.", was: { short: textHash("An older text of ours.") } });
    expect(r.status).toBe(409);
    expect(db.dentvid_caption_edits).toEqual([]);
  });

  it("a malformed 'was' is a bad request", async () => {
    expect((await put(ITEM_A, { instagram: mine, was: { instagram: "x" } })).status).toBe(400);
    expect((await put(ITEM_A, { instagram: mine, was: { other: textHash(mine) } })).status).toBe(400);
  });

  it("the size cap holds while the body streams in, with no Content-Length: reading stops at the cap", async () => {
    const { PUT } = await import("./route");
    let pulled = 0;
    const chunk = new TextEncoder().encode("a".repeat(64 * 1024));
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        pulled++;
        if (pulled > 100) c.close();
        else c.enqueue(chunk);
      },
    });
    const req = new Request(`https://dentvideo.com/api/dentvideo/items/${ITEM_A}/caption`, { method: "PUT", body, duplex: "half" } as RequestInit);
    expect(req.headers.get("content-length")).toBeNull();
    const res = await PUT(req, { params: Promise.resolve({ id: ITEM_A }) });
    expect(res.status).toBe(413);
    expect(pulled).toBeLessThan(6);
    expect(db.dentvid_caption_edits).toEqual([]);
  });
});
