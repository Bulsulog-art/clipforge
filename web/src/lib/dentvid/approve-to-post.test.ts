import { describe, expect, it, vi } from "vitest";
import { approvePage, approveToken, handleApprove, supabaseApproveStore, videosToPost, type ApproveStore, type WeekVideo } from "./approve-link";
import { loadPostView, type PostItem, type PostLinkStore } from "./post-link";
import { fakeItemsDb } from "./fake-items-db";
import { POSTING_TEXT } from "@/content/dentvideo-posting";
import { LIFECYCLE_COPY } from "@/content/dentvideo-lifecycle";
import { LOCALES } from "@/content/dentvideo";

/**
 * "Approve all" from the Monday email: after the tap, the page's only way on
 * was "Open my library", a sign-in on a phone that came from an email. It now
 * lists the approved videos still to post, each with its own no-login post
 * page under the same signed link, so approving leads straight to posting.
 */
const SECRET = "s";
const CLINIC = "7d1c6a0e-3b2f-4e5d-9a8b-1c2d3e4f5a6b";
const OTHER = "22222222-2222-4222-8222-222222222222";
const WEEK = "2026-11-09";
const NOW = new Date("2026-11-09T07:00:00Z");
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const video = (n: number, over: Partial<WeekVideo> = {}): WeekVideo => ({ id: id(n), title: `Video ${n}`, status: "ready", approval: "pending", week_of: WEEK, posted_at: null, ...over });

