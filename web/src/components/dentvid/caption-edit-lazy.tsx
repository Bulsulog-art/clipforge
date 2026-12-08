"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Loader2, PencilLine } from "lucide-react";
import type { Locale } from "@/content/dentvideo-locales";
import { PANEL_NOTES } from "@/content/dentvideo-panel-notes";
import type { CaptionSaved } from "./caption-editor";

/**
 * "Edit text" for a video's caption. The button and its "Edited by you" line ship with the panel
 * (PANEL_NOTES, a few words); the editor itself, its words in every language and the save call are a
 * chunk of their own (caption-editor.tsx), fetched when the clinic taps the button.
 */
export const LazyCaptionEditor = dynamic(() => import("./caption-editor").then((m) => m.CaptionEditor), {
  ssr: false,
  loading: () => <Loader2 className="my-3 h-5 w-5 animate-spin text-dv-muted motion-reduce:animate-none" aria-hidden="true" />,
});

export type { CaptionSaved };

/** The "Edit text" button as both caption places show it. */
export function EditCaptionButton({ locale, onClick, className = "" }: { locale: Locale; onClick: () => void; className?: string }) {
  return (
    <button type="button" data-caption-edit-open onClick={onClick} className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-dv-teal hover:bg-white ${className}`}>
      <PencilLine className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
      {PANEL_NOTES[locale].editCaption}
    </button>
  );
}

/**
 * The Instagram text as the review shows it before the decision, with "Edit text" when the clinic may
 * edit it (`itemId`): the same editor and checks as under "More options" after approval.
 */
export function EditableCaption({
  locale,
  text,
  itemId,
  edited = false,
  onSaved,
  className = "",
}: {
  locale: Locale;
  text: string;
  itemId?: string;
  edited?: boolean;
  onSaved?: (saved: CaptionSaved) => void;
  className?: string;
}) {
  const notes = PANEL_NOTES[locale];
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<CaptionSaved | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  // New text from the server (the refresh after a save, or the video remade): show it, not the last save.
  useEffect(() => {
    setSaved(null);
  }, [text, edited]);
  const shown = saved?.texts.instagram ?? text;
  const isEdited = saved ? saved.edited.includes("instagram") : edited;
  if (itemId && editing)
    return (
      <div className={className}>
        <LazyCaptionEditor
          locale={locale}
          itemId={itemId}
          field="instagram"
          value={shown}
          edited={isEdited}
          onCancel={() => setEditing(false)}
          onSaved={(s) => {
            setSaved(s);
            setEditing(false);
            setStatus(s.message || null);
            onSaved?.(s);
          }}
        />
      </div>
    );
  return (
    <div className={className}>
      <p dir="auto" className="whitespace-pre-line text-start text-dv-body">
        {shown}
      </p>
      {itemId && (
        <div className="mt-1 flex flex-wrap items-center gap-x-3">
          <EditCaptionButton
            locale={locale}
            className="-ms-3"
            onClick={() => {
              setEditing(true);
              setStatus(null);
            }}
          />
          {isEdited && (
            <span data-caption-edited className="text-xs font-semibold text-dv-teal">
              {notes.captionEdited}
            </span>
          )}
        </div>
      )}
      {status && (
        <p role="status" data-caption-saved className="mt-1 rounded-xl bg-dv-teal-50 px-3 py-2 text-sm text-dv-teal">
          {status}
        </p>
      )}
    </div>
  );
}
