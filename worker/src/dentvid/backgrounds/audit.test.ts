import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { RETIRED_BACKGROUND_IDS } from "../../remotion/scene-plan.js";
import { BACKGROUND_LIBRARY } from "./library.js";
import { ANY_TOPIC_PHOTOS, DENTAL_FALLBACK, DENTAL_PHOTOS, RETIRED_BACKGROUNDS } from "./suggest.js";

/**
 * The background audit of 2026-12-02 (docs/KNOWN_MISTAKES.md KM-85, KM-86):
 * every shipped photo was looked at full size and given a verdict in
 * scripts/dentvideo-backgrounds/audit-2026-12-02.json. These tests keep the
 * record, the code, the shipped files and every source that names a photo
 * in step, so a retired photo cannot come back and an unapproved one cannot
 * become a default or an ad's photo without someone changing the record.
 * They read the monorepo (web/public, scripts); in the worker's own image,
 * which has neither, they are skipped.
 */
const REPO = path.resolve(__dirname, "../../../..");
const AUDIT = path.join(REPO, "scripts/dentvideo-backgrounds/audit-2026-12-02.json");
const PHOTOS_DIR = path.join(REPO, "web/public/dentvideo/backgrounds");
const AD_CHECK = path.join(REPO, "scripts/dentvideo-backgrounds/ad-photos.mjs");

type Verdict = "approved" | "ambiguous" | "mood" | "retired";

