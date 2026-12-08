"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Copy, ExternalLink } from "lucide-react";
import { dirOf, type Locale } from "@/content/dentvideo-locales";
import { postingText } from "@/content/dentvideo-posting";
import { PANEL_NOTES } from "@/content/dentvideo-panel-notes";
import { trackDv } from "@/lib/dentvid/events-client";
import { downloadBase } from "@/lib/dentvid/download-name";
import { sharePayload, shareMethod, type PostTexts, type ShareMethod } from "@/lib/dentvid/posting";
import { currentInAppBrowser, type InAppBrowser } from "@/lib/dentvid/in-app-browser";
import { copyText } from "@/lib/dentvid/copy-text";
import { IN_APP_NAMES, inAppText } from "@/content/dentvideo-in-app";
import type { CaptionField } from "@/lib/dentvid/caption-limits";
import { EditCaptionButton, LazyCaptionEditor, type CaptionSaved } from "./caption-edit-lazy";

/**
 * "Save video + copy caption" in one tap, shared by the app's post step and
 * the email's approve-and-share page.
 *
 * Phones that can share a file (iOS Safari, Android Chrome): the caption goes
 * to the clipboard and the share sheet opens with the MP4 — "Save Video",
 * Instagram, TikTok, WhatsApp. A phone only opens the sheet straight after a
 * tap, so the file is fetched ahead (`prefetch`) while the dentist watches;
 * if it is not in yet, the button asks for one more tap. Elsewhere the MP4
 * downloads and the caption is copied.
 *
 * Inside Instagram's, Facebook's, Messenger's or TikTok's own browser
 * (lib/dentvid/in-app-browser) nothing can be saved: a tap neither downloads
 * nor shares, and says so (`inApp` is set, and the caller shows
 * <OpenInBrowser>) instead of reporting a download that never happened.
 *
 * `track` (default true) sends the browser's video_shared event on each tap,
 * as the app always has. The email's post page passes false: it counts the
 * share on the server instead, with its clinic, once the share went through
 * (`run` resolves to what happened).
 */
export type ShareOutcome = "share" | "download" | null;

