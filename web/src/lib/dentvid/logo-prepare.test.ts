import { describe, it, expect } from "vitest";
import { fitSize, imageSize, isAnimated, logoBlobOfUrl, MAX_SIDE, prepareLogo, sanitizeSvg, sizeSvg, sniffImage } from "./logo-prepare";
import { LOGO_TEXT, logoNotes, logoProblemText, logoQualityText } from "@/content/dentvideo-logo";
import { logoOrigin, normaliseLogo, removeBackground, visibleRect, visibleShare } from "@/remotion/logo-normalise";
import { readFileSync } from "node:fs";
import { LOCALES } from "@/content/dentvideo-locales";

type Px = [number, number, number, number];
function image(w: number, h: number, bg: Px, shapes: { x: number; y: number; w: number; h: number; c: Px }[] = []) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set(bg, i * 4);
  for (const s of shapes) for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) data.set(s.c, (y * w + x) * 4);
  return data;
}
const alphaAt = (d: Uint8ClampedArray, w: number, x: number, y: number) => d[(y * w + x) * 4 + 3];
const bytes = (...v: (number | string)[]) => new Uint8Array(v.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));

describe("sniffImage: what a file is, from its bytes, whatever its name", () => {
  it("knows the formats clinics upload", () => {
    expect(sniffImage(bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, 0, 0))).toBe("png");
    expect(sniffImage(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpeg");
    expect(sniffImage(bytes("RIFF", 0, 0, 0, 0, "WEBPVP8 "))).toBe("webp");
    expect(sniffImage(bytes("GIF89a", 1, 0))).toBe("gif");
    expect(sniffImage(bytes(0, 0, 0, 0x18, "ftypheic", 0, 0, 0, 0))).toBe("heic");
    expect(sniffImage(bytes(0, 0, 0, 0x18, "ftypmif1", 0, 0, 0, 0))).toBe("heic");
    expect(sniffImage(bytes(0, 0, 0, 0x18, "ftypavif", 0, 0, 0, 0))).toBe("avif");
    expect(sniffImage(new TextEncoder().encode('﻿<?xml version="1.0"?>\n<!-- x -->\n<svg viewBox="0 0 1 1"/>'))).toBe("svg");
  });
  it("refuses a PDF or a text file renamed .png", () => {
    expect(sniffImage(bytes("%PDF-1.4\n"))).toBe("pdf");
    expect(sniffImage(new TextEncoder().encode("hello, this is not an image"))).toBe("unknown");
    expect(sniffImage(new TextEncoder().encode("<html><body>not svg</body></html>"))).toBe("unknown");
    expect(sniffImage(new Uint8Array())).toBe("unknown");
  });
  it("tells an animated GIF from a still one", () => {
    const frame = [0x21, 0xf9, 4, 0, 0, 0, 0, 0, 0x2c];
    expect(isAnimated(bytes("GIF89a", ...frame), "gif")).toBe(false);
    expect(isAnimated(bytes("GIF89a", ...frame, ...frame), "gif")).toBe(true);
    expect(isAnimated(bytes(0x89, "PNG", 0, 0, 0, 0, "acTL"), "png")).toBe(true);
  });
});

describe("sanitizeSvg (security): nothing in an SVG logo can run or reach out", () => {
  const evil = `<?xml version="1.0"?>
<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd"><!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;">]>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="400" height="200" onload="steal()" ONCLICK='x()'>
<script>window.__pwned=2;</script><svg:script>bad()</svg:script><script href="https://evil.example/a.js"/>
<image href="https://evil.example/track.png"/><image xlink:href="//evil.example/t2.png"/>
<image href="data:image/png;base64,iVBORw0KGgo="/>
<foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="p()"/></div></foreignObject>
<a href="javascript:alert(1)"><circle cx="100" cy="100" r="80" fill="url(#g)"/></a>
<use href="#g"/><use href="https://evil.example/sprite.svg#a"/>
<set attributeName="href" to="javascript:alert(2)"/><animate attributeName="href" values="javascript:alert(3)"/>
<style>@import url("https://evil.example/s.css"); circle{fill:url(https://evil.example/p#x)}</style>
<rect style="fill:url('http://evil.example/q')"/>
<iframe src="https://evil.example"></iframe><embed src="x"/>
<text>&xxe;&lol2;Evil &amp; co</text>
</svg>`;
  const clean = sanitizeSvg(evil)!;

  it("keeps a drawable svg", () => {
    expect(clean).toMatch(/<svg[\s>]/);
    expect(clean).toContain("<circle");
    expect(clean).toContain("Evil &amp; co");
  });
  it("removes scripts, handlers and embedded documents", () => {
    expect(clean).not.toMatch(/<(\w+:)?script/i);
    expect(clean).not.toMatch(/\son\w+\s*=/i);
    expect(clean).not.toMatch(/foreignObject|<iframe|<embed|<set\b|<animate/i);
    expect(clean).not.toMatch(/javascript:/i);
  });
  it("removes every external reference (no tracking pixel, no file read)", () => {
    expect(clean).not.toMatch(/evil\.example/);
    expect(clean).not.toMatch(/@import/);
    expect(clean).not.toMatch(/file:\/\/|passwd|ENTITY|DOCTYPE/);
    // Same-document references and inline raster data are kept.
    expect(clean).toContain('href="#g"');
    expect(clean).toContain("url(#g)");
    expect(clean).toContain("data:image/png;base64");
  });
  it("does not expand nested entities (no billion laughs)", () => {
    expect(clean).not.toContain("lollol");
  });
  it("inlines plain entities from an Illustrator export", () => {
    const ai = `<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x" [<!ENTITY ns_svg "http://www.w3.org/2000/svg">]><svg xmlns="&ns_svg;"><rect width="1" height="1"/></svg>`;
    expect(sanitizeSvg(ai)).toBe('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>');
  });
  it("refuses markup with no svg left to draw", () => {
    expect(sanitizeSvg("<html><script>x()</script></html>")).toBeNull();
  });
  it("is quick on hostile input (no catastrophic backtracking)", () => {
    const t = performance.now();
    sanitizeSvg("<svg>" + "<script ".repeat(20000) + "on".repeat(20000) + "=".repeat(5000) + "url(".repeat(20000));
    expect(performance.now() - t).toBeLessThan(1500);
  });
  it("is sized to rasterise sharply, keeping its proportions", () => {
    expect(sizeSvg('<svg viewBox="0 0 400 200"><g/></svg>')).toMatchObject({ width: MAX_SIDE, height: MAX_SIDE / 2 });
    const s = sizeSvg('<svg width="40px" height="80"><g/></svg>');
    expect(s).toMatchObject({ width: 512, height: 1024 });
    expect(s.svg).toContain('viewBox="0 0 40 80"');
    expect(sizeSvg("<svg><g/></svg>")).toMatchObject({ width: 1024, height: 512 });
  });
});

/**
 * The background removal the browser and the worker share
 * (remotion/logo-normalise.ts, mirrored from the worker), on the cases the
 * old white-only knock-out was tested on, plus colours other than white.
 */
describe("removeBackground: a JPEG logo on paper or a coloured box", () => {
  const W: Px = [255, 255, 255, 255];
  const BLUE: Px = [11, 94, 168, 255];
  const rgba = (data: Uint8ClampedArray, w: number, h: number) => ({ width: w, height: h, data });

  it("removes the white connected to the border and keeps the white inside the mark", () => {
    // A blue ring with a white centre, on white paper.
    const d = image(40, 40, W, [
      { x: 10, y: 10, w: 20, h: 20, c: BLUE },
      { x: 17, y: 17, w: 6, h: 6, c: W },
    ]);
    expect(removeBackground(rgba(d, 40, 40), [255, 255, 255], 0)).toBeGreaterThan(0);
    expect(alphaAt(d, 40, 0, 0)).toBe(0);
    expect(alphaAt(d, 40, 5, 30)).toBe(0);
    expect(alphaAt(d, 40, 12, 12)).toBe(255); // the mark
    expect(alphaAt(d, 40, 20, 20)).toBe(255); // the white inside it stays
    expect(visibleRect(rgba(d, 40, 40))).toEqual({ x: 10, y: 10, w: 20, h: 20 });
  });

  it("treats off-white paper and JPEG noise as background", () => {
    const d = image(30, 30, [246, 244, 241, 255], [{ x: 10, y: 10, w: 10, h: 10, c: BLUE }]);
    d.set([236, 240, 233, 255], (2 * 30 + 3) * 4);
    expect(removeBackground(rgba(d, 30, 30), [246, 244, 241], 2)).toBeGreaterThan(0);
    expect(alphaAt(d, 30, 3, 2)).toBe(0);
    expect(alphaAt(d, 30, 0, 0)).toBe(0);
  });

  it("keeps an anti-aliased edge soft, un-blended from the background", () => {
    const d = image(20, 20, W, [
      { x: 5, y: 5, w: 10, h: 10, c: [0, 0, 0, 255] },
      { x: 4, y: 5, w: 1, h: 10, c: [128, 128, 128, 255] },
    ]);
    removeBackground(rgba(d, 20, 20), [255, 255, 255], 0);
    const i = (5 * 20 + 4) * 4;
    expect(d[i + 3]).toBeGreaterThan(110);
    expect(d[i + 3]).toBeLessThan(145);
    expect(d[i]).toBeLessThan(10); // its colour is the black of the mark, half transparent
  });

  it("removes a coloured box too, without a halo of its colour", () => {
    const TEAL: Px = [15, 92, 92, 255];
    const d = image(20, 20, TEAL, [
      { x: 5, y: 5, w: 10, h: 10, c: W },
      { x: 4, y: 5, w: 1, h: 10, c: [135, 173, 173, 255] }, // half teal, half white
    ]);
    expect(removeBackground(rgba(d, 20, 20), [15, 92, 92], 0)).toBeGreaterThan(0);
    const i = (5 * 20 + 4) * 4;
    expect(d[i + 3]).toBeGreaterThan(110);
    expect(d[i + 3]).toBeLessThan(145);
    expect(d[i + 1]).toBeGreaterThan(240); // white, half transparent: not teal-tinted
    expect(alphaAt(d, 20, 0, 0)).toBe(0);
  });

  it("refuses a white-on-white image (nothing would be left)", () => {
    const blank = image(20, 20, W);
    const before = blank.slice();
    expect(removeBackground(rgba(blank, 20, 20), [255, 255, 255], 0)).toBe(0);
    expect(blank).toEqual(before);
  });

  it("does not flood through a mark that touches the border only partly", () => {
    // A frame logo: border mostly white, a dark bar along one edge.
    const d = image(50, 50, W, [{ x: 0, y: 20, w: 50, h: 3, c: BLUE }]);
    expect(removeBackground(rgba(d, 50, 50), [255, 255, 255], 0)).toBeGreaterThan(0);
    expect(alphaAt(d, 50, 25, 21)).toBe(255);
    expect(visibleShare(rgba(d, 50, 50))).toBeGreaterThan(0.05);
  });

  it("the whole pipeline leaves a transparent logo's pixels and a blue-on-white logo's mark intact", () => {
    const clear = image(60, 30, [0, 0, 0, 0], [{ x: 5, y: 5, w: 50, h: 20, c: BLUE }]);
    const r = normaliseLogo(rgba(clear, 60, 30));
    expect(r.quality.fixes).not.toContain("background-removed");
    const paper = image(60, 30, W, [{ x: 5, y: 5, w: 50, h: 20, c: BLUE }]);
    const p = normaliseLogo(rgba(paper, 60, 30));
    expect(p.quality.fixes).toContain("background-removed");
    expect(p.style.treatment).toBe("light");
  });
});

describe("imageSize: the size in the header, so a huge export is decoded small", () => {
  it("reads PNG, GIF and JPEG headers", () => {
    const png = bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, "IHDR", 0, 0, 0x17, 0x70, 0, 0, 0x01, 0x2c);
    expect(imageSize(png, "png")).toEqual({ width: 6000, height: 300 });
    expect(imageSize(bytes("GIF89a", 0x2c, 0x01, 0x64, 0), "gif")).toEqual({ width: 300, height: 100 });
    // SOI, an APP0 segment of 16 bytes, then SOF0: precision 8, height 4000, width 6000.
    const app0 = [0xff, 0xe0, 0, 16, ...new Array(14).fill(0)];
    const jpeg = bytes(0xff, 0xd8, ...app0, 0xff, 0xc0, 0, 17, 8, 0x0f, 0xa0, 0x17, 0x70, 3);
    expect(imageSize(jpeg, "jpeg")).toEqual({ width: 6000, height: 4000 });
  });
  it("gives up quietly on a broken header", () => {
    expect(imageSize(bytes(0xff, 0xd8, 0x00, 0x00, 0, 0, 0, 0, 0, 0, 0, 0), "jpeg")).toBeNull();
    expect(imageSize(bytes(0x89, "PNG"), "png")).toBeNull();
  });
});

