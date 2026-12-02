import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import type { OwnerAlert } from "../dentvid/ops-alert.js";

/**
 * PR #299 round 5: the logo memory cap was measured on one ffmpeg build;
 * the worker proves it on its own before the first logo decode (checkLogoCap).
 * The self-check's ffmpeg runs are faked here (spawn mocked: this machine's
 * ffmpeg passes, so the other branches can only be reached this way); every
 * other logo ffmpeg is the real one, so a logo really is made afterwards.
 */
type Spawn = { cmd: string; args: string[] };
const calls: Spawn[] = [];
let makeImage: "ok" | "fail" = "ok";
/** What the self-check's decode answers at each cap (kB; null = no cap): absent means it decodes; "timeout": killed at its time limit; else ffmpeg's stderr. */
let checkDecode = new Map<number | null, string>();

/** A PNG that is only its header: what decodePlan reads before ffmpeg runs. */
function pngHeader(w: number, h: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const c = Buffer.alloc(12 + data.length);
    c.writeUInt32BE(data.length, 0);
    c.write(type, 4, "latin1");
    data.copy(c, 8);
    c.writeUInt32BE(zlib.crc32(c.subarray(4, 8 + data.length)), 8 + data.length);
    return c;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 16;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IEND", Buffer.alloc(0))]);
}

const capOf = (script: string) => {
  const m = /^ulimit -v (\d+) && exec ffmpeg /.exec(script);
  return m ? Number(m[1]) : null;
};
const isCheckDecode = (c: Spawn) => c.cmd === "sh" && c.args.some((a) => a.includes(`${path.sep}logo-cap-check-`));
const isMakeImage = (c: Spawn) => c.cmd === "ffmpeg" && c.args.some((a) => a.startsWith("testsrc2="));

vi.mock("node:child_process", async (orig) => {
  const real = await orig<typeof import("node:child_process")>();
  const { promisify } = await import("node:util");
  const realAsync = promisify(real.execFile) as unknown as (...a: unknown[]) => Promise<unknown>;
  const execFile = (() => {
    throw new Error("logo.ts uses the promisified execFile only");
  }) as unknown as typeof real.execFile;
  Object.defineProperty(execFile, promisify.custom, {
    value: async (cmd: string, args: string[], opts: Record<string, unknown>) => {
      const c = { cmd, args };
      calls.push(c);
      if (cmd === "ffmpeg" && args[0] === "-version") return { stdout: "ffmpeg version 5.1.6-0+deb12u1 Copyright (c) 2000-2024 the FFmpeg developers\nbuilt with gcc 12\n", stderr: "" };
      if (isMakeImage(c)) {
        if (makeImage === "fail") throw Object.assign(new Error("Command failed: ffmpeg"), { code: 1, stderr: "[AVFilterGraph] No such filter: 'testsrc2'" });
        fs.writeFileSync(args[args.length - 1], pngHeader(5000, 5000));
        return { stdout: "", stderr: "" };
      }
      if (isCheckDecode(c)) {
        // A decode takes a moment: two callers at once overlap.
        await new Promise((r) => setTimeout(r, 30));
        const stderr = checkDecode.get(capOf(args[1]));
        if (stderr === "outside") throw Object.assign(new Error("Command failed: sh"), { killed: false, signal: "SIGKILL", stderr: Buffer.alloc(0) });
        if (stderr === "timeout") throw Object.assign(new Error("Command failed: sh"), { killed: true, signal: "SIGKILL", stderr: Buffer.alloc(0) });
        if (stderr) throw Object.assign(new Error(`Command failed: sh -c ${args[1]} ${args.slice(3).join(" ")}\n${stderr}`), { code: stderr.includes("ulimit") ? 2 : 1, stderr: Buffer.from(stderr) });
        return { stdout: Buffer.alloc(1024 * 1024 * 4), stderr: Buffer.alloc(0) };
      }
      return realAsync(cmd, args, opts); // every other logo ffmpeg: the real one
    },
  });
  return { ...real, execFile };
});

const alerts: OwnerAlert[] = [];
const ownerAlert = vi.fn(async (a: OwnerAlert) => {
  alerts.push(a);
  return "sent" as const;
});
vi.mock("../dentvid/ops.js", () => ({ ownerAlert: (a: OwnerAlert) => ownerAlert(a) }));

