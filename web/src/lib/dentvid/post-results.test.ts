import { describe, expect, it } from "vitest";
import type { User } from "@supabase/supabase-js";
import {
  MENTIONS_MAX,
  VIEWS_MAX,
  checkResults,
  loadPostResults,
  monthResults,
  readResults,
  removeResults,
  saveResults,
  sumResults,
  supabaseResultsStore,
  wholeNumber,
  type ResultsItem,
  type ResultsStore,
} from "./post-results";
import { monthlyEmail, resultsBlocks } from "./lifecycle-email";
import { fakeItemsDb } from "./fake-items-db";
import { LOCALES } from "@/content/dentvideo-locales";
import { RETENTION_TEXT } from "@/content/dentvideo-retention";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const actor = (n: number) => ({ db: {} as never, user: { id: id(n) } as User });

/** Two clinics, each with one posted video; the store answers only for the asking owner, as RLS and owner_id do. */
function memoryStore(over: Partial<ResultsStore> = {}) {
  const items: (ResultsItem & { owner: string })[] = [
    { id: id(11), clinic_id: id(901), owner: id(1), posted_at: "2026-12-08T10:00:00Z" },
    { id: id(12), clinic_id: id(901), owner: id(1), posted_at: null },
    { id: id(21), clinic_id: id(902), owner: id(2), posted_at: "2026-12-08T10:00:00Z" },
  ];
  const saved = new Map<string, Record<string, unknown>>();
  const calls: string[] = [];
  const store: ResultsStore = {
    item: async (ownerId, itemId) => items.find((i) => i.id === itemId && i.owner === ownerId) ?? null,
    language: async () => "en",
    save: async (row) => (calls.push("save"), saved.set(row.item_id, row), "ok"),
    remove: async (ownerId, itemId) => (calls.push("remove"), saved.get(itemId)?.owner_id === ownerId && saved.delete(itemId), "ok"),
    ...over,
  };
  return { store, saved, calls };
}

describe("the numbers a clinic types in", () => {
  it("whole numbers only, within the limits", () => {
    expect(wholeNumber(0, VIEWS_MAX)).toBe(0);
    expect(wholeNumber("1200", VIEWS_MAX)).toBe(1200);
    expect(wholeNumber(" 15 ", VIEWS_MAX)).toBe(15);
    for (const bad of [-1, 1.5, "1.200", "1,200", "1 200", "12a", "", null, undefined, NaN, Infinity, VIEWS_MAX + 1, "99999999999", {}, [], true]) expect(wholeNumber(bad, VIEWS_MAX), String(bad)).toBeNull();
  });

  it("views are required; mentions are optional; nothing else is accepted", () => {
    expect(checkResults({ views: 1200 })).toEqual({ views: 1200, mentions: null });
    expect(checkResults({ views: "1200", mentions: "3" })).toEqual({ views: 1200, mentions: 3 });
    expect(checkResults({ views: 0, mentions: "" })).toEqual({ views: 0, mentions: null });
    expect(checkResults({ views: 5, mentions: null })).toEqual({ views: 5, mentions: null });
    for (const bad of [null, [], "x", {}, { mentions: 3 }, { views: -1 }, { views: 10, mentions: MENTIONS_MAX + 1 }, { views: 10, mentions: "few" }, { views: 10, clinic_id: id(902) }, { views: 10, owner_id: id(2) }, { views: 10, item_id: id(21) }])
      expect(checkResults(bad), JSON.stringify(bad)).toBeNull();
  });

  it("a stored row that is not a result reads as none", () => {
    expect(readResults({ views: 10, mentions: null })).toEqual({ views: 10, mentions: null });
    expect(readResults({ views: "x" })).toBeNull();
    expect(readResults(null)).toBeNull();
  });
});