export function useSaveAndCopy(args: {
  videoUrl?: string;
  title: string;
  /** A second-language version's language, in the file name. */
  lang?: string;
  /** The download name without ".mp4", as the server worked it out (clinic, week, number: lib/dentvid/download-name.ts). */
  file?: string;
  /** The video's id: keeps a name worked out here (no `file`) unique. */
  id?: string;
  text: string;
  prefetch?: boolean;
  track?: boolean;
  labels: { sharedHint: string; downloadedHint: string; failed: string; notCopied?: string; /** The file could not be fetched for a download. */ downloadFailed?: string };
}) {
  const track = args.track !== false;
  const [method, setMethod] = useState<ShareMethod>("download");
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(false);
  const [note, setNote] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  /** Set by a tap inside an app's built-in browser: the "open in Safari / Chrome" instruction shows. */
  const [inApp, setInApp] = useState<{ app: InAppBrowser; ios: boolean } | null>(null);
  /** The last save copied the caption (null: not tried). */
  const [captionCopied, setCaptionCopied] = useState<boolean | null>(null);
  const file = useRef<File | null>(null);
  const loading = useRef<Promise<File> | null>(null);
  const timer = useRef<number | null>(null);
  const name = `${args.file || downloadBase({ title: args.title, lang: args.lang, id: args.id })}.mp4`;

  useEffect(() => {
    setMethod(shareMethod(typeof navigator === "undefined" ? undefined : navigator, () => new File([new Blob()], "x.mp4", { type: "video/mp4" })));
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  function load(): Promise<File> {
    if (file.current) return Promise.resolve(file.current);
    if (!loading.current) {
      loading.current = fetch(args.videoUrl!)
        .then(async (res) => {
          if (!res.ok) throw new Error(String(res.status));
          const blob = await res.blob();
          file.current = new File([blob], name, { type: blob.type || "video/mp4" });
          return file.current;
        })
        .catch((e) => {
          loading.current = null;
          throw e;
        });
    }
    return loading.current;
  }

  // Fetch the file while the video plays, so the tap can open the share sheet at once.
  useEffect(() => {
    if (!args.prefetch || method !== "share-file" || !args.videoUrl) return;
    const t = window.setTimeout(() => void load().catch(() => {}), 1200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [args.prefetch, method, args.videoUrl]);

  function flash(n: { kind: "ok" | "error"; text: string }) {
    setNote(n);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNote(null), 9000);
  }

  function save(f: File) {
    const url = URL.createObjectURL(f);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  /**
   * The file did not arrive. The video is tried in a new tab (a browser may block that this long after
   * the tap, and offline it opens nothing), and the page says so: before, the tap could end in silence.
   */
  function notSaved() {
    window.open(args.videoUrl, "_blank", "noopener");
    if (args.labels.downloadFailed) flash({ kind: "error", text: args.labels.downloadFailed });
  }

  /**
   * The one tap. `before` runs first, inside the tap (e.g. approving the video).
   * Resolves to "share" once the share sheet took the file, "download" once it
   * was saved, null when it was cancelled, failed or needs another tap.
   */
  async function run(before?: () => void): Promise<ShareOutcome> {
    if (!args.videoUrl) return null;
    before?.();
    // An app's own browser: no download, no share sheet. Say how to open the page where saving works.
    const iab = currentInAppBrowser();
    if (iab) {
      setInApp(iab);
      setNote(null);
      return null;
    }
    if (track) trackDv("video_shared", { props: { method: method === "share-file" ? "share" : "download" } });
    // The clipboard first, while the tap still counts — not awaited, so the share sheet can open in the same tap.
    const hasClipboard = !!args.text && typeof navigator.clipboard?.writeText === "function";
    // Without the Clipboard API copyText makes the selection copy synchronously, still inside the tap.
    const copied = copyText(args.text);
    const hint = async (done: string) => {
      const ok = await copied;
      if (args.text) setCaptionCopied(ok);
      return savedNote(done, ok, args.text, args.labels.notCopied);
    };
    if (method === "download") {
      setBusy(true);
      let saved = false;
      try {
        save(await load());
        flash({ kind: "ok", text: await hint(args.labels.downloadedHint) });
        saved = true;
      } catch {
        notSaved();
      }
      setBusy(false);
      return saved ? "download" : null;
    }
    let f = file.current;
    if (!f) {
      setBusy(true);
      try {
        f = await load();
      } catch {
        setBusy(false);
        flash({ kind: "error", text: args.labels.failed });
        return null;
      }
      setBusy(false);
    }
    try {
      await navigator.share(sharePayload(f, args.text, hasClipboard));
      setAgain(false);
      flash({ kind: "ok", text: await hint(args.labels.sharedHint) });
      return "share";
    } catch (e) {
      const n = (e as Error).name;
      if (n === "AbortError") setAgain(false);
      // The file came in after the tap stopped counting: one more tap shares it.
      else if (n === "NotAllowedError") setAgain(true);
      else flash({ kind: "error", text: args.labels.failed });
      return null;
    }
  }

  async function download() {
    const iab = currentInAppBrowser();
    if (iab) {
      setInApp(iab);
      setNote(null);
      return;
    }
    if (track) trackDv("video_shared", { props: { method: "download" } });
    if (args.text) setCaptionCopied(await copyText(args.text));
    try {
      save(await load());
    } catch {
      notSaved();
    }
  }

  return { method, busy, again, note, inApp, captionCopied, run, download };
}

/** The note once a save went through: never "caption copied" when it was not. */
export function savedNote(done: string, copied: boolean, text: string, notCopied?: string): string {
  return copied || !text ? done : (notCopied ?? done);
}

/**
 * In an app's built-in browser, after a save tap: the video was not saved;
 * open this page in Safari or Chrome (the "…" menu, or paste the copied link).
 */
export function OpenInBrowser({ locale, inApp, className = "mt-2" }: { locale: Locale; inApp: { app: InAppBrowser; ios: boolean } | null; className?: string }) {
  const t = inAppText(locale);
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  if (!inApp) return null;
  async function copy() {
    setCopied((await copyText(window.location.href)) ? "ok" : "failed");
  }
  return (
    <div role="alert" data-in-app={inApp.app} className={`${className} rounded-xl bg-[#fdf1dc] px-3 py-3 text-sm text-[#5c3900] ring-1 ring-inset ring-[#f0dcb5]`}>
      <p className="flex items-start gap-2 font-semibold">
        <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
        {t.title}
      </p>
      <p className="mt-1">{t.body.replace("{app}", IN_APP_NAMES[inApp.app])}</p>
      <p className="mt-1">{inApp.ios ? t.ios : t.android}</p>
      <button type="button" onClick={() => void copy()} className="dv-btn dv-btn-secondary mt-2 px-4 py-2 text-sm">
        {copied === "ok" ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
        <span aria-live="polite">{copied === "ok" ? t.copied : t.copyLink}</span>
      </button>
      {copied === "failed" && <p className="mt-1 text-xs">{t.copyFailed}</p>}
    </div>
  );
}

/**
 * The Instagram caption and the short TikTok / Shorts line, each with its own copy button.
 *
 * With `edit` (the app, once 0041 is applied), "Edit text" opens the clinic's own version of the
 * shown text (caption-editor.tsx): it is saved only after the fixed phrase rules find nothing in it,
 * and Copy then uses it. Without `edit` (the email's share page) the box stays read-only.
 */
export function CaptionTabs({
  texts: given,
  locale,
  onCopy,
  edit,
}: {
  texts: PostTexts;
  locale: Locale;
  onCopy?: (which: "instagram" | "short") => void;
  edit?: { itemId: string; edited: CaptionField[]; onSaved?: (saved: CaptionSaved) => void };
}) {
  const p = postingText(locale);
  const notes = PANEL_NOTES[locale];
  const [tab, setTab] = useState<"instagram" | "short">("instagram");
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const id = useId();
  const tabs = ["instagram", "short"] as const;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  // What a save returned, until the page's own data catches up (the library refreshes after it).
  const [saved, setSaved] = useState<CaptionSaved | null>(null);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => {
    setSaved(null);
  }, [given.instagram, given.short]);
  const texts = saved?.texts ?? given;
  const editedFields = saved?.edited ?? edit?.edited ?? [];
  const text = texts[tab];
  // The caption box scrolls inside itself: while text is hidden below, a fade and an arrow say so.
  const panel = useRef<HTMLParagraphElement | null>(null);
  const [more, setMore] = useState(false);
  const measure = () => {
    const el = panel.current;
    setMore(!!el && el.scrollHeight - el.scrollTop - el.clientHeight > 4);
  };
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
    measure();
    window.addEventListener("resize", measure);
    // In the review player the box sits in a folded "More options": it has no height until that is opened,
    // and no resize or new text follows, so the box itself is watched (it reports when it gets its size).
    const el = panel.current;
    const seen = el && typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    if (seen && el) seen.observe(el);
    return () => {
      window.removeEventListener("resize", measure);
      seen?.disconnect();
    };
  }, [text]);

  async function copy() {
    const ok = await copyText(text);
    setFailed(!ok);
    if (!ok) return;
    setCopied(true);
    onCopy?.(tab);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="mt-3 rounded-2xl bg-dv-sand/60 px-3 pb-3 pt-2 ring-1 ring-inset ring-dv-line">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div role="tablist" aria-label={p.copy} className="flex gap-1 rounded-full bg-white/70 p-0.5">
          {tabs.map((k, n) => (
            <button
              key={k}
              ref={(el) => {
                refs.current[n] = el;
              }}
              type="button"
              role="tab"
              id={`${id}-${k}`}
              aria-selected={tab === k}
              aria-controls={`${id}-panel`}
              tabIndex={tab === k ? 0 : -1}
              onClick={() => {
                setTab(k);
                setCopied(false);
                setFailed(false);
                setEditing(false);
                setStatus(null);
              }}
              onKeyDown={(e) => {
                const rtl = dirOf(locale) === "rtl";
                const step = e.key === "ArrowRight" ? (rtl ? -1 : 1) : e.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
                if (!step) return;
                e.preventDefault();
                const next = tabs[(n + step + tabs.length) % tabs.length];
                setTab(next);
                refs.current[tabs.indexOf(next)]?.focus();
              }}
              className={`dv-hit min-h-9 rounded-full px-3 text-xs font-semibold sm:text-sm ${tab === k ? "bg-dv-teal text-white" : "text-dv-body hover:text-dv-ink"}`}
            >
              {k === "instagram" ? p.instagram : p.short}
            </button>
          ))}
        </div>
        {!editing && (
          <div className="flex shrink-0 items-center">
            {edit && (
              <EditCaptionButton
                locale={locale}
                onClick={() => {
                  setEditing(true);
                  setStatus(null);
                }}
              />
            )}
            <button type="button" onClick={copy} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-dv-teal hover:bg-white">
              {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
              <span aria-live="polite">{copied ? p.copied : p.copy}</span>
            </button>
          </div>
        )}
      </div>
      {edit && editedFields.includes(tab) && (
        <p data-caption-edited className="mt-1 text-xs font-semibold text-dv-teal">
          {notes.captionEdited}
        </p>
      )}
      {status && (
        <p role="status" data-caption-saved className="mt-2 rounded-xl bg-dv-teal-50 px-3 py-2 text-sm text-dv-teal">
          {status}
        </p>
      )}
      {failed && (
        <p role="alert" data-copy-failed className="mt-1 text-xs font-medium text-[#8a1f1f]">
          {p.copyFailed}
        </p>
      )}
      {edit && editing ? (
        <LazyCaptionEditor
          key={`${tab}:${text}`}
          locale={locale}
          itemId={edit.itemId}
          field={tab}
          value={text}
          edited={editedFields.includes(tab)}
          onCancel={() => setEditing(false)}
          onSaved={(s) => {
            setSaved(s);
            setEditing(false);
            setStatus(s.message || null);
            edit.onSaved?.(s);
          }}
        />
      ) : (
      <div className="relative">
        <p ref={panel} onScroll={measure} id={`${id}-panel`} role="tabpanel" tabIndex={0} aria-labelledby={`${id}-${tab}`} dir="auto" className={`mt-1 max-h-40 select-text overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-dv-body ${more ? "[mask-image:linear-gradient(to_bottom,black_calc(100%-2.75rem),transparent)]" : ""}`}>
          {text}
        </p>
        {more && (
          <div aria-hidden="true" data-caption-more className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center">
            <span className="mb-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-dv-teal shadow-sm ring-1 ring-dv-line">
              <ChevronDown className="h-4 w-4" />
            </span>
          </div>
        )}
      </div>
      )}
      <p className="mt-2 text-xs leading-relaxed text-dv-muted" data-caption-edit>{edit ? notes.captionEdit : notes.captionEditPasted}</p>
    </div>
  );
}
