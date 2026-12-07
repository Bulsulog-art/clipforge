"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { AssistantText } from "@/content/dentvideo-assistant";
import { withButtonRecord } from "@/lib/dentvid/assistant-record";

/**
 * The in-app assistant's sheet. It is loaded on the first tap of the "Ask" button
 * (assistant-button.tsx), so the app's pages do not carry it. The conversation lives in this
 * component only (it is gone on reload); the server gets the last turns as text with each message
 * and stores none of it.
 *
 * A reply can carry buttons. A link opens a screen. An action is a proposal: it runs only when
 * the dentist taps Confirm, through /api/dentvideo/assistant/action, which calls the app's own
 * server functions. Nothing is approved, saved or queued by the reply itself.
 *
 * The strings arrive as props in the clinic's language (the eight-language table stays on the
 * server), and this file imports no content, no SDK and no model name.
 */

export type AssistantButtonView = { kind: "action"; tool: string; input: unknown; label: string } | { kind: "link"; href: string; label: string };
export type ButtonState = "open" | "busy" | "done" | "dismissed" | "failed";
type Entry = { id: number; role: "user" | "assistant" | "notice"; text: string; buttons?: (AssistantButtonView & { state?: ButtonState; note?: string })[] };

export type AssistantPreview = { open?: boolean; entries: { role: "user" | "assistant"; text: string; buttons?: AssistantButtonView[] }[] };

/** Done or left alone: the buttons give way to one line. A failed action keeps them. */
export const actionSettled = (state: ButtonState | undefined): boolean => state === "done" || state === "dismissed";

const MAX_TURNS = 12;
const MAX_CHARS = 1500;

