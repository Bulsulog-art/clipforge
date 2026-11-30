import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient as createSupabase } from "@supabase/supabase-js";

/**
 * GET /api/storage/sign — security round 2026-11-29 (night).
 *
 * The service-role client below is the REAL supabase-js, with a fetch that
 * records where each storage request would go (parsed the way fetch parses
 * it). Before the fix, `<me>/%2e%2e/<victim>/clip.mp4` passed the
 * literal-".." check, the URL parser turned it into `<victim>/clip.mp4`, and
 * the route redirected to a signed URL for the victim's video; a bucket like
 * `clipforge-x/../other-bucket/file?` escaped the bucket prefix check.
 */

const ME = "11111111-1111-4111-8111-111111111111";
const VICTIM = "22222222-2222-4222-8222-222222222222";

const requested: string[] = [];
const recordingFetch = async (input: RequestInfo | URL) => {
  const u = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  requested.push(u.pathname);
  const signedPath = u.pathname.replace(/^\/storage\/v1/, "");
  return new Response(JSON.stringify({ signedURL: `${signedPath}?token=t` }), { status: 200, headers: { "content-type": "application/json" } });
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: ME } } }) } }),
  createServiceClient: () => createSupabase("https://cloud.example", "service-role-key", { global: { fetch: recordingFetch as typeof fetch } }),
}));

const { GET } = await import("./route");

const call = (path: string, bucket?: string) => {
  const q = new URLSearchParams({ path });
  if (bucket !== undefined) q.set("bucket", bucket);
  return GET(new Request(`https://clipforge.example/api/storage/sign?${q}`) as never);
};

beforeEach(() => {
  requested.length = 0;
});

describe("GET /api/storage/sign", () => {
  it("signs the caller's own rendered clip", async () => {
    const res = await call(`${ME}/job-1/clip-0.mp4`);
    expect(res.status).toBe(307);
    expect(requested).toEqual([`/storage/v1/object/sign/clipforge-videos-rendered/${ME}/job-1/clip-0.mp4`]);
  });

  it("signs the caller's own thumbnail", async () => {
    const res = await call(`${ME}/job-1/thumb-0.jpg`, "clipforge-thumbnails");
    expect(res.status).toBe(307);
    expect(requested).toEqual([`/storage/v1/object/sign/clipforge-thumbnails/${ME}/job-1/thumb-0.jpg`]);
  });

  it.each([
    `${ME}/%2e%2e/${VICTIM}/job-9/clip-0.mp4`,
    `${ME}/%2E%2E/${VICTIM}/job-9/clip-0.mp4`,
    `${ME}/.%2e/${VICTIM}/job-9/clip-0.mp4`,
    `${ME}/%2e./${VICTIM}/job-9/clip-0.mp4`,
    `${ME}/../${VICTIM}/job-9/clip-0.mp4`,
    `${ME}/job-1\\..\\..\\${VICTIM}/clip-0.mp4`,
    `${ME}/x?/../../${VICTIM}/clip-0.mp4`,
    `${ME}/x#/${VICTIM}`,
    `${ME}/`,
    `${ME}`,
    `${VICTIM}/job-9/clip-0.mp4`,
  ])("security: refuses a path that leaves the caller's folder (%s) and makes no storage request", async (path) => {
    const res = await call(path);
    expect(res.status).toBe(403);
    expect(requested).toEqual([]);
  });

  it.each([
    `clipforge-x/../other-app-bucket/${VICTIM}/secret.pdf?`,
    `clipforge-x/../other-app-bucket/${VICTIM}/secret.pdf#`,
    `clipforge-videos-rendered/../clipforge-videos-raw`,
    "clipforge-videos-raw",
    "clipforge-faces",
    "dentvid",
  ])("security: refuses any bucket but the two the app signs from (%s)", async (bucket) => {
    const res = await call(`${ME}/job-1/clip-0.mp4`, bucket);
    expect(res.status).toBe(403);
    expect(requested).toEqual([]);
  });

  it("security: why — a %2e%2e segment reaches storage as the victim's path (the URL parser normalises it)", () => {
    const u = new URL(`https://cloud.example/storage/v1/object/sign/clipforge-videos-rendered/${ME}/%2e%2e/${VICTIM}/job-9/clip-0.mp4`);
    expect(u.pathname).toBe(`/storage/v1/object/sign/clipforge-videos-rendered/${VICTIM}/job-9/clip-0.mp4`);
    const b = new URL(`https://cloud.example/storage/v1/object/sign/clipforge-x/../other-app-bucket/${VICTIM}/secret.pdf?/${ME}/job-1/clip-0.mp4`);
    expect(b.pathname).toBe(`/storage/v1/object/sign/other-app-bucket/${VICTIM}/secret.pdf`);
  });
});
