import { describe, it, expect } from "vitest";
import { planRetry, type RetryableJob } from "./retry-job";

/**
 * The bug these are written against: every retry went to the clipping queue,
 * so a failed prompt→video job was handed to a worker that wanted a source
 * file to cut up. It failed a second time, identically, and the prompt never
 * travelled with it.
 */

const base: RetryableJob = {
  id: "job-1",
  user_id: "user-1",
  source_type: "generate",
  source_url: null,
  storage_path: null,
  niche: null,
  language: "en",
  clip_prompt: "3 signs your morning routine is broken",
  aspect_ratio: "9:16",
  source_asset_paths: null,
  scene_plan: null,
};

describe("a generated video", () => {
  it("goes to the generate queue, not the clipping one", () => {
    expect(planRetry(base).queue).toBe("generate");
  });

  it("carries the prompt, or the worker has nothing to build from", () => {
    const plan = planRetry(base);
    expect(plan.queue === "generate" && plan.payload.prompt).toBe(
      "3 signs your morning routine is broken",
    );
  });

  it("carries the clips the person attached", () => {
    const plan = planRetry({ ...base, source_asset_paths: ["user-1/generate-assets/a.mp4"] });
    expect(plan.queue === "generate" && plan.payload.assetPaths).toEqual([
      "user-1/generate-assets/a.mp4",
    ]);
  });

  it("keeps the look when the first run got as far as writing a plan", () => {
    const plan = planRetry({ ...base, scene_plan: { theme: "candy", scenes: [] } });
    expect(plan.queue === "generate" && plan.payload.theme).toBe("candy");
  });

  it("keeps a paid voiceover when the plan carried one", () => {
    const plan = planRetry({ ...base, scene_plan: { theme: "candy", scenes: [], voiceover: { text: "Hi there." } } });
    expect(plan.queue === "generate" && plan.payload.narration).toBe(true);
  });

  it("retries without a voiceover (1 credit, never a surprise charge) when no plan shows one", () => {
    for (const junk of [null, { scenes: [] }, { voiceover: { text: "  " } }, "oops"]) {
      const plan = planRetry({ ...base, scene_plan: junk });
      expect(plan.queue === "generate" && plan.payload.narration).toBe(false);
    }
  });

  it("lets the model choose again when there is no plan to read", () => {
    const plan = planRetry(base);
    expect(plan.queue === "generate" && plan.payload.theme).toBeUndefined();
  });

  it("survives a scene_plan that is not a plan at all", () => {
    for (const junk of [null, "oops", 42, [], { theme: 7 }]) {
      const plan = planRetry({ ...base, scene_plan: junk });
      expect(plan.queue === "generate" && plan.payload.theme).toBeUndefined();
    }
  });

  it("refuses rather than queueing a job with nothing to build", () => {
    const plan = planRetry({ ...base, clip_prompt: "   " });
    expect(plan.queue).toBeNull();
    expect(plan.queue === null && plan.error).toMatch(/no prompt/i);
  });

  it("retries twice, not three times — a render costs real CPU", () => {
    const plan = planRetry(base);
    expect(plan.queue !== null && plan.options.attempts).toBe(2);
  });
});

describe("a clipping job", () => {
  const upload: RetryableJob = {
    ...base,
    source_type: "upload",
    storage_path: "user-1/source.mp4",
    niche: "business",
    clip_prompt: null,
  };

  it("still goes to the clipping queue", () => {
    expect(planRetry(upload).queue).toBe("video");
  });

  it("keeps its source and its niche", () => {
    const plan = planRetry(upload);
    expect(plan.queue === "video" && plan.payload.storagePath).toBe("user-1/source.mp4");
    expect(plan.queue === "video" && plan.payload.niche).toBe("business");
  });

  it("falls back to a default niche rather than sending null", () => {
    const plan = planRetry({ ...upload, niche: null });
    expect(plan.queue === "video" && plan.payload.niche).toBe("motivation");
  });

  it("does not need a prompt", () => {
    expect(planRetry(upload).queue).toBe("video");
  });
});