export function AssistantSheet({ text: t, lang, dir, preview, open, onClose }: { text: AssistantText; lang: string; dir: "ltr" | "rtl"; /** Dev preview only: a canned conversation, no requests. */ preview?: AssistantPreview; open: boolean; onClose: () => void }) {
  const seq = useRef(0);
  const next = () => (seq.current += 1);
  const [entries, setEntries] = useState<Entry[]>(() => (preview?.entries ?? []).map((e, i) => ({ id: -1 - i, ...e })));
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const confirming = useRef(new Set<string>());
  const sending = useRef(false);
  const titleId = useId();
  const noteId = useId();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      field.current?.focus();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries, busy, open]);

  async function send(raw: string) {
    const message = raw.trim().slice(0, MAX_CHARS);
    if (!message || busy || sending.current) return;
    const history = [...entries.filter((e) => e.role !== "notice"), { id: next(), role: "user" as const, text: message }];
    setEntries((list) => [...list, history[history.length - 1]]);
    setDraft("");
    if (preview) return;
    sending.current = true;
    setBusy(true);
    let reply: Entry;
    try {
      const res = await fetch("/api/dentvideo/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: history.slice(-MAX_TURNS).map((e) => ({ role: e.role, text: withButtonRecord(e.text, e.buttons, MAX_CHARS) })) }),
      });
      const body = (await res.json().catch(() => ({}))) as { reply?: unknown; buttons?: unknown; error?: unknown };
      if (res.ok && typeof body.reply === "string") reply = { id: next(), role: "assistant", text: body.reply, buttons: Array.isArray(body.buttons) ? (body.buttons as AssistantButtonView[]).map((b) => ({ ...b, state: "open" as const })) : [] };
      else reply = { id: next(), role: "notice", text: typeof body.error === "string" && body.error ? body.error : t.errors.failed };
    } catch {
      reply = { id: next(), role: "notice", text: t.errors.failed };
    }
    setEntries((list) => [...list, reply]);
    sending.current = false;
    setBusy(false);
    field.current?.focus();
  }

  const setButton = (entryId: number, index: number, state: ButtonState, note?: string) =>
    setEntries((list) => list.map((e) => (e.id === entryId && e.buttons ? { ...e, buttons: e.buttons.map((b, i) => (i === index ? { ...b, state, note } : b)) } : e)));

  async function confirm(entryId: number, index: number, b: AssistantButtonView) {
    if (b.kind !== "action" || confirming.current.has(`${entryId}:${index}`)) return;
    if (preview) return setButton(entryId, index, "done", t.done);
    // One request per tap: a double tap must not run the action twice.
    confirming.current.add(`${entryId}:${index}`);
    setButton(entryId, index, "busy");
    try {
      const res = await fetch("/api/dentvideo/assistant/action", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tool: b.tool, input: b.input }) });
      const body = (await res.json().catch(() => ({}))) as { message?: unknown; error?: unknown };
      if (res.ok) setButton(entryId, index, "done", typeof body.message === "string" && body.message ? body.message : t.done);
      else setButton(entryId, index, "failed", typeof body.error === "string" && body.error ? body.error : t.errors.actionFailed);
    } catch {
      setButton(entryId, index, "failed", t.errors.actionFailed);
    }
    confirming.current.delete(`${entryId}:${index}`);
  }

  const empty = entries.length === 0;

  return (
    <dialog
      ref={dialog}
      lang={lang}
      dir={dir}
      aria-labelledby={titleId}
      aria-describedby={noteId}
      data-testid="assistant-sheet"
      onClose={() => onClose()}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
      className="m-0 mt-auto h-[min(88dvh,44rem)] max-h-none w-full max-w-none rounded-t-[1.25rem] bg-dv-paper p-0 text-dv-ink shadow-[0_24px_60px_rgba(20,33,31,0.25)] backdrop:bg-[#14211f]/50 sm:m-auto sm:me-6 sm:mb-6 sm:h-[min(80dvh,40rem)] sm:w-[26rem] sm:rounded-[1.25rem]"
    >
      <div className="flex h-full flex-col text-start">
        <header className="flex items-center justify-between gap-3 border-b border-dv-line px-4 py-3">
          <h2 id={titleId} className="text-base font-semibold text-dv-ink">
            {t.title}
          </h2>
          <button type="button" onClick={() => onClose()} className="dv-btn dv-btn-secondary px-4 py-2 text-sm">
            {t.close}
          </button>
        </header>

        <div ref={log} role="log" aria-live="polite" aria-relevant="additions" className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {empty && (
            <div>
              <p className="text-sm leading-relaxed text-dv-body">{t.intro}</p>
              <ul className="mt-3 flex flex-col gap-2">
                {t.starters.map((s) => (
                  <li key={s}>
                    <button type="button" onClick={() => void send(s)} disabled={busy} className="dv-btn dv-btn-secondary w-full !justify-start px-4 py-2.5 !text-start text-sm">
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {entries.map((e) =>
            e.role === "notice" ? (
              <p key={e.id} role="status" className="rounded-xl border border-[#e6d3a8] bg-[#fdf6e3] px-3.5 py-2.5 text-sm leading-relaxed text-dv-ink">
                {e.text}
              </p>
            ) : (
              <div key={e.id} className={e.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${e.role === "user" ? "bg-dv-teal text-white" : "bg-white text-dv-ink shadow-[0_0_0_1px_#e8e1d5]"}`}>
                  <span className="sr-only">{e.role === "user" ? t.you : t.assistant}: </span>
                  <p dir="auto" className="whitespace-pre-wrap break-words">{e.text}</p>
                  {!!e.buttons?.length && (
                    <div className="mt-3 flex flex-col gap-2.5 border-t border-dv-line pt-3">
                      {e.buttons.some((b) => b.kind === "action") && <p className="text-xs text-dv-muted">{t.confirmHint}</p>}
                      {e.buttons.map((b, i) =>
                        b.kind === "link" ? (
                          <a key={i} href={b.href} className="dv-btn dv-btn-secondary px-4 py-2 text-sm !text-dv-teal">
                            {b.label}
                          </a>
                        ) : (
                          <div key={i} data-testid="assistant-action">
                            <p className="break-words text-sm font-medium text-dv-ink">{b.label}</p>
                            {/* A failed action says so and keeps its buttons: it can be confirmed again (before, the only way was to ask anew). */}
                            {b.state === "failed" && (
                              <p role="alert" className="mt-1 text-sm text-[#a12a2a]">
                                {b.note}
                              </p>
                            )}
                            {actionSettled(b.state) ? (
                              <p role="status" className="mt-1 text-sm text-dv-body">
                                {b.state === "dismissed" ? t.dismissed : b.note}
                              </p>
                            ) : (
                              <div className="mt-2 flex flex-wrap gap-2">
                                <button type="button" disabled={b.state === "busy"} onClick={() => void confirm(e.id, i, b)} className="dv-btn dv-btn-primary px-4 py-2 text-sm">
                                  {b.state === "busy" ? t.working : t.confirm}
                                </button>
                                <button type="button" disabled={b.state === "busy"} onClick={() => setButton(e.id, i, "dismissed")} className="dv-btn dv-btn-secondary px-4 py-2 text-sm">
                                  {t.dismiss}
                                </button>
                              </div>
                            )}
                          </div>
                        ),
                      )}
                    </div>
                  )}
                </div>
              </div>
            ),
          )}
          {busy && (
            <p role="status" className="text-sm text-dv-muted">
              {t.working}…
            </p>
          )}
        </div>

        <form
          className="border-t border-dv-line bg-white px-4 pb-3 pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
        >
          <label className="sr-only" htmlFor={`${titleId}-field`}>
            {t.label}
          </label>
          <div className="flex items-end gap-2">
            <textarea dir="auto"
              id={`${titleId}-field`}
              ref={field}
              rows={2}
              maxLength={MAX_CHARS}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(draft);
                }
              }}
              placeholder={t.placeholder}
              className="dv-field !mt-0 min-h-[2.75rem] flex-1 resize-none text-base"
            />
            <button type="submit" disabled={busy || !draft.trim()} className="dv-btn dv-btn-primary px-4 py-2.5 text-sm">
              {t.send}
            </button>
          </div>
          <p id={noteId} className="mt-2 text-xs leading-snug text-dv-muted">
            {t.disclosure}
          </p>
        </form>
      </div>
    </dialog>
  );
}
