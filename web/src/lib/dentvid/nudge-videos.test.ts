import { describe, expect, it, vi } from "vitest";
import { nudgeVideoRows, supabaseWeekVideos, type NudgeItem } from "./nudge-videos";
import { fakeItemsDb } from "./fake-items-db";
import { verifyApproveToken } from "./approve-link";
import { handlePostAction, loadPostView, type PostItem, type PostLinkStore } from "./post-link";
import { lifecycleConfig, runPaying, type ClinicForMail, type LifecycleStore, type LogRow, type Sender } from "./lifecycle";
import { notPostedEmail } from "./lifecycle-email";
import { POSTING_TEXT } from "@/content/dentvideo-posting";
import { LOCALES } from "@/content/dentvideo";
import type { VideoRow } from "./email-layout";

/**
 * The Thursday "this week's videos are waiting" reminder lists the videos
 * still to post, each with its signed no-login post page: posting is one tap
 * from the email, as it is from the Monday email. Before, its only way on was
 * a button to the app (a sign-in on a phone that came from an email).
 */
const SECRET = "test-secret-0123456789";
const CLINIC = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const WEEK = "2026-11-09";
// Thursday 12 Nov 2026, 10:23 UTC = 13:23 in Istanbul.
const THU = new Date("2026-11-12T10:23:00Z");
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const item = (n: number, over: Partial<NudgeItem> = {}): NudgeItem => ({ id: id(n), title: `Video ${n}`, week_of: WEEK, thumb_path: `o/${n}.jpg`, status: "ready", approval: "approved", posted_at: null, ...over });
const args = (over: Partial<Parameters<typeof nudgeVideoRows>[1]> = {}) => ({
  week: WEEK,
  language: "en",
  country: "GB",
  base: "https://dentvideo.com",
  clinicId: CLINIC,
  secret: SECRET as string | null,
  thumbUrl: (p: string) => `https://liman.example/${p}?sig=1`,
  now: THU,
  ...over,
});

describe("the reminder's video list", () => {
  it("lists only what is still to post: not a declined video, not one ticked as posted", () => {
    const rows = nudgeVideoRows([item(1), item(2, { approval: "rejected" }), item(3, { posted_at: "2026-11-10T09:00:00Z" }), item(4, { approval: "pending" }), item(5, { status: "flagged", approval: "pending" })], args());
    expect(rows.map((r) => r.title)).toEqual(["Video 1", "Video 4", "Video 5"]);
  });

  it("an approved video opens its own post page; a waiting one says approve; a flagged one opens the app", () => {
    const rows = nudgeVideoRows([item(1), item(2, { approval: "pending" }), item(3, { status: "flagged", approval: "pending" })], args());
    const [approved, pending, flagged] = rows;
    expect(approved.action).toBe(POSTING_TEXT.en.email.share);
    expect(pending.action).toBe(POSTING_TEXT.en.email.approveShare);
    expect(flagged.action).toBe(POSTING_TEXT.en.email.lookInApp);
    expect(flagged.href).toBe("https://dentvideo.com/app");
    const u = new URL(approved.href);
    expect(u.origin + u.pathname).toBe("https://dentvideo.com/post");
    expect(u.searchParams.get("v")).toBe(id(1));
    // The link is this clinic's and this week's, and works for ten days from the reminder.
    expect(verifyApproveToken(u.searchParams.get("t"), SECRET, THU)).toEqual({ clinicId: CLINIC, week: WEEK });
    expect(verifyApproveToken(u.searchParams.get("t"), SECRET, new Date(THU.getTime() + 11 * 86_400_000))).toBeNull();
    expect(verifyApproveToken(u.searchParams.get("t"), "another-secret", THU)).toBeNull();
  });

  it("names a suggested day that is still ahead and leaves out one that has passed", () => {
    // Five videos: Mon … Fri. On Thursday, Monday to Wednesday are gone.
    const rows = nudgeVideoRows([1, 2, 3, 4, 5].map((n) => item(n)), args());
    expect(rows.map((r) => r.slot)).toEqual([undefined, undefined, undefined, "Post Thu 12:30", "Post Fri 19:00"]);
  });

  it("is in posting order whatever order the rows come in, and never more than a Practice week", () => {
    const rows = nudgeVideoRows([3, 1, 2].map((n) => item(n)), args());
    expect(rows.map((r) => r.title)).toEqual(["Video 1", "Video 2", "Video 3"]);
    expect(nudgeVideoRows([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => item(n)), args())).toHaveLength(7);
  });

  it("signs the poster, shows no caption (the post page has the clinic's own text), and gives no list without a secret", () => {
    const [row] = nudgeVideoRows([item(1)], args());
    expect(row.thumbUrl).toBe("https://liman.example/o/1.jpg?sig=1");
    expect(row.caption).toBeUndefined();
    expect(nudgeVideoRows([item(1)], args({ secret: null }))).toEqual([]);
  });

  it("speaks the clinic's language in all eight, English for any other", () => {
    for (const l of LOCALES) expect(nudgeVideoRows([item(1)], args({ language: l }))[0].action).toBe(POSTING_TEXT[l].email.share);
    expect(nudgeVideoRows([item(1)], args({ language: "it" }))[0].action).toBe(POSTING_TEXT.en.email.share);
  });

  it("the link opens that one video and nothing of another clinic", async () => {
    const [row] = nudgeVideoRows([item(1)], args());
    const u = new URL(row.href);
    const items: PostItem[] = [{ id: id(1), title: "Video 1", kind: "generated", status: "ready", approval: "approved", week_of: WEEK, video_path: "o/1.mp4", thumb_path: null, copy: null, posted_at: null }];
    const week = vi.fn(async (c: string, w: string) => (c === CLINIC && w === WEEK ? items : []));
    const store: PostLinkStore = {
      clinic: async (c) => (c === CLINIC || c === OTHER ? { plan: "active", language: "en", name: "Clinic" } : null),
      week,
      approve: async () => false,
      posted: async () => "ok",
      signed: async (paths) => new Map(paths.map((p) => [p, `https://liman.example/${p}`])),
    };
    const view = await loadPostView(u.searchParams.get("t"), u.searchParams.get("v"), { store, secret: SECRET, now: THU });
    expect(view.state).toBe("ready");
    // Only the token's own clinic and week were ever read.
    expect(week.mock.calls.every(([c, w]) => c === CLINIC && w === WEEK)).toBe(true);
    // The same token with another clinic's video id shows nothing and changes nothing.
    const foreign = "99999999-9999-4999-8999-999999999999";
    expect((await loadPostView(u.searchParams.get("t"), foreign, { store, secret: SECRET, now: THU })).state).toBe("nothing");
    const r = await handlePostAction({ t: u.searchParams.get("t"), v: foreign, action: "approve" }, { store, secret: SECRET, now: THU });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });
});

