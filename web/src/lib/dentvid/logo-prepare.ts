/**
 * A clinic's logo, made ready the moment it is chosen — in the browser, at no
 * cost, before the live preview draws it and before it is uploaded.
 *
 * Clinics upload whatever they have: a 6000 px export, a JPEG with a white
 * box around the mark, an SVG from their designer, an iPhone HEIC, an
 * animated GIF, a CMYK print file, a 64 px favicon. The videos only ever
 * need a clean, reasonably sized PNG. So every logo is decoded once,
 * scaled to at most {@link MAX_SIDE} px and run through the logo pipeline
 * shared with the worker (remotion/logo-normalise.ts, mirrored from
 * worker/src/remotion): a solid or near-solid background of any colour is
 * removed (only what is connected to the border: the white inside an emblem
 * stays), a photo of a sign is cropped to the sign or made a badge, margins
 * are trimmed, the plate is chosen for contrast, and the logo is scored
 * 0–100 with its reasons. The clinic sees the before and after and can keep
 * its original instead. The chosen file is what the preview shows AND what
 * is uploaded (with the original kept beside it), so the worker renders
 * exactly what the clinic saw (worker/src/dental/logo.ts reads the same file).
 *
 * SVG is never stored or put in a video: it is rasterised here, through an
 * <img> (where browsers run no script and fetch nothing), after a
 * belt-and-braces clean-up of the markup ({@link sanitizeSvg}).
 *
 * The pixel steps are pure functions over RGBA arrays, tested in
 * logo-prepare.test.ts; only {@link prepareLogo} needs a browser.
 */

import type { LogoQuality } from "@/remotion/logo-normalise";
import type { LogoStyle } from "@/remotion/logo-style";

/** Longest side of the prepared logo. The sign-off draws it at most 600 px wide at 1080, so 1024 stays sharp on retina. */
export const MAX_SIDE = 1024;
/** Files larger than this are not even read (a phone would struggle; no logo is this big). */
export const MAX_INPUT_BYTES = 25 * 1024 * 1024;
/** Below this longest side a logo will look soft in the videos: the clinic is told, not stopped. */
export const SMALL_SIDE = 200;
/** What the server accepts (storage-quota LOGO_MAX_BYTES). */
const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
/** Room left under the limit for the decision written into the PNG (logo-marker.ts adds about 90 bytes). */
const MARKER_ROOM = 256;

export type SniffedType = "png" | "jpeg" | "webp" | "gif" | "svg" | "heic" | "avif" | "bmp" | "pdf" | "unknown";

/** What the file really is, from its first bytes — never from its name. */
export function sniffImage(b: Uint8Array): SniffedType {
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  const ascii = (i: number, s: string) => [...s].every((ch, k) => b[i + k] === ch.charCodeAt(0));
  if (b.length >= 8 && at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (b.length >= 3 && at(0, 0xff, 0xd8, 0xff)) return "jpeg";
  if (b.length >= 12 && ascii(0, "RIFF") && ascii(8, "WEBP")) return "webp";
  if (b.length >= 6 && (ascii(0, "GIF87a") || ascii(0, "GIF89a"))) return "gif";
  if (b.length >= 2 && ascii(0, "BM")) return "bmp";
  if (b.length >= 5 && ascii(0, "%PDF-")) return "pdf";
  if (b.length >= 12 && ascii(4, "ftyp")) {
    const brand = String.fromCharCode(...b.subarray(8, 12));
    if (/^(avif|avis)$/.test(brand)) return "avif";
    if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand)) return "heic";
  }
  // Text: an SVG, possibly after a BOM, an XML declaration, comments or a doctype.
  const head = new TextDecoder().decode(b.subarray(0, Math.min(b.length, 4096))).replace(/^﻿/, "").trimStart();
  if (/^</.test(head) && /<svg[\s>]/i.test(head)) return "svg";
  return "unknown";
}

/** An animated GIF, APNG or animated WebP: only its first frame is used. */
export function isAnimated(b: Uint8Array, type: SniffedType): boolean {
  if (type === "gif") {
    // Count image descriptors (0x2C) that follow a graphic control extension (0x21 0xF9).
    let frames = 0;
    for (let i = 0; i + 1 < b.length && frames < 2; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9) frames++;
    return frames > 1;
  }
  const find = (s: string) => {
    const codes = [...s].map((c) => c.charCodeAt(0));
    const end = Math.min(b.length, 1 << 16);
    for (let i = 0; i + codes.length <= end; i++) if (codes.every((c, k) => b[i + k] === c)) return true;
    return false;
  };
  if (type === "png") return find("acTL");
  if (type === "webp") return find("ANIM");
  return false;
}

