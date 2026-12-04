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

  /**
   * As reviewed: the host was read with the WHATWG parser, the raw string reached yt-dlp, and Python
   * reads `www.tiktok.com\` before "@" as a user name. These passed planRetry and were queued.
   */
  it.each([
    "http://www.tiktok.com\\@169.254.169.254/latest/meta-data/",
    "https://www.tiktok.com\\@127.0.0.1:8765/x.mp4",
    "https://vm.tiktok.com\\@supabase-kong:8000/storage/v1/object/public/x/y.mp4",
    "https://user:pass@www.tiktok.com/@a/video/1",
    "https://www.tiktok.com:8443/@a/video/1",
  ])("security: C2 refuses a backslash-@, credentials or a port (%j), with link advice", (source_url) => {
    const plan = planRetry({ ...crafted, source_type: "tiktok_url", storage_path: null, source_url });
    expect(plan.queue).toBeNull();
    expect(plan.queue === null && plan.error).toMatch(/link/i);
    expect(plan.queue === null && plan.error).not.toMatch(/upload/i);
  });

  it("a link stored padded or unnormalised is queued in the form the worker accepts", () => {
    for (const [source_url, expected] of [
      [" https://www.tiktok.com/@a/video/1\n", "https://www.tiktok.com/@a/video/1"],
      [" https://vm.tiktok.com/ZMabc123/", "https://vm.tiktok.com/ZMabc123/"],
      ["HTTPS://WWW.TIKTOK.COM/@a/video/1", "https://www.tiktok.com/@a/video/1"],
    ]) {
      const plan = planRetry({ ...crafted, source_type: "tiktok_url", storage_path: null, source_url });
      expect(plan.queue === "video" && plan.payload.sourceUrl, source_url).toBe(expected);
      expect(plan.queue === "video" && plan.payload.storagePath).toBeUndefined();
    }
  });
});

/**
 * As reviewed: planRetry checked the source but not the input limits of the routes that create jobs.
 * A row inserted through "job self insert" (source_type generate, status failed, a 500 KB prompt)
 * was queued as it was, and the worker sent the prompt to the paid planner (twice with the repair
 * round), before anything could fail. The niche reaches the scoring system prompt the same way.
 */
describe("security: a stored row is held to the limits of the route that creates it", () => {
  it.each([
    ["x".repeat(501), /longer than 500/],
    ["y".repeat(500_000), /longer than 500/],
    ["ab", /no prompt/],
    ["  a  ", /no prompt/],
  ])("refuses a generate prompt POST /api/generate refuses (%#)", (clip_prompt, message) => {
    const plan = planRetry({ ...base, clip_prompt });
    expect(plan.queue).toBeNull();
    expect(plan.queue === null && plan.error).toMatch(message);
  });

  it("takes a prompt of exactly 500 characters, and queues it trimmed", () => {
    const plan = planRetry({ ...base, clip_prompt: `  ${"z".repeat(500)}\n` });
    expect(plan.queue === "generate" && plan.payload.prompt).toBe("z".repeat(500));
  });

  it("refuses an aspect POST /api/generate does not offer", () => {
    for (const aspect_ratio of ["4:5", "9:16; drop table", "x".repeat(1000)]) {
      const plan = planRetry({ ...base, aspect_ratio });
      expect(plan.queue, aspect_ratio).toBeNull();
    }
    for (const aspect_ratio of ["9:16", "1:1", "16:9", null]) {
      expect(planRetry({ ...base, aspect_ratio }).queue, String(aspect_ratio)).toBe("generate");
    }
  });

  it("takes the plan's theme only when it is one of the five", () => {
    for (const theme of ["neon", "x".repeat(10_000), "Midnight", " candy"]) {
      const plan = planRetry({ ...base, scene_plan: { theme, scenes: [] } });
      expect(plan.queue === "generate" && plan.payload.theme, theme.slice(0, 20)).toBeUndefined();
    }
    for (const theme of ["midnight", "sunrise", "mono", "candy", "editorial"]) {
      const plan = planRetry({ ...base, scene_plan: { theme, scenes: [] } });
      expect(plan.queue === "generate" && plan.payload.theme).toBe(theme);
    }
  });

  it("refuses more attachments than POST /api/generate takes (8)", () => {
    const paths = Array.from({ length: 9 }, (_, i) => `user-1/generate-assets/${i}.mp4`);
    expect(planRetry({ ...base, source_asset_paths: paths }).queue).toBeNull();
    expect(planRetry({ ...base, source_asset_paths: paths.slice(0, 8) }).queue).toBe("generate");
  });

  it("a clipping job's niche and language are held to POST /api/jobs's limits (2-40, 2-8), else the defaults", () => {
    const upload: RetryableJob = { ...base, source_type: "upload", storage_path: "user-1/source.mp4", clip_prompt: null };
    const long = planRetry({ ...upload, niche: "n".repeat(100_000), language: "l".repeat(9) });
    expect(long.queue === "video" && [long.payload.niche, long.payload.language]).toEqual(["motivation", "en"]);
    const ok = planRetry({ ...upload, niche: " fitness ", language: "pt-BR" });
    expect(ok.queue === "video" && [ok.payload.niche, ok.payload.language]).toEqual(["fitness", "pt-BR"]);
    const edge = planRetry({ ...upload, niche: "n".repeat(40), language: "e" });
    expect(edge.queue === "video" && [edge.payload.niche, edge.payload.language]).toEqual(["n".repeat(40), "en"]);
  });
});