describe("the reminder email with its videos", () => {
  const base = { language: "en", clinicName: "Smile", url: "https://dentvideo.com/app", unsubscribeUrl: "https://dentvideo.com/u", approved: 2, pending: 1 };
  const videos: VideoRow[] = [
    { title: "Does whitening thin enamel?", href: "https://dentvideo.com/post?t=tok&v=1", action: "Save & share", thumbUrl: "https://liman.example/1.jpg", slot: "Post Thu 12:30" },
    { title: "Bleeding gums", href: "https://dentvideo.com/post?t=tok&v=2", action: "Approve & share" },
  ];

  it("lists each video with its link, after the main button", () => {
    const m = notPostedEmail({ ...base, videos });
    expect(m.html).toContain("https://dentvideo.com/post?t=tok&amp;v=1");
    expect(m.html).toContain("Does whitening thin enamel?");
    expect(m.html).toContain("Save &amp; share");
    expect(m.html).toContain("Post Thu 12:30");
    expect(m.html.indexOf("https://dentvideo.com/app")).toBeLessThan(m.html.indexOf("https://dentvideo.com/post?t=tok"));
    // The plain-text part carries the links too.
    expect(m.text).toContain("Save & share: https://dentvideo.com/post?t=tok&v=1");
    expect(m.text).toContain("Approve & share: https://dentvideo.com/post?t=tok&v=2");
  });

  it("without a list it is the short reminder it always was", () => {
    const plain = notPostedEmail(base);
    expect(notPostedEmail({ ...base, videos: [] }).html).toBe(plain.html);
    expect(plain.html).not.toContain("/post?");
  });

  it("drops a row whose link an email client could not open", () => {
    const m = notPostedEmail({ ...base, videos: [{ title: "Relative", href: "/dentvideo/app", action: "Save & share" }] });
    expect(m.html).not.toContain("Relative");
  });
});

