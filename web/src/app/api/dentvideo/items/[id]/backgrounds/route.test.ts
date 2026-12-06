import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";
import { BACKGROUND_LIBRARY, cleanPhotoIds } from "@/lib/dentvid/backgrounds";
import { excludedPhotos } from "@/lib/dentvid/backgrounds/suggest";

const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const ITEM = "5d1e2f3a-4b5c-4d6e-8f70-8192a3b4c5d6";

type Item = Record<string, unknown> | null;
let session: { user: { id: string } | null; item: Item };
const filters: [string, unknown][] = [];
const updates: Record<string, unknown>[] = [];
const added: unknown[][] = [];
let queueFails = false;

vi.mock("@/lib/dentvid/auth", () => ({
  dvSession: async () => ({
    user: session.user,
    db: {
      from: () => {
        const q = {
          select: () => q,
          eq: (k: string, v: unknown) => (filters.push([k, v]), q),
          maybeSingle: async () => ({ data: session.item, error: null }),
          update: (u: Record<string, unknown>) => (updates.push(u), q),
          then: (res: (v: { error: null }) => unknown) => Promise.resolve({ error: null }).then(res),
        };
        return q;
      },
    },
  }),
}));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors }));
let limited = false;
vi.mock("@/lib/rate-limit-server", () => ({
  rateLimited: async (checks: { key: string }[]) => (limited && checks.some((c) => c.key.startsWith("rl:photos:")) ? Response.json({ error: "Too many" }, { status: 429 }) : null),
}));
vi.mock("@/lib/queue", () => ({
  dentvidQueue: {
    add: async (...args: unknown[]) => {
      if (queueFails) throw new Error("redis down");
      added.push(args);
    },
  },
}));

