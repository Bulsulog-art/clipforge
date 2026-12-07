import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
(globalThis as { React?: typeof React }).React = React;
import { renderToStaticMarkup } from "react-dom/server";
import { LOCALES } from "@/content/dentvideo";
import { APP_TEXT } from "@/content/dentvideo-app";
import { REQUESTS_TEXT, PENDING_TOPICS_MAX } from "@/content/dentvideo-requests";
import { SIGN_IN_AGAIN } from "@/content/dentvideo-session";
import { POSTING_TEXT } from "@/content/dentvideo-posting";
import { topicChoiceText } from "@/content/dentvideo-topic-choice";
import { MAX_PHOTOS } from "@/lib/dentvid/backgrounds";
import { fetchOrSay } from "@/lib/dentvid/upload-client";
import { isInView, scrollErrorIntoView } from "@/lib/dentvid/reveal";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo/app",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
const { saveBackgrounds, pickIsFull } = await import("./background-picker");
const { withdrawTopic, TopicRequests } = await import("./clinic-requests");
const { TopicIdeas } = await import("./topic-choice");
const { patchApproval, strayTap, STRAY_TAP_MS } = await import("./library");
const { decisionFailure, SignInAgainLink } = await import("./review-player");
const { actionSettled } = await import("./assistant");
const { saveBarUp } = await import("./clinic-form");

/**
 * Panel sweep 2026-12-07: what a clinic meets when a request fails, the session has run out, the
 * network is slow or a button is tapped twice. Each case below was seen in a browser against a mocked API.
 */

const src = (file: string) => fs.readFileSync(path.join(__dirname, file), "utf8");
const decode = (h: string) => h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const answer = (status: number, body?: unknown) => (async () => new Response(body === undefined ? "<html>502</html>" : JSON.stringify(body), { status })) as unknown as typeof fetch;
const offline = (async () => {
  throw new TypeError("Failed to fetch");
}) as unknown as typeof fetch;

describe("background photos: Apply", () => {
  it("without a connection the save fails like any other (it used to throw and leave the button on “Saving…”)", async () => {
    await expect(saveBackgrounds("v1", ["clinic-01"], offline)).resolves.toEqual({ ok: false });
  });

  it("a refused save carries the server's sentence; a gateway page carries none; a saved one is ok", async () => {
    await expect(saveBackgrounds("v1", ["a"], answer(409, { error: "Already updating." }))).resolves.toEqual({ ok: false, error: "Already updating." });
    await expect(saveBackgrounds("v1", ["a"], answer(502))).resolves.toEqual({ ok: false, error: undefined });
    await expect(saveBackgrounds("v1", ["a"], answer(200, {}))).resolves.toEqual({ ok: true });
  });

  it("sends the pick to the video's own address", async () => {
    const send = vi.fn(answer(200, {}));
    await saveBackgrounds("v 1", ["a", "b"], send);
    expect(send).toHaveBeenCalledWith("/api/dentvideo/items/v 1/backgrounds", expect.objectContaining({ method: "POST", body: JSON.stringify({ backgrounds: ["a", "b"] }) }));
  });

  it("with four picked, a fifth photo is shown as not available (a picked one can still be taken out)", () => {
    const four = Array.from({ length: MAX_PHOTOS }, (_, i) => `p${i}`);
    expect(pickIsFull(four, "other")).toBe(true);
    expect(pickIsFull(four, "p0")).toBe(false);
    expect(pickIsFull(four.slice(1), "other")).toBe(false);
    expect(src("background-picker.tsx")).toMatch(/aria-disabled=\{full \|\| undefined\}/);
  });

  it("the Apply bar sticks to the screen: the video card clips without becoming a scroll box", () => {
    // overflow: hidden makes the card the bar's scroll container, and "sticky bottom-0" then never reaches the screen's edge.
    const card = src("library.tsx").match(/<li className="([^"]*)" data-video-card>/)?.[1] ?? "";
    expect(card).toContain("supports-[overflow:clip]:overflow-clip");
    const picker = src("background-picker.tsx");
    expect(picker).toMatch(/sticky bottom-0/);
    // A failed save is said inside the bar, not under it (below the screen's edge).
    const bar = picker.slice(picker.indexOf("data-photos-actions"));
    expect(bar.indexOf("{error &&")).toBeGreaterThan(0);
    expect(bar.indexOf("{error &&")).toBeLessThan(bar.indexOf("</details>"));
    expect(picker.slice(picker.indexOf("data-photos-actions")).split("</div>").length).toBeGreaterThan(2);
  });
});

