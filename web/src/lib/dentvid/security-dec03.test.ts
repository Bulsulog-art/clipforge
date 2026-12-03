import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";
import { STORAGE_QUOTA, LOGO_MAX_BYTES, overQuotaAfterUpload } from "@/lib/dentvid/storage-quota";

/**
 * Security round 2026-12-03 (docs/SECURITY.md "Round 2026-12-03"), DentVideo web.
 *
 * D1  POST /api/dentvideo/logo (and the iPhone app's mobile/v1/logo, same handler): the per-owner
 *     storage quota was checked against a listing taken BEFORE the upload. Requests sent in
 *     parallel all saw the same folder and all fitted, so a free account stored 30 × 5 MB (the
 *     route's 30-per-10-minutes limit) against its 50 MB quota, and a botnet of free accounts
 *     multiplied the VPS disk it could fill by three. The fake storage below behaves like Liman's
 *     (a list sees completed uploads only, an upload or a list takes a little while), and the
 *     requests are sent at once, as a script would.
 */

const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

type Obj = { size: number; contentType: string };
let folder: Map<string, Obj>;
let clinic: Record<string, unknown> | null;
let listFails: (call: number) => boolean;
let lists: number;
const tick = (ms = 1) => new Promise((r) => setTimeout(r, ms));

vi.mock("@/lib/dentvid/auth", () => ({
  dvSession: async () => ({
    user: { id: OWNER, email: "dr@clinic.example", app_metadata: { product: "dentvideo" } },
    db: {
      from: () => {
        const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: clinic, error: null }) };
        return q;
      },
    },
  }),
}));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors }));
// The route's real per-user limit (30 per 10 minutes) is what bounds one burst: every request below is within it.
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => null }));
vi.mock("@/lib/dentvid/supabase", () => ({
  BUCKET: "dentvid",
  dvAdmin: () => ({
    storage: {
      from: () => ({
        // Liman's Storage API: a folder listing, one level deep. Files carry an id and metadata.size;
        // a sub-folder (recordings/) comes back as an entry without id or metadata, as the real API
        // returns it, so the handler has to walk into it to count what is stored there.
        list: async (prefix: string) => {
          lists += 1;
          const n = lists;
          await tick();
          if (listFails(n)) return { data: null, error: { message: "storage unavailable" } };
          const below = [...folder.entries()].filter(([p]) => p.startsWith(`${prefix}/`));
          const files = below
            .filter(([p]) => !p.slice(prefix.length + 1).includes("/"))
            .map(([p, o]) => ({ id: p, name: p.slice(prefix.length + 1), metadata: { size: o.size, mimetype: o.contentType }, created_at: null }));
          const folders = [...new Set(below.map(([p]) => p.slice(prefix.length + 1)).filter((r) => r.includes("/")).map((r) => r.split("/")[0]))]
            .map((name) => ({ id: null, name, metadata: null }));
          return { data: [...folders, ...files], error: null };
        },
        // The object exists once the upload has finished (it takes a moment on the wire).
        upload: async (path: string, bytes: Uint8Array, o: { contentType: string; upsert: boolean }) => {
          await tick(2);
          if (!o.upsert && folder.has(path)) return { data: null, error: { message: "The resource already exists" } };
          folder.set(path, { size: bytes.byteLength, contentType: o.contentType });
          return { data: { path }, error: null };
        },
        remove: async (paths: string[]) => {
          await tick();
          for (const p of paths) folder.delete(p);
          return { data: [], error: null };
        },
      }),
    },
  }),
}));

function png(size: number): Uint8Array {
  const b = new Uint8Array(size);
  b.set(PNG);
  return b;
}

