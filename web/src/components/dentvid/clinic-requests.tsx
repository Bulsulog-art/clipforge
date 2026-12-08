"use client";

import { Suspense, lazy, useEffect, useId, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Captions, Lightbulb, Loader2, PencilLine, X } from "lucide-react";
import type { Locale } from "@/content/dentvideo";
import type { TopicChoiceView, TopicIdeaView } from "@/lib/dentvid/topic-prefs";
import { CHANGE_PRESETS, type ChangePreset, type PresetAvailability } from "@/content/dentvideo-change-presets-list";
import { presetOff } from "@/lib/dentvid/preset-off";
import { CHANGE_NOTE_MAX, CHANGES_PER_WEEK, PENDING_TOPICS_MAX, TOPIC_MAX, fillRequests, requestsText, type ChangeReason, type ChangeStatus, type TopicRefusal } from "@/content/dentvideo-requests";
import { dateLocale, weekLabelDate } from "@/lib/dentvid/app-ui";
import { downloadBase } from "@/lib/dentvid/download-name";
import { fieldDir } from "@/lib/dentvid/field-dir";
import { useReveal } from "@/lib/dentvid/reveal";
import { HelpLink } from "./help-link";

/**
 * The clinic's own requests, in the library and in settings:
 *   TopicRequests   "Suggest a topic for next week" and what became of each suggestion
 *   ChangeRequest   "Ask for a change" on one video, and its status on the card
 *   SubtitlesLink   "Download subtitles (.srt)" next to the video download
 * The rules (lengths, caps, owner scope) are on the server: lib/dentvid/clinic-requests.ts.
 */

export type TopicView = { id: string; text: string; status: "pending" | "used" | "refused"; reason: TopicRefusal | null; week_of: string | null };
export type ChangeView = { status: ChangeStatus; reason: ChangeReason | null; at?: string };

/** How long a finished change's outcome stays on the card. */
export const CHANGE_NOTE_DAYS = 7;

/**
 * A topic is one sentence: Enter sends it, as it did in the one-line field. Shift+Enter breaks the
 * line (the server folds it into a space), and the Enter that confirms a Japanese (IME) conversion must not send.
 */
export function enterSends(e: { key: string; shiftKey: boolean; isComposing: boolean }): boolean {
  return e.key === "Enter" && !e.shiftKey && !e.isComposing;
}

/** Takes a waiting suggestion back. Never throws; a failure is reported (it used to be silent). */
export async function withdrawTopic(topicId: string, send: typeof fetch = (...a) => fetch(...a)): Promise<{ ok: true } | { ok: false; error?: string }> {
  try {
    const res = await send(`/api/dentvideo/topic-requests/${topicId}`, { method: "DELETE" });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => ({}))) as { error?: unknown };
    return { ok: false, error: typeof body.error === "string" && body.error ? body.error : undefined };
  } catch {
    return { ok: false };
  }
}

export const ERROR = "rounded-xl bg-[#fbeaea] px-3 py-2 text-sm text-[#8a1f1f]";
export const OK = "rounded-xl bg-dv-teal-50 px-3 py-2 text-sm text-dv-teal";

// The topic choice (who chooses, ideas, topics to leave out) is a chunk of its own, like the wizard
// (onboarding-lazy.tsx): rendered on the server as before, its code loaded only where the card is shown.
// The one-tap choices and their words in eight languages: a chunk of their own (fetched once the page
// settles, see ChangeRequest). Until it is there the note shows its own label (the Suspense fallback).
const ChangePresets = lazy(() => import("./change-presets").then((m) => ({ default: m.ChangePresets })));
const PhotosKept = lazy(() => import("./change-presets").then((m) => ({ default: m.PhotosKept })));
const TopicModeChoice = dynamic(() => import("./topic-choice").then((m) => m.TopicModeChoice));
const TopicIdeas = dynamic(() => import("./topic-choice").then((m) => m.TopicIdeas));
const TopicAvoid = dynamic(() => import("./topic-choice").then((m) => m.TopicAvoid));

