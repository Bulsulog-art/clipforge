import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The clinic's logo as the renders get it: only the owner's logo key (the
 * old fixed name or the versioned one the web writes now), and only bytes
 * that are a real, decodable image. Anything else is left out with a
 * warning, so the videos are made without a logo instead of failing or
 * drawing a broken box.
 */

vi.mock("openai", () => ({ default: class {} }));
// Module-level clients elsewhere in the import graph; loadClinic gets its own fake.
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({}) }));
const warn = vi.fn();
vi.mock("../logger.js", () => ({ logger: { warn, info: vi.fn(), error: vi.fn() } }));
const { alerts } = vi.hoisted(() => ({ alerts: [] as { key: string }[] }));
vi.mock("./ops.js", async (orig) => ({
  ...(await orig<typeof import("./ops.js")>()),
  ownerAlert: async (a: { key: string }) => (alerts.push(a), "sent"),
  clinicRef: async (_db: unknown, id: string) => ({ id, name: "Sample Dental Practice" }),
}));
let qualityWrites = 0;

const { loadClinic, isOwnerLogoKey } = await import("./jobs.js");
const { _assumeLogoCapProven } = await import("../dental/logo.js");
// The cap self-check is assumed proven here (logo-cap-check.test.ts covers it; logo-crafted.test.ts runs it for real).
_assumeLogoCapProven();

const CLINIC = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const OTHER = "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f";
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "clinic-logo-"));
afterAll(() => fs.rmSync(DIR, { recursive: true, force: true }));

const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

function fakeDb(logoPath: string | null, bytes: Uint8Array | null) {
  const downloads: string[] = [];
  const db = {
    from: () => {
      const q: Record<string, unknown> = {};
      q.select = () => q;
      q.eq = () => q;
      // The logo quality (0032): none stored; the worker's measurement is written.
      q.maybeSingle = async () => ({ data: { logo_quality: null }, error: null });
      q.update = () => (qualityWrites++, q);
      q.or = async () => ({ error: null });
      q.single = async () => ({
        data: { id: CLINIC, owner_id: OWNER, profile: { name: "Sample Dental Practice", country: "GB", language: "en", services: ["implants"] }, logo_path: logoPath },
        error: null,
      });
      return q;
    },
    storage: {
      from: () => ({
        download: async (key: string) => {
          downloads.push(key);
          return { data: bytes ? new Blob([new Uint8Array(bytes)]) : null, error: bytes ? null : { message: "not found" } };
        },
      }),
    },
  };
  return { db: db as unknown as SupabaseClient, downloads };
}

let work: string;
beforeEach(() => {
  warn.mockClear();
  work = fs.mkdtempSync(path.join(DIR, "job-"));
});

describe("isOwnerLogoKey", () => {
  it("accepts the owner's fixed and versioned logo names, nothing else", () => {
    expect(isOwnerLogoKey(`${OWNER}/logo.png`, OWNER)).toBe(true);
    expect(isOwnerLogoKey(`${OWNER}/logo-1731081600000.webp`, OWNER)).toBe(true);
    expect(isOwnerLogoKey(`${OWNER}/logo-1731081600000.JPG`, OWNER)).toBe(true);
    expect(isOwnerLogoKey(`${OTHER}/logo-1731081600000.png`, OWNER)).toBe(false);
    expect(isOwnerLogoKey(`${OWNER}/logo-1731081600000.svg`, OWNER)).toBe(false);
    expect(isOwnerLogoKey(`${OWNER}/recordings/1731081600000.mp4`, OWNER)).toBe(false);
    expect(isOwnerLogoKey(`${OWNER}/x/logo.png`, OWNER)).toBe(false);
    expect(isOwnerLogoKey(`${OWNER}/../${OTHER}/logo.png`, OWNER)).toBe(false);
    expect(isOwnerLogoKey(`${OWNER}/logo-abc.png`, OWNER)).toBe(false);
  });
});

