"use client";

import { useId, useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import type { Locale } from "@/content/dentvideo-locales";
import { captionEditText } from "@/content/dentvideo-caption-edit";
import { CAPTION_EDIT_MAX, CAPTION_EDIT_MAX_TAGS, hashtagsIn, textHash, type CaptionField } from "@/lib/dentvid/caption-limits";
import type { PostTexts } from "@/lib/dentvid/posting";

export type CaptionSaved = { texts: PostTexts; edited: CaptionField[]; message: string };

/**
 * PUT the clinic's text for one field (null: back to ours). `opened` is the text the editor opened: the
 * server refuses the save if the text shown has changed since. Resolves to what the server says, never throws.
 */
export async function putCaption(
  itemId: string,
  field: CaptionField,
  value: string | null,
  failed: string,
  opened?: string,
): Promise<{ ok: true; saved: CaptionSaved } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/dentvideo/items/${encodeURIComponent(itemId)}/caption`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ [field]: value, ...(opened !== undefined ? { was: { [field]: textHash(opened) } } : {}) }),
    });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; texts?: PostTexts; edited?: CaptionField[]; message?: string; error?: string };
    if (res.ok && body.ok && body.texts) return { ok: true, saved: { texts: body.texts, edited: body.edited ?? [], message: body.message ?? "" } };
    return { ok: false, error: body.error || failed };
  } catch {
    return { ok: false, error: failed };
  }
}

/**
 * The clinic's own version of one text (Instagram or TikTok / Shorts). Loaded on demand
 * (caption-edit-lazy.tsx), with its words in every language, only once "Edit text" is tapped. Save sends it to the server,
 * which searches it for the phrases health-advertising rules forbid (lib/dentvid/caption-edit.ts) and refuses a text
 * that fails, with one sentence naming the phrase; the box keeps what was typed so it can be fixed.
 * Counts show the limits as the clinic types (2,200 characters; 5 hashtags on Instagram).
 */
export function CaptionEditor({
  locale,
  itemId,
  field,
  value,
  edited,
  onSaved,
  onCancel,
}: {
  locale: Locale;
  itemId: string;
  field: CaptionField;
  value: string;
  /** The clinic changed this field before: "Back to our text" is offered. */
  edited: boolean;
  onSaved: (saved: CaptionSaved) => void;
  onCancel: () => void;
}) {
  const t = captionEditText(locale);
  const id = useId();
  const [text, setText] = useState(value);
  // The text as it was opened, for the server's "changed since" check (it stays put while the clinic types).
  const [opened] = useState(value);
  const [busy, setBusy] = useState<"save" | "reset" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chars = text.trim().length;
  const tags = hashtagsIn(text).length;
  const over = chars > CAPTION_EDIT_MAX || (field === "instagram" && tags > CAPTION_EDIT_MAX_TAGS);

  async function send(value: string | null, kind: "save" | "reset") {
    setBusy(kind);
    setError(null);
    const r = await putCaption(itemId, field, value, t.failed, opened);
    setBusy(null);
    if (r.ok) onSaved(r.saved);
    else setError(r.error);
  }

  return (
    <div className="mt-1" data-caption-editor={field}>
      <textarea
        id={`${id}-text`}
        dir="auto"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (error) setError(null);
        }}
        rows={8}
        aria-describedby={`${id}-help ${id}-count${error ? ` ${id}-error` : ""}`}
        aria-invalid={!!error || over}
        className="block max-h-[50vh] min-h-40 w-full resize-y rounded-xl bg-white px-3 py-2 text-sm leading-relaxed text-dv-ink ring-1 ring-inset ring-dv-line focus:outline-none focus:ring-2 focus:ring-dv-teal"
      />
      <p id={`${id}-count`} className="mt-1 flex flex-wrap justify-end gap-x-3 text-xs tabular-nums text-dv-muted" aria-live="polite">
        <span className={chars > CAPTION_EDIT_MAX ? "font-semibold text-[#8a1f1f]" : undefined}>{t.count.replace("{n}", String(chars)).replace("{max}", String(CAPTION_EDIT_MAX))}</span>
        {field === "instagram" && (
          <span className={tags > CAPTION_EDIT_MAX_TAGS ? "font-semibold text-[#8a1f1f]" : undefined}>{t.tags.replace("{n}", String(tags)).replace("{max}", String(CAPTION_EDIT_MAX_TAGS))}</span>
        )}
      </p>
      {error && (
        <p id={`${id}-error`} role="alert" data-caption-error className="mt-2 rounded-xl bg-[#fbeaea] px-3 py-2 text-sm text-[#8a1f1f]">
          {error}
        </p>
      )}
      <p id={`${id}-help`} className="mt-2 text-xs leading-relaxed text-dv-muted">
        {t.help}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={!!busy || !chars} onClick={() => void send(text, "save")} className="dv-btn dv-btn-primary px-4 py-2 text-sm">
          {busy === "save" && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {busy === "save" ? t.saving : t.save}
        </button>
        <button type="button" disabled={!!busy} onClick={onCancel} className="dv-btn dv-btn-secondary px-4 py-2 text-sm">
          {t.cancel}
        </button>
        {edited && (
          <button type="button" disabled={!!busy} onClick={() => void send(null, "reset")} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-dv-teal hover:bg-white">
            {busy === "reset" ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
            {t.reset}
          </button>
        )}
      </div>
    </div>
  );
}