async function call(body: unknown) {
  const { POST } = await import("./route");
  const res = await POST(
    new Request(`https://dentvideo.com/api/dentvideo/items/${ITEM}/backgrounds`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    { params: Promise.resolve({ id: ITEM }) },
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const plan = { title: "t", aspect: "9:16", theme: "midnight", scenes: [], backgrounds: ["/dentvideo/backgrounds/whitening-03.jpg"] };

beforeEach(() => {
  session = { user: { id: OWNER }, item: { id: ITEM, kind: "generated", plan, restyle_status: null } };
  filters.length = 0;
  updates.length = 0;
  added.length = 0;
  queueFails = false;
  limited = false;
});

async function browse() {
  const { GET } = await import("./route");
  const res = await GET(new Request(`https://dentvideo.com/api/dentvideo/items/${ITEM}/backgrounds`), { params: Promise.resolve({ id: ITEM }) });
  return { status: res.status, body: (await res.json()) as { photos?: string[]; error?: string } };
}

describe("GET /api/dentvideo/items/[id]/backgrounds (show all photos)", () => {
  const whitening = { id: ITEM, kind: "generated", plan, topic: { title: "Whitening and coffee", service: "Teeth whitening" }, suggested_backgrounds: ["whitening-03", "whitening-07"], restyle_status: null };

  it("needs a signed-in owner", async () => {
    session.user = null;
    expect((await browse()).status).toBe(401);
  });

  it("is rate-limited before anything is read", async () => {
    limited = true;
    expect((await browse()).status).toBe(429);
    expect(filters).toHaveLength(0);
  });

  it("reads the owner's own video only: another clinic's video, a recording or a video without a plan is not found", async () => {
    session.item = null; // what the owner filter leaves of another clinic's row
    expect((await browse()).status).toBe(404);
    expect(filters).toContainEqual(["owner_id", OWNER]);
    expect(filters).toContainEqual(["id", ITEM]);
    session.item = { id: ITEM, kind: "recording", plan: null };
    expect((await browse()).status).toBe(404);
    session.item = { id: ITEM, kind: "generated", plan: null };
    expect((await browse()).status).toBe(404);
  });

  it("lists library photos beyond the ones on the card, each once, all of them photos the POST accepts", async () => {
    session.item = whitening;
    const { status, body } = await browse();
    expect(status).toBe(200);
    const photos = body.photos!;
    expect(photos.length).toBeGreaterThan(10);
    expect(new Set(photos).size).toBe(photos.length);
    for (const shown of ["whitening-03", "whitening-07"]) expect(photos).not.toContain(shown);
    expect(cleanPhotoIds(photos.slice(0, 4))).toEqual(photos.slice(0, 4));
    for (const id of photos) expect(BACKGROUND_LIBRARY.some((img) => img.id === id), id).toBe(true);
  });

  it("never offers a retired photo (KM-85) or one the known-mistake rules keep away from this topic", async () => {
    session.item = whitening;
    const photos = (await browse()).body.photos!;
    for (const id of ["clinic-07", "hygiene-04", "implants-03"]) expect(photos).not.toContain(id);
    const excluded = excludedPhotos({ plan: plan as never, topic: "Whitening and coffee", service: "Teeth whitening" });
    expect(excluded.size).toBeGreaterThan(0);
    for (const id of excluded) expect(photos, id).not.toContain(id);
  });

  it("changes nothing and queues nothing", async () => {
    session.item = whitening;
    await browse();
    expect(updates).toHaveLength(0);
    expect(added).toHaveLength(0);
  });
});

describe("POST /api/dentvideo/items/[id]/backgrounds", () => {
  it("needs a signed-in owner", async () => {
    session.user = null;
    expect((await call({ backgrounds: ["implants-05"] })).status).toBe(401);
  });

  it("saves the photos into the plan, marks the card updating and queues a re-render", async () => {
    const res = await call({ backgrounds: ["implants-05", "implants-07"] });
    expect(res.status).toBe(200);
    expect(filters).toContainEqual(["owner_id", OWNER]);
    expect(updates[0].plan).toMatchObject({ backgrounds: ["/dentvideo/backgrounds/implants-05.jpg", "/dentvideo/backgrounds/implants-07.jpg"] });
    expect(updates[0].restyle_status).toBe("queued");
    expect(added[0][0]).toBe("restyle");
    expect(added[0][1]).toEqual({ itemId: ITEM });
    // Ahead of the weekend batch: the clinic is watching "updating…".
    expect(added[0][2]).toMatchObject({ priority: 1, attempts: 2 });
  });

  it("refuses unknown ids, URLs, none and more than four", async () => {
    for (const backgrounds of [["nope-01"], ["https://evil.test/x.jpg"], [], ["whitening-01", "whitening-03", "whitening-07", "whitening-08", "whitening-09"]]) {
      expect((await call({ backgrounds })).status).toBe(400);
    }
    expect(updates).toHaveLength(0);
  });

  it("refuses a photo retired after the audit (KM-85): a bad request, nothing saved or queued", async () => {
    for (const backgrounds of [["clinic-07"], ["clinic-01", "hygiene-04"], ["implants-03"]]) {
      expect((await call({ backgrounds })).status).toBe(400);
    }
    expect(updates).toHaveLength(0);
    expect(added).toHaveLength(0);
  });

  it("refuses a photo the known-mistake rules keep away from this video's topic, unless it is already in use", async () => {
    const topic = { title: "Whitening and coffee", service: "Teeth whitening" };
    const banned = [...excludedPhotos({ plan: plan as never, topic: "Whitening and coffee", service: "Teeth whitening" })].filter((id) => cleanPhotoIds([id]).length === 1);
    expect(banned.length).toBeGreaterThan(0);
    session.item = { ...session.item!, topic };
    expect((await call({ backgrounds: [banned[0]] })).status).toBe(400);
    expect((await call({ backgrounds: ["whitening-03", banned[0]] })).status).toBe(400);
    expect(updates).toHaveLength(0);
    expect(added).toHaveLength(0);
    // A video made before the rule keeps the photo it already has.
    session.item = { ...session.item!, topic, plan: { ...plan, backgrounds: [`/dentvideo/backgrounds/${banned[0]}.jpg`] } };
    expect((await call({ backgrounds: [banned[0], "whitening-03"] })).status).toBe(200);
  });

  it("only for the owner's own generated videos", async () => {
    session.item = null;
    expect((await call({ backgrounds: ["implants-05"] })).status).toBe(404);
    session.item = { id: ITEM, kind: "recording", plan: null };
    expect((await call({ backgrounds: ["implants-05"] })).status).toBe(404);
  });

  it("does not queue twice while an update is running", async () => {
    session.item = { ...session.item!, restyle_status: "queued", restyle_requested_at: new Date().toISOString() };
    expect((await call({ backgrounds: ["implants-05"] })).status).toBe(409);
    expect(added).toHaveLength(0);
  });

  it("a re-render stuck in the queue for over 30 minutes no longer blocks a retry", async () => {
    session.item = { ...session.item!, restyle_status: "queued", restyle_requested_at: new Date(Date.now() - 31 * 60_000).toISOString() };
    expect((await call({ backgrounds: ["implants-05"] })).status).toBe(200);
    expect(added).toHaveLength(1);
  });

  it("marks the update failed when the queue is down", async () => {
    queueFails = true;
    expect((await call({ backgrounds: ["implants-05"] })).status).toBe(503);
    expect(updates.at(-1)).toEqual({ restyle_status: "failed" });
  });
});
