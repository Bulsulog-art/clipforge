import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";

const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const OTHER = "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f";

let row: Record<string, unknown> | null;
/** Simulates the 0004 trigger (before 0008): a versioned logo name is quietly refused. */
let oldTrigger = false;
/** Simulates the profile guard before 0021/0022: an owner write with "closingLine" or "narratorVoice" is refused (23514). */
let oldGuard = false;
/** Simulates the database before migration 0032: no logo_quality / logo_original_path columns. */
let before0032 = false;
let objects: Map<string, number>;
/** Stored bytes, when a test cares; anything else reads as a PNG. */
let contents: Map<string, Uint8Array>;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
const removed: string[] = [];
const adminUpdates: Record<string, unknown>[] = [];
/** The row filter of each service-role update ([column, value]). */
const adminFilters: [string, unknown][] = [];

const LEGACY = new RegExp(`^${OWNER}/logo\\.[a-z0-9_+-]{1,4}$`);

vi.mock("@/lib/dentvid/auth", () => ({
  dvSession: async () => ({
    user: { id: OWNER, email: "dr@clinic.example" },
    db: {
      from: () => {
        let upsert: Record<string, unknown> | null = null;
        const q = {
          select: () => q,
          eq: () => q,
          maybeSingle: async () => ({ data: row, error: null }),
          upsert: (r: Record<string, unknown>) => ((upsert = r), q),
          single: async () => {
            const prof = upsert?.profile as Record<string, unknown> | undefined;
            // 0021's guard counts code points (dentvid_plain_text char_length): a closing line under 4 is refused.
            const shortLine = typeof prof?.closingLine === "string" && [...prof.closingLine].length < 4;
            if (shortLine || (oldGuard && (prof?.closingLine !== undefined || prof?.narratorVoice !== undefined || prof?.narratorVoiceId !== undefined)))
              return { data: null, error: { code: "23514", message: "dentvid: clinic profile rejected (unknown key or invalid value)" } };
            const next = { ...(row ?? { id: "c1" }), ...upsert! };
            if (oldTrigger && typeof next.logo_path === "string" && !LEGACY.test(next.logo_path)) next.logo_path = row?.logo_path ?? null;
            row = next;
            return { data: row, error: null };
          },
        };
        return q;
      },
    },
  }),
}));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors, dvLocale: async (l?: string) => (l === "tr" ? "tr" : "en") }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => null }));
vi.mock("@/lib/dentvid/events-server", () => ({ recordEvent: async () => {} }));
vi.mock("@/lib/dentvid/supabase", () => ({
  BUCKET: "dentvid",
  dvAdmin: () => ({
    from: () => ({
      select: (cols: string) => ({
        eq: () => ({
          maybeSingle: async () =>
            before0032 && cols.includes("logo_original_path") ? { data: null, error: { message: 'column dentvid_clinics.logo_original_path does not exist' } } : { data: row, error: null },
        }),
      }),
      update: (patch: Record<string, unknown>) => ({
        eq: async (col: string, val: unknown) => {
          if (before0032 && ("logo_quality" in patch || "logo_original_path" in patch)) return { error: { message: 'column "logo_quality" of relation "dentvid_clinics" does not exist' } };
          adminFilters.push([col, val]);
          adminUpdates.push(patch);
          row = { ...row, ...patch };
          return { error: null };
        },
      }),
    }),
    storage: {
      from: () => ({
        list: async (prefix: string, opts: { search: string }) => {
          const p = `${prefix}/${opts.search}`;
          return { data: objects.has(p) ? [{ name: opts.search, id: "x", metadata: { size: objects.get(p) } }] : [], error: null };
        },
        download: async (p: string) => {
          if (!objects.has(p)) return { data: null, error: { message: "Object not found" } };
          return { data: new Blob([new Uint8Array(contents.get(p) ?? PNG)]), error: null };
        },
        remove: async (paths: string[]) => {
          removed.push(...paths);
          for (const p of paths) objects.delete(p);
          return { data: [], error: null };
        },
      }),
    },
  }),
}));

const profile = { name: "Sample Dental Practice", country: "GB", language: "en", services: ["Implants"], tone: "warm", address: "formal", brandColor: "#0f5c5c" };

async function save(extra: Record<string, unknown>) {
  const { POST } = await import("./route");
  const res = await POST(new Request("https://dentvideo.com/api/dentvideo/clinic", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ profile, ...extra }) }));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

