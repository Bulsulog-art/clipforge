import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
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
    expect(Object.keys(audit)).toHaveLength(120);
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

  it("round 2 (2026-12-02): the 5 added photos are approved with files; the 79 rejected candidates left no file, no library entry and no verdict", () => {
    const review = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/dentvideo-backgrounds/review.v1.json"), "utf8")).round3 as { generated: number; approved: string[]; rejected: Record<string, string> };
    expect(review.approved).toHaveLength(5);
    expect(Object.keys(review.rejected)).toHaveLength(79);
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

  it("round 3 (2026-12-02): the 17 Pexels photos carry their provenance; the 14 kept are approved and shipped, the 3 a second review withdrew are retired", () => {
    const review = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/dentvideo-backgrounds/review.v1.json"), "utf8")).round4 as {
      source: string; licence: string; candidates: number; approved: Record<string, number>; notApproved: number; retiredLater: string[];
    };
    const spec = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/dentvideo-backgrounds/pexels.v3.json"), "utf8")) as {
      source: string; licence: string; photos: { id: string; pexelsId: number; photographer: string; url: string; xCentre: number; keepTop?: number; note: string; retired?: string }[];
    };
    // The second review (PR #305): the dropper bottle and charcoal bristles, the "salt shaker" floss, the C8+ unit.
    expect(review.retiredLater).toEqual(["clinic-45", "hygiene-40", "hygiene-41"]);
    expect(spec.photos.filter((p) => p.retired).map((p) => p.id).sort()).toEqual(review.retiredLater);
    const manifest = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/dentvideo-backgrounds/manifest.json"), "utf8")) as {
      images: { id: string; source?: string; pexelsId?: number; photographer?: string; url?: string; licence?: string; width: number; height: number; bytes: number }[];
    };
    const full = JSON.parse(fs.readFileSync(AUDIT, "utf8")).photos as Record<string, { verdict: Verdict; source?: string; pexelsId?: number; photographer?: string; url?: string; licence?: string }>;
    expect(review.source).toBe("pexels");
    expect(review.licence).toBe("Pexels License");
    expect(Object.keys(review.approved)).toHaveLength(17);
    expect(review.candidates).toBe(Object.keys(review.approved).length + review.notApproved);
    expect(spec.photos.map((p) => p.id).sort()).toEqual(Object.keys(review.approved).sort());
    for (const p of spec.photos) {
      const id = p.id;
      expect(review.approved[id], id).toBe(p.pexelsId);
      expect(p.xCentre, id).toBeGreaterThanOrEqual(0.42); // a 2:3 photo's 9:16 window can only be centred here
      expect(p.xCentre, id).toBeLessThanOrEqual(0.58);
      expect(p.url, id).toMatch(new RegExp(`^https://www\\.pexels\\.com/photo/[a-z0-9-]+-${p.pexelsId}/$`));
      expect(p.photographer.length, id).toBeGreaterThan(2);
      const gone = review.retiredLater.includes(id);
      for (const rec of gone ? [full[id]] : [full[id], manifest.images.find((i) => i.id === id)]) {
        expect(rec, id).toBeDefined();
        expect(rec!.source, id).toBe("pexels");
        expect(rec!.pexelsId, id).toBe(p.pexelsId);
        expect(rec!.photographer, id).toBe(p.photographer);
        expect(rec!.url, id).toBe(p.url);
        expect(rec!.licence, id).toBe("Pexels License");
      }
      if (gone) {
        expect(audit[id].verdict, id).toBe("retired");
        expect(audit[id].reason, id).toMatch(/^Retired 2026-12-02 by the independent review of the round-3 samples/);
        expect(p.retired, id).toMatch(/^2026-12-02/);
        expect(files, id).not.toContain(id);
        expect(manifest.images.map((i) => i.id), id).not.toContain(id);
        continue;
      }
      expect(audit[id].verdict, id).toBe("approved");
      expect(audit[id].reason, id).toContain(`Pexels ${p.pexelsId}`);
      if (p.note) expect(audit[id].reason, id).toContain(p.note);
      expect(files, id).toContain(id);
      expect(library, id).toContain(id);
      expect(DENTAL_PHOTOS.has(id), id).toBe(true);
      // Processed like every library photo: 1080x1920, at most 90 KB.
      const m = manifest.images.find((i) => i.id === id)!;
      expect([m.width, m.height], id).toEqual([1080, 1920]);
      expect(fs.statSync(path.join(PHOTOS_DIR, `${id}.jpg`)).size, id).toBe(m.bytes);
      expect(m.bytes, id).toBeLessThanOrEqual(90 * 1024);
    }
    // The probe's tarnished end cap (about 89 % of the photo's height) is cut off.
    expect(spec.photos.find((p) => p.id === "cleaning-41")!.keepTop).toBeLessThan(0.89);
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
    "scripts/dentvideo-backgrounds/pexels.v3.json", // the round-3 spec keeps its three retired photos, marked "retired"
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
    // The dev app shots do name some: the extra topics' thumbnails (demo-samples.ts), all approved.
    expect(named("web/src/app/dentvideo/dev/app/demo-samples.ts").length).toBeGreaterThan(0);
  });

  it("KM-86: the dev app's demo week (the landing's app shots) plays only samples whose every photo is approved, by what each video shows", () => {
    // What each published sample shows, measured frame by frame (sample-photos.py), with the files' hashes:
    // a re-rendered sample must be measured again before anything may rely on the record.
    const rec = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/dentvideo-backgrounds/sample-photos.json"), "utf8")) as {
      threshold: number; samples: Record<string, { mp4: string; jpg: string | null; photos: string[]; posterIsFrame: boolean; poster: string | null }>;
    };
    // The clinical look's 2K topic photos (video quality v3) are not in the 2026-12-02 audit: each was chosen
    // and framed by eye on 2026-12-10, its licence and subject are on record in pexels.v4.json
    // (backgrounds-2k.test.ts checks that record), so a sample showing one counts as showing an approved photo.
    const v4 = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/dentvideo-backgrounds/pexels.v4.json"), "utf8")) as { photos: { id: string }[] };
    const v4ids = new Set(v4.photos.map((p) => p.id));
    const verdictOf = (id: string): Verdict | undefined => audit[id]?.verdict ?? (v4ids.has(id) ? "approved" : undefined);
    const SAMPLES_DIR = path.join(REPO, "web/public/dentvideo/samples");
    const files = fs.readdirSync(SAMPLES_DIR).flatMap((l) =>
      fs.statSync(path.join(SAMPLES_DIR, l)).isDirectory() ? fs.readdirSync(path.join(SAMPLES_DIR, l)).filter((f) => f.endsWith(".mp4")).map((f) => `${l}/${f.slice(0, -4)}`) : [],
    );
    const sha = (f: string) => createHash("sha256").update(fs.readFileSync(f)).digest("hex");
    expect(Object.keys(rec.samples).sort()).toEqual(files.sort());
    for (const [name, s] of Object.entries(rec.samples)) {
      expect(sha(path.join(SAMPLES_DIR, `${name}.mp4`)), `${name}.mp4 changed: run sample-photos.py again`).toBe(s.mp4);
      expect(sha(path.join(SAMPLES_DIR, `${name}.jpg`)), `${name}.jpg changed: run sample-photos.py again`).toBe(s.jpg);
      expect(s.photos.length, name).toBeGreaterThan(0);
      for (const id of [...s.photos, s.poster ?? ""].filter(Boolean)) expect(verdictOf(id), `${name}: ${id}`).toBeDefined();
    }
    // The harness's choice (web/src/app/dentvideo/dev/app/demo-samples.ts), read as the page uses it.
    const src = fs.readFileSync(path.join(REPO, "web/src/app/dentvideo/dev/app/demo-samples.ts"), "utf8");
    const block = /export const DEMO_SAMPLES[^=]*=\s*\{([\s\S]*?)\n\};/.exec(src)![1];
    const chosen = [...block.matchAll(/(\w+): \[([^\]]*)\]/g)].flatMap(([, l, list]) => [...list.matchAll(/"([a-z0-9-]+)"/g)].map((m) => `${l}/${m[1]}`));
    const fallback = `en/${/DEMO_FALLBACK_VIDEO = "([a-z0-9-]+)"/.exec(src)![1]}`;
    expect(new Set(chosen.map((c) => c.split("/")[0])).size).toBe(8); // every landing language
    const hits: string[] = [];
    for (const name of [...chosen, fallback]) {
      const s = rec.samples[name];
      expect(s, `${name} is not a published sample`).toBeDefined();
      // Its poster is its own frame at 0.9 s, inside the opening photo's slot: it shows photos[0].
      expect(s.posterIsFrame, `${name}.jpg`).toBe(true);
      expect(s.poster, name).toBe(s.photos[0]);
      for (const id of [...s.photos, s.poster ?? ""].filter(Boolean)) if (verdictOf(id) !== "approved") hits.push(`${name}: ${id} (${verdictOf(id)})`);
    }
    expect(hits).toEqual([]);
    // The check can fail: the samples it replaced show mood photos (a sink, a glass of water, ice cream) or an ambiguous one.
    for (const name of ["ar/nazif-allitha", "ja/mouthpiece-shokuji", "pl/bol-po-lodach", "en/caring-for-clear-aligners"]) {
      expect(chosen, name).not.toContain(name);
      expect(rec.samples[name].photos.some((id) => audit[id]?.verdict !== "approved"), name).toBe(true);
    }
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