function memory(videos: WeekVideo[], plan = "active") {
  const s: ApproveStore = {
    clinic: async () => ({ plan, language: "en", country: "GB" }),
    pending: async () => videos.filter((v) => v.status === "ready" && v.approval === "pending").map((v) => ({ id: v.id, title: v.title })),
    approve: async (_c, _w, ids) => {
      for (const v of videos) if (ids.includes(v.id)) v.approval = "approved";
      return ids.length;
    },
    week: vi.fn(async () => videos),
  };
  return s;
}
const t = approveToken(CLINIC, WEEK, SECRET, NOW);
const url = `https://dentvideo.com/api/dentvideo/approve?t=${encodeURIComponent(t)}`;
const deps = (s: ApproveStore, over: Record<string, unknown> = {}) => ({ store: () => s, secret: SECRET, appUrl: "https://dentvideo.com/app", postUrl: "https://dentvideo.com/post", now: () => NOW, ...over });
const links = (html: string) => [...html.matchAll(/href="(https:\/\/dentvideo\.com\/post\?[^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));

describe("which videos are still to post", () => {
  it("approved, finished, unflagged and not ticked as posted, in posting order", () => {
    const list = videosToPost(
      [video(3, { approval: "approved" }), video(1, { approval: "approved" }), video(2, { approval: "approved", posted_at: "2026-11-09T10:00:00Z" }), video(4), video(5, { approval: "rejected" }), video(6, { status: "flagged", approval: "approved" })],
      WEEK,
      { country: "GB", language: "en" },
    );
    expect(list.map((v) => v.title)).toEqual(["Video 1", "Video 3"]);
  });
});

describe("the approve page after the tap", () => {
  it("lists every video just approved with its own post page, under the same token", async () => {
    const s = memory([video(1), video(2), video(3, { status: "flagged" })]);
    const res = await handleApprove({ method: "POST", url }, deps(s));
    expect(res.status).toBe(200);
    expect(res.body).toContain(LIFECYCLE_COPY.en.approvePage.doneTitle);
    const hrefs = links(res.body);
    expect(hrefs.map((h) => new URL(h).searchParams.get("v"))).toEqual([id(1), id(2)]);
    for (const h of hrefs) expect(new URL(h).searchParams.get("t")).toBe(t);
    expect(res.body).toContain("Video 1");
    expect(res.body).toContain(POSTING_TEXT.en.email.share.replace("&", "&amp;"));
    // The flagged video was not approved and is not offered for posting.
    expect(res.body).not.toContain("Video 3");
    // The library is still one tap away.
    expect(res.body).toContain('href="https://dentvideo.com/app"');
  });

  it("opened again with nothing left to approve, it still shows what is waiting to be posted", async () => {
    const s = memory([video(1, { approval: "approved" }), video(2, { approval: "approved", posted_at: "2026-11-09T10:00:00Z" })]);
    const res = await handleApprove({ method: "GET", url }, deps(s));
    expect(res.body).toContain(LIFECYCLE_COPY.en.approvePage.nothingTitle);
    expect(links(res.body).map((h) => new URL(h).searchParams.get("v"))).toEqual([id(1)]);
  });

  it("GET with videos to approve changes nothing and lists nothing to post (a mail scanner opens links)", async () => {
    const s = memory([video(1), video(2, { approval: "approved" })]);
    const res = await handleApprove({ method: "GET", url }, deps(s));
    expect(res.body).toContain('<form method="post"');
    expect(links(res.body)).toEqual([]);
    expect(s.week).not.toHaveBeenCalled();
  });

  it("a paused or cancelled clinic, a bad or expired token: no list, and the videos are never read", async () => {
    const paused = memory([video(1, { approval: "approved" })], "paused");
    expect(links((await handleApprove({ method: "POST", url }, deps(paused))).body)).toEqual([]);
    expect(paused.week).not.toHaveBeenCalled();
    const s = memory([video(1, { approval: "approved" })]);
    const forged = url.replace(CLINIC, OTHER);
    const bad = await handleApprove({ method: "POST", url: forged }, deps(s));
    expect(bad.status).toBe(400);
    expect(links(bad.body)).toEqual([]);
    const late = await handleApprove({ method: "POST", url }, deps(s, { now: () => new Date(NOW.getTime() + 11 * 86_400_000) }));
    expect(late.status).toBe(400);
    expect(s.week).not.toHaveBeenCalled();
  });

  it("a list that cannot be read leaves the page as it was: approved, with the library button", async () => {
    const s = memory([video(1)]);
    s.week = async () => {
      throw new Error("timeout");
    };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await handleApprove({ method: "POST", url }, deps(s));
    warn.mockRestore();
    expect(res.status).toBe(200);
    expect(res.body).toContain(LIFECYCLE_COPY.en.approvePage.doneTitle);
    expect(links(res.body)).toEqual([]);
  });

  it("without a post page address (or a store that cannot list the week) nothing is listed", async () => {
    const s = memory([video(1)]);
    expect(links((await handleApprove({ method: "POST", url }, deps(s, { postUrl: undefined }))).body)).toEqual([]);
    const { week: _week, ...bare } = memory([video(1)]);
    expect(links((await handleApprove({ method: "POST", url }, deps(bare))).body)).toEqual([]);
  });

  it("escapes a title and only renders absolute links", () => {
    const html = approvePage({ language: "en", state: "done", items: [], count: 1, appUrl: "https://dentvideo.com/app", action: "", post: [{ title: "Brushing <basics>", href: "https://dentvideo.com/post?t=x&v=1" }, { title: "Relative", href: "/post?t=x&v=2" }] });
    expect(html).toContain("Brushing &lt;basics&gt;");
    expect(html).not.toContain("Relative");
    // Never on the confirm, invalid or error pages.
    for (const state of ["confirm", "invalid", "error"] as const) {
      expect(approvePage({ language: "en", state, items: [], count: 0, appUrl: "https://dentvideo.com/app", action: "", post: [{ title: "X", href: "https://dentvideo.com/post?t=x&v=1" }] })).not.toContain("data-to-post");
    }
  });

  it("the link's label is in the clinic's language", () => {
    for (const l of LOCALES) {
      const html = approvePage({ language: l, state: "done", items: [], count: 1, appUrl: "https://dentvideo.com/app", action: "", post: [{ title: "T", href: "https://dentvideo.com/post?t=x&v=1" }] });
      expect(html).toContain(POSTING_TEXT[l].email.share.replace(/&/g, "&amp;"));
    }
  });

  it("each listed link opens that video's post page, and only this clinic's week is read", async () => {
    const s = memory([video(1)]);
    const [href] = links((await handleApprove({ method: "POST", url }, deps(s))).body);
    const u = new URL(href);
    const items: PostItem[] = [{ id: id(1), title: "Video 1", kind: "generated", status: "ready", approval: "approved", week_of: WEEK, video_path: "o/1.mp4", thumb_path: null, copy: null, posted_at: null }];
    const week = vi.fn(async (c: string, w: string) => (c === CLINIC && w === WEEK ? items : []));
    const store: PostLinkStore = {
      clinic: async (c) => (c === CLINIC ? { plan: "active", language: "en", name: "Clinic" } : null),
      week,
      approve: async () => false,
      posted: async () => "ok",
      signed: async (paths) => new Map(paths.map((p) => [p, `https://liman.example/${p}`])),
    };
    expect((await loadPostView(u.searchParams.get("t"), u.searchParams.get("v"), { store, secret: SECRET, now: NOW })).state).toBe("ready");
    expect(week.mock.calls.every(([c, w]) => c === CLINIC && w === WEEK)).toBe(true);
  });
});

describe("the week's videos from the database", () => {
  const row = (n: number, over: Record<string, unknown> = {}) => ({ ...video(n, { approval: "approved" }), clinic_id: CLINIC, kind: "generated", created_at: `2026-11-09T06:0${n}:00Z`, ...over });

  it("reads only this clinic's generated, finished videos of the token's week", async () => {
    const { db, queries } = fakeItemsDb([row(1), row(2, { clinic_id: OTHER }), row(3, { week_of: "2026-11-02" }), row(4, { kind: "translation" }), row(5, { status: "rejected" }), row(6, { title: null })]);
    const rows = await supabaseApproveStore(db).week!(CLINIC, WEEK);
    expect(rows.map((r) => r.id)).toEqual([id(1), id(6)]);
    expect(rows[1].title).toBe("");
    expect(queries[0].eq).toEqual({ clinic_id: CLINIC, week_of: WEEK, kind: "generated" });
  });

  it("before 0012 every approved video is still to post; another failure is an error, not an empty week", async () => {
    const old = fakeItemsDb([row(1, { posted_at: "2026-11-09T10:00:00Z" })], { noPostedAt: true });
    const rows = await supabaseApproveStore(old.db).week!(CLINIC, WEEK);
    expect(videosToPost(rows, WEEK, { country: "GB", language: "en" })).toHaveLength(1);
    await expect(supabaseApproveStore(fakeItemsDb([row(1)], { fail: true }).db).week!(CLINIC, WEEK)).rejects.toThrow(/timeout/);
  });
});