const { execFileSync } = await import("node:child_process");
const { logger } = await import("../logger.js");
const logo = await import("./logo.js");
const { boundedBrandingLogo } = await import("../steps/branding-logo.js");
const { checkLogoCap, logoFfmpegCapKb, readyLogo, _resetLogoCapCheck, LOGO_FFMPEG_VM_KB, LOGO_FFMPEG_RAISED_VM_KB, LOGO_CAP_CHECK_SIDE } = logo;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "logo-cap-test-"));
function realPng(name: string): Uint8Array {
  const f = path.join(dir, `${name}.png`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=white:s=240x90,drawbox=x=40:y=20:w=160:h=50:color=0x1A7F8C:t=fill", "-frames:v", "1", f]);
  return new Uint8Array(fs.readFileSync(f));
}
const work = () => fs.mkdtempSync(path.join(dir, "w-"));
/** The /bin/sh scripts of the logo ffmpeg runs that are not the self-check's. */
const logoScripts = () => calls.filter((c) => c.cmd === "sh" && !isCheckDecode(c)).map((c) => c.args[1]);

let info: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  _resetLogoCapCheck();
  calls.length = 0;
  alerts.length = 0;
  makeImage = "ok";
  checkDecode = new Map();
  ownerAlert.mockClear();
  info = vi.spyOn(logger, "info").mockImplementation(() => undefined);
  error = vi.spyOn(logger, "error").mockImplementation(() => undefined);
});

