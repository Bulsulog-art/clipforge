import { describe, expect, it } from "vitest";
import { calendarFor, foldLine, icsText, slotTimes, supabaseCalendarStore, weekCalendar, type CalendarItem, type CalendarStore } from "./posting-ics";
import { fakeItemsDb } from "./fake-items-db";
import { LOCALES } from "@/content/dentvideo-locales";
import { RETENTION_TEXT } from "@/content/dentvideo-retention";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WEEK = "2026-12-14";
const NOW = new Date("2026-12-14T07:00:00Z");
const APP = "https://dentvideo.com/app";
const item = (n: number, over: Partial<CalendarItem> = {}): CalendarItem => ({ id: id(n), title: `Video ${n}`, status: "ready", approval: "approved", week_of: WEEK, posted_at: null, ...over });
const five = [1, 2, 3, 4, 5].map((n) => item(n));
const clinic = { id: id(900), name: "Smile", language: "en", country: "GB" };

describe("the week's posting times as a calendar file", () => {
  it("one entry per video still to post, Monday to Friday, as floating local times", () => {
    const ics = weekCalendar(five, { week: WEEK, clinic, appUrl: APP, now: NOW })!;
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(5);
    const starts = [...ics.matchAll(/DTSTART:(\S+)/g)].map((m) => m[1]);
    expect(starts.map((s) => s.slice(0, 8))).toEqual(["20261214", "20261215", "20261216", "20261217", "20261218"]);
    // Floating: no Z and no TZID, so 12:30 is 12:30 on the device that opens it.
    for (const s of starts) expect(s).toMatch(/^\d{8}T\d{6}$/);
    expect(ics).not.toMatch(/TZID|DTSTART:[^\r\n]*Z/);
    expect(ics).toContain("SUMMARY:Post: Video 1");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    // Every line break is CRLF.
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("leaves out a declined video and one already ticked as posted; the others keep their own day", () => {
    const ics = weekCalendar([item(1, { posted_at: "2026-12-14T12:00:00Z" }), item(2, { approval: "rejected" }), item(3), item(4), item(5)], { week: WEEK, clinic, appUrl: APP, now: NOW })!;
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect([...ics.matchAll(/DTSTART:(\d{8})/g)].map((m) => m[1])).toEqual(["20261216", "20261217", "20261218"]);
    expect(ics).not.toContain("Video 1");
    expect(ics).not.toContain("Video 2");
  });

  it("nothing left to post: no file", () => {
    expect(weekCalendar([], { week: WEEK, clinic, appUrl: APP, now: NOW })).toBeNull();
    expect(weekCalendar(five.map((i) => ({ ...i, posted_at: "2026-12-14T12:00:00Z" })), { week: WEEK, clinic, appUrl: APP, now: NOW })).toBeNull();
    // Another week's videos are not this week's.
    expect(weekCalendar(five, { week: "2026-12-21", clinic, appUrl: APP, now: NOW })).toBeNull();
  });

  it("holds titles and the library link only: no caption, no signed link", () => {
    const ics = weekCalendar(five, { week: WEEK, clinic, appUrl: APP, now: NOW })!;
    expect(ics).toContain(`URL:${APP}`);
    expect(ics).not.toMatch(/[?&]t=|token|\/post\b/);
  });

  it("a title cannot break the file: separators are escaped and long lines folded", () => {
    const title = "Whitening; safe, or not?\nSecond line \\ end " + "ü".repeat(80);
    const ics = weekCalendar([item(1, { title })], { week: WEEK, clinic, appUrl: APP, now: NOW })!;
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain("Whitening\; safe\\, or not? Second line \\\\ end");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(icsText("a\nb")).toBe("a\\nb");
    expect(foldLine("x".repeat(160)).split("\r\n ").map((l) => l.length)).toEqual([75, 74, 11]);
  });

  it("a slot that is not a time gives no entry", () => {
    expect(slotTimes({ date: WEEK, weekday: 0, time: "soon" })).toBeNull();
    expect(slotTimes({ date: "nope", weekday: 0, time: "12:30" })).toBeNull();
    expect(slotTimes({ date: WEEK, weekday: 0, time: "9:05" })).toEqual({ start: "20261214T090500", end: "20261214T092000" });
  });

  it("every language has its own words, with the title and the link in them", () => {
    for (const l of LOCALES) {
      const c = RETENTION_TEXT[l].calendar;
      expect(c.event, l).toContain("{title}");
      expect(c.note, l).toContain("{url}");
      expect(c.name, l).toContain("{clinic}");
      if (l !== "en") expect(c.add, l).not.toBe(RETENTION_TEXT.en.calendar.add);
      const ics = weekCalendar(five, { week: WEEK, clinic: { ...clinic, language: l }, appUrl: APP, now: NOW })!;
      expect(ics, l).not.toMatch(/\{(title|url|clinic)\}/);
    }
  });
});

describe("GET /api/dentvideo/week/calendar", () => {
  const store = (over: Partial<CalendarStore> = {}): CalendarStore & { asked: unknown[][] } => {
    const asked: unknown[][] = [];
    return {
      asked,
      clinic: async (ownerId) => (asked.push(["clinic", ownerId]), clinic),
      items: async (...a) => (asked.push(["items", ...a]), five),
      ...over,
    };
  };

  it("the owner's week: a calendar file to download", async () => {
    const s = store();
    const r = await calendarFor(id(1), s, WEEK, { appUrl: APP, now: NOW });
    expect(r.status).toBe(200);
    expect(r.headers["content-type"]).toBe("text/calendar; charset=utf-8");
    expect(r.headers["content-disposition"]).toBe(`attachment; filename="dentvideo-${WEEK}.ics"`);
    expect(r.headers["cache-control"]).toBe("no-store");
    expect(r.body).toContain("BEGIN:VEVENT");
    // The clinic comes from the session's user, the videos from that clinic: nothing from the request but the week.
    expect(s.asked).toEqual([["clinic", id(1)], ["items", id(1), clinic.id, WEEK]]);
  });

  it("a week that is not a date is refused before anything is read", async () => {
    for (const week of [null, "", "2026-12-14' or 1=1", "2026-13-40", "next", `${id(2)}`]) {
      const s = store();
      const r = await calendarFor(id(1), s, week, { appUrl: APP, now: NOW });
      expect(r.status, String(week)).toBe(400);
      expect(s.asked).toEqual([]);
    }
  });

  it("no clinic, or nothing to post: 404 and no file", async () => {
    expect((await calendarFor(id(1), store({ clinic: async () => null }), WEEK, { appUrl: APP })).status).toBe(404);
    const none = await calendarFor(id(1), store({ items: async () => [] }), WEEK, { appUrl: APP });
    expect(none.status).toBe(404);
    expect(none.headers["content-type"]).toMatch(/^text\/plain/);
  });

  it("the videos cannot be read: 503, never an empty calendar", async () => {
    const r = await calendarFor(
      id(1),
      store({
        items: async () => {
          throw new Error("timeout");
        },
      }),
      WEEK,
      { appUrl: APP },
    );
    expect(r.status).toBe(503);
    expect(r.body).not.toContain("VCALENDAR");
  });

  it("another clinic's videos never come back: every read is by the session's owner", async () => {
    const mine = { owner_id: id(1), clinic_id: id(900), kind: "generated", created_at: "1" };
    const theirs = { owner_id: id(2), clinic_id: id(901), kind: "generated", created_at: "1" };
    const rows = [
      { ...item(1), ...mine },
      { ...item(2, { title: "Their video" }), ...theirs },
      // A row that names my clinic but another owner (it cannot exist; if it did, it is still not mine).
      { ...item(3, { title: "Odd row" }), ...mine, owner_id: id(2) },
    ];
    const { db, queries } = fakeItemsDb(rows);
    const got = await supabaseCalendarStore(db).items(id(1), id(900), WEEK);
    expect(got.map((r) => r.title)).toEqual(["Video 1"]);
    expect(queries[0].eq).toMatchObject({ owner_id: id(1), clinic_id: id(900), week_of: WEEK, kind: "generated" });
    // The other owner naming my clinic id gets only rows that are theirs, never mine.
    const asOther = await supabaseCalendarStore(db).items(id(2), id(900), WEEK);
    expect(asOther.map((r) => r.title)).toEqual(["Odd row"]);
  });

  it("a database without posted ticks (0012): every video is still to post; any other failure throws", async () => {
    const rows = [{ ...item(1), owner_id: id(1), clinic_id: id(900), kind: "generated", created_at: "1" }];
    const old = fakeItemsDb(rows, { noPostedAt: true });
    expect(await supabaseCalendarStore(old.db).items(id(1), id(900), WEEK)).toHaveLength(1);
    expect(old.queries).toHaveLength(2);
    await expect(supabaseCalendarStore(fakeItemsDb(rows, { fail: true }).db).items(id(1), id(900), WEEK)).rejects.toThrow(/posting calendar/);
  });
});
