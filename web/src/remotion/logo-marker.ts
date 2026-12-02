// GENERATED from worker/src/remotion/logo-marker.ts by scripts/sync-remotion.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/remotion/sync.test.ts checks they match.
/**
 * A cleaned logo file that says how it is drawn: self-describing, not
 * authenticated (the chunk's CRC is an integrity check, not a signature; a
 * clinic could write its own, and all it could choose is how its own logo is
 * drawn). The browser cleans a logo
 * (logo-normalise.ts) and decides its plate once; that decision is written
 * into the PNG itself, as a tEXt chunk, so the file is self-describing: the
 * worker reads it first and never cleans that file again or decides its
 * plate differently — whether or not the database's copy of the decision
 * (dentvid_clinics.logo_quality) could be read or was ever written.
 *
 * Pure, browser-safe (no zlib: tEXt is plain Latin-1), mirrored to the web
 * by scripts/sync-remotion.mjs.
 */
import type { LogoTreatment } from "./logo-style";

export const LOGO_MARKER_KEYWORD = "dentvideo-logo";

export type LogoDecisionMarker = {
  v: 1;
  /** cleaned: the pipeline's output. original: the clinic's own file, as it chose. */
  mode: "cleaned" | "original";
  treatment: LogoTreatment;
  /** The plate colour when it is not the default chip (#RRGGBB). */
  plate?: string;
};

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

let CRC_TABLE: Uint32Array | undefined;
function crc32(bytes: Uint8Array): number {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const isPng = (b: Uint8Array) => b.length >= 33 && PNG_SIGNATURE.every((x, i) => b[i] === x);
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const latin1 = (s: string) => Uint8Array.from([...s].map((c) => c.charCodeAt(0) & 0xff));

function valid(d: unknown): d is LogoDecisionMarker {
  if (!d || typeof d !== "object") return false;
  const o = d as Record<string, unknown>;
  return (
    o.v === 1 &&
    (o.mode === "cleaned" || o.mode === "original") &&
    (o.treatment === "light" || o.treatment === "dark" || o.treatment === "none") &&
    (o.plate === undefined || (typeof o.plate === "string" && /^#[0-9A-Fa-f]{6}$/.test(o.plate)))
  );
}

/**
 * The PNG with the decision written into it (a tEXt chunk right after IHDR;
 * an older marker is replaced). Bytes that are not a PNG come back unchanged.
 */
export function withLogoDecision(png: Uint8Array, d: LogoDecisionMarker): Uint8Array {
  if (!isPng(png) || !valid(d)) return png;
  const clean = stripMarker(png);
  const text = latin1(`${LOGO_MARKER_KEYWORD}\0${JSON.stringify({ v: d.v, mode: d.mode, treatment: d.treatment, ...(d.plate ? { plate: d.plate.toUpperCase() } : {}) })}`);
  const chunk = new Uint8Array(12 + text.length);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, text.length);
  chunk.set(latin1("tEXt"), 4);
  chunk.set(text, 8);
  dv.setUint32(8 + text.length, crc32(chunk.subarray(4, 8 + text.length)));
  // Right after IHDR (signature 8 + IHDR 25 bytes).
  const at = 8 + 12 + u32(clean, 8);
  const out = new Uint8Array(clean.length + chunk.length);
  out.set(clean.subarray(0, at), 0);
  out.set(chunk, at);
  out.set(clean.subarray(at), at + chunk.length);
  return out;
}

/** The PNG without our marker chunk (any other chunk kept). */
function stripMarker(png: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [png.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= png.length) {
    const len = u32(png, i);
    const type = String.fromCharCode(...png.subarray(i + 4, i + 8));
    const end = i + 12 + len;
    if (end > png.length) break;
    const ours = type === "tEXt" && String.fromCharCode(...png.subarray(i + 8, Math.min(i + 8 + LOGO_MARKER_KEYWORD.length + 1, end))) === `${LOGO_MARKER_KEYWORD}\0`;
    if (!ours) parts.push(png.subarray(i, end));
    i = end;
    if (type === "IEND") break;
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/**
 * The decision written into a cleaned logo, or null (not a PNG, no marker,
 * a broken chunk or an unknown value). Only chunks before the image data
 * are read, and the chunk's checksum must hold.
 */
export function readLogoDecision(b: Uint8Array): LogoDecisionMarker | null {
  if (!isPng(b)) return null;
  let i = 8;
  while (i + 12 <= b.length) {
    const len = u32(b, i);
    const type = String.fromCharCode(...b.subarray(i + 4, i + 8));
    if (type === "IDAT" || type === "IEND" || len > 4096 || i + 12 + len > b.length) return null;
    if (type === "tEXt") {
      const body = b.subarray(i + 8, i + 8 + len);
      const text = String.fromCharCode(...body);
      if (text.startsWith(`${LOGO_MARKER_KEYWORD}\0`) && crc32(b.subarray(i + 4, i + 8 + len)) === u32(b, i + 8 + len)) {
        try {
          const d = JSON.parse(text.slice(LOGO_MARKER_KEYWORD.length + 1));
          // A clean copy: only the known keys, never what else the chunk carried.
          return valid(d) ? { v: 1, mode: d.mode, treatment: d.treatment, ...(d.plate ? { plate: d.plate.toUpperCase() } : {}) } : null;
        } catch {
          return null;
        }
      }
    }
    i += 12 + len;
  }
  return null;
}
