import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Security round 2026-12-03, C3. A clip row is writable by its user through PostgREST (policy "clip
 * self update" covers every column), and the publishers sign clip.storage_path with the service role
 * and hand that URL to TikTok / Instagram / YouTube / X. A user who knew another account's rendered
 * clip path (it is in every shared signed URL: <uid>/<jobId>/clip-0.mp4, and the other clips of the
 * job follow from it) could point their own clip at it and post the victim's video to their own
 * account. runPublish now posts only the publishing user's own clip and file.
 */

const ME = "11111111-1111-4111-8111-111111111111";
let clipRow: Record<string, unknown> | null;
const posted: { platform: string; clip: unknown }[] = [];
const updates: Record<string, unknown>[] = [];

vi.mock("./supabase.js", () => ({
  supabase: {
    from: (table: string) => ({
      update: (u: Record<string, unknown>) => ({ eq: async () => (updates.push(u), { error: null }) }),
      select: () => {
        const q = {
          eq: () => q,
          single: async () =>
            table === "clips"
              ? { data: clipRow, error: null }
              : { data: { id: "acct-1", user_id: ME, platform: "tiktok", access_token: "enc", refresh_token: null }, error: null },
        };
        return q;
      },
    }),
  },
}));
vi.mock("./logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("./lib/encryption.js", () => ({ decryptToken: (t: string) => t }));
const post = (platform: string) => async (_account: unknown, clip: unknown) => {
  posted.push({ platform, clip });
  return { externalPostId: "p1", externalUrl: "https://example.invalid/p1" };
};
vi.mock("./publishers/tiktok.js", () => ({ postToTikTok: post("tiktok") }));
vi.mock("./publishers/instagram.js", () => ({ postToInstagram: post("instagram") }));
vi.mock("./publishers/youtube.js", () => ({ postToYouTubeShorts: post("youtube") }));
vi.mock("./publishers/x.js", () => ({ postToX: post("x") }));

const { runPublish } = await import("./publish.js");
const payload = { publishId: "pub-1", userId: ME, clipId: "clip-1", platform: "tiktok" };

beforeEach(() => {
  clipRow = { id: "clip-1", user_id: ME, storage_path: `${ME}/job-1/clip-0.mp4`, caption: "hi", hashtags: [] };
  posted.length = 0;
  updates.length = 0;
});

describe("runPublish", () => {
  it("posts the user's own clip", async () => {
    await runPublish(payload);
    expect(posted).toHaveLength(1);
    expect(updates.at(-1)).toMatchObject({ status: "published" });
  });

  it.each([
    ["another account's file in the user's own clip row", { storage_path: "22222222-2222-4222-8222-222222222222/job-v/clip-0.mp4" }],
    ["a path that climbs out of the user's folder", { storage_path: `${ME}/../22222222-2222-4222-8222-222222222222/job-v/clip-0.mp4` }],
    ["an encoded climb", { storage_path: `${ME}/%2e%2e/22222222-2222-4222-8222-222222222222/job-v/clip-0.mp4` }],
    ["another account's clip row", { user_id: "22222222-2222-4222-8222-222222222222", storage_path: "22222222-2222-4222-8222-222222222222/job-v/clip-0.mp4" }],
  ])("security: C3 never posts %s", async (_name, patch) => {
    clipRow = { ...clipRow, ...patch };
    await expect(runPublish(payload)).rejects.toThrow(/does not belong to this user/);
    expect(posted).toEqual([]);
    expect(updates.at(-1)).toMatchObject({ status: "failed" });
  });
});