describe("PUT / DELETE /api/dentvideo/items/[id]/results", () => {
  it("saves the owner's numbers for its own posted video, with the clinic and owner from the video row", async () => {
    const { store, saved } = memoryStore();
    const res = await saveResults(actor(1), store, id(11), { views: "1200", mentions: "3" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, results: { views: 1200, mentions: 3 }, message: "Saved." });
    expect(saved.get(id(11))).toEqual({ item_id: id(11), clinic_id: id(901), owner_id: id(1), views: 1200, mentions: 3 });
  });

  it("another clinic's video is not found, and nothing is written or removed", async () => {
    const { store, saved, calls } = memoryStore();
    await saveResults(actor(2), store, id(21), { views: 50 });
    calls.length = 0;
    const put = await saveResults(actor(1), store, id(21), { views: 999999 });
    expect(put.status).toBe(404);
    const del = await removeResults(actor(1), store, id(21));
    expect(del.status).toBe(404);
    expect(calls).toEqual([]);
    expect(saved.get(id(21))).toMatchObject({ owner_id: id(2), views: 50 });
  });

  it("an id that is not a uuid is not found before anything is read", async () => {
    const reads: string[] = [];
    const { store } = memoryStore({ item: async (_o, i) => (reads.push(i), null) });
    for (const bad of ["1", "../clinics", `${id(11)}'--`, ""]) expect((await saveResults(actor(1), store, bad, { views: 1 })).status).toBe(404);
    expect(reads).toEqual([]);
  });

  it("numbers that are not whole numbers are refused with a sentence, and nothing is saved", async () => {
    const { store, calls } = memoryStore();
    const res = await saveResults(actor(1), store, id(11), { views: "1.2k" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: RETENTION_TEXT.en.results.invalid, code: "invalid" });
    expect(calls).toEqual([]);
  });

  it("a video not ticked as posted takes no results; one on a database without ticks does", async () => {
    const { store, calls } = memoryStore();
    const res = await saveResults(actor(1), store, id(12), { views: 10 });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("not_posted");
    expect(calls).toEqual([]);
    const old = memoryStore({ item: async () => ({ id: id(11), clinic_id: id(901) }) });
    expect((await saveResults(actor(1), old.store, id(11), { views: 10 })).status).toBe(200);
  });

  it("before the migration: 'not available yet', for a save and for a removal", async () => {
    const { store } = memoryStore({ save: async () => "missing", remove: async () => "missing" });
    const put = await saveResults(actor(1), store, id(11), { views: 10 });
    expect(put.status).toBe(503);
    expect((await put.json()).error).toBe(RETENTION_TEXT.en.results.unavailable);
    expect((await removeResults(actor(1), store, id(11))).status).toBe(503);
  });

  it("a failed write is an error, never 'saved'", async () => {
    const { store } = memoryStore({
      save: async () => {
        throw new Error("post results: timeout");
      },
    });
    await expect(saveResults(actor(1), store, id(11), { views: 10 })).rejects.toThrow(/timeout/);
  });

  it("removing puts the video back to no results", async () => {
    const { store, saved } = memoryStore();
    await saveResults(actor(1), store, id(11), { views: 10 });
    const res = await removeResults(actor(1), store, id(11));
    expect(await res.json()).toMatchObject({ ok: true, results: null, message: "Removed." });
    expect(saved.has(id(11))).toBe(false);
  });

  it("answers in the clinic's language", async () => {
    const { store } = memoryStore({ language: async () => "de" });
    expect((await (await saveResults(actor(1), store, id(11), { views: "x" })).json()).error).toBe(RETENTION_TEXT.de.results.invalid);
  });
});

