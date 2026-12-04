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

/**
 * An off-screen, read-only field (no keyboard, 16px: no zoom), selected and copied; focus goes back.
 * In a modal <dialog> (the review player) the rest of the page is inert, so the field goes in the dialog;
 * and execCommand answers true even when nothing was copied, so only our "copy" listener's write counts.
 */
export function selectionCopy(text: string, doc: Document): boolean {
  const field = doc.createElement("textarea");
  const before = doc.activeElement as HTMLElement | null;
  let wrote = false;
  const onCopy = (e: Event) => {
    const data = (e as ClipboardEvent).clipboardData;
    if (!data || typeof data.setData !== "function") return;
    try {
      data.setData("text/plain", text);
      e.preventDefault(); // our text, not whatever the page happens to have selected
      wrote = true;
    } catch {
      wrote = false;
    }
  };
  try {
    field.value = text;
    field.setAttribute("readonly", "");
    field.setAttribute("aria-hidden", "true");
    field.tabIndex = -1;
    field.style.cssText = "position:fixed;top:0;left:-9999px;width:1px;height:1px;opacity:0;font-size:16px";
    copyHost(before, doc).appendChild(field);
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, text.length);
    if (typeof doc.execCommand !== "function") return false;
    doc.addEventListener("copy", onCopy, true);
    const ran = doc.execCommand("copy") === true;
    return ran && wrote;
  } catch {
    return false;
  } finally {
    doc.removeEventListener?.("copy", onCopy, true);
    field.remove();
    if (before && typeof before.focus === "function" && before !== doc.body) before.focus({ preventScroll: true });
  }
}

/** Where the field can take focus: the open dialog the tap came from, else <body>. */
export function copyHost(from: Element | null, doc: Document): HTMLElement {
  const dialog = typeof from?.closest === "function" ? (from.closest("dialog[open]") as HTMLElement | null) : null;
  return dialog ?? doc.body;
}
