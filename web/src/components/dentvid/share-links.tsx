"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Link2, Loader2, MonitorPlay } from "lucide-react";
import type { SharePagesText } from "@/content/dentvideo-share-pages";

/** The words the two cards use (the public pages' own words stay on the server). */
export type ShareLinkText = Omit<SharePagesText, "page">;

type Kind = "playlist" | "video";

/** Ask for, make or turn off one share link (api/dentvideo/share-links). */
async function call(method: "POST" | "DELETE", kind: Kind, itemId?: string): Promise<{ ok: boolean; url: string | null; error?: string }> {
  try {
    const res = await fetch("/api/dentvideo/share-links", { method, headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, ...(itemId ? { itemId } : {}) }) });
    const body = (await res.json().catch(() => ({}))) as { url?: string | null; error?: string };
    return { ok: res.ok, url: body.url ?? null, error: body.error };
  } catch {
    return { ok: false, url: null };
  }
}

function useLink(kind: Kind, initial: string | null, text: ShareLinkText, itemId?: string) {
  const [url, setUrl] = useState<string | null>(initial);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(method: "POST" | "DELETE") {
    if (busy) return;
    setBusy(true);
    setError(null);
    setCopied(false);
    const r = await call(method, kind, itemId);
    setBusy(false);
    if (r.ok) setUrl(r.url);
    else setError(r.error ?? text.failed);
  }
  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return { url, busy, copied, error, create: () => run("POST"), revoke: () => run("DELETE"), copy };
}

function LinkRow({ url, text, link, revokeLabel, openLabel }: { url: string; text: ShareLinkText; link: ReturnType<typeof useLink>; revokeLabel: string; openLabel?: string }) {
  return (
    <div className="min-w-0">
      <input readOnly value={url} dir="ltr" onFocus={(e) => e.currentTarget.select()} aria-label={text.copy} className="dv-field w-full min-w-0 text-sm" data-share-url />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={link.copy} className="dv-btn dv-btn-secondary min-h-11 px-4 py-2 text-sm !text-dv-teal">
          {link.copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          <span aria-live="polite">{link.copied ? text.copied : text.copy}</span>
        </button>
        {openLabel && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="dv-btn dv-btn-secondary min-h-11 px-4 py-2 text-sm !text-dv-teal">
            <ExternalLink className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
            {openLabel}
          </a>
        )}
        <button type="button" disabled={link.busy} onClick={link.revoke} className="dv-btn min-h-11 px-4 py-2 text-sm font-medium text-dv-muted hover:bg-dv-sand hover:text-dv-ink disabled:opacity-60">
          {revokeLabel}
        </button>
      </div>
    </div>
  );
}

/**
 * Settings → "Waiting-room screen" (lib/dentvid/share-links.ts): the clinic's one link to a page
 * that loops its approved videos, with what the page shows and collects said beside it.
 */
export function WaitingRoomLink({ text, initialUrl }: { text: ShareLinkText; initialUrl: string | null }) {
  const link = useLink("playlist", initialUrl, text);
  const t = text.tv;
  return (
    <section aria-labelledby="dv-waiting-room" data-section="waiting-room">
      <h2 id="dv-waiting-room" className="flex items-center gap-2 text-xl font-semibold text-dv-ink">
        <MonitorPlay className="h-5 w-5 shrink-0 text-dv-muted" aria-hidden="true" />
        {t.title}
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dv-muted">{t.body}</p>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dv-muted">{t.privacy}</p>
      <div className="mt-4 max-w-2xl">
        {link.url ? (
          <>
            <LinkRow url={link.url} text={text} link={link} revokeLabel={t.revoke} openLabel={t.open} />
            <p className="mt-2 text-xs leading-relaxed text-dv-muted">{t.revokeNote}</p>
          </>
        ) : (
          <button type="button" disabled={link.busy} onClick={link.create} className="dv-btn dv-btn-secondary min-h-11 px-5 py-2.5 text-sm !text-dv-teal disabled:opacity-60">
            {link.busy ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Link2 className="h-4 w-4" aria-hidden="true" />}
            {t.create}
          </button>
        )}
      </div>
      <p role="status" className="mt-2 min-h-5 text-sm text-[#8a1f1f]">
        {link.error ?? ""}
      </p>
    </section>
  );
}

/**
 * On an approved video's card: "Link for a patient". Closed until asked for; then what the page is,
 * and the link (made on the first press).
 */
export function PatientLink({ text, itemId, initialUrl }: { text: ShareLinkText; itemId: string; initialUrl: string | null }) {
  const link = useLink("video", initialUrl, text, itemId);
  const [open, setOpen] = useState(false);
  const t = text.video;
  return (
    <div className="min-w-0" data-patient-link>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="-ms-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-dv-muted hover:text-dv-ink">
        <Link2 className="h-4 w-4" aria-hidden="true" />
        {t.button}
      </button>
      {open && (
        <div className="mt-1 rounded-2xl border border-dv-line bg-white p-3">
          <p className="text-sm leading-relaxed text-dv-muted">{t.body}</p>
          <div className="mt-3">
            {link.url ? (
              <LinkRow url={link.url} text={text} link={link} revokeLabel={t.revoke} />
            ) : (
              <button type="button" disabled={link.busy} onClick={link.create} className="dv-btn dv-btn-secondary min-h-11 px-4 py-2 text-sm !text-dv-teal disabled:opacity-60">
                {link.busy && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                {t.create}
              </button>
            )}
          </div>
          <p role="status" className="mt-2 min-h-5 text-sm text-[#8a1f1f]">
            {link.error ?? ""}
          </p>
        </div>
      )}
    </div>
  );
}