describe.runIf(fs.existsSync(AUDIT) && fs.existsSync(PHOTOS_DIR))("background audit 2026-12-02", () => {
  const audit = JSON.parse(fs.readFileSync(AUDIT, "utf8")).photos as Record<string, { verdict: Verdict; reason: string }>;
  const withVerdict = (v: Verdict) => Object.keys(audit).filter((id) => audit[id].verdict === v).sort();
  const files = fs.readdirSync(PHOTOS_DIR).filter((f) => f.endsWith(".jpg")).map((f) => f.slice(0, -4)).sort();
  const library = BACKGROUND_LIBRARY.map((i) => i.id).sort();

  it("every shipped photo has a verdict and a reason, and the library is exactly the files that are not retired", () => {
    expect(Object.keys(audit)).toHaveLength(121);
    for (const [id, v] of Object.entries(audit)) {
      expect(["approved", "ambiguous", "mood", "retired"], id).toContain(v.verdict);
      expect(v.reason.length, id).toBeGreaterThan(5);
    }
    expect(files).toEqual(library);
    expect(library).toEqual(Object.keys(audit).filter((id) => audit[id].verdict !== "retired").sort());
  });

  it("KM-85: a retired photo has no file, no library entry, no manifest entry, and is rejected for any rebuild", () => {
    const retired = withVerdict("retired");
    expect([...RETIRED_BACKGROUNDS].sort()).toEqual(retired);
    expect([...RETIRED_BACKGROUND_IDS].sort()).toEqual(retired);
    const manifest = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/dentvideo-backgrounds/manifest.json"), "utf8")) as { images: { id: string }[] };
    const rejected = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/dentvideo-backgrounds/review.v1.json"), "utf8")).rejected as Record<string, string>;
    for (const id of retired) {
      expect(fs.existsSync(path.join(PHOTOS_DIR, `${id}.jpg`)), id).toBe(false);
      expect(library, id).not.toContain(id);
      expect(manifest.images.map((i) => i.id), id).not.toContain(id);
      expect(rejected[id], id).toMatch(/^retired 2026-12-02/);
    }
    // The office chair under a camera lens that opened any-topic videos, and the stills the ad gate refused.
    for (const id of ["clinic-07", "kids-18", "hygiene-08", "cleaning-02"]) expect(retired).toContain(id);
  });

  it("round 2 (2026-12-02): the 23 added photos are approved with files; the 61 rejected candidates left no file, no library entry and no verdict", () => {
    const review = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/dentvideo-backgrounds/review.v1.json"), "utf8")).round3 as { generated: number; approved: string[]; rejected: Record<string, string> };
    expect(review.approved).toHaveLength(23);
    expect(Object.keys(review.rejected)).toHaveLength(61);
    expect(review.generated).toBe(review.approved.length + Object.keys(review.rejected).length);
    for (const id of review.approved) {
      expect(audit[id]?.verdict, id).toBe("approved");
      expect(files, id).toContain(id);
      expect(library, id).toContain(id);
    }
    for (const [id, why] of Object.entries(review.rejected)) {
      expect(why.length, id).toBeGreaterThan(10);
      expect(audit[id]?.verdict, id).not.toBe("approved");
      expect(fs.existsSync(path.join(PHOTOS_DIR, `${id}.jpg`)) && !withVerdict("approved").includes(id), id).toBe(false);
    }
  });

  it("DENTAL_PHOTOS is exactly the approved list; the fallback and the any-topic rotation hold nothing else", () => {
    expect([...DENTAL_PHOTOS].sort()).toEqual(withVerdict("approved"));
    for (const id of [...DENTAL_FALLBACK, ...ANY_TOPIC_PHOTOS]) expect(audit[id]?.verdict, id).toBe("approved");
    expect(DENTAL_FALLBACK[0]).toBe("clinic-01");
    for (const id of [...withVerdict("ambiguous"), ...withVerdict("mood")]) expect(DENTAL_PHOTOS.has(id), id).toBe(false);
  });

  /** Every text source that could name a photo, with the few files that list retired ids on purpose left out. */
  const SOURCE_DIRS = ["web/src", "worker/src", "scripts"];
  const ON_PURPOSE = new Set([
    "scripts/dentvideo-backgrounds/audit-2026-12-02.json",
    "scripts/dentvideo-backgrounds/review.v1.json",
    "web/src/lib/dentvid/backgrounds/suggest.ts",
    "worker/src/dentvid/backgrounds/suggest.ts",
    "web/src/remotion/scene-plan.ts",
    "worker/src/remotion/scene-plan.ts",
  ]);
  function sources(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(path.join(REPO, dir), { withFileTypes: true })) {
      const rel = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== "node_modules" && !e.name.startsWith(".")) sources(rel, out);
      } else if (/\.(ts|tsx|mts|mjs|js|py|json|sh|sql)$/.test(e.name) && !/\.test\.(ts|tsx|mjs)$/.test(e.name) && !ON_PURPOSE.has(rel)) out.push(rel);
    }
    return out;
  }
  const ID = /["'`/]((?:aligners|breath|calm|cleaning|clinic|food|hygiene|implants|kids|rootcanal|sensitivity|whitening)-\d{2})(?:\.jpg)?["'`]/g;
  const named = (file: string) => [...fs.readFileSync(path.join(REPO, file), "utf8").matchAll(ID)].map((m) => m[1]);

  it("KM-85: no source names a retired photo (a hard-coded list, a demo, a bench, a script)", () => {
    const hits: string[] = [];
    for (const file of SOURCE_DIRS.flatMap((d) => sources(d))) for (const id of named(file)) if (RETIRED_BACKGROUNDS.has(id)) hits.push(`${file}: ${id}`);
    expect(hits).toEqual([]);
  });

  it("KM-86: marketing sources (the app shots of the landing, the social kit) name approved photos only", () => {
    const marketing = ["web/src/app/dentvideo/dev", "scripts/social-kit"].flatMap((d) => sources(d)).concat("scripts/render-social-kit.mts");
    const hits: string[] = [];
    for (const file of marketing) for (const id of named(file)) if (audit[id]?.verdict !== "approved") hits.push(`${file}: ${id} (${audit[id]?.verdict ?? "unknown"})`);
    expect(hits).toEqual([]);
    // The dev app shots do name some: the card thumbnails, all approved.
    expect(named("web/src/app/dentvideo/dev/app/page.tsx").length).toBeGreaterThan(0);
  });

  it("KM-86: the ad-photo check passes approved photos and refuses everything else", async () => {
    const { adPhotoProblems } = (await import(pathToFileURL(AD_CHECK).href)) as { adPhotoProblems: (names: string[]) => string[] };
    expect(adPhotoProblems(["clinic-01", "web/public/dentvideo/backgrounds/hygiene-13.jpg", "kids-01.jpg"])).toEqual([]);
    const refused = adPhotoProblems(["clinic-07", "whitening-01", "food-01", "nope-99", "/tmp/ad/still.png"]);
    expect(refused).toHaveLength(5);
    expect(refused[0]).toMatch(/clinic-07 is retired: Not a dental chair/);
    expect(refused[1]).toMatch(/whitening-01 is ambiguous/);
    expect(refused[2]).toMatch(/food-01 is mood/);
    expect(refused[3]).toMatch(/not in the audited library/);
    expect(refused[4]).toMatch(/not a library photo/);
    // As a command: exit 0 for approved photos, 1 with a line per problem, 2 with nothing to check.
    const run = (...args: string[]) => {
      try {
        return { code: 0, out: execFileSync(process.execPath, [AD_CHECK, ...args], { encoding: "utf8", stdio: "pipe" }) };
      } catch (e) {
        const err = e as { status: number; stdout: string };
        return { code: err.status, out: err.stdout };
      }
    };
    expect(run("clinic-01", "hygiene-13").code).toBe(0);
    const bad = run("clinic-01", "clinic-07");
    expect(bad.code).toBe(1);
    expect(bad.out).toMatch(/clinic-07 is retired/);
    expect(run().code).toBe(2);
  });
});