beforeEach(() => {
  row = { id: "c1", owner_id: OWNER, logo_path: `${OWNER}/logo.png` };
  oldTrigger = false;
  oldGuard = false;
  before0032 = false;
  objects = new Map([
    [`${OWNER}/logo.png`, 1000],
    [`${OWNER}/logo-1731081600000.png`, 2000],
  ]);
  contents = new Map();
  removed.length = 0;
  adminUpdates.length = 0;
  adminFilters.length = 0;
});

describe("POST /api/dentvideo/clinic — replacing the logo", () => {
  it("saves the new versioned logo and deletes the previous file", async () => {
    const r = await save({ logoPath: `${OWNER}/logo-1731081600000.png` });
    expect(r.status).toBe(200);
    expect(row!.logo_path).toBe(`${OWNER}/logo-1731081600000.png`);
    expect(removed).toEqual([`${OWNER}/logo.png`]);
  });

  it("works before migration 0008 too: the path the old trigger refuses is stored with the service role", async () => {
    oldTrigger = true;
    expect((await save({ logoPath: `${OWNER}/logo-1731081600000.png` })).status).toBe(200);
    // The path with the service role, then the (empty) quality and original of the new logo.
    expect(adminUpdates).toEqual([{ logo_path: `${OWNER}/logo-1731081600000.png` }, { logo_quality: null, logo_original_path: null }]);
    expect(row!.logo_path).toBe(`${OWNER}/logo-1731081600000.png`);
    expect(removed).toEqual([`${OWNER}/logo.png`]);
  });

  it("keeps the old logo when only the profile changes", async () => {
    expect((await save({})).status).toBe(200);
    expect(removed).toEqual([]);
  });

  it("refuses another owner's path, a file that was never uploaded, and an oversize logo (deleting it)", async () => {
    expect((await save({ logoPath: `${OTHER}/logo-1731081600000.png` })).status).toBe(400);
    expect((await save({ logoPath: `${OWNER}/logo-1731081699999.png` })).status).toBe(400);
    objects.set(`${OWNER}/logo-1731081600001.png`, 6 * 1024 * 1024);
    expect((await save({ logoPath: `${OWNER}/logo-1731081600001.png` })).body).toMatchObject({ code: "size" });
    expect(removed).toEqual([`${OWNER}/logo-1731081600001.png`]);
    expect(row!.logo_path).toBe(`${OWNER}/logo.png`);
  });

  it("refuses (and deletes) a file named like a logo that is not an image, keeping the old logo", async () => {
    const key = `${OWNER}/logo-1731081600002.png`;
    objects.set(key, 900);
    contents.set(key, new TextEncoder().encode("<!DOCTYPE html><html>not a logo</html>"));
    const r = await save({ logoPath: key });
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({ code: "type", error: APP_TEXT.en.errors.invalidLogo });
    expect(removed).toEqual([key]);
    expect(row!.logo_path).toBe(`${OWNER}/logo.png`);
  });

  it("accepts a JPEG or WebP by its bytes, whatever its extension", async () => {
    const key = `${OWNER}/logo-1731081600003.png`;
    objects.set(key, 900);
    contents.set(key, new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]));
    expect((await save({ logoPath: key })).status).toBe(200);
    expect(row!.logo_path).toBe(key);
  });
});

