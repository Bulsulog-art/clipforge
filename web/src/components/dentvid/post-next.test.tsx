import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

// The components are compiled with the classic JSX runtime here (as in share-kit.test.tsx).
(globalThis as { React?: typeof React }).React = React;

vi.mock("./clinic-requests", () => ({ SubtitlesFileButton: () => null }));

import { nextPostHref, PostNow } from "./post-now";
import { approveToken } from "@/lib/dentvid/approve-link";
import { loadPostView, nextToPost, type PostItem, type PostLinkStore, type PostView } from "@/lib/dentvid/post-link";
import { APP_TEXT } from "@/content/dentvideo-app";
import { LOCALES } from "@/content/dentvideo";

/**
 * The email's post page shows one video. Once it is ticked as posted the
 * dentist had to go back to the email (or sign in to the app) for the next
 * one. The page now names the week's next video still to post and links to
 * its page under the same signed link: "Post the next one".
 */
const SECRET = "test-secret-0123456789";
const CLINIC = "11111111-1111-4111-8111-111111111111";
const WEEK = "2026-11-09";
const NOW = new Date("2026-11-09T08:00:00Z");
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const item = (n: number, over: Partial<PostItem> = {}): PostItem => ({ id: id(n), title: `Video ${n}`, kind: "generated", status: "ready", approval: "approved", week_of: WEEK, video_path: `o/${n}.mp4`, thumb_path: null, copy: null, posted_at: null, ...over });
const place = { country: "GB", locale: "en" as const };

describe("the week's next video to post", () => {
  it("is the next one in posting order that is not ticked as posted", () => {
    const items = [1, 2, 3, 4, 5].map((n) => item(n));
    expect(nextToPost(items, id(1), WEEK, place)).toEqual({ id: id(2), title: "Video 2" });
    items[1].posted_at = "2026-11-10T09:00:00Z";
    expect(nextToPost(items, id(1), WEEK, place)?.id).toBe(id(3));
  });

  it("wraps round to an earlier video that was skipped, and is never the video itself", () => {
    const items = [item(1), item(2, { posted_at: "2026-11-10T09:00:00Z" }), item(3)];
    expect(nextToPost(items, id(3), WEEK, place)?.id).toBe(id(1));
    expect(nextToPost([item(1)], id(1), WEEK, place)).toBeNull();
  });

  it("offers a video that waits for approval (its page approves on the tap), never a flagged or declined one", () => {
    const items = [item(1), item(2, { status: "flagged", approval: "pending" }), item(3, { approval: "rejected" }), item(4, { approval: "pending" })];
    expect(nextToPost(items, id(1), WEEK, place)?.id).toBe(id(4));
    expect(nextToPost(items.slice(0, 3), id(1), WEEK, place)).toBeNull();
  });

  it("never names a video without a file, a recording or a second-language version", () => {
    const items = [item(1), item(2, { video_path: null }), item(3, { kind: "recording" }), item(4, { kind: "translation" })];
    expect(nextToPost(items, id(1), WEEK, place)).toBeNull();
  });

  it("when all the others are posted there is no next one", () => {
    const items = [item(1), item(2, { posted_at: "x" }), item(3, { posted_at: "x" })];
    expect(nextToPost(items, id(1), WEEK, place)).toBeNull();
  });
});

describe("the post page's data", () => {
  function store(items: PostItem[]): PostLinkStore {
    return {
      clinic: async (c) => (c === CLINIC ? { plan: "active", language: "en", name: "Clinic", country: "GB" } : null),
      week: async (c, w) => (c === CLINIC && w === WEEK ? items : []),
      approve: async () => false,
      posted: async () => "ok",
      signed: async (paths) => new Map(paths.map((p) => [p, `https://liman.example/${p}?sig=1`])),
    };
  }
  const tok = approveToken(CLINIC, WEEK, SECRET, NOW);

  it("carries the next video of the same clinic and week, and none when this is the last", async () => {
    const v = await loadPostView(tok, id(1), { store: store([item(1), item(2)]), secret: SECRET, now: NOW });
    expect(v.state === "ready" && v.next).toEqual({ id: id(2), title: "Video 2" });
    const last = await loadPostView(tok, id(1), { store: store([item(1)]), secret: SECRET, now: NOW });
    expect(last.state).toBe("ready");
    expect(last.state === "ready" && "next" in last).toBe(false);
  });

  it("a paused clinic, or a bad link, gets no page and so no next video", async () => {
    const paused: PostLinkStore = { ...store([item(1), item(2)]), clinic: async () => ({ plan: "paused", language: "en", name: "Clinic" }) };
    expect(await loadPostView(tok, id(1), { store: paused, secret: SECRET, now: NOW })).toEqual({ state: "nothing", locale: "en" });
    expect((await loadPostView("forged", id(1), { store: store([item(1), item(2)]), secret: SECRET, now: NOW })).state).toBe("invalid");
  });
});

describe("“Post the next one” on the page", () => {
  it("links under the same token, only once this video is ticked as posted", () => {
    const view = { next: { id: id(2) } };
    expect(nextPostHref(view, "a.b+c", true)).toBe(`?t=a.b%2Bc&v=${id(2)}`);
    expect(nextPostHref(view, "a.b", false)).toBeNull();
    expect(nextPostHref({}, "a.b", true)).toBeNull();
    expect(nextPostHref(view, "", true)).toBeNull();
  });

  const ready = (posted: boolean, next?: { id: string; title: string }, locale: PostView["locale"] = "en"): PostView => ({
    state: "ready",
    locale,
    item: { id: id(1), title: "Video 1", videoUrl: "/v.mp4", approval: "approved", posted, texts: null },
    ...(next ? { next } : {}),
  });
  const html = (view: PostView) => renderToStaticMarkup(<PostNow token="tok" appUrl="/app" ttlDays={10} view={view} />);

  it("shows the next video's title and link on a posted video's page", () => {
    const out = html(ready(true, { id: id(2), title: "Bleeding <gums>" }));
    expect(out).toContain("data-next-post");
    expect(out).toContain(`href="?t=tok&amp;v=${id(2)}"`);
    expect(out).toContain(APP_TEXT.en.library.post.postNext);
    expect(out).toContain("Bleeding &lt;gums&gt;");
  });

  it("does not show it before the tick, nor when there is no next video", () => {
    expect(html(ready(false, { id: id(2), title: "Next" }))).not.toContain("data-next-post");
    expect(html(ready(true))).not.toContain("data-next-post");
  });

  it("is labelled in every language of the app", () => {
    for (const l of LOCALES) expect(html(ready(true, { id: id(2), title: "N" }, l))).toContain(APP_TEXT[l].library.post.postNext.replace(/&/g, "&amp;").replace(/'/g, "&#x27;"));
  });
});