describe("topic suggestions: taking one back", () => {
  it("says when it did not work (offline, signed out, a server error) instead of doing nothing", async () => {
    await expect(withdrawTopic("t1", offline)).resolves.toEqual({ ok: false });
    await expect(withdrawTopic("t1", answer(401, { error: "Please sign in again." }))).resolves.toEqual({ ok: false, error: "Please sign in again." });
    await expect(withdrawTopic("t1", answer(500))).resolves.toEqual({ ok: false, error: undefined });
    await expect(withdrawTopic("t1", answer(200, { ok: true }))).resolves.toEqual({ ok: true });
  });

  it("asks the suggestion's own address to delete it", async () => {
    const send = vi.fn(answer(200, {}));
    await withdrawTopic("abc", send);
    expect(send).toHaveBeenCalledWith("/api/dentvideo/topic-requests/abc", { method: "DELETE" });
  });

  it("the remove button waits while a removal runs, and the outcome is said under the list", () => {
    const code = src("clinic-requests.tsx");
    expect(code).toMatch(/disabled=\{withdrawing !== null\}/);
    expect(code).toMatch(/if \(withdrawing\) return;/);
    expect(code).toMatch(/setNoteAt\("list"\)/);
    const h = renderToStaticMarkup(createElement(TopicRequests, { locale: "en", initial: [{ id: "c", text: "Aligners", status: "pending", reason: null, week_of: null }] }));
    expect(h).toContain("data-topic-withdraw");
  });

  it.each(LOCALES)("%s: a request with no answer is “did not work, try again”, never “not available yet”", (l) => {
    const t = REQUESTS_TEXT[l];
    expect(t.failed.length).toBeGreaterThan(10);
    expect(t.failed).not.toBe(t.topics.errors.unavailable);
    expect(t.failed).not.toBe(t.change.errors.unavailable);
    expect(t.failed).not.toMatch(/[{}]|\s{2}/);
    if (l !== "en") expect(t.failed).not.toBe(REQUESTS_TEXT.en.failed);
  });

  it("the forms fall back to it, and only the server says “not available yet”", () => {
    const code = src("clinic-requests.tsx");
    expect(code).not.toMatch(/\?\? t\.errors\.unavailable/);
    expect(code).not.toMatch(/text: t\.errors\.unavailable/);
    expect(code.match(/\?\? failed/g)?.length).toBeGreaterThanOrEqual(3);
  });
});

describe("topic ideas while the waiting list is full", () => {
  const ideas = [{ id: "cleaning-how-often", text: "How often do I need a professional cleaning?", fits: true }];
  it.each(LOCALES)("%s: the greyed “Add” buttons come with the reason", (l) => {
    const t = REQUESTS_TEXT[l].topics;
    const props = { id: "x", text: topicChoiceText(l), ideas, added: () => false, busyId: null, onAdd: () => {} };
    const full = decode(renderToStaticMarkup(createElement(TopicIdeas, { ...props, full: true, fullNote: t.errors.tooManyPending })));
    expect(full).toContain(t.errors.tooManyPending);
    expect(full).toMatch(/<button[^>]*disabled=""/);
    const room = decode(renderToStaticMarkup(createElement(TopicIdeas, { ...props, full: false, fullNote: t.errors.tooManyPending })));
    expect(room).not.toContain(t.errors.tooManyPending);
    expect(t.errors.tooManyPending).toContain(String(PENDING_TOPICS_MAX));
  });
});

