import { beforeEach, describe, expect, it } from "vitest";
import { AVOID_MAX, IDEA_TEXT, TOPIC_CHOICE_TEXT, TOPIC_IDEAS } from "@/content/dentvideo-topic-choice";
import type { DvActor, OwnClinic } from "./clinic-requests";
import { DEFAULT_TOPIC_PREFS, checkAvoid, getTopicPrefs, ideasFor, loadTopicPrefs, readPrefs, saveTopicPrefs, topicChoiceView, type PrefsStore, type TopicPrefs } from "./topic-prefs";

/**
 * "Who chooses the topics?": the choice is plain data (a mode and a short list
 * of phrases), owner-scoped (clinic A never reads or writes clinic B's), kept
 * when a request leaves a part out, and "not available" before migration 0039.
 */

const A = { user: "user-a", clinic: "clinic-a" };
const B = { user: "user-b", clinic: "clinic-b" };

let clinics: (OwnClinic & { owner: string })[];
let rows: ({ clinic_id: string; owner_id: string } & TopicPrefs)[];
let missing: boolean;
let saveMissing: boolean;
let sent: object[];

const store: PrefsStore = {
  async clinic(ownerId) {
    return clinics.find((c) => c.owner === ownerId) ?? null;
  },
  async prefs(ownerId) {
    if (missing) return "missing";
    const r = rows.find((x) => x.owner_id === ownerId);
    return r ? { mode: r.mode, avoid: r.avoid } : null;
  },
  async savePrefs(row) {
    if (missing || saveMissing) return "missing";
    // Like the upsert: only the columns sent are written; a first row gets the column defaults.
    sent.push(row);
    const old = rows.find((r) => r.clinic_id === row.clinic_id) ?? { mode: "auto" as const, avoid: [] };
    rows = [...rows.filter((r) => r.clinic_id !== row.clinic_id), { ...old, ...row }];
    return "ok";
  },
};

const actor = (who: { user: string }) => ({ user: { id: who.user }, db: {} }) as unknown as DvActor;
const body = async (r: Response) => ({ status: r.status, ...((await r.json()) as Record<string, unknown>) });

beforeEach(() => {
  clinics = [
    { id: A.clinic, owner: A.user, plan: "active", country: "US", language: "en", adminPaused: false },
    { id: B.clinic, owner: B.user, plan: "active", country: "DE", language: "de", adminPaused: false },
  ];
  rows = [];
  missing = false;
  saveMissing = false;
  sent = [];
});

describe("checkAvoid", () => {
  it("accepts up to five plain phrases of 2–60 characters and keeps each once", () => {
    expect(checkAvoid(["Implants", " implants ", "İMPLANTS", "矯正", "Braces\nfor adults"])).toEqual({ ok: true, avoid: ["Implants", "矯正", "Braces for adults"] });
    expect(checkAvoid([])).toEqual({ ok: true, avoid: [] });
  });

  it("refuses what is not a list, too short, too long, a link, markup, or more than five", () => {
    for (const v of [undefined, null, "implants", { 0: "implants" }]) expect(checkAvoid(v)).toEqual({ ok: false, error: "length" });
    expect(checkAvoid(["x"])).toEqual({ ok: false, error: "length" });
    expect(checkAvoid(["a".repeat(61)])).toEqual({ ok: false, error: "length" });
    expect(checkAvoid([7])).toEqual({ ok: false, error: "length" });
    expect(checkAvoid(["see https://x.com"])).toEqual({ ok: false, error: "plain" });
    expect(checkAvoid(["<b>implants</b>"])).toEqual({ ok: false, error: "plain" });
    expect(checkAvoid(Array.from({ length: AVOID_MAX + 1 }, (_, i) => `topic ${i}`))).toEqual({ ok: false, error: "tooMany" });
  });
});

describe("readPrefs", () => {
  it("falls back to the default for anything unexpected in a stored row", () => {
    expect(readPrefs(null)).toEqual(DEFAULT_TOPIC_PREFS);
    expect(readPrefs({ mode: "everything", avoid: "implants" })).toEqual(DEFAULT_TOPIC_PREFS);
    expect(readPrefs({ mode: "own", avoid: ["Implants"] })).toEqual({ mode: "own", avoid: ["Implants"] });
    // One bad phrase in the row: the list is dropped, the mode stays.
    expect(readPrefs({ mode: "own", avoid: ["Implants", "x"] })).toEqual({ mode: "own", avoid: [] });
  });
});

