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