describe("topics to leave out: the field's example fits a phone", () => {
  it("the field has its own line on a phone, and the button sits beside it from sm", () => {
    const code = src("topic-choice.tsx");
    expect(code).toMatch(/<form onSubmit=\{add\} className="mt-2 grid gap-2 sm:grid-cols-\[minmax\(0,1fr\)_auto\]">/);
  });

  // Measured in a browser at 360 px: the field shows about 30 Latin characters at 16 px (Japanese and Arabic are far shorter).
  it.each(LOCALES)("%s: the example is short enough to be read whole", (l) => {
    expect([...topicChoiceText(l).avoid.placeholder].length).toBeLessThanOrEqual(32);
  });
});

describe("approve and decline", () => {
  it("a decision reports saved, not saved, or signed out (401); it never throws", async () => {
    await expect(patchApproval("v1", "approved", undefined, answer(200, {}))).resolves.toBe(true);
    await expect(patchApproval("v1", "approved", undefined, answer(401, { error: "x" }))).resolves.toBe("signedOut");
    await expect(patchApproval("v1", "approved", undefined, answer(500))).resolves.toBe(false);
    await expect(patchApproval("v1", "rejected", "too casual", offline)).resolves.toBe(false);
  });

  it("the note goes with a decline only", async () => {
    const send = vi.fn(answer(200, {}));
    await patchApproval("v1", "rejected", "too casual", send);
    await patchApproval("v1", "approved", undefined, send);
    expect(send.mock.calls.map((c) => (c[1] as RequestInit).body)).toEqual([JSON.stringify({ approval: "rejected", note: "too casual" }), JSON.stringify({ approval: "approved" })]);
  });

  it.each(LOCALES)("%s: a run-out session says “sign in again” with the way back in, not “check your connection”", (l) => {
    const text = APP_TEXT[l];
    expect(decisionFailure("signedOut", text)).toEqual({ text: text.errors.signIn, signIn: true });
    expect(decisionFailure(false, text)).toEqual({ text: text.library.actionFailed, signIn: false });
    const link = decode(renderToStaticMarkup(createElement(SignInAgainLink, { locale: l })));
    expect(link).toContain('href="/dentvideo/start?mode=signin"');
    expect(link).toContain(SIGN_IN_AGAIN[l]);
    expect(link).toContain("data-sign-in-again");
  });

  it("the second tap of a double-click does not approve the video that moved under the finger", () => {
    const last = { id: "a", at: 1_000 };
    expect(strayTap(last, "b", 1_000 + 150)).toBe(true);
    expect(strayTap(last, "b", 1_000 + STRAY_TAP_MS - 1)).toBe(true);
    // The same video (undo right after approving) and a later, deliberate tap go through.
    expect(strayTap(last, "a", 1_000 + 150)).toBe(false);
    expect(strayTap(last, "b", 1_000 + STRAY_TAP_MS)).toBe(false);
    expect(strayTap(null, "b", 1_000)).toBe(false);
    // A clock set back never blocks a decision.
    expect(strayTap(last, "b", 500)).toBe(false);
    const lib = src("library.tsx");
    expect(lib).toMatch(/if \(!review && strayTap\(lastDecision\.current, id, Date\.now\(\)\)\) return "ignored";/);
    // An ignored tap shows nothing: no error, no change.
    expect(lib).toMatch(/if \(ok === "ignored"\) return;/);
    expect(src("review-player.tsx")).toMatch(/if \(ok === "ignored"\) return;/);
  });

  it("errors under a card, under the change form and in the review sheet are brought on screen", () => {
    expect(src("library.tsx")).toMatch(/const errorBox = useReveal<HTMLDivElement>\(error\)/);
    expect(src("review-player.tsx")).toMatch(/const messageBox = useReveal<HTMLDivElement>\(message\?\.kind === "error" \? message : null\)/);
    expect(src("clinic-requests.tsx")).toMatch(/const failedBox = useReveal\(message\?\.kind === "error" \? message : null\)/);
  });
});

