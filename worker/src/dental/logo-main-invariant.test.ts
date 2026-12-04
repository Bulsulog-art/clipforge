import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LOGO_FIXTURE_NAMES, LOGO_FIXTURES, PRINT_FIXTURE_NAMES, PRINT_FIXTURES } from "./logo-fixtures.js";
import { _assumeLogoCapProven, brandFromLogo, decodeRgba, readyLogo } from "./logo.js";
import { logoOrigin, normaliseLogo, type LogoOrigin, type Rgba } from "../remotion/logo-normalise.js";
import { thumb, thumbDiff, type Thumb } from "../../test-fixtures/logo/thumb.js";

// loadClinic's import graph (jobs.ts) builds clients at module level; the logo path needs none of them.
vi.mock("openai", () => ({ default: class {} }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({}) }));
vi.mock("../logger.js", () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } }));

/**
 * The invariant of review round 4 (KM-100): a logo without camera evidence in its own bytes is drawn,
 * scored and explained exactly as on main 9abc383, by construction (logo-normalise.ts sends it through
 * logo-normalise-v1.ts, main's file frozen). Held here against main's own results, frozen by running
 * main's code (test-fixtures/logo/freeze-main.mts): every generated fixture, and real files from the
 * review (forwarded and WhatsApp'd photos of prints, grained and vignetted designs, a lossy WebP).
 * A camera photo that is not a photographed print by its own geometry is main's too.
 */
const DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../test-fixtures/logo");
type Frozen = { image: string; thumb: Thumb; style: unknown; quality: Record<string, unknown>; brand: string | null; accent: string | null } | { refused: string };
const FROZEN = JSON.parse(fs.readFileSync(path.join(DIR, "main-9abc383.json"), "utf8")) as {
  ffmpeg: string;
  pixels: Record<string, { image: string; style: unknown; quality: Record<string, unknown> }>;
  files: Record<string, Frozen>;
};

const sha = (img: Rgba) => createHash("sha256").update(`${img.width}x${img.height}:`).update(Buffer.from(img.data)).digest("hex");
/** quality.v is this version's (2): the one field allowed to differ. */
const strip = (q: object | undefined) => JSON.parse(JSON.stringify(q ? { ...q, v: undefined } : null));

const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