describe("POST /api/dentvideo/clinic — the clinic's own closing line", () => {
  const tr = { name: "Körfez Diş", country: "TR", language: "tr", services: ["İmplant"], tone: "warm", address: "formal" };

  it("stores a calm closing line with the profile", async () => {
    const closingLine = "Questions about your gums? Bring them to your next check-up.";
    const r = await save({ profile: { ...profile, closingLine } });
    expect(r.status).toBe(200);
    expect((row!.profile as Record<string, unknown>).closingLine).toBe(closingLine);
  });

  it("refuses a Turkish line that steers viewers to book, calmly and in Turkish, storing nothing", async () => {
    row = { id: "c1", owner_id: OWNER, profile: tr };
    const r = await save({ profile: { ...tr, closingLine: "Hemen randevu alın, kliniğimizde sizi bekliyoruz" } });
    expect(r.status).toBe(400);
    expect(r.body.code).toBe("closing_line");
    expect(r.body.field).toBe("closingLine");
    expect(String(r.body.error)).toContain(APP_TEXT.tr.form.closingLineReasons.booking);
    expect(String(r.body.error)).not.toMatch(/!/);
    expect((row!.profile as Record<string, unknown>).closingLine).toBeUndefined();
  });

  it("lets the same informative line through in Türkiye that the worker would use", async () => {
    const closingLine = "Diş etlerinizle ilgili sorularınızı bir sonraki kontrolünüzde hekiminize sorabilirsiniz.";
    expect((await save({ profile: { ...tr, closingLine } })).status).toBe(200);
    expect((row!.profile as Record<string, unknown>).closingLine).toBe(closingLine);
  });

  it("refuses a guarantee or an exclamation anywhere, and a line over the limit", async () => {
    expect((await save({ profile: { ...profile, closingLine: "Painless treatment, guaranteed results." } })).body.code).toBe("closing_line");
    expect((await save({ profile: { ...profile, closingLine: "Ask us about your gums at your next visit!" } })).body.code).toBe("closing_line");
    expect((await save({ profile: { ...profile, closingLine: "a".repeat(121) } })).status).toBe(400);
  });

  it("works before migration 0021: the profile is saved as the owner and the line added with the service role", async () => {
    oldGuard = true;
    const closingLine = "Questions about your gums? Bring them to your next check-up.";
    const r = await save({ profile: { ...profile, closingLine } });
    expect(r.status).toBe(200);
    expect(adminUpdates).toHaveLength(1);
    expect((row!.profile as Record<string, unknown>).closingLine).toBe(closingLine);
    expect((row!.profile as Record<string, unknown>).name).toBe("Sample Dental Practice");
  });

  it("works before migration 0022: the narrator choice is added with the service role", async () => {
    oldGuard = true;
    const r = await save({ profile: { ...profile, narratorVoice: "male" } });
    expect(r.status).toBe(200);
    expect(adminUpdates).toHaveLength(1);
    expect((row!.profile as Record<string, unknown>).narratorVoice).toBe("male");
    expect((row!.profile as Record<string, unknown>).name).toBe("Sample Dental Practice");
  });

  it("stores the narrator choice as the owner once 0022 is applied, and refuses an unknown one", async () => {
    const ok = await save({ profile: { ...profile, narratorVoice: "female" } });
    expect(ok.status).toBe(200);
    expect(adminUpdates).toHaveLength(0);
    expect((row!.profile as Record<string, unknown>).narratorVoice).toBe("female");
    const bad = await save({ profile: { ...profile, narratorVoice: "robot" } });
    expect(bad.status).toBe(400);
  });
});

describe("POST /api/dentvideo/clinic — the clinic's own narrator voice (0030)", () => {
  const SARAH = "Nhs7eitvQWFTQBsf0yiT";
  const MAX = "Gfpl8Yo74Is0W6cPUWWT";
  const BURCU = "ZgndNiUCwSn9oAFrs6rJ";
  const stored = () => row!.profile as Record<string, unknown>;

  it("stores the picked voice as the owner once 0030 is applied", async () => {
    const r = await save({ profile: { ...profile, narratorVoice: "male", narratorVoiceId: MAX } });
    expect(r.status).toBe(200);
    expect(adminUpdates).toHaveLength(0);
    expect(stored()).toMatchObject({ narratorVoice: "male", narratorVoiceId: MAX });
  });

  it("works before 0030: the pick is added with the service role, on this owner's row only", async () => {
    oldGuard = true;
    const r = await save({ profile: { ...profile, narratorVoice: "male", narratorVoiceId: MAX } });
    expect(r.status).toBe(200);
    expect(adminFilters).toEqual([["owner_id", OWNER]]);
    expect(stored()).toMatchObject({ narratorVoice: "male", narratorVoiceId: MAX });
  });

  it("never stores another language's voice (dropped, the save goes on) and refuses a malformed id", async () => {
    const r = await save({ profile: { ...profile, narratorVoiceId: BURCU } });
    expect(r.status).toBe(200);
    expect(stored()).not.toHaveProperty("narratorVoiceId");
    expect((await save({ profile: { ...profile, narratorVoiceId: "<img src=x>" } })).status).toBe(400);
  });

  it("a save that says nothing about the voice keeps it (the iPhone app's form); one that does replaces it", async () => {
    await save({ profile: { ...profile, narratorVoice: "male", narratorVoiceId: MAX } });
    expect((await save({})).status).toBe(200);
    expect(stored()).toMatchObject({ narratorVoice: "male", narratorVoiceId: MAX });
    await save({ profile: { ...profile, narratorVoice: "female", narratorVoiceId: SARAH } });
    expect(stored()).toMatchObject({ narratorVoice: "female", narratorVoiceId: SARAH });
  });

  it("a language change keeps the narrator but drops the old language's voice (the worker would use the default anyway)", async () => {
    await save({ profile: { ...profile, narratorVoice: "male", narratorVoiceId: MAX } });
    await save({ profile: { ...profile, language: "tr", country: "TR" } });
    expect(stored()).toMatchObject({ language: "tr", narratorVoice: "male" });
    expect(stored()).not.toHaveProperty("narratorVoiceId");
  });
});

