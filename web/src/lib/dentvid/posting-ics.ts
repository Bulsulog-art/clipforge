import type { SupabaseClient } from "@supabase/supabase-js";
import { fillText, retentionText } from "@/content/dentvideo-retention";
import { asLocale } from "./locale";
import { byPostingTime, isMissingColumn, weekSchedule, type Slot } from "./posting";

/**
 * The week's suggested posting times as a calendar file (.ics), so "what do
 * I post when" sits in the calendar the clinic already looks at.
 *
 * One entry per video that can still be posted: made (ready or marked for a
 * look), not declined, not ticked as posted. The times are the same schedule
 * the app, the Monday email and the reminder show (posting.ts weekSchedule).
 * They are written as "floating" local times (no time zone), so 12:30 is
 * 12:30 on whatever phone or computer opens the file; the clinic posts from
 * where it is. Each entry lasts 15 minutes and carries no alarm of its own:
 * the calendar's own default applies.
 *
 * A suggestion only: nothing is posted, approved or changed by the file, and
 * it holds titles and a link to the library, never a caption or a signed link.
 *
 * GET /api/dentvideo/week/calendar?week=YYYY-MM-DD: the signed-in owner's own
 * clinic, read by owner_id through the owner's client (RLS); a week of another
 * clinic cannot be named, because the clinic is never taken from the request.
 */

export type CalendarItem = { id: string; title: string | null; status: string; approval: string; week_of: string; posted_at?: string | null };
export type CalendarClinic = { id: string; name?: string; language?: string; country?: string };

const WEEK = /^\d{4}-\d{2}-\d{2}$/;

/** RFC 5545 text: backslash, semicolon and comma escaped, a line break as \n. */
export const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines of at most 75 octets; a longer one continues on the next line after one space (RFC 5545 3.1). */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    // Continuation lines start with a space, which counts.
    if (size + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      size = 0;
    }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

/** "20261214T123000" and the same 15 minutes later, from a slot; null when the slot is not a real date and time. */
export function slotTimes(slot: Slot): { start: string; end: string } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(slot.time);
  if (!m || !WEEK.test(slot.date)) return null;
  const t = Date.parse(`${slot.date}T${m[1].padStart(2, "0")}:${m[2]}:00Z`);
  if (Number.isNaN(t)) return null;
  const local = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").slice(0, 15);
  return { start: local(t), end: local(t + 15 * 60_000) };
}

/** The calendar file; null when the week has nothing left to post. */
export function weekCalendar(items: CalendarItem[], args: { week: string; clinic: CalendarClinic; appUrl: string; now: Date }): string | null {
  const locale = asLocale(args.clinic.language) ?? "en";
  const t = retentionText(locale).calendar;
  const byId = new Map(items.map((i) => [i.id, i]));
  const events: string[] = [];
  for (const [id, slot] of byPostingTime(weekSchedule(items, args.week, { country: args.clinic.country, locale }))) {
    const i = byId.get(id);
    const at = slotTimes(slot);
    if (!i || !at || i.posted_at) continue;
    const title = (i.title ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    events.push(
      [
        "BEGIN:VEVENT",
        `UID:${id}@dentvideo.com`,
        `DTSTAMP:${stamp(args.now)}`,
        `DTSTART:${at.start}`,
        `DTEND:${at.end}`,
        `SUMMARY:${icsText(fillText(t.event, { title }))}`,
        `DESCRIPTION:${icsText(fillText(t.note, { url: args.appUrl }))}`,
        `URL:${args.appUrl}`,
        "TRANSP:TRANSPARENT",
        "END:VEVENT",
      ]
        .map(foldLine)
        .join("\r\n"),
    );
  }
  if (!events.length) return null;
  const name = (args.clinic.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80) || "DentVideo";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DentVideo//Posting times//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    foldLine(`X-WR-CALNAME:${icsText(fillText(t.name, { clinic: name }))}`),
    ...events,
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export interface CalendarStore {
  /** The signed-in owner's clinic; null when it has none. */
  clinic(ownerId: string): Promise<CalendarClinic | null>;
  /** That owner's generated videos of one week. Throws when they cannot be read. */
  items(ownerId: string, clinicId: string, week: string): Promise<CalendarItem[]>;
}

export type CalendarResult = { status: number; headers: Record<string, string>; body: string };

const plain = (status: number, body: string): CalendarResult => ({ status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }, body });

/** The answer for a signed-in owner. 400 for a week that is not a date, 404 with no clinic or nothing left to post, 503 when the videos cannot be read. */
export async function calendarFor(ownerId: string, store: CalendarStore, week: string | null, opts: { appUrl: string; now?: Date }): Promise<CalendarResult> {
  if (!week || !WEEK.test(week) || Number.isNaN(Date.parse(`${week}T00:00:00Z`))) return plain(400, "week");
  const clinic = await store.clinic(ownerId);
  if (!clinic) return plain(404, "not found");
  let items: CalendarItem[];
  try {
    items = await store.items(ownerId, clinic.id, week);
  } catch {
    return plain(503, "unavailable");
  }
  const ics = weekCalendar(items, { week, clinic, appUrl: opts.appUrl, now: opts.now ?? new Date() });
  if (!ics) return plain(404, "nothing to post");
  return {
    status: 200,
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="dentvideo-${week}.ics"`,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
    body: ics,
  };
}

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

/** Reads as the owner (`db`, RLS) and by owner_id, so only the session's own clinic and videos can come back. */
export function supabaseCalendarStore(db: SupabaseClient): CalendarStore {
  return {
    async clinic(ownerId) {
      const { data } = await db.from("dentvid_clinics").select("id, profile").eq("owner_id", ownerId).maybeSingle();
      if (!data) return null;
      const p = (data.profile ?? {}) as Record<string, unknown>;
      return { id: data.id as string, name: str(p.name, 120), language: str(p.language, 8), country: str(p.country, 8) };
    },
    async items(ownerId, clinicId, week) {
      const read = (cols: string) =>
        db.from("dentvid_items").select(cols).eq("owner_id", ownerId).eq("clinic_id", clinicId).eq("kind", "generated").eq("week_of", week).in("status", ["ready", "flagged"]).order("created_at").limit(20);
      let res = await read("id, title, status, approval, week_of, posted_at");
      // Before 0012 nothing can be ticked as posted: every video is still to post.
      if (res.error && isMissingColumn(res.error, "posted_at")) res = await read("id, title, status, approval, week_of");
      if (res.error) throw new Error(`posting calendar: ${res.error.message}`);
      return (res.data ?? []) as unknown as CalendarItem[];
    },
  };
}
