/**
 * Puts text on the clipboard and says whether it got there: the Clipboard API, else (refused in many
 * Android in-app browsers, missing in old ones) the selection copy those still allow in a tap.
 * False when neither worked, so no screen says "Copied" for text that is not on the clipboard.
 */
export async function copyText(text: string, env: CopyEnv = browserEnv()): Promise<boolean> {
  if (!text) return false;
  const write = env.clipboard?.writeText;
  if (typeof write === "function") {
    try {
      await write.call(env.clipboard, text);
      return true;
    } catch {
      // refused: the selection copy
    }
  }
  return env.doc ? selectionCopy(text, env.doc) : false;
}

export type CopyEnv = { clipboard?: { writeText?: (text: string) => Promise<void> } | null; doc?: Document | null };

const browserEnv = (): CopyEnv => ({
  clipboard: typeof navigator === "undefined" ? null : navigator.clipboard,
  doc: typeof document === "undefined" ? null : document,
});

/** An off-screen, read-only field (no keyboard, 16px: no zoom), selected and copied; focus goes back. */
export function selectionCopy(text: string, doc: Document): boolean {
  const field = doc.createElement("textarea");
  const before = doc.activeElement as HTMLElement | null;
  try {
    field.value = text;
    field.setAttribute("readonly", "");
    field.setAttribute("aria-hidden", "true");
    field.tabIndex = -1;
    field.style.cssText = "position:fixed;top:0;left:-9999px;width:1px;height:1px;opacity:0;font-size:16px";
    doc.body.appendChild(field);
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, text.length);
    return typeof doc.execCommand === "function" && doc.execCommand("copy") === true;
  } catch {
    return false;
  } finally {
    field.remove();
    if (before && typeof before.focus === "function" && before !== doc.body) before.focus({ preventScroll: true });
  }
}