describe("POST /api/dentvideo/clinic — the service-role fallback (security round 3)", () => {
  it("writes only this owner's row and only known profile keys, whatever else the body carries", async () => {
    oldGuard = true;
    const { POST } = await import("./route");
    const body = {
      profile: { ...profile, closingLine: "Questions about your gums? Bring them to your next check-up.", narratorVoice: "male", logo: "/etc/passwd", plan: "active", owner_id: OTHER },
      owner_id: OTHER,
      id: "someone-elses-clinic",
      plan: "active",
    };
    const res = await POST(new Request("https://dentvideo.com/api/dentvideo/clinic", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
    expect(res.status).toBe(200);
    expect(adminFilters).toEqual([["owner_id", OWNER]]);
    expect(adminUpdates).toHaveLength(1);
    expect(Object.keys(adminUpdates[0])).toEqual(["profile"]);
    const stored = adminUpdates[0].profile as Record<string, unknown>;
    expect(Object.keys(stored).sort()).toEqual(["address", "brandColor", "closingLine", "country", "language", "name", "narratorVoice", "services", "tone"]);
    expect(row!.owner_id).toBe(OWNER);
    expect(row!.plan).toBeUndefined();
  });

  it("PoC: a closing line the database guard refuses (2 emoji = 4 UTF-16 units, 2 code points) is not added with the service role", async () => {
    const r = await save({ profile: { ...profile, closingLine: "😀😀" } });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain("closingLine");
    expect(adminUpdates).toHaveLength(0);
    expect((row!.profile as Record<string, unknown> | undefined)?.closingLine).toBeUndefined();
  });

  it("folds a line break in the clinic name (it goes into owner-alert subjects)", async () => {
    const r = await save({ profile: { ...profile, name: "Sample\r\nBcc: victim@example.com" } });
    expect(r.status).toBe(200);
    expect((row!.profile as Record<string, unknown>).name).toBe("Sample Bcc: victim@example.com");
  });
});

describe("POST /api/dentvideo/clinic — Practice's second language (set on its own route)", () => {
  it("a form save keeps the stored second language (the form never carries it)", async () => {
    row = { ...row!, profile: { ...profile, secondLanguage: "es" } };
    expect((await save({})).status).toBe(200);
    expect((row!.profile as Record<string, unknown>).secondLanguage).toBe("es");
  });

  it("switching the videos to that very language drops it (a second language is never the first)", async () => {
    row = { ...row!, profile: { ...profile, secondLanguage: "es" } };
    expect((await save({ profile: { ...profile, language: "es" } })).status).toBe(200);
    expect(row!.profile as Record<string, unknown>).not.toHaveProperty("secondLanguage");
  });

  it("a save that does carry one keeps only an allowed one", async () => {
    expect((await save({ profile: { ...profile, secondLanguage: "de" } })).status).toBe(200);
    expect((row!.profile as Record<string, unknown>).secondLanguage).toBe("de");
    expect((await save({ profile: { ...profile, secondLanguage: "pt" } })).status).toBe(200);
    // "pt" has no native voice: dropped, and the stored "de" is kept (the save said nothing usable about it).
    expect((row!.profile as Record<string, unknown>).secondLanguage).toBe("de");
  });
});

describe("POST /api/dentvideo/clinic — logo quality and the original (0032)", () => {
  const LOGO = `${OWNER}/logo-1731081600000.png`;
  const ORIGINAL = `${OWNER}/logo-1731081600001.jpg`;
  const quality = {
    v: 1,
    score: 58,
    grade: "fair",
    reasons: ["low-resolution"],
    fixes: ["background-removed", "trimmed"],
    mode: "cleaned",
    background: "near-solid",
    source: { width: 320, height: 110 },
    legibility: 6.2,
    edgeWidth: 1.6,
    layout: "wide",
    by: "web",
  };
  beforeEach(() => {
    objects.set(ORIGINAL, 3000);
    contents.set(ORIGINAL, new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
  });

  it("stores the score (tied to the new logo path) and keeps the original beside it", async () => {
    const r = await save({ logoPath: LOGO, logoOriginalPath: ORIGINAL, logoQuality: quality });
    expect(r.status).toBe(200);
    expect(row!.logo_path).toBe(LOGO);
    expect(row!.logo_original_path).toBe(ORIGINAL);
    expect(row!.logo_quality).toMatchObject({ score: 58, path: LOGO, by: "web", mode: "cleaned" });
    expect(adminFilters.at(-1)).toEqual(["owner_id", OWNER]);
    expect(removed).toEqual([`${OWNER}/logo.png`]);
  });

  it("refuses an original in another clinic's folder, an original without a new logo, and the logo as its own original", async () => {
    expect((await save({ logoPath: LOGO, logoOriginalPath: `${OTHER}/logo-1731081600001.jpg`, logoQuality: quality })).status).toBe(400);
    expect((await save({ logoOriginalPath: ORIGINAL })).status).toBe(400);
    expect((await save({ logoPath: LOGO, logoOriginalPath: LOGO })).status).toBe(400);
    expect((await save({ logoPath: LOGO, logoOriginalPath: `${OWNER}/../x/logo-1731081600001.jpg` })).status).toBe(400);
    // The shape migration 0032 requires: versioned, PNG/JPEG/WebP; and never the logo this save replaces.
    expect((await save({ logoPath: LOGO, logoOriginalPath: `${OWNER}/logo.png` })).status).toBe(400);
    expect((await save({ logoPath: LOGO, logoOriginalPath: `${OWNER}/logo-1731081600001.gif` })).status).toBe(400);
    row = { ...row!, logo_path: `${OWNER}/logo-1731081600001.jpg` };
    expect((await save({ logoPath: LOGO, logoOriginalPath: `${OWNER}/logo-1731081600001.jpg` })).status).toBe(400);
    row = { ...row!, logo_path: `${OWNER}/logo.png` };
    expect(row!.logo_path).toBe(`${OWNER}/logo.png`);
    expect(adminUpdates).toEqual([]);
  });

  it("refuses a forged score (out of range, unknown keys, script in a reason)", async () => {
    for (const q of [{ ...quality, score: 101 }, { ...quality, admin: true }, { ...quality, reasons: ["<img onerror=x>"] }, { ...quality, plate: "red" }]) {
      expect((await save({ logoPath: LOGO, logoQuality: q })).status).toBe(400);
    }
    expect(row!.logo_path).toBe(`${OWNER}/logo.png`);
  });

  it("an original that is not an image is removed and the save goes on without it", async () => {
    contents.set(ORIGINAL, new TextEncoder().encode("<html>not an image</html>"));
    const r = await save({ logoPath: LOGO, logoOriginalPath: ORIGINAL, logoQuality: quality });
    expect(r.status).toBe(200);
    expect(row!.logo_path).toBe(LOGO);
    expect(row!.logo_original_path).toBeNull();
    expect(removed).toContain(ORIGINAL);
  });

  it("a new logo without a score (the iPhone app) clears the old logo's score and original, and the old original goes", async () => {
    row = { ...row!, logo_quality: { ...quality, path: `${OWNER}/logo.png` }, logo_original_path: `${OWNER}/logo-1731000000000.png` };
    objects.set(`${OWNER}/logo-1731000000000.png`, 500);
    expect((await save({ logoPath: LOGO })).status).toBe(200);
    expect(row!.logo_quality).toBeNull();
    expect(row!.logo_original_path).toBeNull();
    expect(removed).toEqual(expect.arrayContaining([`${OWNER}/logo.png`, `${OWNER}/logo-1731000000000.png`]));
  });

  it("only the profile changes: the score and the original stay", async () => {
    row = { ...row!, logo_quality: { ...quality, path: `${OWNER}/logo.png` }, logo_original_path: ORIGINAL };
    expect((await save({})).status).toBe(200);
    expect(row!.logo_original_path).toBe(ORIGINAL);
    expect(adminUpdates).toEqual([]);
    expect(removed).toEqual([]);
  });

  it("before migration 0032 the logo is saved as before; the unrecorded original is removed", async () => {
    before0032 = true;
    const r = await save({ logoPath: LOGO, logoOriginalPath: ORIGINAL, logoQuality: quality });
    expect(r.status).toBe(200);
    expect(row!.logo_path).toBe(LOGO);
    expect(row!.logo_quality).toBeUndefined();
    expect(removed).toEqual(expect.arrayContaining([ORIGINAL, `${OWNER}/logo.png`]));
  });
});
