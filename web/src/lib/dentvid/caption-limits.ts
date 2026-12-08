/**
 * The limits a clinic's own caption text is held to, small enough for the browser (the editor's
 * counters): no rules here, so the app does not ship every language's ad-rule patterns. The checks
 * themselves run on the server (caption-edit.ts).
 *
 * 2,200 characters per text (Instagram's caption limit; TikTok takes more, so the same number is safe
 * there). At most INSTAGRAM_MAX_HASHTAGS (5) hashtags in the Instagram text, the cap the worker, the web
 * and the iPhone app already hold ours to (posting.ts): Instagram refuses a post with more.
 */
import { INSTAGRAM_MAX_HASHTAGS, type PostTexts } from "./posting";

export const CAPTION_EDIT_MAX = 2200;
export const CAPTION_EDIT_MAX_TAGS = INSTAGRAM_MAX_HASHTAGS;
export type CaptionField = keyof PostTexts;
export const CAPTION_FIELDS: readonly CaptionField[] = ["instagram", "short"];

/** The hashtags in a text as Instagram counts them: "#" then letters, digits or "_", with at least one letter ("#1" is not one). */
export function hashtagsIn(text: string): string[] {
  return text.match(/(?<![\p{L}\p{N}_&#])#(?=[\p{L}\p{N}_]*\p{L})[\p{L}\p{N}_]+/gu) ?? [];
}

/**
 * A short, stable fingerprint of a text (FNV-1a, 64 bits as two 32-bit halves), the same in the browser
 * and on the server. The editor sends the one of the text it opened, and the server refuses a save typed
 * against a text that has changed since (the video was remade, or another tab saved).
 */
export function textHash(s: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x01000193 + 0x100) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}