/**
 * The pixel size written in a PNG, GIF, JPEG or WebP header (null when it is
 * not there): a huge file can then be decoded straight to a smaller size.
 */
export function imageSize(b: Uint8Array, type: SniffedType): { width: number; height: number } | null {
  const u16be = (i: number) => (b[i] << 8) | b[i + 1];
  const u16le = (i: number) => b[i] | (b[i + 1] << 8);
  const u32be = (i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  const ok = (width: number, height: number) => (width > 0 && height > 0 ? { width, height } : null);
  if (type === "png" && b.length >= 24) return ok(u32be(16), u32be(20));
  if (type === "gif" && b.length >= 10) return ok(u16le(6), u16le(8));
  if (type === "webp" && b.length >= 30) {
    const chunk = String.fromCharCode(...b.subarray(12, 16));
    if (chunk === "VP8 ") return ok(u16le(26) & 0x3fff, u16le(28) & 0x3fff);
    if (chunk === "VP8L") return ok(1 + (u16le(21) & 0x3fff), 1 + (((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)) & 0x3fff));
    if (chunk === "VP8X") return ok(1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16)));
    return null;
  }
  if (type === "jpeg") {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1];
      if (m === 0xff) {
        i++;
        continue;
      }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return ok(u16be(i + 7), u16be(i + 5));
      if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) {
        i += 2;
        continue;
      }
      i += 2 + u16be(i + 2);
    }
  }
  return null;
}

// MARK: - SVG

/** No logo's markup is this long; past it the SVG is refused rather than cleaned. */
const MAX_SVG_CHARS = 5_000_000;

/**
 * Removes every <tag>…</tag> and <tag/> (any namespace prefix), in one pass
 * over the text: an opening tag whose closing tag never comes takes the rest
 * of the document with it. (A lazy regex here was quadratic on hostile input:
 * 20 000 unclosed "<script " took ten seconds.)
 */
function dropElements(s: string, tag: string): string {
  const open = new RegExp(`<(?:[\\w-]+:)?${tag}(?=[\\s/>])`, "gi");
  const close = new RegExp(`</(?:[\\w-]+:)?${tag}\\s*>`, "gi");
  let out = "";
  let from = 0;
  for (;;) {
    open.lastIndex = from;
    const m = open.exec(s);
    if (!m) return out + s.slice(from);
    out += s.slice(from, m.index);
    const gt = s.indexOf(">", m.index);
    if (gt < 0) return out;
    if (s[gt - 1] === "/") {
      from = gt + 1;
      continue;
    }
    close.lastIndex = gt + 1;
    const c = close.exec(s);
    if (!c) return out;
    from = c.index + c[0].length;
  }
}

const XML_ENTITIES = new Set(["amp", "lt", "gt", "quot", "apos"]);
const DANGEROUS_ELEMENTS = ["script", "foreignObject", "iframe", "object", "embed", "audio", "video", "canvas", "handler", "listener", "animate", "animateMotion", "animateTransform", "set"];

/**
 * Cleans an SVG's markup before it is rasterised. Defence in depth: the SVG
 * is only ever drawn through an <img> (browsers run no script and load no
 * external resource there) and immediately turned into PNG pixels, so even a
 * markup trick that slipped past this would have nothing to run in.
 *
 * - the doctype goes; its internal entities are inlined only when they are
 *   plain text (no nesting: no "billion laughs"), external ones become empty
 * - script, foreignObject, embedded documents, animation (which can rewrite
 *   attributes) and <use> (which can point at other files) are removed
 * - on* handlers, javascript: and any non-local href, external url(...) and
 *   @import are removed
 *
 * Returns null when there is no <svg> element left to draw.
 */