describe("a message is on screen", () => {
  it("fully inside the screen, and inside the scrolling sheet around it", () => {
    expect(isInView({ top: 10, bottom: 60 }, 800)).toBe(true);
    expect(isInView({ top: 780, bottom: 830 }, 800)).toBe(false);
    expect(isInView({ top: -5, bottom: 40 }, 800)).toBe(false);
    // In the review player's sheet: on the page's screen, but under the sheet's lower edge.
    expect(isInView({ top: 700, bottom: 750 }, 800, { top: 400, bottom: 720 })).toBe(false);
    expect(isInView({ top: 600, bottom: 650 }, 800, { top: 400, bottom: 720 })).toBe(true);
  });

  it("nothing to scroll without an element", () => {
    expect(() => scrollErrorIntoView(null)).not.toThrow();
  });
});

describe("the assistant's actions", () => {
  it("a failed action keeps Confirm and Not now; a done or dismissed one settles into one line", () => {
    expect(actionSettled("failed")).toBe(false);
    expect(actionSettled("open")).toBe(false);
    expect(actionSettled("busy")).toBe(false);
    expect(actionSettled(undefined)).toBe(false);
    expect(actionSettled("done")).toBe(true);
    expect(actionSettled("dismissed")).toBe(true);
    const code = src("assistant.tsx");
    expect(code).toMatch(/b\.state === "failed" && \(\s*<p role="alert"/);
    // One request per tap.
    expect(code).toMatch(/confirming\.current\.has\(`\$\{entryId\}:\$\{index\}`\)\) return;/);
    expect(code).toMatch(/if \(!message \|\| busy \|\| sending\.current\) return;/);
  });
});