export function TopicRequests({
  locale,
  initial,
  compact = false,
  choice,
}: {
  locale: Locale;
  initial: TopicView[] | null;
  compact?: boolean;
  /** "Who chooses the topics?", the topic ideas and the topics to leave out, in this language (lib/dentvid/topic-prefs.ts). */
  choice?: TopicChoiceView | null;
}) {
  const t = requestsText(locale).topics;
  const failed = requestsText(locale).failed;
  const router = useRouter();
  const id = useId();
  const [topics, setTopics] = useState<TopicView[]>(initial ?? []);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  // The idea being added, and the ideas added since the page loaded (a pending topic also marks its idea by its sentence).
  const [addingIdea, setAddingIdea] = useState<string | null>(null);
  const [ideaTopics, setIdeaTopics] = useState<Record<string, string>>({});
  // The last action's outcome, said where it was done: under the field, the ideas or the list.
  const [note, setNote] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [noteAt, setNoteAt] = useState<"form" | "ideas" | "list">("form");
  const [withdrawing, setWithdrawing] = useState<string | null>(null);
  const noteBox = useReveal(note?.kind === "error" ? note : null);
  useEffect(() => setTopics(initial ?? []), [initial]);
  // Before migration 0025 the server has nowhere to keep suggestions: say how to reach us instead.
  if (initial === null) return null;

  /** One suggestion, typed ({ text }) or picked from the ideas ({ idea }): the same request either way. */
  async function post(body: { text: string } | { idea: string }): Promise<TopicView | null> {
    setNote(null);
    try {
      const res = await fetch("/api/dentvideo/topic-requests", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string; topic?: TopicView };
      if (res.ok && data.topic) {
        setTopics((list) => [data.topic!, ...list]);
        setNote({ kind: "ok", text: data.message ?? t.sent });
        router.refresh();
        return data.topic;
      }
      setNote({ kind: "error", text: data.error ?? failed });
    } catch {
      setNote({ kind: "error", text: failed });
    }
    return null;
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setNoteAt("form");
    setBusy(true);
    if (await post({ text })) setText("");
    setBusy(false);
  }

  async function addIdea(idea: TopicIdeaView) {
    if (addingIdea) return;
    setNoteAt("ideas");
    setAddingIdea(idea.id);
    const topic = await post({ idea: idea.id });
    if (topic) setIdeaTopics((m) => ({ ...m, [idea.id]: topic.id }));
    setAddingIdea(null);
  }

  const pending = topics.filter((x) => x.status === "pending");
  const ideaAdded = (idea: TopicIdeaView) => pending.some((x) => x.id === ideaTopics[idea.id] || x.text === idea.text);

  async function withdraw(topicId: string) {
    if (withdrawing) return;
    setWithdrawing(topicId);
    setNoteAt("list");
    setNote(null);
    const res = await withdrawTopic(topicId);
    setWithdrawing(null);
    if (res.ok) setTopics((list) => list.filter((x) => x.id !== topicId));
    else setNote({ kind: "error", text: res.error ?? failed });
  }

  const length = [...text].length;
  const said = (at: typeof noteAt) =>
    note &&
    noteAt === at && (
      <p ref={noteBox} role={note.kind === "error" ? "alert" : "status"} className={`mt-2 scroll-mb-3 ${note.kind === "error" ? ERROR : OK}`} data-topic-note={at}>
        {note.text}
      </p>
    );
  return (
    <section aria-labelledby={`${id}-title`} className={compact ? "" : "dv-card p-5 sm:p-6"}>
      <h2 id={`${id}-title`} className="flex items-center gap-2 text-lg font-semibold text-dv-ink">
        <Lightbulb className="h-5 w-5 shrink-0 text-dv-teal" aria-hidden="true" />
        {t.title}
      </h2>
      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-dv-body">{t.lead}</p>
      {choice?.prefs && <TopicModeChoice id={id} text={choice.text} initial={choice.prefs.mode} />}
      <form onSubmit={send} className="mt-4">
        <label htmlFor={`${id}-text`} className="block text-sm font-medium text-dv-ink">
          {t.label}
        </label>
        {/* Phones: field, its counter, then the button. From sm: the button beside the field at the same
            height (the field's own top margin would push it below the button's top), the counter under the field. */}
        <div className="mt-2.5 grid gap-x-2 gap-y-1 sm:grid-cols-[minmax(0,1fr)_auto]">
          {/* Three lines, not a one-line input: the example and a 140-character sentence were cut off at the
              field's edge on a phone (the German and Spanish examples still were, with two). Enter still sends. */}
          <textarea
            id={`${id}-text`}
            dir={fieldDir(text)}
            rows={3}
            value={text}
            maxLength={TOPIC_MAX}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (!enterSends({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing })) return;
              e.preventDefault();
              if (!busy && [...text].length >= 3) e.currentTarget.form?.requestSubmit();
            }}
            placeholder={t.placeholder}
            aria-describedby={`${id}-count`}
            className="dv-field !mt-0 min-w-0 resize-none text-sm [@media(pointer:coarse)]:text-base"
          />
          <p id={`${id}-count`} className="text-xs tabular-nums text-dv-muted sm:col-start-1 sm:row-start-2">
            {length}/{TOPIC_MAX}
          </p>
          <button type="submit" disabled={busy || length < 3} className="dv-btn dv-btn-primary mt-2 px-5 py-2.5 text-sm sm:col-start-2 sm:row-start-1 sm:mt-0 sm:self-start" data-topic-submit>
            {busy && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {busy ? t.sending : t.submit}
          </button>
        </div>
      </form>
      {said("form")}
      {choice && <TopicIdeas id={id} text={choice.text} ideas={choice.ideas} added={ideaAdded} busyId={addingIdea} full={pending.length >= PENDING_TOPICS_MAX} fullNote={t.errors.tooManyPending} onAdd={(idea) => void addIdea(idea)} />}
      {said("ideas")}
      {topics.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-dv-ink">{t.listTitle}</h3>
          <ul className="mt-2 divide-y divide-dv-line rounded-2xl bg-white/70 ring-1 ring-inset ring-dv-line">
            {topics.slice(0, 12).map((x) => (
              <li key={x.id} className="flex items-start gap-3 px-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="text-start font-medium text-dv-ink [overflow-wrap:anywhere]">{x.text}</p>
                  <p className={`mt-0.5 text-xs ${x.status === "refused" ? "text-[#7a4b00]" : "text-dv-muted"}`}>
                    {t.status[x.status]}
                    {x.status === "used" && x.week_of ? ` · ${fillRequests(t.usedIn, { date: weekLabelDate(x.week_of, locale) })}` : ""}
                  </p>
                  {x.status === "refused" && x.reason && <p className="mt-0.5 text-xs text-dv-body">{t.reasons[x.reason]}</p>}
                </div>
                {x.status === "pending" && (
                  <button type="button" disabled={withdrawing !== null} onClick={() => void withdraw(x.id)} aria-label={`${t.withdraw}: ${x.text}`} title={t.withdraw} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-dv-muted hover:bg-dv-sand hover:text-dv-ink disabled:opacity-60" data-topic-withdraw>
                    {withdrawing === x.id ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <X className="h-4 w-4" aria-hidden="true" />}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {said("list")}
      {choice?.prefs && <TopicAvoid id={id} text={choice.text} initial={choice.prefs.avoid} limits={choice.limits} />}
      <HelpLink locale={locale} id="topics" className="mt-2" />
    </section>
  );
}

/** A change still running shows on the card as "updating"; a finished one says what happened, once. */
export function ChangeNote({ locale, change, approval }: { locale: Locale; change?: ChangeView; approval?: string }) {
  if (!change) return null;
  const t = requestsText(locale).change;
  if (change.status === "queued" || change.status === "working") return <p className="mt-2 text-sm text-dv-body">{t.status[change.status]}</p>;
  // An outcome is news for a week; a changed video's note goes once it is decided on.
  const at = Date.parse(change.at ?? "");
  if (Number.isFinite(at) && Date.now() - at > CHANGE_NOTE_DAYS * 86_400_000) return null;
  if (change.status === "done") return approval === "pending" ? <p className="mt-2 text-sm font-medium text-dv-teal">{t.status.done}</p> : null;
  return (
    <p className="mt-2 text-sm text-[#7a4b00]">
      <span className="font-semibold">{t.status[change.status]}.</span> {change.reason ? t.reasons[change.reason] : ""}
    </p>
  );
}

/** A note carried in from elsewhere (the decline form allows more), cut to what the change request takes. */
export function clipChangeNote(text: string): string {
  return [...text.trim()].slice(0, CHANGE_NOTE_MAX).join("");
}

/**
 * Can the change form be sent: a note of 3–300 characters, or at least one
 * choice with the note left empty (a started note of one or two characters
 * still has to be finished, so it is never sent cut short).
 */
export function canSendChange(note: string, presets: readonly ChangePreset[]): boolean {
  const n = [...note.trim()].length;
  return n === 0 ? presets.length > 0 : n >= 3 && n <= CHANGE_NOTE_MAX;
}

export { presetOff };

export function ChangeRequest({
  locale,
  itemId,
  presets: available,
  onQueued,
  initialNote = "",
  startOpen = false,
  onOpenChange,
  onFailed,
}: {
  locale: Locale;
  itemId: string;
  /** Which one-tap choices can apply to this video (lib/dentvid/change-presets.ts); absent: all offered, the server decides. */
  presets?: PresetAvailability;
  /** The change was accepted; `confirmation` is what this form shows for it ("Change requested. Changes left this week: 2 of 3"), and `left` how many changes the clinic has left this week (as the server said). */
  onQueued: (confirmation: string, left?: number) => void;
  /** The note the form starts with, e.g. what was typed in the decline form (cut to CHANGE_NOTE_MAX). */
  initialNote?: string;
  /** Open the form at once instead of showing the button first. */
  startOpen?: boolean;
  /** Told whenever the form opens or closes, so a sheet around it can make room. */
  onOpenChange?: (open: boolean) => void;
  /** The change was not accepted: the server's code ("limit", "no_plan", "busy"…, none when unreachable), the message shown, and the note as typed. */
  onFailed?: (failure: { code?: string; message: string; note: string }) => void;
}) {
  const t = requestsText(locale).change;
  const failed = requestsText(locale).failed;
  const id = useId();
  const [open, setOpen] = useState(startOpen);
  const [note, setNote] = useState(() => clipChangeNote(initialNote));
  const [chosen, setChosen] = useState<ChangePreset[]>([]);
  const toggle = (preset: ChangePreset) => setChosen((c) => (c.includes(preset) ? c.filter((x) => x !== preset) : CHANGE_PRESETS.filter((x) => x === preset || c.includes(x))));
  // What is sent: the choices this video can take (one turned off after it was tapped never goes).
  const sending = chosen.filter((x) => !presetOff(x, available));
  // Fetch the choices' chunk once the page has settled, so the form opens with them (and the note's label) in place.
  useEffect(() => {
    void import("./change-presets").catch(() => undefined);
  }, []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  // Cancel puts the keyboard back on the button that opened the form.
  const refocus = useRef(false);
  // A change sent: the form closes under the keyboard, so the confirmation that replaces it takes the focus.
  const said = useRef<HTMLParagraphElement>(null);
  const focusSaid = useRef(false);
  useEffect(() => {
    if (focusSaid.current && said.current) {
      focusSaid.current = false;
      said.current.focus();
    }
  });
  const failedBox = useReveal(message?.kind === "error" ? message : null);
  const told = useRef(onOpenChange);
  told.current = onOpenChange;
  useEffect(() => {
    if (open) area.current?.focus();
    else if (refocus.current) button.current?.focus();
    refocus.current = false;
    told.current?.(open);
  }, [open]);
  useEffect(() => () => told.current?.(false), []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/dentvideo/items/${itemId}/change`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sending.length ? { note, presets: sending } : { note }) });
      const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string; left?: number };
      if (res.ok) {
        const text = `${t.status.queued}. ${fillRequests(t.left, { n: body.left ?? 0, max: CHANGES_PER_WEEK })}`;
        setOpen(false);
        setNote("");
        setChosen([]);
        setMessage({ kind: "ok", text });
        focusSaid.current = true;
        onQueued(text, typeof body.left === "number" ? body.left : undefined);
      } else {
        const text = body.error ?? failed;
        setMessage({ kind: "error", text });
        onFailed?.({ code: body.code, message: text, note });
      }
    } catch {
      setMessage({ kind: "error", text: failed });
      onFailed?.({ message: failed, note });
    }
    setBusy(false);
  }

  return (
    <div className="mt-2">
      {!open ? (
        // Once a change is sent, this video's next one waits for it (the server says "busy"): the
        // confirmation stands alone until the library shows the change's own status.
        message?.kind !== "ok" && (
          <button ref={button} type="button" onClick={() => setOpen(true)} className="-ms-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-dv-teal underline-offset-4 hover:underline">
            <PencilLine className="h-4 w-4" aria-hidden="true" />
            {t.button}
          </button>
        )
      ) : (
        <form onSubmit={send} className="mt-2 rounded-2xl bg-dv-sand/60 p-4 ring-1 ring-inset ring-dv-line">
          <p className="font-semibold text-dv-ink">{t.title}</p>
          <p className="mt-1 text-sm text-dv-body">{t.lead}</p>
          <Suspense
            fallback={
              <label htmlFor={`${id}-note`} className="mt-3 block text-sm font-medium text-dv-ink">
                {t.label}
              </label>
            }
          >
            <ChangePresets locale={locale} id={id} chosen={chosen} available={available} busy={busy} onToggle={toggle} noteLabel={t.label} />
          </Suspense>
          <textarea ref={area} id={`${id}-note`} dir={fieldDir(note)} rows={3} maxLength={CHANGE_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.placeholder} className="dv-field resize-none text-sm [@media(pointer:coarse)]:text-base" />
          <p className="mt-1 text-xs tabular-nums text-dv-muted">
            {[...note].length}/{CHANGE_NOTE_MAX}
          </p>
          {/* A change keeps the video's photos: say where new ones come from. */}
          {!chosen.includes("photos") && !presetOff("photos", available) && (
            <Suspense fallback={null}>
              <PhotosKept locale={locale} />
            </Suspense>
          )}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => {
                refocus.current = true;
                setOpen(false);
              }}
              className="dv-btn dv-btn-secondary px-5 py-2.5 text-sm"
            >
              {t.cancel}
            </button>
            <button type="submit" disabled={busy || !canSendChange(note, sending)} className="dv-btn dv-btn-primary flex-1 px-5 py-2.5 text-sm">
              {busy && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {busy ? t.sending : t.submit}
            </button>
          </div>
          <HelpLink locale={locale} id="wrong-video" className="mt-2" />
        </form>
      )}
      {message && (
        <p ref={message.kind === "ok" ? said : failedBox} tabIndex={message.kind === "ok" ? -1 : undefined} role={message.kind === "error" ? "alert" : "status"} className={`mt-2 scroll-mb-3 ${message.kind === "error" ? ERROR : OK}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}

/** "Download subtitles (.srt)": the narration, timed, for YouTube and Facebook (lib/dentvid/subtitles.ts). */
export function SubtitlesLink({ locale, itemId, className = "" }: { locale: Locale; itemId: string; className?: string }) {
  const t = requestsText(locale).subtitles;
  return (
    <p className={className}>
      <a href={`/api/dentvideo/items/${itemId}/subtitles?format=srt`} download className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-dv-teal underline-offset-4 hover:underline">
        <Captions className="h-4 w-4" aria-hidden="true" />
        {t.download}
      </a>
      <span className="block text-xs text-dv-muted">{t.hint}</span>
    </p>
  );
}

/** The same download for a page that has the file's text but no session (the email's share page), named like its video. */
export function SubtitlesFileButton({ locale, title, srt, file, id }: { locale: Locale; title: string; srt: string; file?: string; id?: string }) {
  const t = requestsText(locale).subtitles;
  function save() {
    const url = URL.createObjectURL(new Blob([srt], { type: "application/x-subrip;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${file || downloadBase({ title, id })}.srt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return (
    <p className="mt-2">
      <button type="button" onClick={save} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-dv-teal underline-offset-4 hover:underline">
        <Captions className="h-4 w-4" aria-hidden="true" />
        {t.download}
      </button>
      <span className="block text-xs text-dv-muted">{t.hint}</span>
    </p>
  );
}

/** A cancelled plan: until when the library stays, and that it goes after that. */
export function RetentionNotice({ locale, endedAt, deleteOn }: { locale: Locale; endedAt: string; deleteOn: string }) {
  const t = requestsText(locale).retention;
  const date = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : new Intl.DateTimeFormat(dateLocale(locale), { day: "numeric", month: "long", year: "numeric" }).format(d);
  };
  return (
    <div role="status" className="rounded-xl bg-[#fdf6ea] px-4 py-3 text-sm text-[#5c4a2a] ring-1 ring-inset ring-[#f0dcb5]">
      <p>{fillRequests(t.notice, { ended: date(endedAt), date: date(deleteOn) })}</p>
      <HelpLink locale={locale} id="after-cancel" className="mt-1" />
    </div>
  );
}
