"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Languages, CalendarClock, Check, CheckCheck, ChevronDown, ChevronRight, Circle, CircleCheck, Flame, Loader2, Play, RotateCcw, Send } from "lucide-react";
import { BackgroundPicker } from "./background-picker";
import type { TopicChoiceView } from "@/lib/dentvid/topic-prefs";
import { canAskChange, changesOverCode, decisionFailure, DeclineForm, postText, ReviewPlayer, SignInAgainLink, useChangeHandover, usePosted, type Decide } from "./review-player";
import { useReveal } from "@/lib/dentvid/reveal";
import type { Locale } from "@/content/dentvideo";
import { appText, countText, fmt, type AppText } from "@/content/dentvideo-app";
import { reasonText } from "@/content/dentvideo-reasons";
import { versionLabel } from "@/content/dentvideo-practice";
import { libraryWeeksText } from "@/content/dentvideo-library-weeks";
import { PANEL_NOTES } from "@/content/dentvideo-panel-notes";
import type { ClinicReason } from "@/lib/dentvid/reasons";
import {
  approvableIds,
  cardState,
  firstToReview,
  groupByWeek,
  nextAction,
  postingProgress,
  postingStreak,
  reviewQueue,
  titleWithCount,
  weekLabelDate,
  weekSummary,
  delayNote,
  weeksAgo,
  type CardState,
  type PostedMarks,
} from "@/lib/dentvid/app-ui";
import { earlierWeeksHref, LIBRARY_WEEKS, nextDeliveryWeek, notMadeTopics, planEndsBefore, withEarlierPosts } from "@/lib/dentvid/library-weeks";
import { byPostingTime, slotLabel, weekSchedule, type PostTexts } from "@/lib/dentvid/posting";
import { postingText } from "@/content/dentvideo-posting";
import type { HelpId } from "@/content/dentvideo-help-links";
import { HelpLink } from "./help-link";
import { ChangeNote, ChangeRequest, TopicRequests, type ChangeView, type TopicView } from "./clinic-requests";
import type { PresetAvailability } from "@/content/dentvideo-change-presets";
import { reviewText } from "@/content/dentvideo-review";
import { CheckedLine, type Checked, type ScriptLine } from "./video-checks";
import { copyText } from "@/lib/dentvid/copy-text";
import { PatientLink, type ShareLinkText } from "./share-links";

/** Words for a replacement and the patient link, in the page's language (they stay on the server: the page passes them). */
export type LibraryExtras = { replacement: { label: string; making: string; done: string; notMade: string }; share: ShareLinkText };

export type LibraryItem = {
  id: string;
  /** "translation": Practice's second-language version of a week video (its own file, caption and approval). */
  kind: "generated" | "recording" | "translation";
  /** A second-language version's language ("es"); absent otherwise. */
  lang?: string;
  status: "queued" | "working" | "ready" | "flagged" | "rejected" | "failed";
  approval: "pending" | "approved" | "rejected";
  title: string;
  week_of: string;
  /** The download name without its extension ("sample-dental-2026-11-30-2-bleeding-gums", lib/dentvid/download-name.ts). */
  file?: string;
  caption?: string;
  hashtags?: string[];
  /** Why it needs a look (or was not made), as codes the card shows in the clinic's language (lib/dentvid/reasons.ts). Never the team's raw notes. */
  reasons: ClinicReason[];
  videoUrl?: string;
  thumbUrl?: string;
  /** Ready-to-paste Instagram and TikTok / Shorts texts (lib/dentvid/posting.ts postTexts), with the clinic's own edit over ours. */
  post?: PostTexts;
  /**
   * The clinic may edit `post` (0042 applied and the video has texts): which fields it changed from ours.
   * Absent: no "Edit text" (the database is not ready for it, or there is nothing to edit).
   */
  postEdit?: { edited: ("instagram" | "short")[] };
  /** When the clinic ticked it as posted; null = not posted; undefined = not stored on this database (0012 not applied). */
  postedAt?: string | null;
  /** Background photos (generated videos only): library ids offered, those in use, and a pending re-render. */
  photos?: { suggested: string[]; chosen: string[]; status?: "queued" | "failed" };
  /** The latest "Ask for a change" on this video (0025), when there is one. */
  change?: ChangeView;
  /** A declined video's replacement on a different topic (lib/dentvid/replacement.ts): being made, added, or not made. */
  replacement?: { state: "making" | "done" | "notMade" };
  /** This video is a replacement for one the dentist declined. */
  isReplacement?: boolean;
  /** "Link for a patient" (lib/dentvid/share-links.ts): the live link, null when there is none; absent: not offered. */
  patientLink?: string | null;
  /** Which one-tap choices ("Other voice", "Different photos") can apply to it; absent: offered, the server decides. */
  presets?: PresetAvailability;
  /** A subtitle file can be downloaded for it (stored cues, 0025). */
  subtitles?: boolean;
  /** What the stored results prove our software checked (lib/dentvid/item-checks.ts); absent when they do not prove it. */
  checked?: Checked;
  /** The narration (or a recorded clip's words), sentence by sentence, for the review's "Script and caption". */
  script?: ScriptLine[];
};

const CHIP: Record<Exclude<CardState, "notMade">, string> = {
  look: "bg-[#fdf1dc] text-[#7a4b00] ring-[#f0dcb5]",
  review: "bg-dv-teal-50 text-dv-teal ring-dv-teal/20",
  making: "bg-dv-sand text-dv-body ring-dv-line",
  updating: "bg-dv-sand text-dv-body ring-dv-line",
  failed: "bg-[#fbeaea] text-[#8a1f1f] ring-[#f2cfcf]",
  approved: "bg-dv-teal text-white ring-dv-teal",
  declined: "bg-dv-sand text-dv-muted ring-dv-line",
};

/** "Ask for a change" is being made for this video (the card says so, and the page looks again every 20 s). */
const changeRunning = (i: LibraryItem) => i.change?.status === "queued" || i.change?.status === "working";

/**
 * This week as the week card counts it: a video whose change is being made reads "being updated", as
 * its card does, not "waiting for your approval". Before, the card said "3 videos are waiting" while
 * one was being re-made, and "Approve both videos" approved the old version the dentist had asked to change.
 * (Done here, not in app-ui.ts: the site header ships that file on every public page.)
 */
export const asCounted = (i: LibraryItem): LibraryItem =>
  changeRunning(i) && cardState(i) !== "making" ? { ...i, photos: { suggested: [], chosen: [], ...i.photos, status: "queued" } } : i;

