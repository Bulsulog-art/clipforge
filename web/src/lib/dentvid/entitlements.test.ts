import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { allowedSecondLanguage, PRACTICE_WEEK_VIDEOS, SECOND_LANGUAGES, secondLanguageChoices, secondLanguageIncluded, STARTER_WEEK_VIDEOS, weekVideosFor } from "./entitlements";
import { VOICE_CATALOG } from "./voices";
import { clinicProfileSchema } from "./profile";
import { missingVideos, weekRunFor } from "./week-job";

const ROOT = path.resolve(__dirname, "../../../..");
const workerSrc = () => fs.readFileSync(path.join(ROOT, "worker/src/dentvid/entitlements.ts"), "utf8");
const migration = () => fs.readFileSync(path.join(ROOT, "supabase/liman/0031_dentvid_practice_second_language.sql"), "utf8");

describe("plan entitlements (mirror of the worker's entitlements.ts)", () => {
  it("the same week sizes as the worker, which makes the videos", () => {
    const src = workerSrc();
    expect(src).toMatch(new RegExp(`STARTER_WEEK_VIDEOS = ${STARTER_WEEK_VIDEOS};`));
    expect(src).toMatch(new RegExp(`PRACTICE_WEEK_VIDEOS = ${PRACTICE_WEEK_VIDEOS};`));
    expect([weekVideosFor("starter"), weekVideosFor("practice"), weekVideosFor("group"), weekVideosFor(null)]).toEqual([5, 7, 5, 5]);
    expect(secondLanguageIncluded("practice")).toBe(true);
    expect(secondLanguageIncluded("starter")).toBe(false);
    expect(secondLanguageIncluded("group")).toBe(false);
  });

  it("second languages: the languages with their own native voice pair (the worker derives the same from ELEVEN_VOICES)", () => {
    const english = VOICE_CATALOG.en;
    const native = Object.entries(VOICE_CATALOG).filter(([l, v]) => l === "en" || (v.female.id !== english.female.id && v.male.id !== english.male.id)).map(([l]) => l);
    expect([...SECOND_LANGUAGES].sort()).toEqual(native.sort());
    expect([...SECOND_LANGUAGES].sort()).toEqual(["ar", "de", "en", "es", "fr", "ja", "pl", "tr"]);
  });

  it("the database guard (0031) allows exactly these, and never the profile's own language", () => {
    const sql = migration();
    const list = /\(p ->> 'secondLanguage'\) not in \(([^)]*)\)/.exec(sql)?.[1].split(",").map((s) => s.trim().replace(/'/g, "")) ?? [];
    expect(list.sort()).toEqual([...SECOND_LANGUAGES].sort());
    expect(sql).toMatch(/\(p ->> 'secondLanguage'\) = \(p ->> 'language'\)/);
    expect(sql).toMatch(/check \(kind in \('generated', 'recording', 'translation'\)\)/);
  });

  it("pairs: any offered language but the videos' own", () => {
    expect(allowedSecondLanguage("en", "es")).toBe(true);
    expect(allowedSecondLanguage("tr", "en")).toBe(true);
    expect(allowedSecondLanguage("en", "en")).toBe(false);
    expect(allowedSecondLanguage("en", "it")).toBe(false);
    expect(allowedSecondLanguage("en", null)).toBe(false);
    expect(secondLanguageChoices("en")).toEqual(SECOND_LANGUAGES.filter((l) => l !== "en"));
    expect(secondLanguageChoices("it")).toHaveLength(8);
  });

  it("the profile keeps an allowed second language and drops one that is not (never refusing the save)", () => {
    const base = { name: "A", country: "US", language: "en", services: ["Cleanings"] };
    expect(clinicProfileSchema.parse({ ...base, secondLanguage: "es" }).secondLanguage).toBe("es");
    expect(clinicProfileSchema.parse({ ...base, secondLanguage: "en" })).not.toHaveProperty("secondLanguage");
    expect(clinicProfileSchema.parse({ ...base, secondLanguage: "pt" })).not.toHaveProperty("secondLanguage");
    expect(clinicProfileSchema.safeParse({ ...base, secondLanguage: "xx" }).success).toBe(false);
  });

  it("the week button: a Practice week is made at seven, a Starter week at five", () => {
    expect(weekRunFor("completed", 5)).toBe("made");
    expect(weekRunFor("completed", 5, 7)).toBe("topup");
    expect(missingVideos(5, 7)).toBe(2);
    expect(weekRunFor("completed", 7, 7)).toBe("made");
    expect(missingVideos(3)).toBe(2);
  });
});

describe("a second-language version in the library and its download", () => {
  it("the file name carries the language, so the two versions never overwrite each other", async () => {
    const { downloadBase, filePlaces } = await import("./download-name");
    const places = filePlaces([
      { id: "a", kind: "generated", week_of: "2026-11-30", created_at: "2026-11-28T18:00:00Z" },
      { id: "b", kind: "translation", week_of: "2026-11-30", created_at: "2026-11-28T18:30:00Z", topic: { translationOf: "a", language: "es" } },
    ]);
    expect(downloadBase({ clinic: "Sample", place: places.get("a"), title: "Bleeding gums" })).toBe("sample-2026-11-30-1-bleeding-gums");
    expect(downloadBase({ clinic: "Sample", place: places.get("b"), title: "Encías que sangran" })).toBe("sample-2026-11-30-1-encias-que-sangran-es");
    expect(downloadBase({ clinic: "Sample", place: places.get("b"), title: "歯ぐきの出血" })).toBe("sample-2026-11-30-1-es");
    // Worked out in the browser without a place: the language only when it is one.
    expect(downloadBase({ title: "Bleeding gums", lang: "../x" })).toBe("dentvideo-bleeding-gums");
  });

  it("loadItems labels a version with its language and offers it no photo picker", async () => {
    const { loadItems } = await import("./items");
    const rows = [
      { id: "v1", owner_id: "o", clinic_id: "c", kind: "generated", status: "ready", approval: "pending", title: "Bleeding gums", week_of: "2026-12-07", created_at: "2026-12-05T20:00:00Z", copy: { caption: "c" }, findings: [], video_path: "o/a.mp4", thumb_path: null, shoot_card: null, plan: { scenes: [], backgrounds: [] }, topic: { title: "Bleeding gums" } },
      { id: "v2", owner_id: "o", clinic_id: "c", kind: "translation", status: "ready", approval: "pending", title: "Encías que sangran", week_of: "2026-12-07", created_at: "2026-12-05T20:10:00Z", copy: { caption: "c" }, findings: [], video_path: "o/b.mp4", thumb_path: null, shoot_card: null, plan: { scenes: [], backgrounds: [] }, topic: { title: "Bleeding gums", language: "es", translationOf: "v1" } },
    ];
    const q = () => {
      const b: Record<string, unknown> = {};
      for (const m of ["select", "eq", "in", "lt", "not", "order"]) b[m] = () => b;
      b.limit = async (n: number) => ({ data: n === 1 ? [{ week_of: "2026-12-07" }] : rows, error: null });
      return b;
    };
    const db = {
      from: () => q(),
      storage: { from: () => ({ createSignedUrls: async (paths: string[]) => ({ data: paths.map((p) => ({ path: p, signedUrl: `https://x/${p}` })) }) }) },
    };
    const { items } = await loadItems(db as never, "o", { now: new Date("2026-12-06T12:00:00Z") });
    const version = items.find((i) => i.id === "v2")!;
    expect(version.kind).toBe("translation");
    expect(version.lang).toBe("es");
    expect(version.photos).toBeUndefined();
    expect(items.find((i) => i.id === "v1")!.lang).toBeUndefined();
  });
});