describe("forms never print the browser's own error", () => {
  it("a dropped connection is said in the clinic's words", async () => {
    await expect(fetchOrSay("Kaydedilemedi. Lütfen tekrar deneyin.", "/api/dentvideo/clinic", { method: "POST" }, offline)).rejects.toThrow("Kaydedilemedi. Lütfen tekrar deneyin.");
    const res = await fetchOrSay("x", "/api/dentvideo/clinic", { method: "POST" }, answer(500, { error: "no" }));
    expect(res.status).toBe(500);
  });

  it("the settings save, the logo upload, the upload ticket and the recording all go through it", () => {
    expect(src("clinic-form.tsx")).toMatch(/fetchOrSay\(text\.errors\.saveFailed, "\/api\/dentvideo\/clinic"/);
    expect(src("record-upload.tsx")).toMatch(/fetchOrSay\(errors\.couldNotStart, "\/api\/dentvideo\/recording"/);
    const lib = fs.readFileSync(path.join(__dirname, "../../lib/dentvid/upload-client.ts"), "utf8");
    expect(lib.match(/fetchOrSay\(fallbackError,/g)?.length).toBe(2);
  });
});

describe("settings: the save bar", () => {
  it("stays at the foot of the screen right after a save, so “Saved” is seen where Save was tapped", () => {
    const rest = { dirty: false, busy: false, error: false, justSaved: false };
    expect(saveBarUp(rest)).toBe(false);
    expect(saveBarUp({ ...rest, justSaved: true })).toBe(true);
    expect(saveBarUp({ ...rest, dirty: true })).toBe(true);
    expect(saveBarUp({ ...rest, busy: true })).toBe(true);
    expect(saveBarUp({ ...rest, error: true })).toBe(true);
    const code = src("clinic-form.tsx");
    expect(code).toMatch(/setSaved\(true\);\s*setJustSaved\(true\);/);
    expect(code).toMatch(/setTimeout\(\(\) => setJustSaved\(false\), SAVED_NOTE_MS\)/);
  });
});

describe("download video: the file does not arrive", () => {
  it.each(LOCALES)("%s: the page says the video could not be downloaded (it is not a sharing problem)", (l) => {
    const p = POSTING_TEXT[l];
    expect(p.downloadFailed.length).toBeGreaterThan(10);
    expect(p.downloadFailed).not.toBe(APP_TEXT[l].library.shareFailed);
    if (l !== "en") expect(p.downloadFailed).not.toBe(POSTING_TEXT.en.downloadFailed);
  });

  it("both download paths say so, in the review player and on the email's share page", () => {
    const kit = src("share-kit.tsx");
    // The new tab is still tried, but a tap never ends in silence.
    expect(kit).toMatch(/function notSaved\(\) \{\s*window\.open\(args\.videoUrl, "_blank", "noopener"\);\s*if \(args\.labels\.downloadFailed\) flash\(\{ kind: "error", text: args\.labels\.downloadFailed \}\);/);
    expect(kit.match(/catch \{\s*notSaved\(\);/g)?.length).toBe(2);
    expect(src("review-player.tsx").match(/downloadFailed: ps?\.downloadFailed/g)?.length).toBe(2);
    expect(src("post-now.tsx")).toMatch(/downloadFailed: p\.downloadFailed/);
  });
});

describe("a page that failed to render", () => {
  it.each(LOCALES)("%s: is said in the page's language, with a way to try again and an address to write to", async (l) => {
    const { ERROR_PAGE_TEXT } = await import("@/content/dentvideo-error");
    const t = ERROR_PAGE_TEXT[l];
    for (const v of [t.title, t.body, t.retry]) expect(v.trim().length).toBeGreaterThan(3);
    if (l !== "en") {
      expect(t.title).not.toBe(ERROR_PAGE_TEXT.en.title);
      expect(t.body).not.toBe(ERROR_PAGE_TEXT.en.body);
      expect(t.retry).not.toBe(ERROR_PAGE_TEXT.en.retry);
    }
  });

  it("the language: the page's own, else the remembered one, else English", async () => {
    const { errorPageLocale } = await import("@/content/dentvideo-error");
    expect(errorPageLocale("tr", null)).toBe("tr");
    expect(errorPageLocale("ar", "de")).toBe("ar");
    // A first load of the app that failed: <html> still says "en", the cookie knows better.
    expect(errorPageLocale("en", "tr")).toBe("tr");
    expect(errorPageLocale("en", null)).toBe("en");
    expect(errorPageLocale(undefined, "xx")).toBe("en");
  });

  it("DentVideo has its own error boundary, inside its layout (not the root's English page)", () => {
    const file = fs.readFileSync(path.join(__dirname, "../../app/dentvideo/error.tsx"), "utf8");
    expect(file).toMatch(/^"use client";/);
    expect(file).toMatch(/ERROR_PAGE_TEXT\[locale\]/);
    expect(file).toMatch(/window\.location\.reload\(\)/);
    expect(file).toMatch(/DV_SUPPORT_EMAIL/);
  });
});

describe("the app's tabs on a slow line", () => {
  it("a tapped tab shows a spinner until its screen arrives", () => {
    const chrome = src("chrome.tsx");
    expect(chrome).toMatch(/const \{ pending \} = useLinkStatus\(\);/);
    expect(chrome.match(/<TabIcon Icon=\{Icon\}/g)?.length).toBe(2);
    expect(chrome).toMatch(/const I = pending \? Loader2 : Icon;/);
    expect(chrome).toMatch(/animate-spin motion-reduce:animate-none/);
  });
});

describe("select menus: the chosen option is read whole", () => {
  // A native select cuts its chosen option at the control's edge. Measured in a browser: the plan card's
  // select shows about 198 px of text beside the other plan (desktop), the settings' selects 236 px at 360 px.
  it.each(LOCALES)("%s: “choose the second language later” fits the plan card's select", async (l) => {
    const { PRACTICE_TEXT } = await import("@/content/dentvideo-practice");
    expect([...PRACTICE_TEXT[l].planCardNone].length).toBeLessThanOrEqual(18);
  });

  it("ja: the two ways of addressing patients fit the settings' select on a phone (16 px a character)", () => {
    const f = APP_TEXT.ja.form;
    for (const option of [f.formal, f.informal]) expect([...option].length * 16).toBeLessThanOrEqual(236);
  });
});

describe("an unfolded video card on a wide screen", () => {
  it("does not stretch the cards beside it into empty white", () => {
    expect(src("library.tsx")).toMatch(/<ul className="[^"]*has-\[details\[open\]\]:items-start[^"]*" data-video-cards>/);
  });
});