describe("a YouTube job", () => {
  const yt: RetryableJob = { ...base, source_type: "youtube", source_url: "https://www.youtube.com/watch?v=abc", clip_prompt: null };

  it("is refused with the upload message instead of failing again on our servers", () => {
    const plan = planRetry(yt);
    expect(plan.queue).toBeNull();
    expect(plan.queue === null && plan.error).toMatch(/upload the file/i);
  });

  it("is refused even when only the link says YouTube", () => {
    expect(planRetry({ ...yt, source_type: "tiktok_url", source_url: "https://youtu.be/abc" }).queue).toBeNull();
  });

  it("a TikTok link once saved as source_type youtube still retries", () => {
    expect(planRetry({ ...yt, source_url: "https://www.tiktok.com/@a/video/1" }).queue).toBe("video");
  });

  it("a TikTok job still retries", () => {
    expect(planRetry({ ...yt, source_type: "tiktok_url", source_url: "https://www.tiktok.com/@a/video/1" }).queue).toBe("video");
  });
});

/**
 * Security round 2026-12-03, C2. A video_jobs row can be inserted by its own user straight through
 * PostgREST (policy "job self insert": any columns, as long as user_id is theirs), and "try again"
 * queued whatever such a row said. So a crafted row (status "failed") got another account's private
 * upload downloaded with the service role, or any link at all past POST /api/jobs's YouTube/TikTok
 * allow-list handed to yt-dlp on our server: an internal address, or a value starting with "-",
 * which yt-dlp reads as one of its own options.
 */
describe("security: C2 a crafted job row is not queued again", () => {
  const ME = "11111111-1111-4111-8111-111111111111";
  const VICTIM = "22222222-2222-4222-8222-222222222222";
  const crafted: RetryableJob = { ...base, user_id: ME, source_type: "upload", clip_prompt: null, storage_path: `${ME}/0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d.mp4` };

  it("an upload of the user's own file still retries", () => {
    expect(planRetry(crafted).queue).toBe("video");
  });

  it.each([
    `${VICTIM}/7d1e2f3a-4b5c-4d6e-8f7a-9b0c1d2e3f4a.mp4`,
    `${ME}/../${VICTIM}/7d1e2f3a-4b5c-4d6e-8f7a-9b0c1d2e3f4a.mp4`,
    `${ME}/%2e%2e/${VICTIM}/x.mp4`,
    `${ME}/.%2e/${VICTIM}/x.mp4`,
    `${ME}/x?/../${VICTIM}/x.mp4`,
    `/${ME}/x.mp4`,
    `${ME}`,
  ])("refuses an upload outside the user's own folder (%s)", (storage_path) => {
    const plan = planRetry({ ...crafted, storage_path });
    expect(plan.queue).toBeNull();
    expect(plan.queue === null && plan.error).toMatch(/can't be used/);
  });

  it("refuses an upload row without a file (it would fall through to the link branch)", () => {
    expect(planRetry({ ...crafted, storage_path: null, source_url: "http://10.0.0.5/a.mp4" }).queue).toBeNull();
  });

  it.each([
    "http://127.0.0.1:8000/admin",
    "http://169.254.169.254/latest/meta-data/",
    "http://supabase-kong:8000/storage/v1/object/public/x/y.mp4",
    "https://evil.example/video.mp4",
    "--exec=touch /tmp/pwned",
    "--update-to=someone/fork@x",
    "-o/tmp/x",
    "file:///etc/passwd",
    "https://www.tiktok.com.evil.example/@a/video/1",
  ])("refuses a link POST /api/jobs would refuse (%s)", (source_url) => {
    const plan = planRetry({ ...crafted, source_type: "tiktok_url", storage_path: null, source_url });
    expect(plan.queue).toBeNull();
  });

  it("drops a generate attachment outside the user's folder (the worker drops it too)", () => {
    const plan = planRetry({ ...base, user_id: ME, source_asset_paths: [`${ME}/generate-assets/a.mp4`, `${VICTIM}/generate-assets/b.mp4`, `${ME}/../${VICTIM}/c.mp4`] });
    expect(plan.queue === "generate" && plan.payload.assetPaths).toEqual([`${ME}/generate-assets/a.mp4`]);
  });
});
