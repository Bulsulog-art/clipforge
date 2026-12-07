/**
 * The app's record of a reply's action buttons, as it travels back to the model with the next
 * message: one line per button, `[button "label": outcome]`, under the reply's own words.
 *
 * Pure and import-free: the sheet (a client component) builds the record with it and the server
 * uses the same rules to keep anything else from looking like one.
 *
 * Why it needs rules of its own (security round 2026-12-07):
 *  - The OUTCOME is the part that must survive. A label can be long (a change note is up to 300
 *    characters), so the label is the part that is shortened, never the outcome.
 *  - A label carries stored text (a video's title, a topic, a note). It must not be able to end
 *    the quoted label early and write its own outcome, so quotes, brackets and line breaks are
 *    taken out of it.
 *  - The model's own words must not contain a line that looks like a record (a script it read
 *    could ask it to write one, and it would read it back as the app's word next turn), and
 *    neither may a user's turn (the prompt only trusts lines under a reply, but a pasted text
 *    should not get the chance). Such lines are removed or defanged.
 *
 * None of this makes the history trustworthy: it comes from the browser, and the person at the
 * browser is the clinic's own signed-in user. The record only informs the assistant's WORDS.
 * Nothing in it can run an action; that takes a request to the action endpoint, which checks
 * everything again.
 */

export type RecordedButton = { kind: string; label: string; state?: string; note?: string };

export const RECORD_LINE_MAX = 200;
const LABEL_MAX = 80;
const NOTE_MAX = 98;

/** Stored or typed text as it may appear inside a record line: one line, no quotes or brackets, bounded. */
function inRecord(s: string, max: number): string {
  const flat = s.replace(/[\r\n\u2028\u2029"\u201c\u201d\u201e\u00ab\u00bb[\]]+/g, " ").replace(/\s+/g, " ").trim();
  return [...flat].length > max ? `${[...flat].slice(0, max - 1).join("")}…` : flat;
}

/** One button's line. The outcome is always whole; the label and the reason are what get shortened. */
export function buttonRecord(b: RecordedButton): string {
  const note = b.note ? inRecord(b.note, NOTE_MAX) : "";
  const outcome =
    b.state === "done" ? "done" : b.state === "failed" ? `failed${note ? `: ${note}` : ""}` : b.state === "dismissed" ? "dismissed by the user" : "not tapped yet";
  return `[button "${inRecord(b.label, LABEL_MAX)}": ${outcome}]`;
}

const LOOKS_LIKE_RECORD = /^[ \t]*\[\s*button\b.*$/gim;

/** The model's words without any line that imitates the app's record. */
export function stripRecordLines(text: string): string {
  return text
    .replace(LOOKS_LIKE_RECORD, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A user's turn: a pasted line that imitates the record is kept as text but no longer reads as one. */
export function defangRecordLines(text: string): string {
  return text.replace(/^([ \t]*)\[(\s*button\b)/gim, "$1($2");
}

/** A reply as the server gets it back: its words (without imitations), then the record, within `maxChars`. */
export function withButtonRecord(text: string, buttons: readonly RecordedButton[] | undefined, maxChars: number): string {
  const words = stripRecordLines(text);
  const record = (buttons ?? [])
    .filter((b) => b.kind === "action")
    .map(buttonRecord)
    .join("\n");
  return record ? `${words.slice(0, Math.max(0, maxChars - record.length - 1))}\n${record}` : words.slice(0, maxChars);
}