export function sanitizeSvg(input: string): string | null {
  let s = input.replace(/^﻿/, "");
  // Entities from the internal subset (Illustrator declares its namespaces this way).
  const entities = new Map<string, string>();
  const doctype = s.match(/<!DOCTYPE[^[>]*(\[[\s\S]*?\])?\s*>/i);
  if (doctype) {
    for (const m of (doctype[1] ?? "").matchAll(/<!ENTITY\s+([\w.-]+)\s+(SYSTEM|PUBLIC)?\s*("[^"]*"|'[^']*')/g)) {
      const value = m[3].slice(1, -1);
      entities.set(m[1], m[2] || /[&<%]/.test(value) ? "" : value);
    }
    s = s.replace(doctype[0], "");
  }
  s = s.replace(/<!ENTITY[\s\S]*?>/gi, "").replace(/<\?xml-stylesheet[\s\S]*?\?>/gi, "");
  s = s.replace(/&([A-Za-z_][\w.-]*);/g, (all, name: string) => (XML_ENTITIES.has(name) ? all : entities.get(name) ?? ""));
  s = s.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, (m) => (/<\/?script|javascript:|@import|url\(/i.test(m) ? "" : m));
  for (const tag of DANGEROUS_ELEMENTS) s = dropElements(s, tag);
  // Event handlers, in any quoting.
  s = s.replace(/\s(?:[\w-]+:)?on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  // Links: only same-document references (#id) and inline raster data stay.
  s = s.replace(/\s((?:xlink:)?href|src)\s*=\s*("([^"]*)"|'([^']*)'|[^\s>]+)/gi, (all, _attr: string, _q: string, d?: string, single?: string) => {
    const v = (d ?? single ?? _q).trim();
    return /^#[\w.-]*$/.test(v) || /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]*$/i.test(v) ? all : "";
  });
  s = s.replace(/@import[^;]*;?/gi, "");
  s = s.replace(/url\(([^)]{0,2048})\)/gi, (all, v: string) => (/^\s*(['"]?)#[\w.-]+\1\s*$/.test(v) ? all : "none"));
  s = s.replace(/javascript:/gi, "");
  return /<svg[\s>]/i.test(s) ? s : null;
}

/**
 * The size an SVG is rasterised at: its own width/height (or viewBox)
 * scaled so the longest side is `side` — an SVG is sharp at any size.
 * Writes that size onto the root element, so the browser draws it there.
 */
export function sizeSvg(svg: string, side = MAX_SIDE): { svg: string; width: number; height: number } {
  const root = svg.match(/<svg\b[^>]*>/i)?.[0] ?? "";
  const num = (name: string) => {
    const m = root.match(new RegExp(`\\s${name}\\s*=\\s*["']?\\s*([\\d.]+)(px)?\\s*["']?`, "i"));
    return m ? parseFloat(m[1]) : NaN;
  };
  const vb = root.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  let w = num("width");
  let h = num("height");
  if (!(w > 0 && h > 0) && vb) [w, h] = [parseFloat(vb[1]), parseFloat(vb[2])];
  if (!(w > 0 && h > 0)) [w, h] = [300, 150];
  const k = side / Math.max(w, h);
  const width = Math.max(1, Math.round(w * k));
  const height = Math.max(1, Math.round(h * k));
  let next = root.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  if (!vb && Number.isFinite(num("width")) && Number.isFinite(num("height"))) next = next.replace(/<svg\b/i, `<svg viewBox="0 0 ${num("width")} ${num("height")}"`);
  next = next.replace(/<svg\b/i, `<svg width="${width}" height="${height}"`);
  return { svg: root ? svg.replace(root, next) : svg, width, height };
}

// MARK: - Pixels

/** The size a source is drawn at: longest side at most `side`, never enlarged. */
export function fitSize(width: number, height: number, side = MAX_SIDE): { width: number; height: number } {
  const k = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

// MARK: - In the browser

export type LogoProblem = "too-big" | "heic" | "not-an-image" | "unreadable" | "empty";

export type PreparedLogo = {
  ok: true;
  /** The PNG to preview and upload: the cleaned logo (or the file as it was, when nothing needed doing). */
  file: File;
  /** The clinic's own file as decoded, when the cleaned one differs (it can choose it). Encoded on request. */
  original?: () => Promise<File | null>;
  width: number;
  height: number;
  /** The source's own size, before scaling. */
  sourceWidth: number;
  sourceHeight: number;
  /** The pipeline changed what is drawn (background removed, cropped, trimmed). */
  cleaned: boolean;
  /** Small source: it will look soft. */
  small: boolean;
  /** An animation: its first frame is used. */
  animated: boolean;
  type: SniffedType;
  /** Score, reasons, fixes and the plate decision of the cleaned logo (mode "cleaned"): stored with it, final. */
  quality: LogoQuality;
  /** How the videos draw the cleaned logo. */
  style: LogoStyle;
  /**
   * The same measured on the original as it is (mode "original"), stored if the clinic keeps it.
   * Measured on request (the clinic chose "Use my original file"): one pipeline pass at choice time.
   */
  measureOriginal: () => { quality: LogoQuality; style: LogoStyle };
};

export type LogoRefusal = { ok: false; problem: LogoProblem; type?: SniffedType };

type Source = { draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; width: number; height: number; close: () => void };

async function svgSource(file: Blob): Promise<Source | null> {
  const clean = sanitizeSvg(await file.text());
  if (!clean) return null;
  const sized = sizeSvg(clean);
  const url = URL.createObjectURL(new Blob([sized.svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h), width: sized.width, height: sized.height, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

async function rasterSource(file: Blob, known: { width: number; height: number } | null): Promise<Source | null> {
  try {
    // First frame of an animation; CMYK and EXIF orientation are handled by the decoder.
    // A huge export is decoded straight to about the size we keep (a JPEG at a fraction of the
    // work): only the width is given, so the decoder keeps the proportions whatever the orientation.
    const big = known && Math.max(known.width, known.height) > MAX_SIDE * 1.5;
    const opts = { imageOrientation: "from-image", ...(big ? { resizeWidth: Math.round((known.width * MAX_SIDE * 1.5) / Math.max(known.width, known.height)), resizeQuality: "high" } : {}) };
    const bitmap = await createImageBitmap(file, opts as ImageBitmapOptions);
    if (!bitmap.width || !bitmap.height) return null;
    return { draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h), width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    // Older browsers without createImageBitmap(Blob) support for this type: through an <img>.
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (!img.naturalWidth || !img.naturalHeight) return null;
      return { draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h), width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
    } catch {
      URL.revokeObjectURL(url);
      return null;
    }
  }
}

function canvas(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  return ctx ? { c, ctx } : null;
}

const toPng = (c: HTMLCanvasElement) => new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));

async function encode(data: ImageData, name: string): Promise<{ file: File; width: number; height: number } | null> {
  // Usually well under the upload limit; a photographic logo at 1024 may not be.
  for (const side of [MAX_SIDE, 768, 512]) {
    const box = fitSize(data.width, data.height, side);
    const full = canvas(data.width, data.height);
    if (!full) return null;
    full.ctx.putImageData(data, 0, 0);
    let out = full.c;
    if (box.width !== data.width) {
      const small = canvas(box.width, box.height);
      if (!small) return null;
      small.ctx.imageSmoothingQuality = "high";
      small.ctx.drawImage(full.c, 0, 0, box.width, box.height);
      out = small.c;
    }
    const blob = await toPng(out);
    if (!blob) return null;
    if (blob.size <= UPLOAD_MAX_BYTES - MARKER_ROOM) return { file: new File([blob], name, { type: "image/png" }), width: box.width, height: box.height };
  }
  return null;
}

const FILE_TYPES: Partial<Record<SniffedType, [string, string]>> = { png: ["image/png", "png"], jpeg: ["image/jpeg", "jpg"], webp: ["image/webp", "webp"] };

/**
 * Decodes, scales, cleans and re-encodes a chosen logo (see the module
 * comment). Resolves a refusal with the reason, never throws.
 */
export async function prepareLogo(file: Blob & { name?: string }, opts: { brandColor?: string } = {}): Promise<PreparedLogo | LogoRefusal> {
  if (file.size > MAX_INPUT_BYTES) return { ok: false, problem: "too-big" };
  if (file.size === 0) return { ok: false, problem: "empty" };
  let type: SniffedType = "unknown";
  let head = new Uint8Array();
  try {
    head = new Uint8Array(await file.slice(0, 1 << 16).arrayBuffer());
    type = sniffImage(head);
  } catch {
    return { ok: false, problem: "unreadable" };
  }
  if (type === "pdf") return { ok: false, problem: "not-an-image", type };
  if (type === "unknown") return { ok: false, problem: "not-an-image", type };
  const known = imageSize(head, type);
  const source = type === "svg" ? await svgSource(file) : await rasterSource(file, known);
  if (!source) return { ok: false, problem: type === "heic" ? "heic" : "unreadable", type };
  try {
    const size = fitSize(source.width, source.height);
    const c = canvas(size.width, size.height);
    if (!c) return { ok: false, problem: "unreadable", type };
    c.ctx.imageSmoothingQuality = "high";
    source.draw(c.ctx, size.width, size.height);
    let img: ImageData;
    try {
      img = c.ctx.getImageData(0, 0, size.width, size.height);
    } catch {
      return { ok: false, problem: "unreadable", type }; // a tainted canvas
    }
    const base = (file.name ?? "logo").replace(/\.[^.]+$/, "").slice(0, 60) || "logo";
    const [srcW, srcH] = known ? [known.width, known.height] : [source.width, source.height];
    const animated = isAnimated(head, type);
    // The pipeline (its own chunk, fetched on the first logo) runs on the main thread. Measured on a
    // server CPU (2026-12-03): 0.05-0.5 s for a plain or designed file, 0.5-1.2 s for a photographed
    // print; a phone is several times slower, so the page can stall for seconds. Let the spinner paint first.
    const [{ normaliseLogo, logoOrigin }, { withLogoDecision }] = await Promise.all([import("@/remotion/logo-normalise"), import("@/remotion/logo-marker")]);
    await new Promise((r) => setTimeout(r, 0));
    const rgba = { width: img.width, height: img.height, data: img.data };
    /**
     * The decision written into the PNG (remotion/logo-marker.ts): the file is self-describing, so the
     * worker draws it exactly so even when the database's copy of the decision is missing.
     */
    const mark = async (f: File, mode: "cleaned" | "original", st: LogoStyle): Promise<File> => {
      if (f.type !== "image/png") return f;
      const bytes = withLogoDecision(new Uint8Array(await f.arrayBuffer()), { v: 1, mode, treatment: st.treatment, ...(st.plate ? { plate: st.plate } : {}) });
      return new File([new Uint8Array(bytes)], f.name, { type: "image/png" });
    };
    // The brand colour decides which dark chip the videos draw, so the contrast is measured against it (as the worker does).
    // Where the file came from, off its own bytes (the canvas holds pixels only): only a camera photo
    // (EXIF camera tags, a turned sensor, HEIC) may be cleaned as a photographed print; anything else
    // goes main's way, byte for byte (remotion/logo-normalise.ts normaliseLogo).
    // Read off the whole file, as the worker does (a WebP may carry its EXIF chunk after the image data).
    const origin = logoOrigin(new Uint8Array(await file.arrayBuffer()));
    const base0 = { sourceWidth: srcW, sourceHeight: srcH, by: "web" as const, brandColor: opts.brandColor, origin };
    const n = normaliseLogo(rgba, base0);
    if (n.report.coverage < 0.002) return { ok: false, problem: "empty", type };
    let measured: { quality: LogoQuality; style: LogoStyle } | undefined;
    const measureOriginal = () => {
      if (!measured) {
        const m = normaliseLogo(rgba, { ...base0, keepOriginal: true });
        measured = { quality: m.quality, style: m.style };
      }
      return measured;
    };
    // What the clinic would notice: the background, the crop, the margins (scaling alone is not "cleaning").
    const cleaned = n.quality.fixes.some((f) => f === "background-removed" || f === "cropped-to-sign" || f === "badge" || f === "trimmed");
    // Already right (a PNG, JPEG or WebP of a sensible size, nothing changed): kept byte for byte.
    const asIs = !cleaned && !animated && FILE_TYPES[type] && Math.max(srcW, srcH) <= MAX_SIDE && file.size <= UPLOAD_MAX_BYTES - MARKER_ROOM;
    const main = asIs
      ? { file: new File([file], `${base}.${FILE_TYPES[type]![1]}`, { type: FILE_TYPES[type]![0] }), width: srcW, height: srcH }
      : await encode(cleaned ? new ImageData(new Uint8ClampedArray(n.image.data), n.image.width, n.image.height) : img, `${base}.png`);
    if (!main) return { ok: false, problem: "unreadable", type };
    const mainFile = await mark(main.file, "cleaned", n.style);
    const originalPixels = new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
    return {
      ok: true,
      file: mainFile,
      ...(cleaned
        ? {
            // The clinic's file as decoded here (turned, flattened, at most 1024 px), as a PNG that says
            // it is the original and how it is drawn: kept beside the logo, or drawn if the clinic chooses it.
            original: async () => {
              const enc = (await encode(originalPixels, `${base}-original.png`))?.file;
              return enc ? mark(enc, "original", measureOriginal().style) : null;
            },
          }
        : {}),
      width: main.width,
      height: main.height,
      sourceWidth: srcW,
      sourceHeight: srcH,
      cleaned,
      small: Math.max(srcW, srcH) < SMALL_SIDE,
      animated,
      type,
      quality: n.quality,
      style: n.style,
      measureOriginal,
    };
  } finally {
    source.close();
  }
}

/** The last few logo files read by URL: a brand colour change re-runs the pipeline, not the download. */
const fetched = new Map<string, Promise<Blob | undefined>>();

/**
 * The file at `url`, downloaded once (an object URL or an https one served with CORS); undefined when
 * it cannot be read. Its bytes give both the pixels and the file's origin (logoOrigin).
 */
export function logoBlobOfUrl(url: string, get: typeof fetch = fetch): Promise<Blob | undefined> {
  let p = fetched.get(url);
  if (!p) {
    p = get(url, /^https?:/.test(url) ? { mode: "cors", credentials: "omit" } : undefined)
      .then((res) => (res.ok ? res.blob() : undefined))
      .catch(() => undefined);
    p.then((b) => b ?? fetched.delete(url));
    fetched.set(url, p);
    while (fetched.size > 4) fetched.delete(fetched.keys().next().value!);
  }
  return p;
}

/**
 * The logo the videos will draw, for the live preview: a saved or chosen logo
 * read by URL (an object URL, or an https one served with CORS) and run
 * through the same pipeline as the worker, so a logo stored before it existed
 * (or sent by the iPhone app) is previewed cleaned up, exactly as the next
 * render will draw it. A logo already cleaned (`fixed`: its stored plate
 * decision) or kept as the clinic chose it (`keepOriginal`) is only measured,
 * as the worker does (dental/logo.ts readyLogo). `url` is a new object URL only when a pixel changed
 * (call `revoke` when done); undefined when the pixels cannot be read.
 */
export async function normaliseLogoUrl(
  url: string,
  opts: { fixed?: { treatment: LogoStyle["treatment"]; plate?: string }; keepOriginal?: boolean; brandColor?: string } = {},
): Promise<{ url: string; style: LogoStyle; quality: LogoQuality; revoke?: () => void } | undefined> {
  try {
    // One download: the pixels decode from the same bytes the origin is read from.
    const file = await logoBlobOfUrl(url);
    const img = new Image();
    const local = file ? URL.createObjectURL(file) : undefined;
    if (!local && /^https?:/.test(url)) img.crossOrigin = "anonymous";
    img.src = local ?? url;
    try {
      await img.decode();
    } finally {
      if (local) URL.revokeObjectURL(local);
    }
    const [iw, ih] = [img.naturalWidth || 300, img.naturalHeight || 150];
    const size = fitSize(iw, ih);
    const c = canvas(size.width, size.height);
    if (!c) return undefined;
    c.ctx.imageSmoothingQuality = "high";
    c.ctx.drawImage(img, 0, 0, size.width, size.height);
    const data = c.ctx.getImageData(0, 0, size.width, size.height);
    const { normaliseLogo, logoOrigin } = await import("@/remotion/logo-normalise");
    // The file's own bytes say whether it is a camera photo, as the worker reads them (dental/logo.ts readyLogo).
    const origin = file ? logoOrigin(new Uint8Array(await file.arrayBuffer())) : undefined;
    await new Promise((r) => setTimeout(r, 0));
    const n = normaliseLogo({ width: data.width, height: data.height, data: data.data }, { sourceWidth: iw, sourceHeight: ih, fixed: opts.fixed, keepOriginal: opts.keepOriginal || !!opts.fixed, brandColor: opts.brandColor, by: "web", origin });
    const changed = n.quality.fixes.some((f) => f === "background-removed" || f === "cropped-to-sign" || f === "badge" || f === "trimmed");
    if (!changed) return { url, style: n.style, quality: n.quality };
    const out = canvas(n.image.width, n.image.height);
    if (!out) return undefined;
    out.ctx.putImageData(new ImageData(new Uint8ClampedArray(n.image.data), n.image.width, n.image.height), 0, 0);
    const blob = await toPng(out.c);
    if (!blob) return undefined;
    const u = URL.createObjectURL(blob);
    return { url: u, style: n.style, quality: n.quality, revoke: () => URL.revokeObjectURL(u) };
  } catch {
    return undefined;
  }
}