describe("loadClinic — the logo", () => {
  it("an HTML page stored as the logo: no logo, a warning, nothing written", async () => {
    const { db, downloads } = fakeDb(`${OWNER}/logo-1731081600000.png`, new TextEncoder().encode("<!DOCTYPE html><title>404</title>"));
    const c = await loadClinic(db, CLINIC, work);
    expect(downloads).toEqual([`${OWNER}/logo-1731081600000.png`]);
    expect(c.logoPath).toBeUndefined();
    expect(c.logoStyle).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ reason: "not-an-image" }), expect.stringContaining("rendering without it"));
    expect(fs.readdirSync(work)).toEqual([]);
  });

  it("a key that is not the owner's logo is never downloaded", async () => {
    const { db, downloads } = fakeDb(`${OTHER}/logo.png`, new Uint8Array([0x89]));
    expect((await loadClinic(db, CLINIC, work)).logoPath).toBeUndefined();
    expect(downloads).toEqual([]);
  });

  it.skipIf(!hasFfmpeg)("a real (versioned) PNG logo is rendered, with its style", async () => {
    const src = path.join(DIR, "real.png");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x14286E:s=300x100", "-frames:v", "1", src]);
    const { db } = fakeDb(`${OWNER}/logo-1731081600000.png`, fs.readFileSync(src));
    const c = await loadClinic(db, CLINIC, work);
    // The original is written as logo.png; a small logo is drawn from its smooth 2× normalised copy.
    expect(fs.existsSync(path.join(work, "logo.png"))).toBe(true);
    expect(["logo.png", "logo-normalised.png"]).toContain(path.basename(c.logoPath!));
    expect(c.logoStyle?.aspect).toBeCloseTo(3, 2);
    expect(warn).not.toHaveBeenCalled();
  });

  it("a logo over 40 megapixels: made without it, the owner alerted (logo_too_large), no quality recorded", async () => {
    // A PNG whose header says 7000 × 7000 at 16 bits: refused from the header, never decoded.
    const ihdr = Buffer.from([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0x1b, 0x58, 0, 0, 0x1b, 0x58, 16, 6, 0, 0, 0, 0, 0, 0, 0]);
    const bytes = new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ihdr, Buffer.alloc(64)]));
    const { db } = fakeDb(`${OWNER}/logo-1731081600000.png`, bytes);
    alerts.length = 0;
    qualityWrites = 0;
    const c = await loadClinic(db, CLINIC, work, { alertAs: "week" });
    expect(c.logoPath).toBeUndefined();
    expect(alerts.map((a) => a.key)).toEqual([`logo_too_large:${CLINIC}`]);
    expect(qualityWrites).toBe(0);
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ reason: "too-large" }), expect.any(String));
    expect(fs.readdirSync(work)).toEqual([]);
  });

  it.skipIf(!hasFfmpeg)("a PNG header on a broken body: no logo, a warning", async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3, 4]);
    const { db } = fakeDb(`${OWNER}/logo.png`, bytes);
    const c = await loadClinic(db, CLINIC, work);
    expect(c.logoPath).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ reason: "undecodable" }), expect.any(String));
    expect(fs.readdirSync(work)).toEqual([]);
  });
});

