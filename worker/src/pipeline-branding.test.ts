import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * ClipForge branding (review round 5, M2): the clip_branding row is writable
 * by its user ("branding self all"), and the worker signs its logo_path with
 * the service role. Only the user's own `<user id>/branding/<file>` is ever
 * signed and drawn; anything else (another user's face image in the same
 * private bucket) is ignored and the clip is rendered without a logo.
 * The pipeline runs to its first render here (a short source: one whole-video
 * clip), where renderClip is stopped and its arguments read.
 */
const USER = "5b0c6f0e-7a51-4d2e-9a43-0c2f6b8d1e01";
const OTHER = "e3a1d2c4-9b8f-4e6d-a5c3-7f1e2d3c4b5a";

let brandingRow: Record<string, unknown> | null = null;
const createSignedUrl = vi.fn(async (_p: string, _s: number) => ({ data: { signedUrl: "https://storage.test/signed/logo" } }));

vi.mock("./supabase.js", () => ({
  supabase: {
    rpc: async () => ({ data: 5, error: null }),
    from: (table: string) => {
      const q: Record<string, unknown> = {
        select: () => q,
        eq: () => q,
        like: () => q,
        order: () => q,
        update: () => q,
        delete: () => q,
        insert: async () => ({ error: null }),
        single: async () => ({ data: { tier: "starter", credits_balance: 10, watermark_enabled: true } }),
        maybeSingle: async () => ({ data: table === "clip_branding" ? brandingRow : null }),
        then: (r: (v: { data: unknown[]; error: null }) => void) => r({ data: [], error: null }),
      };
      return q;
    },
    storage: { from: () => ({ createSignedUrl: (p: string, s: number) => createSignedUrl(p, s) }) },
  },
}));
const warn = vi.fn();
vi.mock("./logger.js", () => ({ logger: { info: vi.fn(), warn: (...a: unknown[]) => warn(...a), error: vi.fn() } }));
vi.mock("./steps/download.js", () => ({
  downloadSource: async () => ({ path: "/tmp/src.mp4", durationSec: 20, title: "t", hasAudio: true }),
  SourceBlockedError: class extends Error {},
  SourceDownloadError: class extends Error {},
}));
vi.mock("./steps/extract-audio.js", () => ({ extractAudio: async () => "/tmp/a.wav" }));
vi.mock("./steps/transcribe.js", () => ({ transcribe: async () => ({ language: "en", text: "hello there", words: [] }) }));
vi.mock("./steps/select-moments.js", () => ({ selectMoments: vi.fn() }));
vi.mock("./steps/hook-overlay.js", () => ({ remotionHookEnabled: () => false, renderHookOverlay: vi.fn() }));
vi.mock("./remotion/HookOverlay.js", () => ({ hookBand: vi.fn() }));
const renderClip = vi.fn(async (_a: Record<string, unknown>) => {
  throw new Error("stopped at the render");
});
vi.mock("./steps/render.js", () => ({ renderClip: (a: Record<string, unknown>) => renderClip(a) }));
vi.mock("./steps/thumbnail.js", () => ({ generateThumbnail: vi.fn() }));
vi.mock("./steps/bg-music.js", () => ({ pickTrack: vi.fn(), downloadTrack: vi.fn() }));
vi.mock("./steps/reframe.js", () => ({ detectFaces: async () => null, faceCropOffset: vi.fn() }));
vi.mock("./jobs/winning-patterns.js", () => ({ getWinningHooks: async () => [] }));
vi.mock("./push.js", () => ({ sendPush: vi.fn() }));

const { runVideoPipeline } = await import("./pipeline.js");
const { isOwnBrandingLogoPath } = await import("./lib/branding-path.js");
const { _assumeLogoCapProven } = await import("./dental/logo.js");
// The cap self-check is assumed proven here (logo-cap-check.test.ts covers it; logo-crafted.test.ts runs it for real).
_assumeLogoCapProven();

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "branding-pipe-"));
afterAll(() => fs.rmSync(DIR, { recursive: true, force: true }));
const png = (() => {
  const f = path.join(DIR, "logo.png");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x1A7F8C:s=200x80", "-frames:v", "1", f]);
  return fs.readFileSync(f);
})();
const fetchSpy = vi.spyOn(globalThis, "fetch");

const payload = { jobId: "job-1", userId: USER, sourceType: "upload" as const, storagePath: `${USER}/x.mp4` };
const renderArgs = async () => {
  await runVideoPipeline(payload).catch(() => undefined);
  expect(renderClip).toHaveBeenCalled();
  return renderClip.mock.calls[0][0] as { branding?: { localLogoPath: string }; watermark: boolean };
};

beforeEach(() => {
  vi.clearAllMocks();
  fetchSpy.mockImplementation(async () => new Response(png));
});

describe("ClipForge branding logo path (review round 5, M2)", () => {
  it("the user's own branding file: signed, downloaded, bounded and drawn on the clip", async () => {
    brandingRow = { logo_path: `${USER}/branding/logo.png`, position: "top-left", opacity: 0.7 };
    const a = await renderArgs();
    expect(createSignedUrl).toHaveBeenCalledWith(`${USER}/branding/logo.png`, 3600);
    expect(a.branding).toMatchObject({ position: "top-left", opacity: 0.7 });
    expect(fs.existsSync(a.branding!.localLogoPath)).toBe(true);
    expect(a.watermark).toBe(false);
  });

  for (const bad of [
    `${OTHER}/faces/selfie.jpg`,
    `${OTHER}/branding/logo.png`,
    `${USER}/branding/../../${OTHER}/faces/selfie.jpg`,
    `${USER}/faces/selfie.jpg`,
    `/${USER}/branding/logo.png`,
    `${USER}/branding/sub/logo.png`,
    `${USER}/branding/logo.png?download=1`,
    `${USER}/branding/logo.svg`,
  ]) {
    it(`never signs ${JSON.stringify(bad)}: the clip renders without a logo`, async () => {
      brandingRow = { logo_path: bad, position: "bottom-right", opacity: 0.85 };
      const a = await renderArgs();
      expect(createSignedUrl).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(a.branding).toBeUndefined();
      expect(a.watermark).toBe(true);
      expect(warn).toHaveBeenCalledWith(expect.anything(), expect.stringMatching(/not the user's own branding file/));
    });
  }

  it("the path rule on its own: one file name under the user's own branding folder, a known image type", () => {
    expect(isOwnBrandingLogoPath(USER, `${USER}/branding/logo.png`)).toBe(true);
    expect(isOwnBrandingLogoPath(USER, `${USER}/branding/logo.jpg`)).toBe(true);
    expect(isOwnBrandingLogoPath(USER, `${USER}/branding/logo.webp`)).toBe(true);
    expect(isOwnBrandingLogoPath(USER, `${USER}/branding/..png`)).toBe(false);
    expect(isOwnBrandingLogoPath(USER, `${USER}/branding/`)).toBe(false);
    expect(isOwnBrandingLogoPath(USER, `${USER}/branding/logo .png`)).toBe(false);
    expect(isOwnBrandingLogoPath(USER, `${USER}/branding/logo.png\n`)).toBe(false);
    expect(isOwnBrandingLogoPath(USER, 42)).toBe(false);
    expect(isOwnBrandingLogoPath(`${USER}/..`, `${USER}/../branding/logo.png`)).toBe(false);
  });
});