describe("getTopicPrefs / saveTopicPrefs", () => {
  it("is the default until the clinic chooses, then what it chose", async () => {
    expect(await body(await getTopicPrefs(actor(A), store))).toMatchObject({ status: 200, prefs: DEFAULT_TOPIC_PREFS, available: true });
    expect(await body(await saveTopicPrefs(actor(A), store, { mode: "own", avoid: ["Implants"] }))).toMatchObject({ status: 200, ok: true, prefs: { mode: "own", avoid: ["Implants"] }, message: TOPIC_CHOICE_TEXT.en.mode.saved });
    expect(await body(await getTopicPrefs(actor(A), store))).toMatchObject({ prefs: { mode: "own", avoid: ["Implants"] } });
  });

  it("writes the session's clinic and owner, whatever the body says", async () => {
    await saveTopicPrefs(actor(A), store, { mode: "own", clinic_id: B.clinic, owner_id: B.user });
    expect(rows).toEqual([{ clinic_id: A.clinic, owner_id: A.user, mode: "own", avoid: [] }]);
  });

  it("clinic A and clinic B each have their own choice", async () => {
    await saveTopicPrefs(actor(A), store, { mode: "own", avoid: ["Implants"] });
    await saveTopicPrefs(actor(B), store, { avoid: ["Bleaching"] });
    expect(await body(await getTopicPrefs(actor(A), store))).toMatchObject({ prefs: { mode: "own", avoid: ["Implants"] } });
    expect(await body(await getTopicPrefs(actor(B), store))).toMatchObject({ prefs: { mode: "auto", avoid: ["Bleaching"] } });
    expect(rows).toHaveLength(2);
  });

  it("keeps the part a request leaves out", async () => {
    await saveTopicPrefs(actor(A), store, { mode: "own", avoid: ["Implants"] });
    await saveTopicPrefs(actor(A), store, { mode: "auto" });
    expect(rows[0]).toMatchObject({ mode: "auto", avoid: ["Implants"] });
    await saveTopicPrefs(actor(A), store, { avoid: ["Veneers"] });
    expect(rows[0]).toMatchObject({ mode: "auto", avoid: ["Veneers"] });
  });

  it("writes only the part that was sent, so two requests at once cannot write each other's old value back", async () => {
    await saveTopicPrefs(actor(A), store, { mode: "own" });
    await saveTopicPrefs(actor(A), store, { avoid: ["Implants"] });
    await saveTopicPrefs(actor(A), store, { mode: "auto", avoid: [] });
    expect(sent).toEqual([
      { clinic_id: A.clinic, owner_id: A.user, mode: "own" },
      { clinic_id: A.clinic, owner_id: A.user, avoid: ["Implants"] },
      { clinic_id: A.clinic, owner_id: A.user, mode: "auto", avoid: [] },
    ]);
  });

  it("refuses a bad request in the clinic's language (or the page's), and stores nothing", async () => {
    expect(await body(await saveTopicPrefs(actor(B), store, { avoid: ["x"] }))).toMatchObject({ status: 400, code: "length", error: TOPIC_CHOICE_TEXT.de.avoid.errors.length });
    expect(await body(await saveTopicPrefs(actor(B), store, { avoid: ["x"] }, { locale: "tr" }))).toMatchObject({ error: TOPIC_CHOICE_TEXT.tr.avoid.errors.length });
    expect(await body(await saveTopicPrefs(actor(A), store, { mode: "all" }))).toMatchObject({ status: 400, code: "mode" });
    expect(await body(await saveTopicPrefs(actor(A), store, {}))).toMatchObject({ status: 400, code: "empty" });
    expect(await body(await saveTopicPrefs(actor(A), store, "own"))).toMatchObject({ status: 400, code: "empty" });
    expect(rows).toHaveLength(0);
  });

  it("a user without a clinic gets 404", async () => {
    expect(await body(await saveTopicPrefs(actor({ user: "nobody" }), store, { mode: "own" }))).toMatchObject({ status: 404, code: "not_found" });
    expect(rows).toHaveLength(0);
  });

  it("before migration 0039: the default marked unavailable, and a change is 503 (on the read or on the write)", async () => {
    missing = true;
    expect(await body(await getTopicPrefs(actor(A), store))).toMatchObject({ prefs: DEFAULT_TOPIC_PREFS, available: false });
    expect(await body(await saveTopicPrefs(actor(A), store, { mode: "own" }))).toMatchObject({ status: 503, code: "unavailable", error: TOPIC_CHOICE_TEXT.en.unavailable });
    missing = false;
    saveMissing = true;
    expect(await body(await saveTopicPrefs(actor(A), store, { mode: "own" }))).toMatchObject({ status: 503, code: "unavailable" });
  });
});

