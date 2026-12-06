"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { AssistantText } from "@/content/dentvideo-assistant";
import type { AssistantPreview } from "./assistant";

// The sheet is its own chunk: it is fetched on the first tap, not with the app's pages.
const Sheet = dynamic(() => import("./assistant").then((m) => m.AssistantSheet), { ssr: false });

/** The "Ask" button at the foot of the signed-in app. Opens the assistant's sheet (assistant.tsx). */
export function AssistantButton({ text, lang, dir, preview }: { text: AssistantText; lang: string; dir: "ltr" | "rtl"; /** Dev preview only. */ preview?: AssistantPreview }) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (preview?.open) {
      setUsed(true);
      setOpen(true);
    }
  }, [preview?.open]);
  return (
    <>
      <button
        ref={button}
        type="button"
        lang={lang}
        dir={dir}
        onClick={() => {
          setUsed(true);
          setOpen(true);
        }}
        aria-haspopup="dialog"
        data-testid="assistant-open"
        data-dv-assistant=""
        // Hidden while the settings form's save bar is up (clinic-form.tsx marks it): two things at the foot of a phone is one too many.
        className="dv-btn dv-btn-secondary fixed bottom-4 end-4 z-[5] px-4 py-2 text-sm !text-dv-teal shadow-[0_6px_18px_rgba(20,33,31,0.16)] print:hidden [body:has([data-dv-savebar])_&]:hidden"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 4.5h12a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 16 14.5H9l-4 3v-3H4A1.5 1.5 0 0 1 2.5 13V6A1.5 1.5 0 0 1 4 4.5Z" />
        </svg>
        {text.open}
      </button>
      {used && (
        <Sheet
          text={text}
          lang={lang}
          dir={dir}
          preview={preview}
          open={open}
          onClose={() => {
            setOpen(false);
            button.current?.focus();
          }}
        />
      )}
    </>
  );
}
