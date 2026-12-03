import { describe, expect, it, vi } from "vitest";
import { copyHost, copyText, selectionCopy } from "./copy-text";

/**
 * The caption's copy buttons (app card, post step, the email's post page) and the
 * "open in your browser" link go through copyText. Android's in-app browsers
 * (WebViews) often refuse the Clipboard API; before this, the button then did
 * nothing at all and said nothing. These tests stand in for the browser: no DOM here.
 */

type Field = { value: string; attrs: Record<string, string>; style: { cssText: string }; tabIndex: number; focused: boolean; removed: boolean; selected: [number, number] | null; host: string };

/**
 * A stand-in for the browser's copy: `execCommand("copy")` fires a "copy" event (as browsers do) whose
 * clipboardData the listeners may fill, then the clipboard gets what they set, or else the selection.
 * `inertBody`: a modal <dialog> is open (the review player), so a field on <body> takes no focus and no
 * selection, yet the command still answers true, exactly as Chromium and Android WebViews do.
 */
function fakeDoc(opts: { execResult?: boolean; execThrows?: boolean; noExec?: boolean; noCopyEvent?: boolean; noClipboardData?: boolean; inertBody?: boolean; inDialog?: boolean } = {}) {
  const fields: Field[] = [];
  const clipboard = { text: "SENTINEL" };
  const listeners = new Set<(e: Event) => void>();
  const dialog = { name: "dialog", appendChild: vi.fn((f: Field) => (f.host = "dialog")) };
  const button = {
    focused: true,
    focus: vi.fn(function (this: { focused: boolean }) {
      this.focused = true;
    }),
    closest: vi.fn((sel: string) => (opts.inDialog && sel === "dialog[open]" ? dialog : null)),
  };
  let active: unknown = button;
  const doc = {
    body: { appendChild: vi.fn((f: Field) => (f.host = "body")) },
    get activeElement() {
      return active;
    },
    addEventListener: vi.fn((type: string, fn: (e: Event) => void) => type === "copy" && listeners.add(fn)),
    removeEventListener: vi.fn((type: string, fn: (e: Event) => void) => type === "copy" && listeners.delete(fn)),
    createElement: vi.fn(() => {
      const f: Field & Record<string, unknown> = {
        value: "",
        attrs: {},
        style: { cssText: "" },
        tabIndex: 0,
        focused: false,
        removed: false,
        selected: null,
        host: "",
        setAttribute(k: string, v: string) {
          f.attrs[k] = v;
        },
        focus() {
          if (opts.inertBody && f.host === "body") return; // inert: focus stays on the button
          f.focused = true;
          button.focused = false;
          active = f;
        },
        select() {},
        setSelectionRange(a: number, b: number) {
          if (active === f) f.selected = [a, b];
        },
        remove() {
          f.removed = true;
        },
      };
      fields.push(f);
      return f;
    }),
    execCommand: opts.noExec
      ? undefined
      : vi.fn((cmd: string) => {
          if (opts.execThrows) throw new Error("not allowed");
          if (cmd !== "copy") return false;
          if (opts.execResult === false) return false;
          const f = fields[fields.length - 1];
          let set: string | null = null;
          let prevented = false;
          if (!opts.noCopyEvent) {
            const clipboardData = opts.noClipboardData ? null : { setData: (_t: string, v: string) => (set = v) };
            const e = { clipboardData, preventDefault: () => (prevented = true) } as unknown as Event;
            for (const fn of [...listeners]) fn(e);
          }
          if (prevented && set !== null) clipboard.text = set;
          else if (f?.selected) clipboard.text = f.value.slice(...f.selected);
          return true; // Chromium answers true even when nothing was selected
        }),
  };
  return { doc: doc as unknown as Document, fields, button, raw: doc, clipboard, dialog };
}

describe("copyText: the Clipboard API first", () => {
  it("success: the API takes the text; no selection copy", async () => {
    const writeText = vi.fn(async () => {});
    const { doc, raw } = fakeDoc();
    expect(await copyText("Caption #dentist", { clipboard: { writeText }, doc })).toBe(true);
    expect(writeText).toHaveBeenCalledWith("Caption #dentist");
    expect(raw.createElement).not.toHaveBeenCalled();
  });

  it("refused (an Android in-app browser): falls back to the selection copy, which works there", async () => {
    const writeText = vi.fn(async () => {
      throw new DOMException("Write permission denied.", "NotAllowedError");
    });
    const { doc, fields, raw } = fakeDoc({ execResult: true });
    expect(await copyText("Caption", { clipboard: { writeText }, doc })).toBe(true);
    expect(raw.execCommand).toHaveBeenCalledWith("copy");
    expect(fields[0].value).toBe("Caption");
    expect(fields[0].selected).toEqual([0, 7]);
  });

  it("no Clipboard API at all (an older browser): the selection copy", async () => {
    const { doc, raw } = fakeDoc({ execResult: true });
    expect(await copyText("Caption", { clipboard: null, doc })).toBe(true);
    expect(raw.execCommand).toHaveBeenCalledWith("copy");
  });
});

