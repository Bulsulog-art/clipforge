import { beforeEach, describe, expect, it } from "vitest";
import { PRESET_TEXT, CHANGE_PRESETS } from "@/content/dentvideo-change-presets";
import { REQUESTS_TEXT } from "@/content/dentvideo-requests";
import { LOCALES } from "@/content/dentvideo";
import { checkChange, createChange, type ChangeRow, type RequestStore } from "./clinic-requests";
import { orderedPresets, presetAvailability } from "./change-presets";
import { backgroundSrc } from "./backgrounds";

/**
 * One-tap choices on a change request (0041): shorter, calmer tone, other
 * voice, different photos. Any mix, with or without a note, is ONE change of
 * the week's three; a choice this video cannot take is refused before it
 * counts; clinic A can never ask for clinic B; without 0041 only the choices
 * stop working, never the note.
 */

const A = { user: "user-a", clinic: "clinic-a" };
const B = { user: "user-b", clinic: "clinic-b" };
const ITEM_A = "9d1e2f3a-4b5c-4d6e-8f7a-1b2c3d4e5f6a";
const SILENT_A = "9d1e2f3a-4b5c-4d6e-8f7a-1b2c3d4e5f6c";
const ITEM_B = "8c0d1e2f-3a4b-4c5d-9e6f-0a1b2c3d4e5f";
const NOW = new Date("2026-11-18T10:00:00Z");

type Change = ChangeRow & { owner: string; clinic: string; note: string; presets?: string[] };
let changes: Change[];
let queued: unknown[][];
let presetColumn: boolean;

const items = [
  { id: ITEM_A, owner: A.user, clinic_id: A.clinic, presets: { voice: true, photos: true } },
  { id: SILENT_A, owner: A.user, clinic_id: A.clinic, presets: { voice: false, photos: false } },
  { id: ITEM_B, owner: B.user, clinic_id: B.clinic, presets: { voice: true, photos: true } },
];

const store: RequestStore = {
  async clinic(ownerId) {
    if (ownerId === A.user) return { id: A.clinic, plan: "active", country: "US", language: "en", adminPaused: false };
    if (ownerId === B.user) return { id: B.clinic, plan: "active", country: "TR", language: "tr", adminPaused: false };
    return null;
  },
  async topics() {
    return [];
  },
  async pendingTopics() {
    return 0;
  },
  async insertTopic() {
    return "missing";
  },
  async deletePendingTopic() {
    return false;
  },
  async item(ownerId, itemId) {
    const it = items.find((x) => x.id === itemId && x.owner === ownerId);
    return it ? { id: it.id, clinic_id: it.clinic_id, kind: "generated", status: "ready", hasPlan: true, presets: it.presets } : null;
  },
  async changesSince(clinicId, since) {
    return changes.filter((c) => c.clinic === clinicId && Date.parse(c.created_at) >= since.getTime() && (c.reason === null || c.reason === "checks" || c.reason === "technical")).length;
  },
  async openChange(itemId) {
    return changes.some((c) => c.item_id === itemId && (c.status === "queued" || c.status === "working"));
  },
  async insertChange(row) {
    // Before 0041 PostgREST answers "Could not find the 'presets' column": the store reports "missing".
    if (row.presets && !presetColumn) return "missing";
    const c: Change = { id: `c${changes.length + 1}`, item_id: row.item_id, status: "queued", reason: null, created_at: NOW.toISOString(), owner: row.owner_id, clinic: row.clinic_id, note: row.note, ...(row.presets ? { presets: row.presets } : {}) };
    changes.push(c);
    return c;
  },
  async failChange() {},
  async latestChanges() {
    return [];
  },
};

const queue = { add: async (...a: unknown[]) => void queued.push(a) };
const actor = (who: typeof A) => ({ db: {} as never, user: { id: who.user } as never });
const send = (who: typeof A, itemId: string, body: unknown) => createChange(actor(who), store, queue, itemId, body, { now: NOW });
const json = async (res: Response) => (await res.json()) as Record<string, unknown>;