describe("loadClinic — a photographed print (KM-100)", () => {
  const KEY = `${OWNER}/logo-1731081600000.jpg`;
  /** The paid test week's case: what pipeline 1 stored for the print (92 "great", untreated). */
  const STALE = {
    v: 1,
    score: 92,
    grade: "great",
    reasons: [],
    fixes: [],
    mode: "cleaned",
    background: "complex",
    source: { width: 900, height: 600 },
    legibility: 21,
    edgeWidth: 1.2,
    layout: "landscape",
    treatment: "none",
    by: "worker",
    path: KEY,
  };

  function printDb(bytes: Uint8Array, stored: unknown, profile: Record<string, unknown> = {}) {
    const writes: { row: Record<string, unknown>; filters: string[] }[] = [];
    const db = {
      from: () => {
        const q: Record<string, unknown> = {};
        let w: { row: Record<string, unknown>; filters: string[] } | undefined;
        q.select = () => q;
        q.eq = (c: string, v: string) => (w?.filters.push(`${c}=${v}`), q);
        q.or = (f: string) => (w?.filters.push(`or:${f}`), q);
        q.then = (ok: (r: { error: null }) => unknown) => Promise.resolve({ error: null }).then(ok);
        q.maybeSingle = async () => ({ data: { logo_quality: stored }, error: null });
        q.update = (row: Record<string, unknown>) => ((w = { row, filters: [] }), writes.push(w), q);
        q.single = async () => ({
          data: { id: CLINIC, owner_id: OWNER, profile: { name: "Sample Dental Practice", country: "GB", language: "en", services: ["implants"], ...profile }, logo_path: KEY },
          error: null,
        });
        return q;
      },
      storage: { from: () => ({ download: async () => ({ data: new Blob([new Uint8Array(bytes)]), error: null }) }) },
    };
    return { db: db as unknown as SupabaseClient, writes };
  }

  let jpeg: Uint8Array;
  const printJpeg = async () => {
    if (jpeg) return jpeg;
    const { PRINT_FIXTURES } = await import("../dental/logo-fixtures.js");
    const { encodePng } = await import("../dental/logo.js");
    const png = path.join(DIR, "print.png");
    await encodePng(PRINT_FIXTURES["paper-shadow"](), png, DIR);
    const jpg = path.join(DIR, "print.jpg");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", png, "-q:v", "3", jpg]);
    // A phone's photo carries its camera in EXIF (Make): the evidence that makes it a photo (review round 3).
    const plain = fs.readFileSync(jpg);
    const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x0f, 0, 2, 0, 0, 0, 6, 0, 0, 0, 0x1a, 0, 0, 0, 0, ...Buffer.from("Phone\0", "latin1")]);
    const payload = Buffer.concat([Buffer.from("Exif\0\0", "binary"), tiff]);
    jpeg = new Uint8Array(Buffer.concat([plain.subarray(0, 2), Buffer.from([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 255]), payload, plain.subarray(2)]));
    return jpeg;
  };
  const tealish = (hex: string | undefined) => {
    if (!hex) return false;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.replace(/^#/, "").slice(i, i + 2), 16));
    return g > r + 40 && b > r + 30 && Math.hypot(r - 28, g - 109, b - 96) < 45;
  };

  it.skipIf(!hasFfmpeg)("the brand colour comes from the cleaned emblem, and the old 92 'great' is measured again and replaced", { timeout: 60_000 }, async () => {
    const { db, writes } = printDb(await printJpeg(), STALE);
    const c = await loadClinic(db, CLINIC, work);
    expect(c.logoPath).toBeDefined();
    expect(c.logoStyle?.treatment).toBe("light");
    expect(tealish(c.profile.brandColor)).toBe(true);
    expect(writes).toHaveLength(1);
    expect(writes[0].row.logo_quality).toMatchObject({ v: 2, by: "worker", mode: "cleaned", background: "photo", grade: "good", path: KEY });
    expect((writes[0].row.logo_quality as { score: number }).score).toBeLessThanOrEqual(70);
    expect((writes[0].row.logo_quality as { reasons: string[] }).reasons).toContain("photo");
    expect(writes[0].filters).toEqual(expect.arrayContaining(["logo_quality->>by=worker", `logo_quality->>v=1`, `logo_quality->>path=${KEY}`]));
  });

  it.skipIf(!hasFfmpeg)("a stale (pipeline 1) row still lends its brand to a logo whose analysis finds none, as on main (review round 4)", { timeout: 60_000 }, async () => {
    // The reviewer's case: a flat design whose own analysis has no brand colour; pipeline 1 stored one (0F7590).
    const file = fs.readFileSync(path.join(import.meta.dirname, "../../test-fixtures/logo/d-grain4-beige-q85.jpg"));
    const { readyLogo } = await import("../dental/logo.js");
    const r = await readyLogo(new Uint8Array(file), fs.mkdtempSync(path.join(DIR, "pre-")));
    if (!r.ok || !r.quality) throw new Error("fixture not usable");
    expect(r.analysis.brandColor).toBeUndefined();
    expect(r.quality.brand).toBeDefined();
    const { db, writes } = printDb(new Uint8Array(file), { ...r.quality, v: 1, by: "worker", path: KEY, at: "2026-11-30T00:00:00Z" });
    const c = await loadClinic(db, CLINIC, work);
    expect(c.profile.brandColor?.replace(/^#/, "").toUpperCase()).toBe(r.quality.brand!.replace(/^#/, "").toUpperCase());
    // The new measurement is the same but for v: nothing to replace.
    expect(writes).toHaveLength(0);
  });

  it.skipIf(!hasFfmpeg)("the clinic's own brand colour wins; the web's quality is never replaced", { timeout: 60_000 }, async () => {
    const { db, writes } = printDb(await printJpeg(), { ...STALE, by: "web", treatment: "light" }, { brandColor: "#123456" });
    const c = await loadClinic(db, CLINIC, work);
    expect(c.profile.brandColor?.replace(/^#/, "").toUpperCase()).toBe("123456");
    expect(writes).toHaveLength(0);
  });
});