async function upload(size: number) {
  const { POST } = await import("@/app/api/dentvideo/logo/route");
  const res = await POST(new Request("https://dentvideo.com/api/dentvideo/logo", { method: "POST", headers: { "content-type": "image/png" }, body: png(size) as BodyInit }));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const used = () => ({ files: folder.size, bytes: [...folder.values()].reduce((n, o) => n + o.size, 0) });

beforeEach(() => {
  folder = new Map();
  clinic = { plan: "trial", plan_tier: null, profile: { language: "en" }, logo_path: null };
  listFails = () => false;
  lists = 0;
  // Each request gets its own millisecond (and so its own file name), as requests on the wire do.
  let now = Date.UTC(2026, 11, 3, 9, 0, 0);
  vi.spyOn(Date, "now").mockImplementation(() => now++);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("security: D1 parallel logo uploads cannot pass the storage quota", () => {
  it("30 logos of 5 MB sent at once by a free account leave at most the 50 MB / 20-file quota in its folder", async () => {
    const results = await Promise.all(Array.from({ length: 30 }, () => upload(LOGO_MAX_BYTES)));
    const stored = used();
    // Before the fix: all 30 answered 200 and 150 MB stayed in the folder.
    expect(stored.bytes).toBeLessThanOrEqual(STORAGE_QUOTA.unpaid.bytes);
    expect(stored.files).toBeLessThanOrEqual(STORAGE_QUOTA.unpaid.files);
    // Every 200 names a file that is really there; every refusal says why and left nothing behind.
    const ok = results.filter((r) => r.status === 200);
    expect(ok.length).toBe(stored.files);
    for (const r of ok) expect(folder.has(r.body.path as string)).toBe(true);
    for (const r of results.filter((x) => x.status !== 200)) expect(r).toMatchObject({ status: 413, body: { code: "quota" } });
  });

  it("small logos sent at once stop at the file-count quota as well", async () => {
    await Promise.all(Array.from({ length: 30 }, () => upload(10_000)));
    expect(used().files).toBeLessThanOrEqual(STORAGE_QUOTA.unpaid.files);
  });

  it("one upload at a time still fills the quota exactly, and the next one is refused before it is stored", async () => {
    for (let i = 0; i < 10; i++) expect((await upload(LOGO_MAX_BYTES)).status).toBe(200);
    expect(used()).toEqual({ files: 10, bytes: STORAGE_QUOTA.unpaid.bytes });
    expect(await upload(1000)).toMatchObject({ status: 413, body: { code: "quota" } });
    expect(used().files).toBe(10);
  });

  it("a paying clinic's larger quota is used for the re-count (a logo is never refused at 50 MB there)", async () => {
    clinic = { plan: "active", plan_tier: "practice", profile: { language: "en" }, logo_path: null };
    for (let i = 0; i < 12; i++) folder.set(`${OWNER}/recordings/17331000000${10 + i}.mp4`, { size: 400 * 1024 * 1024, contentType: "video/mp4" });
    expect((await upload(200_000)).status).toBe(200);
    // The 4.8 GB of recordings were counted (the listing walked into recordings/): the same folder
    // is over an unpaid account's quota, so the plan really decides here.
    clinic = { plan: "trial", plan_tier: null, profile: { language: "en" }, logo_path: null };
    expect(await upload(200_000)).toMatchObject({ status: 413, body: { code: "quota" } });
  });

  it("fails closed: when the folder cannot be counted after the upload, the file is removed and the answer is 503", async () => {
    listFails = (n) => n === 2; // the first listing (the check before) works, the re-count does not
    expect(await upload(200_000)).toMatchObject({ status: 503, body: { error: APP_TEXT.en.errors.couldNotStart } });
    expect(used().files).toBe(0);
  });

  it("overQuotaAfterUpload: at the quota is fine, one byte or one file past it is not", () => {
    const q = STORAGE_QUOTA.unpaid;
    expect(overQuotaAfterUpload("trial", { files: q.files, bytes: q.bytes })).toBe(false);
    expect(overQuotaAfterUpload("trial", { files: q.files + 1, bytes: 0 })).toBe(true);
    expect(overQuotaAfterUpload("trial", { files: 1, bytes: q.bytes + 1 })).toBe(true);
    expect(overQuotaAfterUpload("active", { files: q.files + 1, bytes: q.bytes + 1 })).toBe(false);
  });
});
