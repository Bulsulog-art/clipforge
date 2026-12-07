"use client";

import { useState } from "react";
import { Check, Loader2, Plus, X } from "lucide-react";
import type { TopicChoiceText, TopicMode } from "@/content/dentvideo-topic-choice";
import type { TopicChoiceView, TopicIdeaView, TopicPrefs } from "@/lib/dentvid/topic-prefs";
import { fieldDir } from "@/lib/dentvid/field-dir";
import { ERROR, OK } from "./clinic-requests";

// The topics card's three choices; what each is and its rules: lib/dentvid/topic-prefs.ts. Text arrives as props,
// and so does the id each one builds its own ids from: the card loads this file as a separate chunk, and a
// useId() in here would differ between the server's HTML and the browser.

type Said = { kind: "ok" | "error"; text: string } | null;

async function putPrefs(body: Partial<TopicPrefs>): Promise<{ ok: boolean; prefs?: TopicPrefs; error?: string; message?: string }> {
  try {
    const res = await fetch("/api/dentvideo/topic-prefs", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => ({}))) as { prefs?: TopicPrefs; error?: string; message?: string };
    return { ok: res.ok && !!data.prefs, ...data };
  } catch {
    return { ok: false };
  }
}

export function TopicModeChoice({ id, text, initial }: { id: string; text: TopicChoiceText; initial: TopicMode }) {
  const t = text.mode;
  const name = `${id}-mode`;
  const [mode, setMode] = useState<TopicMode>(initial);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said>(null);

  async function choose(next: TopicMode) {
    if (next === mode || busy) return;
    const before = mode;
    setMode(next);
    setBusy(true);
    setSaid(null);
    const res = await putPrefs({ mode: next });
    setBusy(false);
    if (res.ok) setSaid({ kind: "ok", text: res.message ?? t.saved });
    else {
      // Not saved: the choice shown is the one the server still has.
      setMode(before);
      setSaid({ kind: "error", text: res.error ?? t.failed });
    }
  }

  return (
    <fieldset className="mt-4" data-topic-mode={mode}>
      <legend className="text-sm font-semibold text-dv-ink">{t.legend}</legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {(["auto", "own"] as const).map((m) => (
          <label
            key={m}
            className={`flex cursor-pointer items-start gap-3 rounded-2xl p-3 ring-1 ring-inset transition ${mode === m ? "bg-dv-teal-50 ring-dv-teal" : "bg-white/70 ring-dv-line hover:ring-dv-edge"}`}
          >
            <input type="radio" name={name} value={m} checked={mode === m} disabled={busy} onChange={() => void choose(m)} className="mt-1 h-4 w-4 shrink-0 accent-dv-teal" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-dv-ink">{t[m].label}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-dv-body">{t[m].hint}</span>
            </span>
          </label>
        ))}
      </div>
      {said && (
        <p role={said.kind === "error" ? "alert" : "status"} className={`mt-2 ${said.kind === "error" ? ERROR : OK}`}>
          {said.text}
        </p>
      )}
    </fieldset>
  );
}

/** How many ideas show before "Show more ideas". */
const IDEAS_FIRST = 6;

