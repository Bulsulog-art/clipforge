import { describe, expect, it } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Backlog, BACKLOG_SHOWN, backlogOf } from "./backlog";
import { LOCALES } from "@/content/dentvideo-locales";
import { RETENTION_TEXT } from "@/content/dentvideo-retention";

import { RetentionTextProvider } from "./retention-text";
import { retentionUi } from "@/content/dentvideo-retention";
import type { Locale } from "@/content/dentvideo-locales";

(globalThis as { React?: typeof React }).React = React;

/** As the server page does: the words in one language, handed to the client components. */
const render = (el: React.ReactElement, l: Locale = "en") => renderToStaticMarkup(<RetentionTextProvider text={retentionUi(l)}>{el}</RetentionTextProvider>);

const NOW = "2026-12-14";
type Item = Parameters<typeof backlogOf>[0][number];
const item = (id: string, over: Partial<Item> = {}): Item => ({
  id,
  kind: "generated",
  status: "ready",
  approval: "approved",
  title: `Video ${id}`,
  week_of: "2026-12-07",
  postedAt: null,
  videoUrl: `https://liman.example/${id}.mp4`,
  ...over,
});

describe("approved, not posted yet", () => {
  it("lists approved, finished, unposted videos of earlier weeks, newest week first", () => {
    const got = backlogOf([item("a", { week_of: "2026-11-23" }), item("b"), item("c", { week_of: "2026-11-30" })], NOW);
    expect(got.map((i) => i.id)).toEqual(["b", "c", "a"]);
  });

  it("leaves out this week, posted, declined, undecided, marked for a look, failed and file-less videos", () => {
    const got = backlogOf(
      [
        item("this", { week_of: NOW }),
        item("future", { week_of: "2026-12-21" }),
        item("posted", { postedAt: "2026-12-08T10:00:00Z" }),
        item("declined", { approval: "rejected" }),
        item("pending", { approval: "pending" }),
        item("look", { status: "flagged" }),
        item("failed", { status: "failed" }),
        item("remaking", { status: "working" }),
        item("nofile", { videoUrl: undefined }),
        item("keep"),
      ],
      NOW,
    );
    expect(got.map((i) => i.id)).toEqual(["keep"]);
  });

  it("a tick made on this device a moment ago counts at once", () => {
    expect(backlogOf([item("a"), item("b")], NOW, { a: "2026-12-07" }).map((i) => i.id)).toEqual(["b"]);
  });

  it("ticks not stored with the account (before 0012): no list, rather than videos posted from another device", () => {
    const local = [item("a", { postedAt: undefined }), item("b", { postedAt: undefined })];
    expect(backlogOf(local, NOW)).toEqual([]);
    expect(render(<Backlog items={local} currentWeek={NOW} marks={{}} locale="en" onPost={() => {}} />)).toBe("");
  });

  it("includes a second-language version and a recording the clinic approved, and says which language a version is in", () => {
    const html = render(
      <Backlog items={[item("v", { kind: "translation", lang: "es" }), item("r", { kind: "recording" })]} currentWeek={NOW} marks={{}} locale="en" onPost={() => {}} />,
    );
    expect(html.match(/<li/g)).toHaveLength(2);
    expect(html).toMatch(/Spanish/i);
  });

  it("nothing to list renders nothing", () => {
    expect(render(<Backlog items={[item("p", { postedAt: "2026-12-08T10:00:00Z" })]} currentWeek={NOW} marks={{}} locale="en" onPost={() => {}} />)).toBe("");
  });

  it("shows at most five and says how many more are below; a title is text, never markup", () => {
    const many = Array.from({ length: BACKLOG_SHOWN + 3 }, (_, n) => item(`i${n}`, { title: n === 0 ? "<img src=x onerror=alert(1)>" : `Video ${n}` }));
    const html = render(<Backlog items={many} currentWeek={NOW} marks={{}} locale="en" onPost={() => {}} />);
    expect(html.match(/<li/g)).toHaveLength(BACKLOG_SHOWN);
    expect(html).toContain("3 more in the weeks below.");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
    expect(html).toContain("Post it");
    expect(html).toContain("Week of");
  });

  it("every language: its own heading and lead, a count in the 'more' line, and no claim about results", () => {
    for (const l of LOCALES) {
      const t = RETENTION_TEXT[l].backlog;
      expect(t.more, l).toContain("{n}");
      if (l !== "en") {
        expect(t.title, l).not.toBe(RETENTION_TEXT.en.backlog.title);
        expect(t.lead, l).not.toBe(RETENTION_TEXT.en.backlog.lead);
      }
      const html = render(<Backlog items={[item("a")]} currentWeek={NOW} marks={{}} locale={l} country={null} onPost={() => {}} />, l);
      expect(html, l).toContain("data-backlog");
      expect(html, l).not.toMatch(/\{\w+\}/);
    }
  });
});