describe("no camera evidence: exactly main's logo (review round 4, KM-100)", () => {
  it("logo-normalise-v1.ts is main 9abc383's logo-normalise.ts, byte for byte below its header", () => {
    const src = fs.readFileSync(path.resolve(DIR, "../../src/remotion/logo-normalise-v1.ts"), "utf8").split("\n").slice(5).join("\n");
    expect(createHash("sha256").update(src).digest("hex")).toBe("0a0b9ba8416ab3e6def702dfd94bc1fcb7e2605aa1caf1f39ee6c18b83589f44");
  });

  it("every generated fixture, in every format without camera tags, both modes: main's pixels, style, score, grade, reasons and fixes", () => {
    const origins: (LogoOrigin | undefined)[] = [undefined, { format: "png" }, { format: "jpeg" }, { format: "webp" }, { format: "avif" }, { format: "heic" }];
    const fixtures: [string, () => Rgba][] = [
      ...LOGO_FIXTURE_NAMES.map((n) => [`logo:${n}`, LOGO_FIXTURES[n]] as [string, () => Rgba]),
      ...PRINT_FIXTURE_NAMES.map((n) => [`print:${n}`, PRINT_FIXTURES[n]] as [string, () => Rgba]),
    ];
    let n = 0;
    for (const [name, make] of fixtures) {
      const img = make();
      for (const mode of ["cleaned", "original"] as const) {
        const want = FROZEN.pixels[`${name}|${mode}`];
        expect(want, `${name}|${mode} frozen`).toBeDefined();
        for (const origin of mode === "cleaned" ? origins : origins.slice(0, 3)) {
          const tag = `${name}|${mode}|${origin?.format ?? "none"}`;
          const r = normaliseLogo(img, { origin, keepOriginal: mode === "original" });
          expect(sha(r.image), tag).toBe(want.image);
          expect(r.style, tag).toEqual(want.style);
          expect(strip(r.quality), tag).toEqual(want.quality);
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(400);
  }, 600_000);

  describe.skipIf(!hasFfmpeg)("the review's files through readyLogo and loadClinic", () => {
    let work: string;
    beforeAll(() => {
      _assumeLogoCapProven();
      work = fs.mkdtempSync(path.join(os.tmpdir(), "logo-main-"));
    });
    afterAll(() => fs.rmSync(work, { recursive: true, force: true }));

    // Frozen in this container (Ubuntu's ffmpeg 6.1); the worker image runs Debian bookworm's 5.1 and CI
    // its own. Another ffmpeg may decode a JPEG a rounding apart, so the pixels are compared within a
    // tolerance everywhere (64 px area-averaged copies: mean difference at most 1/255, none above 6/255),
    // and by hash only where the ffmpeg is the one that froze them. Everything else is compared exactly.
    const sameFfmpeg = hasFfmpeg && execFileSync("ffmpeg", ["-version"]).toString().split("\n")[0] === FROZEN.ffmpeg;
    const files = fs.readdirSync(DIR).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
    /** Files without camera evidence: main's, whatever happens. */
    const plain = files.filter((f) => !logoOrigin(new Uint8Array(fs.readFileSync(path.join(DIR, f)))).camera);

    it("covers the blockers: forwarded and WhatsApp'd prints, grained and vignetted designs, a lossy WebP, designs with a camera's tags", () => {
      expect(files.length).toBeGreaterThanOrEqual(18);
      expect(plain.length).toBeGreaterThanOrEqual(14);
      for (const f of files) expect(FROZEN.files[f], f).toBeDefined();
    });

    for (const f of files) {
      it(`${f}: main's result unless it is a photographed print with camera evidence`, async () => {
        const bytes = new Uint8Array(fs.readFileSync(path.join(DIR, f)));
        const origin = logoOrigin(bytes);
        const r = await readyLogo(bytes, fs.mkdtempSync(path.join(work, "f-")));
        const want = FROZEN.files[f];
        if (!r.ok || "refused" in want) return expect(r.ok ? "ok" : r.reason).toBe("refused" in want ? want.refused : "ok");
        const print = r.quality?.reasons.includes("photo") && !!r.colours;
        if (origin.camera && print) {
          // This round's path: a print with camera evidence (p-v06-iphone).
          expect(r.quality?.fixes).toContain("background-removed");
          return;
        }
        // Nothing without camera evidence takes this round's path.
        expect(origin.camera ? true : !print, f).toBe(true);
        expect(r.colours, f).toBeUndefined();
        expect(r.style, f).toEqual(want.style);
        expect(strip(r.quality), f).toEqual(want.quality);
        expect(r.quality?.reasons ?? [], f).toEqual(want.quality.reasons);
        expect(r.analysis.brandColor ?? null, f).toBe(want.brand);
        expect(r.analysis.accentColor ?? null, f).toBe(want.accent);
        const img = await decodeRgba(r.file, 4096);
        const d = thumbDiff(thumb(img), want.thumb);
        expect(d.mean, `${f} mean pixel difference`).toBeLessThanOrEqual(1);
        expect(d.max, `${f} largest pixel difference`).toBeLessThanOrEqual(6);
        if (sameFfmpeg) expect(sha(img), f).toBe(want.image);
      }, 60_000);
    }

    describe("loadClinic: the brand and the stored quality, as on main", () => {
      const CLINIC = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
      const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
      function clinicDb(key: string, bytes: Uint8Array, stored: unknown) {
        const writes: Record<string, unknown>[] = [];
        const db = {
          from: () => {
            const q: Record<string, unknown> = {};
            q.select = () => q;
            q.eq = () => q;
            q.or = () => q;
            q.then = (ok: (r: { error: null }) => unknown) => Promise.resolve({ error: null }).then(ok);
            q.maybeSingle = async () => ({ data: { logo_quality: stored }, error: null });
            q.update = (row: Record<string, unknown>) => (writes.push(row), q);
            q.single = async () => ({
              data: { id: CLINIC, owner_id: OWNER, profile: { name: "Sample Dental Practice", country: "GB", language: "en", services: ["implants"] }, logo_path: key },
              error: null,
            });
            return q;
          },
          storage: { from: () => ({ download: async () => ({ data: new Blob([new Uint8Array(bytes)]), error: null }) }) },
        };
        return { db: db as unknown as SupabaseClient, writes };
      }

      for (const f of plain) {
        it(`${f}: no stored quality, and pipeline 1's own row (stale): main's brand, accent and style`, async () => {
          const { loadClinic } = await import("../dentvid/jobs.js");
          const want = FROZEN.files[f];
          if ("refused" in want) return;
          const key = `${OWNER}/logo-1731081600000.${f.split(".").pop()}`;
          const bytes = new Uint8Array(fs.readFileSync(path.join(DIR, f)));
          const row = { ...want.quality, v: 1, by: "worker", path: key, at: "2026-11-30T00:00:00Z" };
          for (const [state, stored] of [["none", null], ["stale", row]] as const) {
            const { db, writes } = clinicDb(key, bytes, stored);
            const c = await loadClinic(db, CLINIC, fs.mkdtempSync(path.join(work, "c-")));
            // Main (jobs.ts:281): the file's own brand colour, else the stored row's suggestion.
            const brandColor = want.brand ?? (state === "stale" ? (want.quality.brand as string | undefined) : undefined);
            const main = brandFromLogo(undefined, { brandColor: brandColor ?? undefined, accentColor: want.accent ?? undefined, palette: [] });
            expect(c.logoPath, `${f} ${state}`).toBeDefined();
            expect(c.logoStyle, `${f} ${state}`).toEqual(want.style);
            expect(c.profile.brandColor?.replace(/^#/, "").toUpperCase(), `${f} ${state}`).toBe(main.brandColor);
            expect(c.profile.brandAccent?.replace(/^#/, "").toUpperCase(), `${f} ${state}`).toBe(main.brandAccent);
            // none: the measurement is stored, as on main. stale: it agrees with pipeline 1's but for v, so it stays.
            expect(writes.length, `${f} ${state}`).toBe(state === "none" ? 1 : 0);
          }
        }, 60_000);
      }
    });

    it("the camera photos of prints in the set do take this round's path (the cleaning is not switched off)", async () => {
      for (const f of ["p-v06-iphone.jpg"]) {
        const bytes = new Uint8Array(fs.readFileSync(path.join(DIR, f)));
        expect(logoOrigin(bytes).camera, f).toBe("exif");
        const r = await readyLogo(bytes, fs.mkdtempSync(path.join(work, "p-")));
        if (!r.ok) throw new Error(f);
        expect(r.quality?.reasons, f).toContain("photo");
        expect(r.colours, f).toBeDefined();
        // The clinic's original of it is scored as the photo it is: "photo", at most 70 (main: 80, no "photo").
        const o = await readyLogo(bytes, fs.mkdtempSync(path.join(work, "o-")), undefined, { mode: "original" });
        if (!o.ok) throw new Error(f);
        expect(o.quality?.mode, f).toBe("original");
        expect(o.quality?.reasons, f).toContain("photo");
        expect(o.quality?.score, f).toBeLessThanOrEqual(70);
        expect(o.colours, f).toBeUndefined();
      }
    }, 120_000);
  });
});

describe("camera evidence is in the file's bytes only (review round 4)", () => {
  const ftyp = (major: string, ...compat: string[]) => {
    const body = Buffer.concat([Buffer.from("ftyp" + major, "latin1"), Buffer.alloc(4), ...compat.map((c) => Buffer.from(c, "latin1"))]);
    const size = Buffer.alloc(4);
    size.writeUInt32BE(body.length + 4);
    return new Uint8Array(Buffer.concat([size, body, Buffer.alloc(64)]));
  };
  it("HEIC: an HEVC brand is the iPhone camera's; the generic HEIF brands an AVIF also carries are not", () => {
    expect(logoOrigin(ftyp("heic", "mif1", "heic"))).toEqual({ format: "heic", camera: "heic" });
    expect(logoOrigin(ftyp("mif1", "mif1", "heic"))).toEqual({ format: "heic", camera: "heic" });
    expect(logoOrigin(ftyp("mif1", "mif1", "miaf"))).toEqual({ format: "heic" });
    expect(logoOrigin(ftyp("mif1", "avif", "mif1", "miaf"))).toEqual({ format: "avif" });
    expect(logoOrigin(ftyp("avif", "mif1"))).toEqual({ format: "avif" });
  });
  it("a crafted file of many EXIF segments, each of 512 blank Make tags, is read in well under 200 ms (review round 4)", () => {
    // One APP1 segment: an IFD of 512 Make entries, each 256 spaces (no letter or digit: read to its end).
    const segment = (fill: number) => {
      const count = 512;
      const ifd = 8;
      const data = ifd + 2 + count * 12 + 4;
      const tiff = Buffer.alloc(data + 256, 0);
      tiff.write("II*\0", 0, "latin1");
      tiff.writeUInt32LE(ifd, 4);
      tiff.writeUInt16LE(count, ifd);
      for (let k = 0; k < count; k++) {
        const e = ifd + 2 + k * 12;
        tiff.writeUInt16LE(0x010f, e);
        tiff.writeUInt16LE(2, e + 2);
        tiff.writeUInt32LE(256, e + 4);
        tiff.writeUInt32LE(data, e + 8);
      }
      tiff.fill(fill, data);
      const payload = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
      return Buffer.concat([Buffer.from([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 255]), payload]);
    };
    const blank = segment(0x20);
    // About 5 MB of segments, then (too late to count) one with a real Make.
    const parts = [Buffer.from([0xff, 0xd8]), ...Array.from({ length: Math.ceil(5e6 / blank.length) }, () => blank), segment(0x41), Buffer.from([0xff, 0xda, 0, 2, 0xff, 0xd9])];
    const file = new Uint8Array(Buffer.concat(parts));
    const t0 = performance.now();
    const origin = logoOrigin(file);
    const ms = performance.now() - t0;
    // Only the first Exif segment is read, as a camera writes one.
    expect(origin).toEqual({ format: "jpeg" });
    expect(ms).toBeLessThan(200);
    // The same as a WebP: only its first EXIF chunk.
    const riff = (chunks: Buffer[]) => {
      const body = Buffer.concat([Buffer.from("WEBP", "latin1"), ...chunks]);
      const head = Buffer.alloc(8);
      head.write("RIFF", 0, "latin1");
      head.writeUInt32LE(body.length, 4);
      return new Uint8Array(Buffer.concat([head, body]));
    };
    const exifChunk = (seg: Buffer) => {
      const tiff = seg.subarray(10);
      const h = Buffer.alloc(8);
      h.write("EXIF", 0, "latin1");
      h.writeUInt32LE(tiff.length, 4);
      return Buffer.concat([h, tiff, Buffer.alloc(tiff.length & 1)]);
    };
    const vp8 = Buffer.concat([Buffer.from("VP8 ", "latin1"), Buffer.from([4, 0, 0, 0, 0, 0, 0, 0])]);
    const t1 = performance.now();
    const webp = logoOrigin(riff([vp8, ...Array.from({ length: 80 }, () => exifChunk(blank)), exifChunk(segment(0x41))]));
    expect(performance.now() - t1).toBeLessThan(200);
    expect(webp).toEqual({ format: "webp" });
    // A real Make in the first segment still counts.
    expect(logoOrigin(new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xd8]), segment(0x41), Buffer.from([0xff, 0xda, 0, 2])])))).toEqual({ format: "jpeg", camera: "exif" });
    expect(logoOrigin(riff([vp8, exifChunk(segment(0x41))]))).toEqual({ format: "webp", camera: "exif" });
  });

  it("noise, format and pixels are never evidence: a tagless JPEG of a camera photo goes main's way", () => {
    const src = PRINT_FIXTURES["paper-on-desk"]();
    for (const origin of [{ format: "jpeg" }, { format: "webp" }, { format: "heic" }] as LogoOrigin[]) {
      const r = normaliseLogo(src, { origin });
      expect(r.report.camera?.photo).toBe(false);
      expect(r.report.print).toBeUndefined();
      expect(r.quality.reasons).not.toContain("photo");
    }
  });
});
