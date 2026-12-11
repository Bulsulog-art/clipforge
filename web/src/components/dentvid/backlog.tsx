import { Send } from "lucide-react";
import type { Locale } from "@/content/dentvideo-locales";
import { appText } from "@/content/dentvideo-app";
import { versionLabel } from "@/content/dentvideo-practice";
import { fillText } from "@/lib/dentvid/fill-text";
import { useRetentionText } from "./retention-text";
import { weekLabelDate, type PostedMarks } from "@/lib/dentvid/app-ui";
import type { LibraryItem } from "./library";

/**
 * "Approved, not posted yet": videos from earlier weeks the clinic approved
 * and never ticked as posted. They sat in folded weeks further down the
 * library and were never shown again, so an approved video that missed its
 * week was, in practice, lost. The list puts them one tap from "Post it".
 *
 *   - earlier weeks only (this week has its own checklist);
 *   - finished, approved, not ticked as posted. A video marked for a look, a
 *     declined one, or one being re-made is not offered;
 *   - only when the ticks are stored with the account (0012). With ticks kept
 *     on one device, another device would list videos that were posted long
 *     ago, so the list stays away;
 *   - newest first, at most BACKLOG_SHOWN, with a line saying how many more
 *     are in the weeks below.
 *
 * It says what is true (approved, not ticked as posted, still in the
 * library) and nothing about what posting them will do.
 */
export const BACKLOG_SHOWN = 5;

type BacklogItem = Pick<LibraryItem, "id" | "kind" | "status" | "approval" | "title" | "week_of" | "postedAt" | "lang" | "videoUrl">;

export function backlogOf<T extends BacklogItem>(items: T[], currentWeek: string, marks: PostedMarks = {}): T[] {
  // Without stored ticks there is no telling what was posted from another device.
  if (!items.some((i) => i.postedAt !== undefined)) return [];
  return items
    .filter((i) => i.week_of < currentWeek && i.status === "ready" && i.approval === "approved" && !!i.videoUrl && !i.postedAt && !marks[i.id])
    .sort((a, b) => (a.week_of < b.week_of ? 1 : a.week_of > b.week_of ? -1 : 0));
}

export function Backlog({
  items,
  currentWeek,
  marks,
  locale,
  country,
  onPost,
}: {
  items: BacklogItem[];
  currentWeek: string;
  marks: PostedMarks;
  locale: Locale;
  country?: string | null;
  /** Opens the video where it can be saved, shared and ticked as posted. */
  onPost: (week: string, id: string) => void;
}) {
  const t = useRetentionText()?.backlog;
  const all = backlogOf(items, currentWeek, marks);
  if (!t || !all.length) return null;
  const text = appText(locale);
  const shown = all.slice(0, BACKLOG_SHOWN);
  return (
    <section aria-labelledby="dv-backlog" data-backlog className="mt-10">
      <h2 id="dv-backlog" className="text-lg font-semibold text-dv-ink">{t.title}</h2>
      <p className="mt-1 text-sm text-dv-muted">{t.lead}</p>
      <ul className="mt-4 divide-y divide-dv-line rounded-2xl bg-white ring-1 ring-inset ring-dv-line">
        {shown.map((i) => (
          <li key={i.id} className="flex items-center gap-3 px-3 py-2 sm:px-4">
            <span className="min-w-0 flex-1">
              <span dir="auto" className="line-clamp-2 text-start text-sm font-medium text-dv-ink [overflow-wrap:anywhere]">{i.title}</span>
              <span className="block text-xs text-dv-muted">
                {fillText(text.home.weekOf, { date: weekLabelDate(i.week_of, locale, country) })}
                {i.kind === "translation" && i.lang ? ` · ${versionLabel(locale, i.lang)}` : ""}
              </span>
            </span>
            <button type="button" onClick={() => onPost(i.week_of, i.id)} className="dv-btn dv-btn-secondary min-h-11 shrink-0 px-4 py-2 text-sm !text-dv-teal">
              <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
              {text.library.post.title}
            </button>
          </li>
        ))}
      </ul>
      {all.length > shown.length && <p className="mt-2 text-xs text-dv-muted">{fillText(t.more, { n: all.length - shown.length })}</p>}
    </section>
  );
}
