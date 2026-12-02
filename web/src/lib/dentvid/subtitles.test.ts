import { describe, expect, it } from "vitest";
import { storedCues, subtitleFileNames, subtitleResponse, toSrt, toVtt } from "./subtitles";

const CUES = { v: 1, source: "pauses", cues: [
  { start: 0.25, end: 2.9, text: "Sensitive teeth after whitening\nare common." },
  { start: 3.45, end: 8.4, text: "The feeling usually fades within a few days." },
  { start: 61.5, end: 3725.123, text: "too long" },
] };

describe("subtitle files", () => {
  it("SRT: numbered cues, comma milliseconds, the narrator's words", () => {
    const srt = toSrt(storedCues({ cues: CUES.cues.slice(0, 2) }));
    expect(srt).toBe("1\n00:00:00,250 --> 00:00:02,900\nSensitive teeth after whitening\nare common.\n\n2\n00:00:03,450 --> 00:00:08,400\nThe feeling usually fades within a few days.\n");
  });

  it("WebVTT: header, dot milliseconds, language", () => {
    const vtt = toVtt(storedCues({ cues: CUES.cues.slice(0, 1) }), "en");
    expect(vtt.startsWith("WEBVTT\nLanguage: en\n\n1\n00:00:00.250 --> 00:00:02.900\n")).toBe(true);
  });

  it("drops malformed, out-of-order and over-long cues, and text that could break the file", () => {
    expect(storedCues(CUES)).toHaveLength(2);
    expect(storedCues(null)).toEqual([]);
    expect(storedCues({ cues: "x" })).toEqual([]);
    expect(storedCues({ cues: [{ start: 2, end: 1, text: "backwards" }, { start: NaN, end: 1, text: "nan" }, { start: 0, end: 1, text: 5 }] })).toEqual([]);
    const [c] = storedCues({ cues: [{ start: 0, end: 1, text: "a --> b\n\n\n<b>bold</b>" }] });
    expect(c.text).toBe("a → b\nbbold/b");
    expect(toSrt([c])).not.toMatch(/\n\n.*\n\n/);
  });

  it("is named like the video download, in ASCII and in the clinic's script", () => {
    const place = { date: "2026-11-30", n: 2 };
    expect(subtitleFileNames({ clinic: "Örnek Diş Kliniği", place, title: "Diş taşı temizliği", language: "tr" }, "srt")).toEqual({
      ascii: "ornek-dis-klinigi-2026-11-30-2-dis-tasi-temizligi.srt",
      unicode: "örnek-diş-kliniği-2026-11-30-2-diş-taşı-temizliği.srt",
    });
  });
});

describe("GET a video's subtitles", () => {
  const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
  const OTHER = "2d0c5e8a-3f4b-4c7d-9e0f-1a2b3c4d5e6f";
  const ITEM = "9d1e2f3a-4b5c-4d6e-8f7a-1b2c3d4e5f6a";
  const JA = "8a1e2f3a-4b5c-4d6e-8f7a-1b2c3d4e5f6b";
  const WEEK = "2026-11-30";
  const items = [
    { id: "0a000000-0000-4000-8000-000000000001", owner_id: OWNER, kind: "generated", week_of: WEEK, created_at: "2026-11-28T18:00:00Z", title: "First", subtitles: null, plan: null },
    { id: ITEM, owner_id: OWNER, kind: "generated", week_of: WEEK, created_at: "2026-11-28T18:01:00Z", title: "Whitening and sensitivity", subtitles: CUES as unknown, plan: { language: "en" } },
    { id: JA, owner_id: OWNER, kind: "generated", week_of: WEEK, created_at: "2026-11-28T18:02:00Z", title: "歯ぐきの出血", subtitles: CUES as unknown, plan: { language: "ja" } },
    // Another clinic's video in the same week: never read, never counted.
    { id: "0b000000-0000-4000-8000-000000000001", owner_id: OTHER, kind: "generated", week_of: WEEK, created_at: "2026-11-28T17:00:00Z", title: "Theirs", subtitles: CUES as unknown, plan: null },
  ];
  const clinics = [
    { owner_id: OWNER, profile: { name: "Sample Dental Practice", language: "en" } },
    { owner_id: OTHER, profile: { name: "Other Clinic", language: "en" } },
  ];
  let failClinic = false;
  const reads: { table: string; filters: Record<string, unknown> }[] = [];
  // RLS and the owner filter: a row is found only by its own owner; every read is recorded.
  const db = {
    from: (table: string) => {
      const f: Record<string, unknown> = {};
      const read = () => {
        reads.push({ table, filters: { ...f } });
        const rows = (table === "dentvid_clinics" ? clinics : items) as Record<string, unknown>[];
        return rows.filter((r) => Object.entries(f).every(([k, v]) => r[k] === v));
      };
      const q = {
        select: () => q,
        eq: (k: string, v: unknown) => ((f[k] = v), q),
        limit: async () => ({ data: read(), error: null }),
        maybeSingle: async () => {
          if (table === "dentvid_clinics" && failClinic) throw new Error("down");
          return { data: read()[0] ?? null, error: null };
        },
      };
      return q;
    },
  } as never;

  it("the owner gets the file, named after the clinic, the week and the video's number, as an attachment that is never cached", async () => {
    const res = await subtitleResponse(db, OWNER, ITEM, "srt");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/x-subrip");
    // An English title says it all in ASCII: no filename* needed.
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="sample-dental-practice-2026-11-30-2-whitening-and-sensitivity.srt"');
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(await res.text()).toContain("00:00:03,450 --> 00:00:08,400");
  });

  it("a Japanese title: a unique ASCII name, and the title itself in filename*", async () => {
    const res = await subtitleResponse(db, OWNER, JA, "vtt");
    const cd = res.headers.get("content-disposition")!;
    expect(cd).toMatch(/^attachment; filename="sample-dental-practice-2026-11-30-3\.vtt"; filename\*=UTF-8''/);
    expect(decodeURIComponent(cd.split("UTF-8''")[1])).toBe("sample-dental-practice-2026-11-30-3-歯ぐきの出血.vtt");
  });

  it("cross-clinic: the name is worked out from the owner's own rows only, another clinic's video is not found", async () => {
    reads.length = 0;
    await subtitleResponse(db, OWNER, ITEM, "srt");
    expect(reads.length).toBeGreaterThan(0);
    for (const r of reads) expect(r.filters.owner_id, r.table).toBe(OWNER);
    expect((await subtitleResponse(db, OTHER, ITEM, "srt")).status).toBe(404);
  });

  it("when the clinic or the week cannot be read, the file still comes, under a name kept unique by the video's id", async () => {
    failClinic = true;
    try {
      const res = await subtitleResponse(db, OWNER, ITEM, "srt");
      expect(res.status).toBe(200);
      expect(res.headers.get("content-disposition")).toBe('attachment; filename="dentvideo-2026-11-30-2-whitening-and-sensitivity.srt"');
    } finally {
      failClinic = false;
    }
  });

  it("a video without cues is 'not found', and so is a malformed id", async () => {
    const it0 = items[1];
    const saved = it0.subtitles;
    it0.subtitles = null;
    try {
      expect((await subtitleResponse(db, OWNER, ITEM, "vtt")).status).toBe(404);
    } finally {
      it0.subtitles = saved;
    }
    expect((await subtitleResponse(db, OWNER, "not-a-uuid", "srt")).status).toBe(404);
  });
});