export function TopicIdeas({
  id,
  text,
  ideas,
  added,
  busyId,
  full,
  fullNote,
  onAdd,
}: {
  id: string;
  text: TopicChoiceText;
  ideas: TopicIdeaView[];
  /** Ideas already in the clinic's waiting list (by id, or by their sentence). */
  added: (idea: TopicIdeaView) => boolean;
  busyId: string | null;
  /** The waiting list is full: nothing more can be added. */
  full: boolean;
  /** Why nothing can be added while the list is full ("You already have 5 suggestions waiting…"). */
  fullNote?: string;
  onAdd: (idea: TopicIdeaView) => void;
}) {
  const t = text.ideas;
  const [all, setAll] = useState(false);
  if (!ideas.length) return null;
  const shown = all ? ideas : ideas.slice(0, IDEAS_FIRST);
  // The hint about services only matters once an idea outside them is on screen.
  const beyond = shown.some((i) => !i.fits);
  return (
    <div className="mt-5">
      <h3 id={`${id}-ideas`} className="text-sm font-semibold text-dv-ink">{t.title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-dv-body">{t.hint}</p>
      <ul aria-labelledby={`${id}-ideas`} className="mt-2 divide-y divide-dv-line rounded-2xl bg-white/70 ring-1 ring-inset ring-dv-line">
        {shown.map((idea) => {
          const on = added(idea);
          const busy = busyId === idea.id;
          return (
            <li key={idea.id}>
              <button
                type="button"
                data-topic-idea={idea.id}
                disabled={on || busy || full || busyId !== null || !idea.fits}
                onClick={() => onAdd(idea)}
                className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-start text-sm text-dv-ink enabled:hover:bg-dv-sand/60 disabled:cursor-default"
              >
                <span className={`min-w-0 flex-1 [overflow-wrap:anywhere] ${on || !idea.fits ? "text-dv-muted" : ""}`}>{idea.text}</span>
                <span className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium ${!on && (full || !idea.fits) ? "text-dv-muted" : "text-dv-teal"}`}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : on ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
                  {on ? t.added : t.add}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {/* Every "Add" is greyed while the list is full: say why, instead of buttons that do nothing. */}
      {full && fullNote && <p className="mt-2 text-xs text-dv-body" data-topic-ideas-full>{fullNote}</p>}
      {beyond && <p className="mt-2 text-xs text-dv-muted">{t.moreHint}</p>}
      {!all && ideas.length > IDEAS_FIRST && (
        <button type="button" onClick={() => setAll(true)} className="-ms-2 mt-1 inline-flex min-h-11 items-center rounded-full px-2 text-sm font-medium text-dv-teal underline-offset-4 hover:underline">
          {t.more}
        </button>
      )}
    </div>
  );
}

export function TopicAvoid({ id, text, initial, limits }: { id: string; text: TopicChoiceText; initial: string[]; limits: TopicChoiceView["limits"] }) {
  const t = text.avoid;
  const [list, setList] = useState<string[]>(initial);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said>(null);
  const length = [...value.trim()].length;

  async function save(next: string[], typed: boolean) {
    setBusy(true);
    setSaid(null);
    const res = await putPrefs({ avoid: next });
    setBusy(false);
    if (res.ok && res.prefs) {
      setList(res.prefs.avoid);
      if (typed) setValue("");
    } else setSaid({ kind: "error", text: res.error ?? text.mode.failed });
  }

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (busy || length < limits.avoidMinLen) return;
    if (list.length >= limits.avoidMax) return setSaid({ kind: "error", text: t.errors.tooMany });
    void save([...list, value], true);
  }

  return (
    <div className="mt-6" data-topic-avoid>
      <h3 className="text-sm font-semibold text-dv-ink">{t.title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-dv-body">{t.hint}</p>
      {list.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {list.map((x) => (
            <li key={x} className="inline-flex max-w-full items-center gap-1 rounded-full bg-dv-sand ps-3 text-sm text-dv-ink ring-1 ring-inset ring-dv-line">
              <span dir="auto" className="min-w-0 [overflow-wrap:anywhere]">{x}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void save(list.filter((y) => y !== x), false)}
                aria-label={`${t.remove}: ${x}`}
                title={t.remove}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-dv-muted hover:text-dv-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {/* Phones: the field on its own line (beside the button its example was cut off in every language), then the button. */}
      <form onSubmit={add} className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label htmlFor={`${id}-avoid`} className="sr-only">
          {t.label}
        </label>
        <input
          id={`${id}-avoid`}
          dir={fieldDir(value)}
          value={value}
          maxLength={limits.avoidMaxLen}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t.placeholder}
          className="dv-field !mt-0 min-w-0 flex-1 text-sm [@media(pointer:coarse)]:text-base"
        />
        <button type="submit" disabled={busy || length < limits.avoidMinLen} className="dv-btn dv-btn-secondary px-4 py-2.5 text-sm sm:self-start">
          {busy && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {t.add}
        </button>
      </form>
      {said && (
        <p role="alert" className={`mt-2 ${ERROR}`}>
          {said.text}
        </p>
      )}
    </div>
  );
}