/** Saves one decision: true, false, or "signedOut" when the session ran out (401). Never throws. */
export async function patchApproval(id: string, approval: LibraryItem["approval"], note?: string, send: typeof fetch = (...a) => fetch(...a)): Promise<boolean | "signedOut"> {
  try {
    const res = await send(`/api/dentvideo/items/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(note ? { approval, note } : { approval }),
    });
    return res.ok ? true : res.status === 401 ? "signedOut" : false;
  } catch {
    return false;
  }
}

export const STRAY_TAP_MS = 700;

/** A decision re-sorts the cards at once, so a double-click's second tap lands on the next video's "Approve": such a tap is not sent. */
export function strayTap(last: { id: string; at: number } | null, id: string, now: number): boolean {
  return !!last && last.id !== id && now - last.at >= 0 && now - last.at < STRAY_TAP_MS;
}

/**
 * The clinic's videos, week by week. At the top, the one thing to do now
 * (watch and approve, wait, start the week, or post — with the week's posting
 * checklist); below, a compact card per video with its state, the reason when
 * it needs a look, and its one action. Videos open in the full-screen review
 * (components/dentvid/review-player), which steps through the week's videos,
 * so a phone never scrolls past five full-height players.
 */
export function Library({
  items,
  canStartWeek,
  locale,
  locked = false,
  currentWeek,
  weekDelay = null,
  country = null,
  clinicName,
  heroLevel = 1,
  topics,
  topicChoice = null,
  hasEarlier = false,
  weeks = LIBRARY_WEEKS,
  earlierWeeks = null,
  postedWeeks,
  firstWeek = false,
  planEndsAt = null,
  extras,
}: {
  /** Replacement and patient-link words (absent: neither is shown). */
  extras?: LibraryExtras;
  /** The clinic's topic suggestions (null: not available on this database; undefined: not shown). */
  topics?: TopicView[] | null;
  /** "Who chooses the topics?", the topic ideas and the topics to leave out (lib/dentvid/topic-prefs.ts). */
  topicChoice?: TopicChoiceView | null;
  /** The clinic has weeks older than the ones loaded: a quiet "Show earlier weeks" link follows the last week. */
  hasEarlier?: boolean;
  /** How many weeks are loaded (?weeks=); the link asks for 12 more. */
  weeks?: number;
  /** When a pause lies before the older videos: the window that reaches them, so the link jumps there (lib/dentvid/items.ts). */
  earlierWeeks?: number | null;
  /** Weeks before the loaded ones in which the clinic posted a video: the posting streak counts on through them. */
  postedWeeks?: string[];
  /** The "your first week is being made" card is above: the week card says nothing of its own while there is nothing to do. */
  firstWeek?: boolean;
  /** A cancelled plan, paid up to this date (ISO): the week card never names a Monday after it. */
  planEndsAt?: string | null;
  /** Shown above "This week" (the hero is the top of the page). */
  clinicName?: string;
  /** The hero's title is the page's h1, unless the first-week card above it holds the h1. */
  heroLevel?: 1 | 2;
  /** The clinic's country (profile.country): suggested posting times, the clock and the date order follow it, not the UI language. */
  country?: string | null;
  items: LibraryItem[];
  canStartWeek: boolean;
  locale: Locale;
  /** No active plan (not paid yet, paused or cancelled): new videos wait for a plan. */
  locked?: boolean;
  /** Monday of this week (YYYY-MM-DD), from the server. */
  currentWeek: string;
  /** This week's run is being retried / is delayed (worker → Redis): a calm note, never an error. */
  weekDelay?: "retrying" | "delayed" | null;
}) {
  const text = appText(locale);
  const t = text.library;
  const router = useRouter();
  const posted = usePosted(items);

  // Decisions show at once (optimistic) and go back if they did not save; a refresh brings the server's word.
  const [decided, setDecided] = useState<Record<string, LibraryItem["approval"]>>({});
  useEffect(() => {
    // Once the server's rows agree, the local decision has done its job.
    setDecided((d) => Object.fromEntries(Object.entries(d).filter(([id, a]) => items.find((i) => i.id === id)?.approval !== a)));
  }, [items]);
  const view = useMemo(() => items.map((i) => (decided[i.id] ? { ...i, approval: decided[i.id] } : i)), [items, decided]);

  const lastDecision = useRef<{ id: string; at: number } | null>(null);
  const decide: Decide = async (id, approval, note) => {
    // Cards only: in the open review the videos do not move under the finger.
    if (!review && strayTap(lastDecision.current, id, Date.now())) return "ignored";
    lastDecision.current = { id, at: Date.now() };
    const before = decided[id];
    setDecided((d) => ({ ...d, [id]: approval }));
    const ok = await patchApproval(id, approval, note);
    if (ok !== true) {
      setDecided((d) => {
        const next = { ...d };
        if (before) next[id] = before;
        else delete next[id];
        return next;
      });
      return ok;
    }
    router.refresh();
    return true;
  };

  // The review steps through one week's videos in the order it opened with (the cards re-sort as
  // decisions are made; the player must not), by id, so a refresh keeps its place.
  const [review, setReview] = useState<{ ids: string[]; id: string } | null>(null);
  // No change can be made this week (none left, or no plan), as one card heard from the server. The
  // limit is the clinic's, not one video's: from then on no card offers a change (as in the review player).
  const [changesOver, setChangesOver] = useState(false);
  // A new week brings new changes (a library left open over a Monday hears it with the refresh).
  useEffect(() => setChangesOver(false), [currentWeek]);
  const queue = review ? review.ids.map((id) => view.find((i) => i.id === id)).filter((i): i is LibraryItem => !!i) : [];
  const index = review ? queue.findIndex((i) => i.id === review.id) : -1;
  const openReview = (week: string, id?: string) => {
    const q = reviewQueue(groupByWeek(view).find((g) => g.week === week)?.items ?? []);
    const target = id ?? q[firstToReview(q)]?.id;
    if (target) setReview({ ids: q.map((i) => i.id), id: target });
  };

  const groups = groupByWeek(view);
  // A suggested day and time for each of this week's videos, spread Monday–Friday (posting.ts).
  const slots = useMemo(() => {
    const out = new Map<string, string>();
    // Oldest first (the library lists newest first), generated videos only — the same order as the email.
    const made = view.filter((i) => i.kind === "generated").reverse();
    // By the clock (Practice's seven reuse Mon and Tue): the map's order is the posting order.
    for (const [id, slot] of byPostingTime(weekSchedule(made, currentWeek, { country, locale }))) out.set(id, slotLabel(slot, locale, country));
    return out;
  }, [view, currentWeek, locale, country]);
  const thisWeek = view.filter((i) => i.week_of === currentWeek);
  const counted = thisWeek.map(asCounted);
  // Topics not made: this week's only, and only while the week is short of its five videos.
  const notMade = notMadeTopics(view, currentWeek);
  const earlier = hasEarlier ? earlierWeeksHref(weeks, earlierWeeks) : null;
  const delay = delayNote(weekDelay, counted);
  const action = nextAction({ locked, canStartWeek, thisWeek: counted, delayed: !!delay });
  const s = weekSummary(counted);
  // When "Make this week's videos" was tapped: the card says "being made" and the poller below looks again,
  // until the week leaves "start", a new week, or WEEK_START_WAIT_MS (then the button is back).
  const [weekStarted, setWeekStarted] = useState<number | null>(null);
  const startedPolling = weekStartWaiting(weekStarted, action, Date.now());
  useEffect(() => {
    if (weekStarted !== null && action !== "start") setWeekStarted(null);
  }, [action, weekStarted]);
  useEffect(() => setWeekStarted(null), [currentWeek]);
  useEffect(() => {
    if (weekStarted === null) return;
    const timer = setTimeout(() => setWeekStarted(null), Math.max(0, weekStarted + WEEK_START_WAIT_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [weekStarted]);

  // The tab says how many videos are waiting, so a pinned tab (or the home-screen app) shows there is something to do.
  // Next writes the page's <title> after hydration, so the count is re-applied whenever the title changes.
  const waiting = s.look + s.review;
  useEffect(() => {
    const apply = () => {
      const want = titleWithCount(document.title, waiting);
      if (document.title !== want) document.title = want;
    };
    apply();
    const obs = new MutationObserver(apply);
    obs.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => {
      obs.disconnect();
      document.title = titleWithCount(document.title, 0);
    };
  }, [waiting]);

  // While anything is being made or re-made, look again every 20 s so cards
  // change by themselves (not while the review is open: the video would reload).
  const busy = items.some((i) => {
    const c = cardState(i);
    return c === "making" || c === "updating" || changeRunning(i);
  }) || !!delay || startedPolling;
  useEffect(() => {
    if (!busy || review) return;
    const timer = setInterval(() => router.refresh(), 20_000);
    return () => clearInterval(timer);
  }, [busy, review, router]);

  return (
    <div>
      {/* While the first-week card above says this week is being made, an idle card here would contradict it
          (and name the Monday after), so it gives way. */}
      {action !== "locked" && !(firstWeek && action === "idle") && (
        <NextStep
          locale={locale}
          action={action}
          thisWeek={thisWeek}
          delay={delay}
          marks={posted.marks}
          slots={slots}
          synced={posted.synced}
          currentWeek={currentWeek}
          nextWeek={nextDeliveryWeek(view, currentWeek)}
          earlierPosted={postedWeeks}
          planEndsAt={planEndsAt}
          country={country}
          clinicName={clinicName}
          level={heroLevel}
          started={startedPolling}
          onStarted={() => {
            setWeekStarted(Date.now());
            router.refresh();
          }}
          onReview={() => openReview(currentWeek)}
          onPost={(id) => openReview(currentWeek, id)}
        />
      )}

      {/* Nothing made yet: five quiet outlines show where the week's videos will land, instead of an empty page. */}
      {groups.length === 0 && action !== "locked" && (
        <section aria-labelledby="week-empty" className="mt-10">
          <h2 id="week-empty" className="text-lg font-semibold text-dv-ink">{t.review.title}</h2>
          <HelpLink locale={locale} id="no-videos-this-week" />
          <ul aria-hidden="true" className="mt-4 grid max-w-4xl grid-cols-3 gap-3 sm:grid-cols-5 sm:gap-4">
            {Array.from({ length: 5 }, (_, n) => (
              <li key={n} className={`aspect-[9/16] rounded-2xl border border-dashed border-dv-edge bg-white/40 ${n > 2 ? "max-sm:hidden" : ""}`} />
            ))}
          </ul>
        </section>
      )}

      {groups.length === 0 && action === "locked" && (
        <p className="mt-8 rounded-2xl border border-dashed border-dv-edge p-8 text-center text-dv-body">{text.home.emptyTitle}</p>
      )}

      {groups.map((g, n) => {
        const ago = weeksAgo(g.week, currentWeek);
        const label = ago === 0 ? text.home.thisWeek : ago === 1 ? text.home.lastWeek : fmt(text.home.weekOf, { date: weekLabelDate(g.week, locale, country) });
        // The empty row that lines up the buttons (ItemCard) is kept only where a card beside it has the
        // "ask for a change" row: with no plan, or the week's changes used, it was a blank band on every card.
        const changeRow = !(changesOver || locked) && g.items.some((i) => canAskChange(i));
        const cards = (
          // With a card unfolded (caption, photo picker) the cards beside it keep their own height: stretched
          // to it, they were a screen of empty white with their buttons at the bottom.
          // grid-cols-1 (minmax(0,1fr)), not a bare grid: an implicit track grows to its widest child, and the
          // photo picker's strip of thumbnails made the card, and the page, wider than a phone.
          <ul className="mt-4 grid grid-cols-1 gap-3 has-[details[open]]:items-start sm:gap-4 md:grid-cols-2 xl:grid-cols-3" data-video-cards>
            {g.items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                t={t}
                posted={!!posted.marks[item.id]}
                // Once the week is all approved, the checklist above carries the times: the cards stay quiet.
                slot={action === "share" ? undefined : slots.get(item.id)}
                locale={locale}
                decide={decide}
                onChanged={() => router.refresh()}
                onOpen={() => openReview(g.week, item.id)}
                country={country}
                // No plan: the server refuses every change (no_plan), so no card offers one.
                changesOver={changesOver || locked}
                changeRow={changeRow}
                onChangesOver={() => setChangesOver(true)}
                extras={extras}
              />
            ))}
          </ul>
        );
        // The newest week is open; older weeks fold into one line each, so a phone is not a long scroll of last month.
        if (n === 0)
          return (
            <section key={g.week} aria-labelledby={`week-${g.week}`} className="mt-10">
              <h2 id={`week-${g.week}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-lg font-semibold text-dv-ink">{ago === 0 ? t.review.title : label}</span>
                {ago === 1 && <span className="text-sm text-dv-muted">{weekLabelDate(g.week, locale, country)}</span>}
              </h2>
              {cards}
            </section>
          );
        return (
          <details key={g.week} className={`group/week border-t border-dv-line ${n === 1 ? "mt-10" : ""}`}>
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
              <ChevronRight className="h-4 w-4 shrink-0 text-dv-muted transition-transform group-open/week:rotate-90 rtl:-scale-x-100 rtl:group-open/week:-rotate-90" aria-hidden="true" />
              <span className="text-base font-semibold text-dv-ink">{label}</span>
              {ago <= 1 && <span className="text-sm text-dv-muted">{weekLabelDate(g.week, locale, country)}</span>}
              <span className="ms-auto rounded-full bg-dv-sand px-2.5 py-0.5 text-xs font-semibold tabular-nums text-dv-body">{g.items.length}</span>
            </summary>
            <div className="pb-6">{cards}</div>
          </details>
        );
      })}

      {/* Older weeks are a tap away: twelve more each time, so the library keeps every week the clinic ever had. */}
      {earlier && (
        <p className={groups.length > 1 ? "border-t border-dv-line" : "mt-8"}>
          <Link
            href={earlier}
            scroll={false}
            className="inline-flex min-h-12 items-center gap-2 text-sm font-medium text-dv-teal underline-offset-4 hover:underline"
          >
            <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
            {libraryWeeksText(locale).showEarlier}
          </Link>
        </p>
      )}

      {/* The week's skipped topics continue the list of weeks (a ruled line each), before the suggestion card. */}
      {notMade.length > 0 && (
        <details className={`group/notmade border-y border-dv-line ${groups.length > 1 ? "-mt-px" : "mt-10"}`}>
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-3 text-sm text-dv-muted hover:text-dv-ink [&::-webkit-details-marker]:hidden">
            <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-open/notmade:rotate-90 rtl:-scale-x-100 rtl:group-open/notmade:-rotate-90" aria-hidden="true" />
            {fmt(t.notMadeHeading, { n: notMade.length })}
          </summary>
          <div className="pb-4">
            <p className="text-sm text-dv-muted">{t.notMadeLead}</p>
            <HelpLink locale={locale} id="topics" />
            <ul className="mt-3 space-y-3">
              {notMade.map((i) => (
                <li key={i.id} className="rounded-xl bg-white p-4 ring-1 ring-dv-line">
                  <p dir="auto" className="text-start font-medium text-dv-ink">{i.title}</p>
                  {i.reasons.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-1 ps-5 text-sm text-dv-body">
                      {i.reasons.slice(0, 4).map((r) => (
                        <li key={r}>{reasonText(locale, r)}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}

      {!locked && topics !== undefined && topics !== null && (
        <div className="mt-10">
          <TopicRequests locale={locale} initial={topics} choice={topicChoice} />
        </div>
      )}

      <ReviewPlayer
        locale={locale}
        queue={queue}
        index={index}
        onIndex={(n) => review && queue[n] && setReview({ ids: review.ids, id: queue[n].id })}
        onClose={() => setReview(null)}
        decide={decide}
        posted={posted.marks}
        onPosted={(item, on) => posted.toggle(item.id, item.week_of, on)}
        slots={slots}
        country={country}
        noChanges={locked}
      />
    </div>
  );
}

/** "3 videos are waiting for your approval" — the one thing to do now, with its button. */
export function NextStep({
  locale,
  action,
  thisWeek,
  delay = null,
  marks = {},
  slots,
  synced = false,
  currentWeek,
  nextWeek,
  earlierPosted,
  planEndsAt = null,
  country = null,
  clinicName,
  level = 2,
  started = false,
  onStarted,
  onReview,
  onPost,
}: {
  locale: Locale;
  action: Exclude<ReturnType<typeof nextAction>, "locked">;
  /** This week was started from this card and its videos are not in yet (Library owns it, and the refresh). */
  started?: boolean;
  /** "Make this week's videos" went through. */
  onStarted?: () => void;
  /** The Monday the next five videos arrive (YYYY-MM-DD); by default the Monday after this week. */
  nextWeek?: string;
  /** Weeks before the loaded ones with a posted video (lib/dentvid/items.ts postedWeeks): the streak counts on through them. */
  earlierPosted?: string[];
  /** A cancelled plan, paid up to this date (ISO): when it ends before that Monday, the card says so instead. */
  planEndsAt?: string | null;
  /** The clinic's country: an English clinic in the US reads "December 7", in the UK "7 December". */
  country?: string | null;
  clinicName?: string;
  /** 1 when the hero is the top of the page. */
  level?: 1 | 2;
  thisWeek: LibraryItem[];
  delay?: "retrying" | "delayed" | null;
  marks?: PostedMarks;
  /** Suggested posting time per video id. */
  slots?: Map<string, string>;
  /** Posted ticks are stored on the account (0012), not only in this browser. */
  synced?: boolean;
  currentWeek: string;
  onReview: () => void;
  onPost: (id: string) => void;
}) {
  const text = appText(locale);
  const h = text.home;
  const t = text.library;
  const router = useRouter();
  // A video whose change is being made is neither counted as waiting nor approved in bulk (asCounted).
  const counted = thisWeek.map(asCounted);
  const s = weekSummary(counted);
  const toApprove = approvableIds(counted);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string; signIn?: boolean } | null>(null);
  // "Being made" goes once the card moves on (videos in, a delay, the wait over); errors stay.
  const dropOk = () => setMessage((m) => (m?.kind === "ok" ? null : m));
  useEffect(dropOk, [action]);
  useEffect(() => {
    if (!started) dropOk();
  }, [started]);
  // Started here: being made, though no rows exist until the worker writes them.
  const shown = started && action === "start" ? "making" : action;
  const progress = postingProgress(thisWeek, marks);
  const streak = postingStreak(withEarlierPosts(marks, earlierPosted), currentWeek);
  // In the checklist's posting order: "Post the next one" opened a version listed last while Tuesday's was next.
  const toPost = postingOrder(thisWeek.filter((i) => cardState(i) === "approved"), slots);
  const nextToPost = nextToPostIn(toPost, marks);

  async function startWeek() {
    setWorking(true);
    setMessage(null);
    try {
      const res = await fetch("/api/dentvideo/week", { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setMessage(res.ok ? { kind: "ok", text: t.started } : { kind: "error", text: body.error ?? text.errors.couldNotStart });
      if (res.ok) {
        if (action === "start" && onStarted) onStarted();
        else router.refresh();
      }
    } catch {
      setMessage({ kind: "error", text: text.errors.couldNotStart });
    }
    setWorking(false);
  }

  async function approveAll() {
    setWorking(true);
    setMessage(null);
    const results = await Promise.all(toApprove.map((id) => patchApproval(id, "approved")));
    setWorking(false);
    const failed = results.find((ok) => ok === "signedOut") ?? results.find((ok) => ok === false);
    if (failed !== undefined) setMessage({ kind: "error", ...decisionFailure(failed, text) });
    router.refresh();
  }

  const pending = s.look + s.review;
  const allPosted = action === "share" && progress.total > 0 && progress.posted === progress.total;
  // Nothing left to do this week: say on which Monday the next videos arrive, by date (a clinic that paid on
  // Sunday already has the coming Monday's week, so "on Monday" alone would promise videos that are not coming).
  // A cancelled plan that ends before that Monday: when it ends, in the words settings uses, never a Monday that brings nothing.
  const next = nextWeek ?? nextDeliveryWeek(thisWeek, currentWeek);
  const endsDay = planEndsBefore(planEndsAt, next);
  const nextLine = endsDay
    ? fmt(text.billing.ends, { date: weekLabelDate(endsDay, locale, country) })
    : fmt(libraryWeeksText(locale).nextDelivery, { date: weekLabelDate(next, locale, country) });
  const title =
    action === "review" ? countText(h.reviewMany, pending, locale)
    : shown === "making" ? h.makingTitle
    : action === "start" ? h.startTitle
    : action === "share" ? (allPosted ? t.post.allPosted : h.shareTitle)
    : h.idleTitle;
  const lead =
    action === "review" ? h.reviewLead
    : shown === "making" ? h.makingLead
    : action === "start" ? h.startLead
    : action === "share" ? (allPosted ? nextLine : h.shareLead)
    : nextLine;

  // This week's videos as one quiet bar and line ("2 of 5 approved"), instead of a pill per state.
  // The total is the videos that exist to watch (the same list the player counts through, "1 / 5"), so the
  // two never disagree; one still being made is said in words beside it, and a declined one stays in the count.
  const total = reviewQueue(counted).length;
  const pendingBars = Math.max(0, total - s.approved - s.look - s.review);
  // While videos are still being made the line stays ("0 of 1 approved · 4 still being made"), each of them
  // a pale bar after the ones that can be watched; with none to watch yet, only the words ("5 still being made").
  const bars = total + s.making;
  const Title = level === 1 ? "h1" : "h2";

  return (
    <section className={`relative overflow-hidden p-5 sm:p-8 ${action === "review" ? "dv-featured rounded-[var(--dv-radius)]" : "dv-card"}`}>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-2xl">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-dv-muted">
            {/* Phones: the clinic on its own line, the week under it, so no line ends on a stray separator. */}
            {clinicName ? (
              <>
                <span className="flex min-w-0 items-center gap-2 max-sm:basis-full">
                  {shown === "making" && <MakingDot />}
                  <span dir="auto" className="font-medium text-dv-ink">{clinicName}</span>
                </span>
                <span aria-hidden="true" className="max-sm:hidden">·</span>
              </>
            ) : (
              shown === "making" && <MakingDot />
            )}
            <span className="whitespace-nowrap">
              {h.thisWeek}
              <span aria-hidden="true" className="mx-2">·</span>
              {weekLabelDate(currentWeek, locale, country)}
            </span>
          </p>
          <Title className="dv-display dv-h-page mt-2 text-dv-ink">{title}</Title>
          <p className="mt-2 max-w-xl text-[0.9375rem] leading-relaxed text-dv-body">{delay ? (delay === "delayed" ? h.delayDelayed : h.delayRetrying) : lead}</p>
          <HelpLink locale={locale} id={heroHelp(shown, delay)} className="mt-1" />
          {bars > 1 && action !== "share" && (
            <div className="mt-5 max-w-sm">
              <div aria-hidden="true" className="flex gap-1">
                {Array.from({ length: bars }, (_, n) => (
                  <span key={n} className={`h-1.5 flex-1 rounded-full ${n < s.approved ? "bg-dv-teal" : n < total - pendingBars ? "bg-dv-teal/25" : "bg-dv-sand-200"}`} />
                ))}
              </div>
              <p className="mt-2 text-xs font-medium tabular-nums text-dv-muted" data-week-count>
                {total > 0 && fmt(h.approvedOf, { n: s.approved, total })}
                {s.making > 0 && (
                  <>
                    {total > 0 && <span aria-hidden="true" className="mx-1.5">·</span>}
                    {fmt(PANEL_NOTES[locale].stillMaking, { n: s.making })}
                  </>
                )}
              </p>
            </div>
          )}
        </div>
        {action === "review" && (
          <div className="flex w-full shrink-0 flex-col gap-2 lg:w-auto">
            <button type="button" onClick={onReview} className="dv-btn dv-btn-primary w-full px-7 py-3.5 text-base lg:min-w-[15rem]">
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              {t.review.start}
            </button>
            {toApprove.length > 1 && (
              <button type="button" onClick={approveAll} disabled={working} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium text-dv-teal underline-offset-4 hover:underline disabled:opacity-60">
                {working ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <CheckCheck className="h-4 w-4" aria-hidden="true" />}
                {working ? t.approving : countText(toApprove.length < pending ? libraryWeeksText(locale).approveReady : t.approveAll, toApprove.length, locale)}
              </button>
            )}
          </div>
        )}
        {action === "start" && !started && (
          <button type="button" onClick={startWeek} disabled={working} className="dv-btn dv-btn-primary w-full shrink-0 px-6 py-3 lg:w-auto">
            {working && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {working ? t.starting : t.makeWeek}
          </button>
        )}
        {/* Every attempt failed (e.g. a provider outage on our side): never a dead end — the clinic can queue it again. */}
        {action === "making" && delay === "delayed" && (
          <button type="button" onClick={startWeek} disabled={working} className="dv-btn dv-btn-secondary w-full shrink-0 px-6 py-3 !text-dv-teal lg:w-auto">
            {working ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <RotateCcw className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />}
            {working ? t.starting : h.retryNow}
          </button>
        )}
        {action === "share" && nextToPost && (
          <button type="button" onClick={() => onPost(nextToPost.id)} className="dv-btn dv-btn-primary w-full shrink-0 px-6 py-3.5 text-base lg:w-auto">
            <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
            {progress.posted > 0 && progress.posted < progress.total ? t.post.postNext : t.review.openPost}
          </button>
        )}
      </div>
      {action === "share" && progress.total > 0 && (
        <PostingChecklist
          t={t.post}
          locale={locale}
          progress={progress}
          streak={streak}
          synced={synced}
          plan={toPost.map((i) => ({ id: i.id, title: i.title, slot: slots?.get(i.id), posted: !!marks[i.id], version: i.kind === "translation" && i.lang ? versionLabel(locale, i.lang) : undefined }))}
          onPost={onPost}
        />
      )}
      {message && (
        // Under a "being made" heading the note is for screen readers only.
        <p role={message.kind === "error" ? "alert" : "status"} className={`mt-4 rounded-xl px-4 py-3 text-sm ${message.kind === "error" ? "bg-[#fbeaea] text-[#8a1f1f]" : "bg-dv-teal-50 text-dv-teal"} ${message.kind === "ok" && shown !== action ? "sr-only" : ""}`}>
          {message.text}
        </p>
      )}
      {message?.signIn && <SignInAgainLink locale={locale} className="mt-3" />}
    </section>
  );
}

/** Where a video falls in the week's posting order (unscheduled ones last). */
/** The help answer for what the week card is asking of the clinic right now. */
function heroHelp(action: string, delay: string | null | undefined): HelpId {
  if (delay || action === "start" || action === "making") return "no-videos-this-week";
  if (action === "review") return "approve";
  if (action === "share") return "share";
  return "first-videos";
}

function slotOrder(slots: Map<string, string> | undefined, id: string): number {
  const n = slots ? [...slots.keys()].indexOf(id) : -1;
  return n < 0 ? Number.MAX_SAFE_INTEGER : n;
}

/** How long a week started from the card counts as being made before the button comes back (the copy says "usually within an hour"). */
export const WEEK_START_WAIT_MS = 90 * 60_000;

/** Started from the card, videos not in yet: "being made", no button, Library polls. Not past the cap (all topics turned down: "start" again). */
export function weekStartWaiting(startedAt: number | null, action: string, now: number): boolean {
  return startedAt !== null && action === "start" && now - startedAt < WEEK_START_WAIT_MS;
}

/** What "Post the next one" opens: the first unticked video in posting order, else the first. */
export function nextToPostIn<T extends { id: string }>(toPost: T[], marks: PostedMarks = {}): T | undefined {
  return toPost.find((i) => !marks[i.id]) ?? toPost[0];
}

/** Posting order: the schedule map runs by day and time (byPostingTime); videos without a day keep their order, last. */
export function postingOrder<T extends { id: string }>(items: T[], slots: Map<string, string> | undefined): T[] {
  return [...items].sort((a, b) => slotOrder(slots, a.id) - slotOrder(slots, b.id));
}

/** The week's posting checklist: a bar, "2 of 4 posted this week", and the streak once there is one. */
function PostingChecklist({
  t,
  locale,
  progress,
  streak,
  synced,
  plan,
  onPost,
}: {
  t: AppText["library"]["post"];
  locale: Locale;
  progress: { total: number; posted: number };
  streak: number;
  synced: boolean;
  /** The week's approved videos in posting order, each with its suggested time (a version: its language). */
  plan: { id: string; title: string; slot?: string; posted: boolean; version?: string }[];
  onPost: (id: string) => void;
}) {
  const label = fmt(t.progress, { n: progress.posted, total: progress.total });
  const ps = postingText(locale);
  return (
    <div className="mt-5 border-t border-dv-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm font-semibold text-dv-ink">{label}</p>
        {streak > 0 && (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-[#fdf1dc] px-3 py-1 text-xs font-semibold text-[#7a4b00]">
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            {streak === 1 ? t.streakOne : fmt(t.streak, { n: streak })}
          </p>
        )}
      </div>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.posted} className="mt-2 flex gap-1">
        {Array.from({ length: progress.total }, (_, n) => (
          <span key={n} className={`h-2 flex-1 rounded-full ${n < progress.posted ? "bg-dv-teal" : "bg-dv-sand-200"}`} />
        ))}
      </div>
      <ol className="mt-4 divide-y divide-dv-line rounded-2xl bg-white/70 ring-1 ring-inset ring-dv-line">
        {plan.map((v) => (
          <li key={v.id}>
            <button type="button" onClick={() => onPost(v.id)} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-start hover:bg-dv-sand/60">
              {v.posted ? <CircleCheck className="h-5 w-5 shrink-0 fill-dv-teal text-white" aria-hidden="true" /> : <Circle className="h-5 w-5 shrink-0 text-dv-edge" aria-hidden="true" />}
              <span className="min-w-0 flex-1">
                <span dir="auto" className={`line-clamp-2 text-start text-sm font-medium [overflow-wrap:anywhere] ${v.posted ? "text-dv-muted line-through decoration-dv-edge" : "text-dv-ink"}`}>{v.title}</span>
                {v.slot && <span className="block text-xs text-dv-muted">{fmt(ps.suggested, { slot: v.slot })}</span>}
                {v.version && <span className="block text-xs text-dv-muted" data-version>{v.version}</span>}
              </span>
              <span className="sr-only">{v.posted ? t.posted : t.markPosted}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-dv-muted rtl:-scale-x-100" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-dv-muted">{synced ? ps.syncedNote : t.deviceNote}</p>
    </div>
  );
}

export function ItemCard({
  item,
  t,
  posted,
  decide,
  onChanged,
  onOpen,
  slot,
  locale,
  country = null,
  changesOver = false,
  changeRow = false,
  onChangesOver,
  extras,
}: {
  extras?: LibraryExtras;
  item: LibraryItem;
  t: AppText["library"];
  posted: boolean;
  /** The clinic's country, for the "checked" line. */
  country?: string | null;
  /** No change can be made this week, as another card heard: this one stops offering one too. */
  changesOver?: boolean;
  /** A card of this list offers "ask for a change": one without that row keeps its height (md and up). */
  changeRow?: boolean;
  /** This card heard that no change can be made this week (or used the week's last one). */
  onChangesOver?: () => void;
  /** Suggested posting day and time ("Tue 12:30"), this week's videos only. */
  slot?: string;
  locale: Locale;
  decide: Decide;
  onChanged: () => void;
  onOpen: () => void;
}) {
  // A change being made reads like a photo update: "updating" until the new version is in.
  const state = (changeRunning(item) && cardState(item) !== "making" ? "updating" : cardState(item)) as Exclude<CardState, "notMade">;
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const errorBox = useReveal<HTMLDivElement>(error);
  // "Ask for a change instead" from the decline form: the review player's hand-over, the same here.
  const handover = useChangeHandover();
  // The server said no change can be made this week (none left, or no plan): declining is what is left.
  // Heard on this card, or on another one of the library (the limit is the clinic's).
  const [noChangeHere, setNoChangeHere] = useState(false);
  const noChange = changesOver || noChangeHere;
  // A change was just accepted from this card: its form stays to show "Change requested, N of 3 left"
  // (even when that was the week's last change) until the refresh brings the change's own status.
  // Kept as the change the card showed when it was sent, so newer news of a change ends it.
  const [sentOver, setSentOver] = useState<string | null | undefined>(undefined);
  const sentHere = sentOver !== undefined && sentOver === (item.change?.at ?? null);

  async function choose(next: LibraryItem["approval"], note?: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setSignedOut(false);
    const ok = await decide(item.id, next, note);
    setBusy(false);
    if (ok === "ignored") return;
    if (ok !== true) {
      const failure = decisionFailure(ok, appText(locale));
      setError(failure.text);
      setSignedOut(failure.signIn);
    } else {
      setDeclining(false);
      handover.clear();
    }
  }

  const playable = !!item.videoUrl && state !== "making" && state !== "failed";
  const canRestyle = !!item.photos && playable && state !== "declined";
  const changing = changeRunning(item);
  // A video we made (it has a stored plan, so it has photos): one change at a time, never while it is being re-made.
  // The player's rule (canAskChange), so the card and the player always agree.
  const canChange = canAskChange(item) && !noChange;

  return (
    // overflow: clip, not hidden: inside a hidden box the photo picker's sticky Apply bar never reaches the screen's edge.
    <li className="dv-card dv-lift flex min-w-0 flex-col overflow-hidden supports-[overflow:clip]:overflow-clip" data-video-card>
      <div className="flex gap-4 p-3 sm:p-4">
        {playable ? (
          <button
            type="button"
            onClick={onOpen}
            aria-label={fmt(t.play, { title: item.title })}
            className={`group relative aspect-[9/16] w-[5.5rem] shrink-0 overflow-hidden rounded-xl bg-dv-teal-950 shadow-[0_1px_2px_rgba(20,33,31,0.12)] ring-1 ring-inset ring-black/5 sm:w-28 ${state === "declined" ? "opacity-50 grayscale" : ""}`}
          >
            {item.thumbUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed URL
              <img src={item.thumbUrl} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
            ) : (
              <video src={item.videoUrl} preload="metadata" muted playsInline className="h-full w-full object-cover" aria-hidden="true" tabIndex={-1} />
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/35 to-transparent">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-dv-teal shadow-lg backdrop-blur-sm transition duration-300 group-hover:scale-105">
                <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
              </span>
            </span>
          </button>
        ) : (
          <div className="flex aspect-[9/16] w-[5.5rem] shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-dv-sand to-dv-sand-200 ring-1 ring-inset ring-dv-line sm:w-28">
            {state === "failed" ? (
              <AlertTriangle className="h-6 w-6 text-[#8a1f1f]" aria-hidden="true" />
            ) : (
              <Loader2 className="h-6 w-6 animate-spin text-dv-teal motion-reduce:animate-none" aria-hidden="true" />
            )}
          </div>
        )}

        <div className="min-w-0 flex-1 py-0.5">
          <p className="flex flex-wrap gap-1.5">
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${CHIP[state]}`}>
              {state === "approved" && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
              {state === "look" && <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
              {state === "updating" && <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {/* A change being made is not a photo update: "Being made", with "Making your change" under the title. */}
              {changing && state === "updating" ? t.state.making : t.state[state]}
            </span>
            {posted && (state === "approved" || state === "updating") && (
              <span className="inline-flex items-center gap-1 rounded-full bg-dv-sand px-2.5 py-1 text-xs font-semibold text-dv-ink ring-1 ring-inset ring-dv-line">
                <CircleCheck className="h-3.5 w-3.5 text-dv-teal" aria-hidden="true" />
                {t.review.postedBadge}
              </span>
            )}
            {item.isReplacement && extras && (
              <span data-replacement-label className="inline-flex items-center rounded-full bg-dv-sand px-2.5 py-1 text-xs font-semibold text-dv-ink ring-1 ring-inset ring-dv-line">
                {extras.replacement.label}
              </span>
            )}
          </p>
          <h3 dir="auto" className="mt-2.5 text-start text-base font-semibold leading-snug text-dv-ink [overflow-wrap:anywhere]">{item.title}</h3>
          {item.kind === "recording" && <p className="mt-1 text-xs text-dv-muted">{t.fromRecording}</p>}
          {item.kind === "translation" && item.lang && (
            <p className="mt-1.5" data-version={item.lang}>
              <span lang={locale} className="inline-flex items-center gap-1 rounded-full bg-dv-teal-50 px-2.5 py-0.5 text-xs font-semibold text-dv-teal ring-1 ring-inset ring-dv-teal/20">
                <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                {versionLabel(locale, item.lang)}
              </span>
            </p>
          )}
          {/* The posting time matters once it is approved, not before. */}
          {slot && state === "approved" && !posted && (
            <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-dv-teal">
              <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {fmt(postingText(locale).suggested, { slot })}
            </p>
          )}
          {state === "making" && <p className="mt-2 text-sm text-dv-body">{t.makingNote}</p>}
          {state === "updating" && !changing && <p className="mt-2 text-sm text-dv-body">{t.photos.updating}</p>}
          {state !== "making" && state !== "failed" && <ChangeNote locale={locale} change={item.change} approval={item.approval} />}
          {state === "failed" && (
            <>
              <p className="mt-2 text-sm text-dv-body">{t.failedNote}</p>
              <HelpLink locale={locale} id="no-videos-this-week" />
            </>
          )}
        </div>
      </div>

      {item.reasons.length > 0 && state !== "making" && state !== "failed" && (
        <div className={`mx-3 mb-3 rounded-xl p-3 text-sm sm:mx-4 ${state === "look" ? "bg-[#fdf6ea]" : "bg-dv-sand/70"}`}>
          <p className="font-semibold text-[#7a4b00]">{t.whatToCheck}</p>
          <ul className="mt-1.5 list-disc space-y-1 ps-5 text-[#5c4a2a]">
            {item.reasons.slice(0, 6).map((r) => (
              <li key={r}>{reasonText(locale, r)}</li>
            ))}
          </ul>
          {state === "look" && (
            <button type="button" onClick={onOpen} data-open-flagged className="dv-hit mt-2 flex min-h-11 w-fit items-center gap-1.5 text-start text-sm font-semibold text-[#7a4b00] underline decoration-[#7a4b00]/40 underline-offset-4 hover:decoration-[#7a4b00]">
              <Play className="h-4 w-4 shrink-0 fill-current rtl:-scale-x-100" aria-hidden="true" />
              {PANEL_NOTES[locale].openVideo}
            </button>
          )}
          <HelpLink locale={locale} id="needs-a-look" className="mt-1" />
        </div>
      )}

      {/* What our software checked, one quiet line, only where the stored results prove it. */}
      {playable && !changing && (state === "review" || state === "look" || state === "approved") && (
        <CheckedLine locale={locale} checked={item.checked} country={country} className="mx-3 mb-3 sm:mx-4" />
      )}

      {playable && !changing && (
        <div className="mt-auto px-3 pb-3 sm:px-4 sm:pb-4">
          {state === "review" || state === "look" ? (
            declining ? (
              <DeclineForm
                t={t.declineForm}
                busy={busy}
                initial={handover.initial}
                onCancel={() => setDeclining(false)}
                onSubmit={(note) => choose("rejected", note)}
                changeInstead={
                  canChange
                    ? {
                        text: reviewText(locale),
                        onChoose: (reason, words) => {
                          setDeclining(false);
                          setError(null);
                          handover.choose(reason, words);
                        },
                      }
                    : undefined
                }
              />
            ) : (
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => choose("approved")} className="dv-btn dv-btn-secondary flex-1 px-4 py-2.5 text-sm !text-dv-teal">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {t.approve}
                </button>
                <button type="button" disabled={busy} onClick={() => setDeclining(true)} className="dv-btn px-4 py-2.5 text-sm font-medium text-dv-muted hover:bg-dv-sand hover:text-dv-ink">
                  {t.decline}
                </button>
              </div>
            )
          ) : state === "declined" ? (
            <>
              <button type="button" disabled={busy} onClick={() => choose("pending")} className="-ms-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-dv-muted hover:text-dv-ink disabled:opacity-60">
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {t.undoDecline}
              </button>
              {item.replacement && extras && (
                <p role="status" data-replacement={item.replacement.state} className="mt-1 text-sm leading-relaxed text-dv-muted">
                  {extras.replacement[item.replacement.state]}
                </p>
              )}
            </>
          ) : (
            <div className="flex gap-2">
              <button type="button" onClick={onOpen} className="dv-btn dv-btn-secondary flex-1 px-4 py-2.5 text-sm !text-dv-teal">
                <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                {t.review.openPost}
              </button>
              {/* In words, as "Decline" beside "Approve": a bare arrow read as "refresh" on a phone. */}
              <button type="button" disabled={busy} onClick={() => choose("pending")} data-undo-approval className="dv-btn shrink-0 gap-1.5 px-3 py-2.5 text-sm font-medium text-dv-muted hover:bg-dv-sand hover:text-dv-ink">
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {t.undo}
              </button>
            </div>
          )}
          {error && (
            <div ref={errorBox} className="mt-2 scroll-mb-3" data-card-error>
              <p role="alert" className="rounded-xl bg-[#fbeaea] px-3 py-2 text-sm text-[#8a1f1f]">
                {error}
              </p>
              {signedOut && <SignInAgainLink locale={locale} />}
            </div>
          )}
          {/* While the decline form is open, a change is offered inside it ("Ask for a change instead"). */}
          {(canChange || sentHere) && !declining && (
            <ChangeRequest
              key={handover.form.key}
              locale={locale}
              itemId={item.id}
              presets={item.presets}
              initialNote={handover.form.initialNote}
              startOpen={handover.form.startOpen}
              onOpenChange={handover.opened}
              onQueued={(_, left) => {
                setSentOver(item.change?.at ?? null);
                handover.clear();
                // That was the week's last change: the other cards stop offering one.
                if (left === 0) onChangesOver?.();
                onChanged();
              }}
              onFailed={({ code, message, note }) => {
                if (!changesOverCode(code)) return;
                // No change this week: say so, stop offering one (here and on every card), and, coming
                // from the decline form, open it again with the reason and the words (as edited there).
                setNoChangeHere(true);
                onChangesOver?.();
                setSignedOut(false);
                setError(message);
                if (handover.back(note)) setDeclining(true);
              }}
            />
          )}
          {/* An approved video can be sent to a patient by a link of its own (lib/dentvid/share-links.ts). */}
          {state === "approved" && playable && item.patientLink !== undefined && extras && !declining && (
            <PatientLink text={extras.share} itemId={item.id} initialUrl={item.patientLink} />
          )}
          {/* A second-language version is made once: a change to the original does not reach it (worker makeChange). */}
          {item.kind === "translation" && !declining && (
            <p className="mt-2 flex min-h-11 items-center text-xs leading-snug text-dv-muted" data-translation-note>
              {PANEL_NOTES[locale].translationNote}
            </p>
          )}
          {/* Side by side (md and up), a card with no "ask for a change" row keeps that row's height, so the
              buttons of one row of cards sit on one line. Only where a card of the list has that row (changeRow). */}
          {changeRow && !(canChange || sentHere) && item.kind !== "translation" && !declining && <div aria-hidden="true" className="mt-2 hidden min-h-11 md:block" data-action-spacer />}
        </div>
      )}

      {playable && (item.caption || canRestyle) && (
        <details className="group/more border-t border-dv-line text-sm">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-dv-teal sm:px-4 [&::-webkit-details-marker]:hidden">
            {item.caption && canRestyle ? `${t.captionAndHashtags} · ${t.photos.title}` : item.caption ? t.captionAndHashtags : t.photos.title}
            <ChevronRight className="h-4 w-4 shrink-0 text-dv-muted transition-transform group-open/more:rotate-90 rtl:-scale-x-100 rtl:group-open/more:-rotate-90" aria-hidden="true" />
          </summary>
          <div className="divide-y divide-dv-line">
            {item.caption && <CaptionText post={postText(item)} t={t} locale={locale} />}
            {canRestyle && (
              <div className="px-3 sm:px-4">
                <BackgroundPicker itemId={item.id} photos={item.photos!} t={t.photos} onChanged={onChanged} />
              </div>
            )}
          </div>
        </details>
      )}
    </li>
  );
}

function CaptionText({ post, t, locale }: { post: string; t: AppText["library"]; locale: Locale }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="px-3 pb-1 sm:px-4">
      <p dir="auto" className="select-text whitespace-pre-line text-start text-dv-body">{post}</p>
      <button
        type="button"
        onClick={async () => {
          const ok = await copyText(post);
          setFailed(!ok);
          if (!ok) return;
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
        className="mb-1 mt-1 inline-flex min-h-11 items-center gap-1.5 font-medium text-dv-teal underline-offset-4 hover:underline"
      >
        {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
        <span aria-live="polite">{copied ? t.copied : t.copyCaption}</span>
      </button>
      {failed && (
        <p role="alert" data-copy-failed className="mb-2 text-xs font-medium text-[#8a1f1f]">
          {postingText(locale).copyFailed}
        </p>
      )}
    </div>
  );
}

/** The pulsing dot beside the week line while the week is being made (still under reduced motion). */
function MakingDot() {
  return (
    <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-dv-teal opacity-50 motion-reduce:animate-none" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-dv-teal" />
    </span>
  );
}
