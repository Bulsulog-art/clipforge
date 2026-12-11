import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { CLINICAL_PHOTOS_2K, PHOTOS_2K, backgroundFile, backgroundPath2k, stageBackgrounds } from "./backgrounds.js";
import { imageSize, type SourceSize } from "./resolution.js";
import { BACKGROUND_LIBRARY } from "../dentvid/backgrounds/library.js";
import { DENTAL_PHOTOS } from "../dentvid/backgrounds/suggest.js";

/** The 2K photo files (KM-195): what exists, and how a 2K render stages them. */

const REPO = path.resolve(__dirname, "../../..");
const DIR = path.join(REPO, "web/public/dentvideo/backgrounds");
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, "2k/manifest.json"), "utf8")) as {
  images: { id: string; width: number; height: number; bytes: number; sha256: string }[];
};
const FRAME = { width: 1440, height: 2560 };

describe("the 2K photo set", () => {
  it("PHOTOS_2K and CLINICAL_PHOTOS_2K are exactly the folder's manifest, and every file is what the manifest says", () => {
    const all = [...PHOTOS_2K, ...CLINICAL_PHOTOS_2K].sort();
    expect(new Set(all).size).toBe(all.length);
    expect(all).toEqual(manifest.images.map((i) => i.id).sort());
    const files = fs.readdirSync(path.join(DIR, "2k")).filter((f) => f.endsWith(".jpg")).map((f) => f.slice(0, -4)).sort();
    expect(files).toEqual(all);
    for (const m of manifest.images) {
      const bytes = fs.readFileSync(path.join(DIR, "2k", `${m.id}.jpg`));
      expect(imageSize(bytes), m.id).toEqual({ width: 1620, height: 2880 });
      expect(crypto.createHash("sha256").update(bytes).digest("hex"), m.id).toBe(m.sha256);
    }
  });

  it("every clinical-only photo has its source, photographer, page and licence on record (pexels.v4.json)", () => {
    const v4 = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/dentvideo-backgrounds/pexels.v4.json"), "utf8")) as {
      licence: string;
      licenceUrl: string;
      photos: { id: string; pexelsId: number; photographer: string; url: string; person: boolean }[];
    };
    expect(v4.licence).toBe("Pexels License");
    expect(v4.licenceUrl).toBe("https://www.pexels.com/license/");
    expect(v4.photos.map((p) => p.id).sort()).toEqual([...CLINICAL_PHOTOS_2K].sort());
    for (const p of v4.photos) {
      expect(p.url, p.id).toMatch(new RegExp(`^https://www\\.pexels\\.com/photo/[a-z0-9-]*-?${p.pexelsId}/$`));
      expect(p.photographer, p.id).toBeTruthy();
      expect(typeof p.person, p.id).toBe("boolean");
      // Not in the planner's library: no 1080 file.
      expect(PHOTOS_2K.has(p.id), p.id).toBe(false);
    }
  });

  it("only approved library photos, each with its 1080 file", () => {
    const ids = new Set(BACKGROUND_LIBRARY.map((i) => i.id));
    for (const id of PHOTOS_2K) {
      expect(ids.has(id), id).toBe(true);
      expect(DENTAL_PHOTOS.has(id), id).toBe(true);
      expect(fs.existsSync(path.join(DIR, `${id}.jpg`)), id).toBe(true);
    }
  });

  it("the 2K path sits next to the 1080 one", () => {
    expect(backgroundPath2k("/dentvideo/backgrounds/clinic-44.jpg")).toBe("/dentvideo/backgrounds/2k/clinic-44.jpg");
  });
});

describe("staging photos for a 2K render", () => {
  it("downloads the 2K file when it is not on disk", async () => {
    const cacheDir = await fsp.mkdtemp(path.join(os.tmpdir(), "bg2k-cache-"));
    const body = fs.readFileSync(path.join(DIR, "2k/hygiene-45.jpg"));
    const fetchImpl = vi.fn(async () => new Response(body, { status: 200, headers: { "content-type": "image/jpeg" } })) as unknown as typeof fetch;
    const file = await backgroundFile("/dentvideo/backgrounds/hygiene-45.jpg", { dirs: [], cacheDir, fetchImpl, baseUrl: "https://dentvideo.example", variant: "2k" });
    expect((fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe("https://dentvideo.example/dentvideo/backgrounds/2k/hygiene-45.jpg");
    expect(imageSize(fs.readFileSync(file))).toEqual({ width: 1620, height: 2880 });
  });

  it("refuses a '2K' file that is not large enough, and never fetches a photo that has no 2K file", async () => {
    // A folder whose 2k/ file is really a 1080 one (a bad deploy, a stale cache).
    const fake = await fsp.mkdtemp(path.join(os.tmpdir(), "bg2k-fake-"));
    await fsp.mkdir(path.join(fake, "2k"));
    await fsp.copyFile(path.join(DIR, "clinic-44.jpg"), path.join(fake, "2k/clinic-44.jpg"));
    const assetDir = await fsp.mkdtemp(path.join(os.tmpdir(), "bg2k-stage-"));
    const fetchImpl = vi.fn(async () => {
      throw new Error("no network");
    }) as unknown as typeof fetch;
    const warnings: string[] = [];
    const sources: SourceSize[] = [];
    const staged = await stageBackgrounds(["/dentvideo/backgrounds/clinic-44.jpg", "/dentvideo/backgrounds/kids-01.jpg"], {
      assetDir,
      renderId: "r",
      dirs: [fake],
      cacheDir: fake,
      fetchImpl,
      frame: FRAME,
      onSource: (s) => sources.push(s),
      onWarn: (m) => warnings.push(m),
    });
    expect(staged).toEqual([]);
    expect(sources).toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(warnings).toEqual([
      "background /dentvideo/backgrounds/clinic-44.jpg skipped: 1080x1920 is too small for 1440x2560",
      "background /dentvideo/backgrounds/kids-01.jpg skipped: no 2K file (made at 1080x1920); not drawn stretched",
    ]);
  });

  it("stages and reports the real 2K files", async () => {
    const assetDir = await fsp.mkdtemp(path.join(os.tmpdir(), "bg2k-stage-"));
    const sources: SourceSize[] = [];
    const staged = await stageBackgrounds(["/dentvideo/backgrounds/cleaning-40.jpg"], { assetDir, renderId: "r", dirs: [DIR], frame: FRAME, onSource: (s) => sources.push(s) });
    expect(staged).toEqual(["r/cleaning-40.jpg"]);
    expect(imageSize(fs.readFileSync(path.join(assetDir, "cleaning-40.jpg")))).toEqual({ width: 1620, height: 2880 });
    expect(sources).toEqual([{ kind: "photo", name: "cleaning-40", width: 1620, height: 2880, upscale: 0.996 }]);
  });

  it("stages a clinical-only topic photo from its 2K file", async () => {
    const assetDir = await fsp.mkdtemp(path.join(os.tmpdir(), "bg2k-stage-"));
    const warnings: string[] = [];
    const staged = await stageBackgrounds(["/dentvideo/backgrounds/aligners-40.jpg"], { assetDir, renderId: "r", dirs: [DIR], frame: FRAME, onWarn: (m) => warnings.push(m) });
    expect(warnings).toEqual([]);
    expect(staged).toEqual(["r/aligners-40.jpg"]);
  });
});
