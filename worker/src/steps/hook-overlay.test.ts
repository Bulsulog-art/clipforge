import { describe, it, expect, vi } from "vitest";
// render.ts imports supabase.ts, which builds a client at import time.
process.env.NEXT_PUBLIC_SUPABASE_URL ||= "http://localhost:54321";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
const { accentColor, hookOverlayProps, remotionHookEnabled, renderHookOverlay } = await import("./hook-overlay.js");
const { hookOverlayFilter } = await import("./render.js");
const { hookBand, hookOverlayPropsSchema } = await import("../remotion/HookOverlay.js");

const base = { text: "Why your first 3 seconds decide everything", top: true, width: 1080, height: 1920, workDir: "/tmp/x", index: 2 };

describe("hook overlay", () => {
  it("is off unless switched on", () => {
    expect(remotionHookEnabled({})).toBe(false);
    expect(remotionHookEnabled({ CLIPFORGE_REMOTION_HOOK: "true" })).toBe(true);
  });

  it("builds props the composition schema accepts", () => {
    const p = hookOverlayProps({ ...base, emphasis: ["first"], accentHex: "00d9ff" })!;
    expect(hookOverlayPropsSchema.parse(p)).toMatchObject({ accent: "#00D9FF", placement: "top" });
    expect(accentColor("nope")).toBe("#FF3366");
    expect(hookOverlayProps({ ...base, text: "   " })).toBeNull();
    expect(hookOverlayProps({ ...base, text: "x".repeat(121) })).toBeNull();
  });

  it("returns the file when the render succeeds", async () => {
    const render = vi.fn(async () => {});
    expect(await renderHookOverlay({ ...base, render })).toBe("/tmp/x/clip-2-hook.mov");
    expect(render).toHaveBeenCalledTimes(1);
  });

  it("returns null (the ASS hook stays) when the render fails or hangs", async () => {
    expect(await renderHookOverlay({ ...base, render: async () => { throw new Error("no chromium"); } })).toBeNull();
    expect(await renderHookOverlay({ ...base, timeoutMs: 20, render: () => new Promise(() => {}) })).toBeNull();
  });

  it("places a band inside the frame, under the platform's top bar", () => {
    const b = hookBand(1080, 1920, "top");
    expect(b).toMatchObject({ width: 1080, height: 720 });
    expect(b.y).toBeGreaterThan(200);
    expect(b.y + b.height).toBeLessThanOrEqual(1920);
    const wide = hookBand(1920, 1080, "upper");
    expect(wide.height).toBeLessThanOrEqual(1080);
    expect(wide.y + wide.height).toBeLessThanOrEqual(1080);
  });

  it("lays the band over the captioned video and keeps playing after it ends", () => {
    const f = hookOverlayFilter("scale=1080:1920,ass=a.ass", 2, 238.6, "[v]");
    expect(f).toBe("[0:v]scale=1080:1920,ass=a.ass[v_cap];[2:v]setpts=PTS-STARTPTS,format=yuva420p[hk];[v_cap][hk]overlay=0:239:eof_action=pass:format=auto[v]");
  });
});