describe("the logo memory cap, proven on this machine before the first logo (review round 5)", () => {
  it("covers the largest logo any decode accepts (ClipForge branding, 25 MP)", async () => {
    const { BRANDING_MAX_MEGAPIXELS } = await import("../steps/branding-logo.js");
    expect(LOGO_CAP_CHECK_SIDE ** 2).toBeGreaterThanOrEqual(BRANDING_MAX_MEGAPIXELS * 1_000_000);
    expect(LOGO_CAP_CHECK_SIDE ** 2).toBeGreaterThanOrEqual(logo.MAX_LOGO_MEGAPIXELS * 1_000_000);
  });

  it("a job that decodes no logo never runs it", async () => {
    logo.imageHeader(realPng("header-only"));
    logo.sniffLogo(new Uint8Array([0x89, 0x50]));
    expect(calls).toEqual([]);
  });

  it("passes at the default cap: kept, logged once with the ffmpeg version, no alert, nothing left behind", async () => {
    const r = await checkLogoCap();
    expect(r).toMatchObject({ outcome: "default", capKb: LOGO_FFMPEG_VM_KB, ffmpeg: "ffmpeg version 5.1.6-0+deb12u1" });
    expect(logoFfmpegCapKb()).toBe(LOGO_FFMPEG_VM_KB);
    const decodes = calls.filter(isCheckDecode);
    expect(decodes.map((c) => capOf(c.args[1]))).toEqual([LOGO_FFMPEG_VM_KB]);
    // Exactly the production decode: the same flags readyLogo's decode passes.
    const args = decodes[0].args;
    for (const flag of ["-max_pixels", "-max_alloc", "-noautorotate", "-frames:v", "rawvideo"]) expect(args).toContain(flag);
    expect(args.join(" ")).toMatch(/premultiply=inplace=1,scale=1024:1024:flags=area/);
    const made = calls.find(isMakeImage)!;
    expect(made.args).toEqual(expect.arrayContaining(["-pix_fmt", "rgba64be", `testsrc2=s=${LOGO_CAP_CHECK_SIDE}x${LOGO_CAP_CHECK_SIDE}`]));
    expect(fs.existsSync(path.dirname(made.args[made.args.length - 1]))).toBe(false);
    expect(alerts).toEqual([]);
    expect(info).toHaveBeenCalledWith(expect.objectContaining({ ffmpeg: "ffmpeg version 5.1.6-0+deb12u1", outcome: "default" }), expect.stringContaining("cap proven"));
    expect(error).not.toHaveBeenCalled();
    // The logo that asked for it is made, under the default cap.
    expect((await readyLogo(realPng("a"), work())).ok).toBe(true);
    expect(logoScripts().length).toBeGreaterThan(0);
    for (const s of logoScripts()) expect(capOf(s)).toBe(LOGO_FFMPEG_VM_KB);
    // Cached: a second check runs nothing.
    calls.length = 0;
    expect(await checkLogoCap()).toBe(r);
    expect(calls).toEqual([]);
  });

  it("fails for memory at the default, passes at 2 GB: the cap is raised for the process, logged, and the owner alerted once", async () => {
    checkDecode.set(LOGO_FFMPEG_VM_KB, "[png @ 0x55d] Cannot allocate memory\nError while decoding stream #0:0");
    const r = await checkLogoCap();
    expect(r).toMatchObject({ outcome: "raised", capKb: LOGO_FFMPEG_RAISED_VM_KB, ffmpeg: "ffmpeg version 5.1.6-0+deb12u1" });
    expect(logoFfmpegCapKb()).toBe(LOGO_FFMPEG_RAISED_VM_KB);
    expect(calls.filter(isCheckDecode).map((c) => capOf(c.args[1]))).toEqual([LOGO_FFMPEG_VM_KB, LOGO_FFMPEG_RAISED_VM_KB]);
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ outcome: "raised", ffmpeg: "ffmpeg version 5.1.6-0+deb12u1", capKb: LOGO_FFMPEG_RAISED_VM_KB }), expect.any(String));
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ key: "logo_cap_calibration", severity: "warning" });
    const text = JSON.stringify(alerts[0]);
    expect(text).toMatch(/raised automatically to 2000 MB/);
    expect(text).toMatch(/ffmpeg version 5\.1\.6-0\+deb12u1/);
    // Every later logo ffmpeg runs under the raised cap, and the logo is made.
    expect((await readyLogo(realPng("b"), work())).ok).toBe(true);
    for (const s of logoScripts()) expect(capOf(s)).toBe(LOGO_FFMPEG_RAISED_VM_KB);
  });

  it("fails at both caps: the cap is off for the process (pixel and allocation limits and the time limit kept), the owner alerted, the logo still made", async () => {
    checkDecode.set(LOGO_FFMPEG_VM_KB, "Cannot allocate memory");
    checkDecode.set(LOGO_FFMPEG_RAISED_VM_KB, "ffmpeg: error while loading shared libraries: libavcodec.so.59: failed to map segment from shared object");
    const r = await checkLogoCap();
    expect(r).toMatchObject({ outcome: "disabled", capKb: null, cause: "memory" });
    expect(logoFfmpegCapKb()).toBeNull();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].key).toBe("logo_cap_calibration");
    expect(JSON.stringify(alerts[0])).toMatch(/ran out of memory at 2,000 MB too, so the cap is off for this worker process/);
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ outcome: "disabled" }), expect.any(String));
    // The clinic's logo (and a ClipForge branding logo) are still made: no cap, every other limit kept.
    const ready = await readyLogo(realPng("c"), work());
    expect(ready.ok).toBe(true);
    expect("file" in (await boundedBrandingLogo(realPng("d"), work()))).toBe(true);
    const runs = calls.filter((c) => c.cmd === "sh" && !isCheckDecode(c));
    expect(runs.length).toBeGreaterThan(0);
    for (const c of runs) {
      expect(c.args[1]).toBe('exec ffmpeg -nostdin -threads 1 -filter_threads 1 "$@"');
      if (c.args.includes("-i") && !c.args.includes("rawvideo")) expect(c.args).toContain("-max_alloc");
    }
  });

  it("an alert that cannot be sent changes nothing: the check resolves and logos are made", async () => {
    checkDecode.set(LOGO_FFMPEG_VM_KB, "Cannot allocate memory");
    ownerAlert.mockRejectedValueOnce(new Error("redis down"));
    await expect(checkLogoCap()).resolves.toMatchObject({ outcome: "raised" });
    expect((await readyLogo(realPng("e"), work())).ok).toBe(true);
  });

  it("the test image cannot be made: the default cap is kept, an error is logged, nothing crashes", async () => {
    makeImage = "fail";
    const r = await checkLogoCap();
    expect(r).toMatchObject({ outcome: "unchecked", capKb: LOGO_FFMPEG_VM_KB });
    expect(r.detail).toMatch(/test image could not be made/);
    expect(calls.filter(isCheckDecode)).toEqual([]);
    expect(alerts).toEqual([]);
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ outcome: "unchecked", ffmpeg: "ffmpeg version 5.1.6-0+deb12u1" }), expect.any(String));
    expect((await readyLogo(realPng("f"), work())).ok).toBe(true);
    for (const s of logoScripts()) expect(capOf(s)).toBe(LOGO_FFMPEG_VM_KB);
  });

  it("the test decode fails with an ordinary decoder error: not the cap's doing, the default kept and logged, no alert, no run without the cap", async () => {
    checkDecode.set(LOGO_FFMPEG_VM_KB, "[png @ 0x1] Invalid PNG signature");
    const r = await checkLogoCap();
    expect(r).toMatchObject({ outcome: "unchecked", capKb: LOGO_FFMPEG_VM_KB });
    expect(r.detail).toMatch(/Invalid PNG signature/);
    expect(r.detail).not.toMatch(/Command failed/);
    expect(calls.filter(isCheckDecode).map((c) => capOf(c.args[1]))).toEqual([LOGO_FFMPEG_VM_KB]);
    expect(alerts).toEqual([]);
    expect(error).toHaveBeenCalled();
  });

  for (const hiccup of ["timeout", "outside"] as const) {
    it(`a one-off ${hiccup === "timeout" ? "time-limit kill" : "kill from outside"} of the first decode: the default cap is kept (never switched off), no alert (review round 6, M1)`, async () => {
      checkDecode.set(LOGO_FFMPEG_VM_KB, hiccup);
      const r = await checkLogoCap();
      expect(r).toMatchObject({ outcome: "unchecked", capKb: LOGO_FFMPEG_VM_KB });
      expect(logoFfmpegCapKb()).toBe(LOGO_FFMPEG_VM_KB);
      expect(calls.filter(isCheckDecode).map((c) => capOf(c.args[1]))).toEqual([LOGO_FFMPEG_VM_KB]);
      expect(alerts).toEqual([]);
      expect(error).toHaveBeenCalledWith(expect.objectContaining({ outcome: "unchecked" }), expect.any(String));
    });
  }

  it("`ulimit -v` itself refused by the shell (sh exits 2): the decode passes without the cap, so the cap is off and the owner alerted; logos are made (review round 5, L4)", async () => {
    checkDecode.set(LOGO_FFMPEG_VM_KB, "sh: 1: ulimit: error setting limit (Operation not permitted)");
    const r = await checkLogoCap();
    expect(r).toMatchObject({ outcome: "disabled", capKb: null, cause: "cap" });
    expect(logoFfmpegCapKb()).toBeNull();
    expect(alerts).toHaveLength(1);
    const text = JSON.stringify(alerts[0]);
    expect(text).toMatch(/the cap itself cannot be set or used/);
    expect(text).toMatch(/error setting limit/);
    expect((await readyLogo(realPng("i"), work())).ok).toBe(true);
    for (const s of logoScripts()) expect(capOf(s)).toBeNull();
  });

  it("out of memory at the default, then a time-limit kill at 2 GB (not memory): the larger cap is kept, never switched off (review round 5, L4)", async () => {
    checkDecode.set(LOGO_FFMPEG_VM_KB, "Cannot allocate memory");
    checkDecode.set(LOGO_FFMPEG_RAISED_VM_KB, "timeout");
    const r = await checkLogoCap();
    expect(r).toMatchObject({ outcome: "raised", capKb: LOGO_FFMPEG_RAISED_VM_KB });
    expect(r.detail).toMatch(/failed for another reason: .*longer than/);
    expect(logoFfmpegCapKb()).toBe(LOGO_FFMPEG_RAISED_VM_KB);
    expect(alerts).toHaveLength(1);
  });

  it("two logo decodes at once run the check once, and both wait for its verdict", async () => {
    checkDecode.set(LOGO_FFMPEG_VM_KB, "Cannot allocate memory");
    const [a, b] = await Promise.all([readyLogo(realPng("g"), work()), readyLogo(realPng("h"), work())]);
    expect(a.ok && b.ok).toBe(true);
    expect(calls.filter((c) => c.cmd === "ffmpeg" && c.args[0] === "-version")).toHaveLength(1);
    expect(calls.filter(isMakeImage)).toHaveLength(1);
    expect(calls.filter(isCheckDecode)).toHaveLength(2); // the default, then 2 GB: once, not per caller
    expect(alerts).toHaveLength(1);
    // Neither decode ran before the verdict: all of their ffmpeg runs carry the raised cap.
    for (const s of logoScripts()) expect(capOf(s)).toBe(LOGO_FFMPEG_RAISED_VM_KB);
  });
});