describe("the hourly run", () => {
  const clinic: ClinicForMail = { id: CLINIC, owner_id: "owner-1", profile: { name: "Klinik", language: "tr", country: "TR" }, plan: "active", created_at: "2026-08-01T00:00:00Z", email_opt_out_at: null };
  function setup(weekVideos?: LifecycleStore["weekVideos"]) {
    const log: LogRow[] = [];
    const store: LifecycleStore = {
      trialClinics: async () => [],
      activeClinics: async () => [clinic],
      logs: async () => log,
      clinic: async () => clinic,
      claim: async (cid, kind) => (log.push({ clinic_id: cid, kind, sent_at: "" }), true),
      release: async () => {},
      owner: async () => ({ email: "dentist@x.test", verified: true }),
      optOut: async () => true,
      weekStats: async () => ({ approved: 2, pending: 0, shared: 0, posted: 0, firstReadyAt: "2026-11-08T22:00:00Z" }),
      monthStats: async () => null,
      ...(weekVideos ? { weekVideos } : {}),
    };
    const sent: { to: string; html: string }[] = [];
    const send: Sender = async (to, m) => (sent.push({ to, html: m.html }), true);
    const config = lifecycleConfig({ NEXT_PUBLIC_DENTVIDEO_URL: "https://dentvideo.com", DENTVIDEO_UNSUBSCRIBE_SECRET: SECRET, RESEND_API_KEY: "x" });
    return { deps: { store, send, allow: async () => true, config, now: THU }, sent };
  }

  it("asks for this clinic's videos of this week and puts them in the reminder", async () => {
    const weekVideos = vi.fn(async () => [{ title: "Diş taşı", href: "https://dentvideo.com/post?t=tok&v=1", action: "Kaydet ve paylaş" }]);
    const { deps, sent } = setup(weekVideos);
    const res = await runPaying(deps);
    expect(res.sent).toBe(1);
    expect(weekVideos).toHaveBeenCalledWith(clinic, WEEK, THU);
    expect(sent[0].html).toContain("https://dentvideo.com/post?t=tok&amp;v=1");
  });

  it("a list that cannot be read never stops the reminder", async () => {
    const { deps, sent } = setup(async () => {
      throw new Error("storage down");
    });
    expect((await runPaying(deps)).sent).toBe(1);
    expect(sent[0].html).not.toContain("/post?");
  });

  it("a store without the list sends the reminder as before", async () => {
    const { deps, sent } = setup();
    expect((await runPaying(deps)).sent).toBe(1);
    expect(sent).toHaveLength(1);
  });
});

describe("the reminder's video list from the database", () => {
  const ENV = { NEXT_PUBLIC_DENTVIDEO_URL: "https://dentvideo.com", DENTVIDEO_UNSUBSCRIBE_SECRET: SECRET };
  const clinic = { id: CLINIC, profile: { language: "en", country: "GB" } };
  const row = (n: number, over: Record<string, unknown> = {}) => ({ ...item(n), clinic_id: CLINIC, kind: "generated", created_at: `2026-11-09T06:0${n}:00Z`, ...over });

  it("reads only this clinic's generated, finished videos of this week", async () => {
    const { db, queries, signed } = fakeItemsDb([
      row(1),
      row(2, { clinic_id: OTHER }),
      row(3, { week_of: "2026-11-02" }),
      row(4, { kind: "translation" }),
      row(5, { kind: "recording" }),
      row(6, { status: "rejected" }),
    ]);
    const rows = await supabaseWeekVideos(db, ENV)(clinic, WEEK, THU);
    expect(rows.map((r) => r.title)).toEqual(["Video 1"]);
    expect(queries).toHaveLength(1);
    expect(queries[0].eq).toEqual({ clinic_id: CLINIC, week_of: WEEK, kind: "generated" });
    expect(queries[0].in).toEqual({ status: ["ready", "flagged"] });
    // Only this clinic's own poster was signed.
    expect(signed).toEqual([["o/1.jpg"]]);
    expect(new URL(rows[0].href).searchParams.get("v")).toBe(id(1));
  });

  it("before 0012 no video can be ticked as posted: every finished video is still to post", async () => {
    const { db, queries } = fakeItemsDb([row(1, { posted_at: "2026-11-10T09:00:00Z" }), row(2)], { noPostedAt: true });
    const rows = await supabaseWeekVideos(db, ENV)(clinic, WEEK, THU);
    expect(rows.map((r) => r.title)).toEqual(["Video 1", "Video 2"]);
    expect(queries.map((q) => /posted_at/.test(q.cols))).toEqual([true, false]);
  });

  it("a failed read, or no secret to sign with, gives no list (the reminder still goes out)", async () => {
    expect(await supabaseWeekVideos(fakeItemsDb([row(1)], { fail: true }).db, ENV)(clinic, WEEK, THU)).toEqual([]);
    const none = fakeItemsDb([row(1)]);
    expect(await supabaseWeekVideos(none.db, { NEXT_PUBLIC_DENTVIDEO_URL: "https://dentvideo.com" })(clinic, WEEK, THU)).toEqual([]);
    expect(none.queries).toHaveLength(0);
  });
});