describe("the database store", () => {
  const rows = [
    { id: id(11), clinic_id: id(901), owner_id: id(1), posted_at: "2026-12-08T10:00:00Z", week_of: "2026-11-09", title: "Mine" },
    { id: id(21), clinic_id: id(902), owner_id: id(2), posted_at: "2026-12-08T10:00:00Z", week_of: "2026-11-09", title: "Theirs" },
  ];
  const results = [
    { item_id: id(11), clinic_id: id(901), owner_id: id(1), views: 1200, mentions: 3 },
    { item_id: id(21), clinic_id: id(902), owner_id: id(2), views: 77, mentions: null },
  ];

  it("reads a video by its id AND the session's owner: another owner's id gives nothing", async () => {
    const { db, queries } = fakeItemsDb(rows);
    const store = supabaseResultsStore(db, () => null);
    expect(await store.item(id(1), id(11))).toMatchObject({ id: id(11), clinic_id: id(901) });
    expect(await store.item(id(1), id(21))).toBeNull();
    for (const q of queries) expect(q.eq.owner_id).toBe(id(1));
  });

  it("a database without posted ticks still finds the video; any other failure throws", async () => {
    const old = fakeItemsDb(rows, { noPostedAt: true });
    const got = await supabaseResultsStore(old.db, () => null).item(id(1), id(11));
    expect(got).toMatchObject({ id: id(11) });
    expect(got && "posted_at" in got).toBe(false);
    await expect(supabaseResultsStore(fakeItemsDb(rows, { fail: true }).db, () => null).item(id(1), id(11))).rejects.toThrow(/post results/);
  });

  it("without the service role nothing can be written", async () => {
    const store = supabaseResultsStore(fakeItemsDb(rows).db, () => null);
    await expect(store.save({ item_id: id(11), clinic_id: id(901), owner_id: id(1), views: 1, mentions: null })).rejects.toThrow(/not configured/);
    await expect(store.remove(id(1), id(11))).rejects.toThrow(/not configured/);
  });

  it("the library reads only the owner's own results; none available before the migration or on a failure", async () => {
    const { db, queries } = fakeItemsDb(rows, { tables: { dentvid_post_results: results } });
    const mine = await loadPostResults(db, id(1), [id(11), id(21)]);
    expect([...mine!.entries()]).toEqual([[id(11), { views: 1200, mentions: 3 }]]);
    expect(queries[0].eq).toEqual({ owner_id: id(1) });
    expect(await loadPostResults(fakeItemsDb(rows, { missing: ["dentvid_post_results"] }).db, id(1), [id(11)])).toBeNull();
    expect(await loadPostResults(fakeItemsDb(rows, { fail: true }).db, id(1), [id(11)])).toBeNull();
    // No posted video yet: still a read, so "available" is known (an empty map, not null).
    expect((await loadPostResults(db, id(1), []))!.size).toBe(0);
  });

  it("a month's results come from that clinic's videos of that month only", async () => {
    const more = [...rows, { id: id(13), clinic_id: id(901), owner_id: id(1), week_of: "2026-12-07", title: "December" }];
    const moreResults = [...results, { item_id: id(13), clinic_id: id(901), owner_id: id(1), views: 5000, mentions: null }];
    const { db, queries } = fakeItemsDb(more, { tables: { dentvid_post_results: moreResults } });
    const nov = await monthResults(db, id(901), new Date("2026-11-01T00:00:00Z"), new Date("2026-12-01T00:00:00Z"));
    expect(nov).toEqual({ videos: 1, views: 1200, mentions: 3, top: null });
    for (const q of queries) expect(q.eq.clinic_id).toBe(id(901));
    expect(await monthResults(fakeItemsDb(more, { missing: ["dentvid_post_results"] }).db, id(901), new Date("2026-11-01T00:00:00Z"), new Date("2026-12-01T00:00:00Z"))).toBeNull();
    expect(await monthResults(fakeItemsDb(more, { fail: true }).db, id(901), new Date("2026-11-01T00:00:00Z"), new Date("2026-12-01T00:00:00Z"))).toBeNull();
  });
});