describe("loadTopicPrefs (for a page)", () => {
  const db = (result: { data?: unknown; error?: { code?: string; message?: string } | null }, seen: [string, unknown][] = []) =>
    ({
      from: () => {
        const q = { select: () => q, eq: (k: string, v: unknown) => (seen.push([k, v]), q), maybeSingle: async () => ({ data: result.data ?? null, error: result.error ?? null }) };
        return q;
      },
    }) as never;

  it("reads the signed-in owner's row", async () => {
    const seen: [string, unknown][] = [];
    expect(await loadTopicPrefs(db({ data: { mode: "own", avoid: ["Implants"] } }, seen), A.user)).toEqual({ mode: "own", avoid: ["Implants"] });
    expect(seen).toContainEqual(["owner_id", A.user]);
  });

  it("is the default without a row, and null (card without the choice) before 0039 or when the read fails", async () => {
    expect(await loadTopicPrefs(db({}), A.user)).toEqual(DEFAULT_TOPIC_PREFS);
    expect(await loadTopicPrefs(db({ error: { code: "42P01", message: "relation does not exist" } }), A.user)).toBeNull();
    expect(await loadTopicPrefs(db({ error: { code: "08006", message: "connection reset" } }), A.user)).toBeNull();
  });
});

describe("ideasFor / topicChoiceView", () => {
  it("lists every idea once, in the language asked, English for an unknown one", () => {
    const tr = ideasFor("tr", []);
    expect(tr.map((i) => i.id).sort()).toEqual(TOPIC_IDEAS.map((i) => i.id).sort());
    expect(tr.find((i) => i.id === "whitening-sensitivity")!.text).toBe(IDEA_TEXT.tr["whitening-sensitivity"]);
    expect(ideasFor("xx", []).find((i) => i.id === "whitening-sensitivity")!.text).toBe(IDEA_TEXT.en["whitening-sensitivity"]);
    expect(ideasFor(null, undefined)).toHaveLength(TOPIC_IDEAS.length);
    // A stored language code in another shape resolves the same way as on the server that stores the idea.
    for (const code of ["TR", "tr-TR", " tr "]) expect(ideasFor(code, [])[0].text).toBe(tr[0].text);
  });

  it("puts the clinic's own treatments first, then the everyday questions, then the rest", () => {
    const ids = ideasFor("en", ["Dental implants", "Teeth whitening"]).map((i) => i.id);
    const group = (id: string) => TOPIC_IDEAS.find((i) => i.id === id)!.group;
    const own = ids.filter((id) => ["implants", "whitening"].includes(group(id)));
    expect(own).toHaveLength(6);
    expect(ids.slice(0, 6).sort()).toEqual([...own].sort());
    expect(ids.slice(6, 12).every((id) => group(id) === "general")).toBe(true);
    const fits = ideasFor("en", ["Dental implants", "Teeth whitening"]);
    expect(fits.filter((i) => i.fits)).toHaveLength(12);
    expect(fits.slice(12).every((i) => !i.fits)).toBe(true);
  });

  it("a clinic with no services listed starts with the everyday questions", () => {
    const first = ideasFor("en", []).slice(0, 6).map((i) => i.id);
    expect(first.every((id) => id.startsWith("general-"))).toBe(true);
  });

  it("the view carries the text, the ideas, the choice and the limits; null prefs before 0039", () => {
    const v = topicChoiceView("de", ["Implantate"], null);
    expect(v.text).toBe(TOPIC_CHOICE_TEXT.de);
    expect(v.prefs).toBeNull();
    expect(v.limits).toEqual({ avoidMax: 5, avoidMaxLen: 60, avoidMinLen: 2 });
    expect(topicChoiceView("en", [], { mode: "own", avoid: [] }).prefs).toEqual({ mode: "own", avoid: [] });
  });
});