beforeEach(() => {
  changes = [];
  queued = [];
  presetColumn = true;
});

describe("the request body", () => {
  it("choices alone, a note alone, or both", () => {
    expect(checkChange({ presets: ["photos", "shorter"] })).toEqual({ ok: true, note: "", presets: ["shorter", "photos"] });
    expect(checkChange({ note: "  ", presets: ["calmer"] })).toEqual({ ok: true, note: "", presets: ["calmer"] });
    expect(checkChange({ note: "Say soft bristles", presets: ["voice"] })).toEqual({ ok: true, note: "Say soft bristles", presets: ["voice"] });
    expect(checkChange({ note: "Say soft bristles" })).toEqual({ ok: true, note: "Say soft bristles", presets: [] });
  });

  it("refuses unknown choices (zod enum), a bad shape, and a note too short with or without choices", () => {
    expect(checkChange({ presets: ["louder"] })).toEqual({ ok: false, error: "presets" });
    expect(checkChange({ presets: "shorter" })).toEqual({ ok: false, error: "presets" });
    expect(checkChange({ presets: [...CHANGE_PRESETS, "shorter"] })).toEqual({ ok: false, error: "presets" });
    expect(checkChange({ note: "ab", presets: ["shorter"] })).toEqual({ ok: false, error: "length" });
    expect(checkChange({ note: "see www.x.com", presets: ["shorter"] })).toEqual({ ok: false, error: "plain" });
    expect(checkChange({ presets: [] })).toEqual({ ok: false, error: "empty" });
    expect(checkChange({ note: "   " })).toEqual({ ok: false, error: "empty" });
    expect(checkChange(null)).toEqual({ ok: false, error: "empty" });
  });

  it("each choice once, in the list's order", () => {
    expect(orderedPresets(["photos", "voice", "photos"])).toEqual(["voice", "photos"]);
  });
});

describe("POST a change with choices", () => {
  it("stores and queues ONE change for the owner's own video", async () => {
    const res = await send(A, ITEM_A, { note: "Mention soft bristles", presets: ["shorter", "calmer", "voice", "photos"] });
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({ ok: true, left: 2 });
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ owner: A.user, clinic: A.clinic, item_id: ITEM_A, note: "Mention soft bristles", presets: ["shorter", "calmer", "voice", "photos"] });
    expect(queued).toEqual([["change", { requestId: "c1" }, { jobId: "change:c1" }]]);
  });

  it("a note without choices is stored exactly as before (no presets field)", async () => {
    await send(A, ITEM_A, { note: "Mention soft bristles" });
    expect(changes[0]).not.toHaveProperty("presets");
  });

  it("clinic A cannot ask for a change to clinic B's video, choices or not", async () => {
    const res = await send(A, ITEM_B, { presets: ["voice"] });
    expect(res.status).toBe(404);
    expect(changes).toHaveLength(0);
    expect(queued).toHaveLength(0);
  });

  it("the week's limit stays three: the fourth is refused, whatever it asks for", async () => {
    for (const presets of [["shorter"], ["voice", "photos"], ["calmer", "shorter", "photos"]]) {
      expect((await send(A, ITEM_A, { presets })).status).toBe(200);
      changes.at(-1)!.status = "done";
    }
    const res = await send(A, ITEM_A, { presets: ["photos"] });
    expect(res.status).toBe(429);
    expect(await json(res)).toMatchObject({ code: "limit", left: 0, error: REQUESTS_TEXT.en.change.errors.limit });
    expect(queued).toHaveLength(3);
  });

  it("a choice this video cannot take is refused with its plain reason, before it counts", async () => {
    const voice = await send(A, SILENT_A, { note: "Mention soft bristles", presets: ["shorter", "voice"] });
    expect(voice.status).toBe(409);
    expect(await json(voice)).toMatchObject({ code: "preset_off", preset: "voice", error: PRESET_TEXT.en.off.voice });
    const photos = await send(A, SILENT_A, { presets: ["photos"] });
    expect(await json(photos)).toMatchObject({ code: "preset_off", error: PRESET_TEXT.en.off.photos });
    expect(changes).toHaveLength(0);
    // Shorter and calmer always apply.
    expect((await send(A, SILENT_A, { presets: ["shorter"] })).status).toBe(200);
  });

  it("neither a note nor a choice: 400 saying so, under the code older apps know", async () => {
    const res = await send(B, ITEM_B, { note: "  " });
    expect(res.status).toBe(400);
    expect(await json(res)).toMatchObject({ code: "length", error: PRESET_TEXT.tr.errors.empty });
    expect(changes).toHaveLength(0);
  });

  it("an unknown choice: 400 in the clinic's language, nothing stored", async () => {
    const res = await send(B, ITEM_B, { note: "Daha kısa", presets: ["louder"] });
    expect(res.status).toBe(400);
    expect(await json(res)).toMatchObject({ code: "presets", error: PRESET_TEXT.tr.errors.invalid });
    expect(changes).toHaveLength(0);
  });

  it("before 0041: choices answer 'not available yet', a note alone still works", async () => {
    presetColumn = false;
    const res = await send(A, ITEM_A, { note: "Mention soft bristles", presets: ["shorter"] });
    expect(res.status).toBe(503);
    expect(await json(res)).toMatchObject({ code: "presets_unavailable", error: PRESET_TEXT.en.errors.unavailable });
    expect(queued).toHaveLength(0);
    expect((await send(A, ITEM_A, { note: "Mention soft bristles" })).status).toBe(200);
  });
});

