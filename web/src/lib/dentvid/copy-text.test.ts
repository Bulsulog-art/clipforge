import { describe, expect, it, vi } from "vitest";
import { copyText, selectionCopy } from "./copy-text";

/**
 * The caption's copy buttons (app card, post step, the email's post page) and the
 * "open in your browser" link go through copyText. Android's in-app browsers
 * (WebViews) often refuse the Clipboard API; before this, the button then did
 * nothing at all and said nothing. These tests stand in for the browser: no DOM here.
 */

type Field = { value: string; attrs: Record<string, string>; style: { cssText: string }; tabIndex: number; focused: boolean; removed: boolean; selected: [number, number] | null };

function fakeDoc(opts: { execResult?: boolean; execThrows?: boolean; noExec?: boolean } = {}) {
  const fields: Field[] = [];
  const button = { focused: true, focus: vi.fn(function (this: { focused: boolean }) { this.focused = true; }) };
  const doc = {
    body: { appendChild: vi.fn() },
    activeElement: button as unknown,
    createElement: vi.fn(() => {
      const f: Field & Record<string, unknown> = {
        value: "",
        attrs: {},
        style: { cssText: "" },
        tabIndex: 0,
        focused: false,
        removed: false,
        selected: null,
        setAttribute(k: string, v: string) {
          f.attrs[k] = v;
        },
        focus() {
          f.focused = true;
          button.focused = false;
        },
        select() {},
        setSelectionRange(a: number, b: number) {
          f.selected = [a, b];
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
          return cmd === "copy" && (opts.execResult ?? true);
        }),
  };
  return { doc: doc as unknown as Document, fields, button, raw: doc };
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