describe("the monthly summary's own numbers", () => {
  const r = (title: string, views: number, mentions: number | null = null) => ({ title, results: { views, mentions } });

  it("adds up exactly what was typed", () => {
    expect(sumResults([])).toEqual({ videos: 0, views: 0, mentions: null, top: null });
    expect(sumResults([r("A", 100, 2), r("B", 300), r("C", 50, 1)])).toEqual({ videos: 3, views: 450, mentions: 3, top: { title: "B", views: 300 } });
  });

  it("'most viewed' only with two or more videos and a real lead", () => {
    expect(sumResults([r("A", 100)]).top).toBeNull();
    expect(sumResults([r("A", 100), r("B", 100)]).top).toBeNull();
  });

  it("mentions are left out when none were entered, and shown as 0 when 0 was entered", () => {
    expect(sumResults([r("A", 1)]).mentions).toBeNull();
    expect(sumResults([r("A", 1, 0)]).mentions).toBe(0);
  });

  const base = { language: "en", clinicName: "Smile", url: "https://dentvideo.com/app", unsubscribeUrl: "https://dentvideo.com/api/dentvideo/unsubscribe?t=x", year: 2026, month: 11 };

  it("the email lists them, says they are the clinic's own, and adds no rate, average or comparison", () => {
    const mail = monthlyEmail({ ...base, stats: { made: 20, approved: 18, shared: 0, posted: 12, results: sumResults([r("Bleeding gums", 1200, 2), r("Whitening", 340)]) } });
    expect(mail.text).toContain("Your own numbers");
    expect(mail.text).toContain("Videos you added results for: 2");
    expect(mail.text).toContain("Views in total: 1,540");
    expect(mail.text).toContain("Patients who mentioned a video: 2");
    expect(mail.text).toContain("Most viewed: Bleeding gums (1,200)");
    expect(mail.text).toContain("We do not read your social accounts.");
    expect(mail.text).not.toMatch(/%|average|per video|benchmark|other clinics|more than|increase/i);
  });

  it("without results (not available, or not read) the summary is exactly what it was", () => {
    const stats = { made: 20, approved: 18, shared: 0, posted: 12 };
    const before = monthlyEmail({ ...base, stats });
    expect(monthlyEmail({ ...base, stats: { ...stats, results: null } })).toEqual(before);
    expect(monthlyEmail({ ...base, stats: { ...stats, results: undefined } })).toEqual(before);
    expect(before.text).not.toContain("Your own numbers");
  });

  it("available but none typed: one line saying where to add them, only when something was posted", () => {
    const none = sumResults([]);
    expect(resultsBlocks("en", none, 3)).toEqual([{ kind: "p", text: RETENTION_TEXT.en.monthly.invite, muted: true }]);
    expect(resultsBlocks("en", none, 0)).toEqual([]);
    expect(resultsBlocks("en", none, null)).toEqual([]);
  });

  it("a title in the email is plain text", () => {
    const mail = monthlyEmail({ ...base, stats: { made: 2, approved: 2, shared: 0, posted: 2, results: sumResults([r("<b>Hi</b>\n\nthere", 9), r("B", 1)]) } });
    expect(mail.html).not.toContain("<b>Hi</b>");
    expect(mail.text).toContain("Most viewed: <b>Hi</b> there (9)");
  });

  it("every language: all lines translated, placeholders filled", () => {
    for (const l of LOCALES) {
      const t = RETENTION_TEXT[l];
      for (const [k, v] of Object.entries(t.monthly)) if (l !== "en") expect(v, `${l}.${k}`).not.toBe(RETENTION_TEXT.en.monthly[k as keyof typeof t.monthly]);
      for (const [k, v] of Object.entries(t.results)) if (l !== "en") expect(v, `${l}.${k}`).not.toBe(RETENTION_TEXT.en.results[k as keyof typeof t.results]);
      const mail = monthlyEmail({ ...base, language: l, stats: { made: 5, approved: 5, shared: 0, posted: 5, results: sumResults([r("A", 100, 1), r("B", 20)]) } });
      expect(mail.text, l).toContain(t.monthly.heading);
      expect(mail.text, l).not.toMatch(/\{(n|views|mentions|title)\}/);
    }
  });
});