describe("copyText: failure is reported, never 'copied'", () => {
  it("API refused and the copy command refused too: false", async () => {
    const { doc } = fakeDoc({ execResult: false });
    expect(await copyText("Caption", { clipboard: { writeText: async () => Promise.reject(new Error("denied")) }, doc })).toBe(false);
  });

  it("the copy command throws: false, and the off-screen field is still removed", async () => {
    const { doc, fields } = fakeDoc({ execThrows: true });
    expect(await copyText("Caption", { clipboard: null, doc })).toBe(false);
    expect(fields[0].removed).toBe(true);
  });

  it("no copy command and no API (a page with neither): false", async () => {
    const { doc } = fakeDoc({ noExec: true });
    expect(await copyText("Caption", { clipboard: {}, doc })).toBe(false);
  });

  it("nothing to copy: false, and nothing is touched", async () => {
    const writeText = vi.fn(async () => {});
    const { doc, raw } = fakeDoc();
    expect(await copyText("", { clipboard: { writeText }, doc })).toBe(false);
    expect(writeText).not.toHaveBeenCalled();
    expect(raw.createElement).not.toHaveBeenCalled();
  });

  it("no document (server render): false without throwing", async () => {
    expect(await copyText("Caption", { clipboard: null, doc: null })).toBe(false);
  });

  it("the default environment outside a browser (no document, no clipboard): false, no ReferenceError", async () => {
    expect(typeof document).toBe("undefined");
    await expect(copyText("Caption")).resolves.toBe(false);
  });
});

describe("selectionCopy: the field it uses", () => {
  it("is read-only (no keyboard), off screen, 16px (no iPhone zoom), out of the tab order, and gone afterwards; focus goes back to the button", () => {
    const { doc, fields, button } = fakeDoc({ execResult: true });
    expect(selectionCopy("Hello", doc)).toBe(true);
    const f = fields[0];
    expect(f.attrs.readonly).toBe("");
    expect(f.attrs["aria-hidden"]).toBe("true");
    expect(f.tabIndex).toBe(-1);
    expect(f.style.cssText).toContain("left:-9999px");
    expect(f.style.cssText).toContain("font-size:16px");
    expect(f.style.cssText).not.toContain("display:none");
    expect(f.removed).toBe(true);
    expect(button.focus).toHaveBeenCalled();
    expect(button.focused).toBe(true);
  });
});

describe("selectionCopy inside the review player (a modal dialog): 'copied' only when the text is on the clipboard", () => {
  it("the field goes inside the open dialog the tap came from, and the caption reaches the clipboard", async () => {
    const { doc, fields, clipboard, dialog } = fakeDoc({ inertBody: true, inDialog: true });
    expect(await copyText("Caption #dentist", { clipboard: { writeText: () => Promise.reject(new Error("denied")) }, doc })).toBe(true);
    expect(fields[0].host).toBe("dialog");
    expect(dialog.appendChild).toHaveBeenCalled();
    expect(clipboard.text).toBe("Caption #dentist");
  });

  it("failure (the bug): field on an inert <body>, the command answers true, no copy event; false, never 'Copied'", async () => {
    const { doc, fields, clipboard } = fakeDoc({ inertBody: true, noCopyEvent: true });
    expect(await copyText("Caption", { clipboard: { writeText: () => Promise.reject(new Error("denied")) }, doc })).toBe(false);
    expect(fields[0].host).toBe("body");
    expect(fields[0].focused).toBe(false);
    expect(clipboard.text).toBe("SENTINEL");
  });

  it("a WebView that runs the command but fires no copy event: false", () => {
    const { doc } = fakeDoc({ noCopyEvent: true });
    expect(selectionCopy("Caption", doc)).toBe(false);
  });

  it("a copy event without clipboardData: false", () => {
    const { doc, clipboard } = fakeDoc({ noClipboardData: true, inertBody: true });
    expect(selectionCopy("Caption", doc)).toBe(false);
    expect(clipboard.text).toBe("SENTINEL");
  });

  it("the listener puts our text there, not a selection elsewhere on the page, and is removed afterwards", () => {
    const { doc, clipboard, raw } = fakeDoc({ inertBody: true });
    expect(selectionCopy("The caption", doc)).toBe(true);
    expect(clipboard.text).toBe("The caption");
    expect(raw.addEventListener).toHaveBeenCalledWith("copy", expect.any(Function), true);
    expect(raw.removeEventListener).toHaveBeenCalledWith("copy", expect.any(Function), true);
  });

  it("copyHost: the open dialog around the button, else <body>; no closest (an old element) is <body>", () => {
    const { doc, button, dialog } = fakeDoc({ inDialog: true });
    expect(copyHost(button as unknown as Element, doc)).toBe(dialog);
    const outside = fakeDoc();
    expect(copyHost(outside.button as unknown as Element, outside.doc)).toBe(outside.raw.body);
    expect(copyHost(null, outside.doc)).toBe(outside.raw.body);
    expect(copyHost({} as Element, outside.doc)).toBe(outside.raw.body);
  });
});