describe("which choices a stored video can take", () => {
  const plan = {
    scenes: [
      { kind: "hook", text: "Scrubbing hard with your toothbrush?", seconds: 4 },
      { kind: "statement", text: "Gentle circles clean better than scrubbing.", seconds: 4 },
    ],
    voiceover: { text: "Pressing hard feels thorough. Gentle circles clean well.", voice: "nova" },
    backgrounds: ["clinic-01", "hygiene-13", "clinic-13"].map(backgroundSrc),
  };
  const topic = { title: "Brushing too hard", question: "Can I brush too hard?", hook: "Scrubbing hard with your toothbrush?", service: "Check-ups" };

  it("a narrated video with library photos left: both", () => {
    expect(presetAvailability({ id: "x", kind: "generated", plan, topic })).toEqual({ voice: true, photos: true });
  });

  it("photos it showed before count as shown (the worker's rule): with every fitting photo shown, it starts over and stays on", () => {
    const lib = presetAvailability({ id: "x", kind: "generated", plan: { ...plan, shownPhotos: ["clinic-02", "hygiene-01"] }, topic });
    expect(lib.photos).toBe(true);
  });

  it("no narration: no other voice", () => {
    const { voiceover: _v, ...silent } = plan;
    expect(presetAvailability({ id: "x", kind: "generated", plan: silent, topic }).voice).toBe(false);
  });

  it("a recording or a broken plan: neither, never a throw", () => {
    expect(presetAvailability({ kind: "recording", plan, topic })).toEqual({ voice: false, photos: false });
    expect(presetAvailability({ kind: "generated", plan: "nonsense", topic })).toEqual({ voice: false, photos: false });
  });
});

describe("the words", () => {
  it("exist in every app language, filled and plain", () => {
    for (const l of LOCALES) {
      const t = PRESET_TEXT[l];
      expect(t, l).toBeTruthy();
      const all = [t.legend, t.hint, t.noteOptional, t.photosKept, ...Object.values(t.chips), ...Object.values(t.off), ...Object.values(t.errors)];
      for (const s of all) {
        expect(s.trim().length, `${l}: ${s}`).toBeGreaterThan(0);
        expect(s, l).not.toMatch(/—|\{|\}/);
      }
      expect(Object.keys(t.chips)).toEqual([...CHANGE_PRESETS]);
    }
  });
});
