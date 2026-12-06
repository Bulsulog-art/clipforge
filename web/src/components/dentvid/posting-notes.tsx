"use client";

import { createContext, useContext } from "react";
import type { PostingNotesText } from "@/content/dentvideo-posting-notes";

/** The share screens' notes in the page's language, handed over by the server page (content/dentvideo-posting-notes.ts). */
const Notes = createContext<PostingNotesText | null>(null);

export function PostingNotesProvider({ notes, children }: { notes: PostingNotesText; children: React.ReactNode }) {
  return <Notes.Provider value={notes}>{children}</Notes.Provider>;
}

export const usePostingNotes = () => useContext(Notes);

/**
 * Under the share button: the week in one sitting, and the AI label where a platform requires one.
 * The first speaks of "the day and time we suggest", so it shows only next to a suggested time (`slot`).
 */
export function PostingNotes({ className = "", slot = false }: { className?: string; slot?: boolean }) {
  const n = usePostingNotes();
  if (!n) return null;
  return (
    <ul className={`space-y-1.5 text-xs leading-relaxed text-dv-body ${className}`} data-posting-notes>
      {slot && <li data-posting-batch>{n.batch}</li>}
      <li>{n.aiLabel}</li>
    </ul>
  );
}

/** WhatsApp Status steps: in Türkiye the last one never suggests a "message us" line (left out without the notes). */
export function whatsappSteps(steps: readonly string[], country: string | null | undefined, notes: PostingNotesText | null): readonly string[] {
  if (country?.toUpperCase() !== "TR") return steps;
  return notes ? [...steps.slice(0, 2), notes.whatsappInformOnly] : steps.slice(0, 2);
}
