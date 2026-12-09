import type { SupabaseClient } from "@supabase/supabase-js";
import type { VideoRow } from "./email-layout";
import type { ClinicForMail } from "./lifecycle";
import { EMAIL_IMAGE_TTL_S, lifecycleConfig } from "./lifecycle";
import { postLinkUrl } from "./post-link";
import { byPostingTime, isMissingColumn, slotLabel, weekSchedule } from "./posting";
import { asLocale } from "./locale";
import { BUCKET } from "./supabase";
import { unsubscribeSecret } from "./unsubscribe-token";
import { PRACTICE_WEEK_VIDEOS } from "./entitlements";
import { postingText } from "@/content/dentvideo-posting";

/**
 * The Thursday "this week's videos are waiting" email (lifecycle.ts
 * nudge_post) sent the dentist to the app: a sign-in on a phone that is
 * usually not signed in, then finding the video, then "Post it". The Monday
 * email already has a signed, no-login page for each video (post-link.ts);
 * the reminder now lists the week's videos that have not gone out, each with
 * that same one-tap link.
 *
 *   - only videos still to post: finished, not declined, not ticked as posted;
 *   - in posting order (the app's and the Monday email's schedule);
 *   - a finished, unflagged video opens its post page ("Save & share", or
 *     "Approve & share" while it waits for the dentist's OK); one marked for
 *     a look opens the app, where its reason is shown;
 *   - a suggested day that has not passed is named; a past one is not (on
 *     Thursday "Post Mon 12:30" would read as a missed deadline);
 *   - no caption preview: the post page shows the caption, including the
 *     clinic's own edit of it.
 *
 * Nothing here approves, posts or changes anything.
 */

export type NudgeItem = {
  id: string;
  title: string | null;
  week_of: string;
  thumb_path: string | null;
  status: string;
  approval: string;
  /** Absent on a database without 0012. */
  posted_at?: string | null;
};

export function nudgeVideoRows(
  items: NudgeItem[],
  args: { week: string; language: string; country?: string | null; base: string; clinicId: string; secret: string | null; thumbUrl: (path: string) => string | undefined; now: Date },
): VideoRow[] {
  if (!args.secret) return [];
  const locale = asLocale(args.language) ?? "en";
  const p = postingText(locale);
  const today = args.now.toISOString().slice(0, 10);
  const byId = new Map(items.map((i) => [i.id, i]));
  // The schedule is spread over every made video of the week (declined and posted ones keep their place).
  const rows: VideoRow[] = [];
  for (const [id, slot] of byPostingTime(weekSchedule(items, args.week, { country: args.country, locale }))) {
    const i = byId.get(id);
    if (!i || i.approval === "rejected" || i.posted_at) continue;
    const shareable = i.status === "ready";
    rows.push({
      title: (i.title ?? "").slice(0, 80),
      thumbUrl: i.thumb_path ? args.thumbUrl(i.thumb_path) : undefined,
      slot: slot.date >= today ? p.email.postOn.replace("{slot}", slotLabel(slot, locale, args.country)) : undefined,
      href: shareable ? postLinkUrl(args.base, args.clinicId, args.week, i.id, args.secret, args.now) : `${args.base}/app`,
      action: !shareable ? p.email.lookInApp : i.approval === "approved" ? p.email.share : p.email.approveShare,
    });
  }
  return rows.slice(0, PRACTICE_WEEK_VIDEOS);
}

/**
 * The reminder's video list for one clinic and week, from the database.
 * Any failure gives no list: the reminder then goes out as it always did,
 * with its one button to the app.
 */
export function supabaseWeekVideos(db: SupabaseClient, env: Record<string, string | undefined> = process.env) {
  return async (clinic: Pick<ClinicForMail, "id" | "profile">, week: string, now: Date): Promise<VideoRow[]> => {
    try {
      const secret = unsubscribeSecret(env);
      if (!secret) return [];
      const read = (cols: string) =>
        db
          .from("dentvid_items")
          .select(cols)
          .eq("clinic_id", clinic.id)
          .eq("week_of", week)
          .eq("kind", "generated")
          .in("status", ["ready", "flagged"])
          .order("created_at", { ascending: true })
          .limit(24);
      const COLS = "id, title, week_of, thumb_path, status, approval";
      let res = await read(`${COLS}, posted_at`);
      // Before 0012 nothing can be ticked as posted: every video is still to post.
      if (res.error && isMissingColumn(res.error, "posted_at")) res = await read(COLS);
      if (res.error || !Array.isArray(res.data)) return [];
      const items = res.data as unknown as NudgeItem[];
      const paths = items.map((i) => i.thumb_path).filter((p): p is string => !!p);
      const urls = new Map<string, string>();
      if (paths.length) {
        const { data: signed } = await db.storage.from(BUCKET).createSignedUrls(paths, EMAIL_IMAGE_TTL_S);
        for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
      }
      return nudgeVideoRows(items, {
        week,
        language: clinic.profile?.language ?? "en",
        country: clinic.profile?.country ?? null,
        base: lifecycleConfig(env).base,
        clinicId: clinic.id,
        secret,
        thumbUrl: (path) => urls.get(path),
        now,
      });
    } catch (e) {
      console.warn("[dentvideo lifecycle] reminder video list unavailable", (e as Error).message);
      return [];
    }
  };
}