describe("sizes", () => {
  it("scales a 6000 px export down and never enlarges a 64 px favicon", () => {
    expect(fitSize(6000, 6000)).toEqual({ width: 1024, height: 1024 });
    expect(fitSize(3000, 260)).toEqual({ width: 1024, height: 89 });
    expect(fitSize(64, 64)).toEqual({ width: 64, height: 64 });
  });
});

describe("prepareLogo refuses before decoding anything", () => {
  it("a file over the input limit", async () => {
    const big = { size: 26 * 1024 * 1024, name: "x.png" } as Blob & { name: string };
    expect(await prepareLogo(big)).toEqual({ ok: false, problem: "too-big" });
  });
  it("an empty file, a PDF and a renamed text file", async () => {
    expect(await prepareLogo(new Blob([]))).toEqual({ ok: false, problem: "empty" });
    expect(await prepareLogo(new Blob(["%PDF-1.4 hello"]))).toMatchObject({ ok: false, problem: "not-an-image", type: "pdf" });
    expect(await prepareLogo(new Blob(["just some notes"]))).toMatchObject({ ok: false, problem: "not-an-image" });
  });
});

describe("logo messages in every language", () => {
  it("has every message, filled, in each locale", () => {
    for (const l of LOCALES) {
      const t = LOGO_TEXT[l];
      for (const [k, v] of Object.entries(t)) expect(v.trim(), `${l}.${k}`).not.toBe("");
      expect(logoProblemText(t, "too-big", 25)).toContain("25");
      expect(logoProblemText(t, "heic")).toMatch(/HEIC/);
      expect(logoNotes(t, { small: true, animated: true, sourceWidth: 64, sourceHeight: 48 }).join(" ")).toMatch(/64×48/);
      expect(logoNotes(t, { small: false, animated: false, sourceWidth: 900, sourceHeight: 900 })).toEqual([]);
    }
  });
  it("words a logo's score with one hint and its fixes, in every language", () => {
    for (const l of LOCALES) {
      const t = LOGO_TEXT[l];
      const great = logoQualityText(t, { score: 96, grade: "great", reasons: [], fixes: ["trimmed"] });
      expect(great.score).toContain("96");
      expect(great.hint).toBe(t.great);
      expect(great.fixes).toEqual([t.fixTrim]);
      const photo = logoQualityText(t, { score: 38, grade: "poor", reasons: ["photo", "blurry"], fixes: ["badge", "plate"] });
      expect(photo.hint).toBe(`${t.poor} ${t.photo}`);
      expect(photo.fixes).toEqual([t.fixBadge, t.fixPlate]);
      const soft = logoQualityText(t, { score: 60, grade: "fair", reasons: ["low-resolution", "blurry"], fixes: ["background-removed", "trimmed"] });
      expect(soft.hint).toBe(`${t.fair} ${t.lowRes}`);
      expect(soft.fixes).toEqual([t.fixBackground]);
    }
  });
  it("is not English in the other languages", () => {
    for (const l of LOCALES.filter((x) => x !== "en")) {
      for (const k of ["cleaned", "useOriginal", "useCleaned", "great", "fair", "poor", "photo", "blurry", "lowRes", "fixBackground"] as const)
        expect(LOGO_TEXT[l][k], `${l}.${k}`).not.toBe(LOGO_TEXT.en[k]);
      expect(LOGO_TEXT[l].retry, l).not.toBe(LOGO_TEXT.en.retry);
    }
  });
});

