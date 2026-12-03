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

// CF-SEC-2: a row inserted through PostgREST could carry any storage_path or
// source_url; the retry must never queue one its owner could not have made.
describe("planRetry refuses forged sources", () => {
  const up: RetryableJob = { ...base, source_type: "upload", clip_prompt: null, storage_path: "user-1/0b6c7a52.mp4" };

  it("queues the owner's own upload", () => {
    expect(planRetry(up).queue).toBe("video");
  });

  it("refuses an encoded traversal, another user's folder, and a missing path", () => {
    for (const storage_path of [
      "user-1/x/%2e%2e/%2e%2e/clipforge-videos-rendered/victim/job/clip-0.mp4",
      "victim/0b6c7a52.mp4",
      "user-1/../victim/a.mp4",
      null,
    ]) {
      const plan = planRetry({ ...up, storage_path });
      expect(plan.queue).toBeNull();
    }
  });

  it("refuses an internal host and an option-looking link", () => {
    for (const source_url of ["http://10.0.0.5:6379/", "https://redis.internal/x", "--exec=id", "-o/tmp/x https://www.tiktok.com/@a/video/1"]) {
      expect(planRetry({ ...base, source_type: "tiktok_url", clip_prompt: null, source_url }).queue).toBeNull();
    }
  });

  it("refuses a generate job whose attachment is outside the owner's folder", () => {
    const gen: RetryableJob = { ...base, source_type: "generate", clip_prompt: "a video", source_asset_paths: ["victim/generate-assets/a.mp4"] };
    expect(planRetry(gen).queue).toBeNull();
    expect(planRetry({ ...gen, source_asset_paths: ["user-1/generate-assets/a.mp4"] }).queue).toBe("generate");
  });
});