// Review round 4 (KM-100): the browser and the worker read a file's origin from the same bytes.
describe("the file's origin in the browser, as the worker reads it", () => {
  const webp = new Uint8Array(readFileSync(new URL("../../../../worker/test-fixtures/logo/p-v01-camera.webp", import.meta.url)));
  it("a WebP's EXIF chunk after the image data is found: the whole file is read, not its head", () => {
    expect(logoOrigin(webp)).toEqual({ format: "webp", camera: "exif" });
    // What reading the first 128 KB (round 3) missed: the chunk sits at the end of a 180 KB file.
    expect(logoOrigin(webp.subarray(0, 1 << 17)).camera).toBeUndefined();
    expect(readFileSync(new URL("./logo-prepare.ts", import.meta.url), "utf8")).toMatch(/logoOrigin\(new Uint8Array\(await file\.arrayBuffer\(\)\)\)/);
  });
  it("a logo read by URL is downloaded once: a brand colour change re-runs the pipeline, not the download", async () => {
    let calls = 0;
    const get = (async () => {
      calls++;
      return new Response(webp);
    }) as unknown as typeof fetch;
    const a = await logoBlobOfUrl("blob:test-once", get);
    const b = await logoBlobOfUrl("blob:test-once", get);
    expect(calls).toBe(1);
    expect(a).toBe(b);
    expect(logoOrigin(new Uint8Array(await a!.arrayBuffer()))).toEqual({ format: "webp", camera: "exif" });
    // A failed download is not kept: the next call tries again.
    const failing = (async () => {
      calls++;
      return new Response("", { status: 404 });
    }) as unknown as typeof fetch;
    expect(await logoBlobOfUrl("blob:test-fail", failing)).toBeUndefined();
    await new Promise((r) => setTimeout(r, 0));
    expect(await logoBlobOfUrl("blob:test-fail", get)).toBeDefined();
  });
});
