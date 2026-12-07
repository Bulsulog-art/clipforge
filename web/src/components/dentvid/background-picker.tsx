"use client";

import { useState } from "react";
import Image from "next/image";
import type { AppText } from "@/content/dentvideo-app";
import { fmt } from "@/content/dentvideo-app";
import { backgroundSrc, MAX_PHOTOS } from "@/lib/dentvid/backgrounds";

/** Saves the picked photos. Never throws: offline, it fails like any save (it used to leave the button on "Saving…"). */
export async function saveBackgrounds(itemId: string, picked: string[], send: typeof fetch = (...a) => fetch(...a)): Promise<{ ok: true } | { ok: false; error?: string }> {
  try {
    const res = await send(`/api/dentvideo/items/${itemId}/backgrounds`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ backgrounds: picked }),
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => ({}))) as { error?: unknown };
    return { ok: false, error: typeof body.error === "string" && body.error ? body.error : undefined };
  } catch {
    return { ok: false };
  }
}

/** The pick is full: no other photo can be added. */
export const pickIsFull = (picked: string[], id: string): boolean => picked.length >= MAX_PHOTOS && !picked.includes(id);

/**
 * "Background photos" under a generated video: a horizontal strip of the
 * photos suggested for it (curated library, ranked by the video's content).
 * Tapping toggles a photo (1–4); Apply saves them and the video is re-made
 * with them rotating behind the text. The strip only mounts when opened, so a
 * library of cards does not load every thumbnail up front.
 */
export function BackgroundPicker({
  itemId,
  photos,
  t,
  onChanged,
}: {
  itemId: string;
  photos: { suggested: string[]; chosen: string[]; status?: "queued" | "failed" };
  t: AppText["library"]["photos"];
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>(photos.chosen);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The library photos beyond the suggestions, once "Show all photos" loaded them.
  const [more, setMore] = useState<string[] | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  // "Show fewer" folds the library away again; a photo picked from it stays in the strip.
  const [all, setAll] = useState(false);
  const shown = all && more ? [...photos.suggested, ...more] : [...photos.suggested, ...picked.filter((id) => !photos.suggested.includes(id))];
  const updating = photos.status === "queued";
  const changed = picked.length !== photos.chosen.length || picked.some((id, i) => id !== photos.chosen[i]);

  function toggle(id: string) {
    setError(null);
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX_PHOTOS ? cur : [...cur, id]));
  }

  /** "Show all photos": the rest of the library this video may use, asked for only when wanted. */
  async function showAll() {
    setLoadingMore(true);
    setError(null);
    try {
      const res = await fetch(`/api/dentvideo/items/${itemId}/backgrounds`);
      const body = (await res.json().catch(() => ({}))) as { photos?: unknown };
      if (res.ok && Array.isArray(body.photos)) {
        setMore(body.photos.filter((id): id is string => typeof id === "string" && !photos.suggested.includes(id)));
        setAll(true);
      } else setError(t.showAllFailed);
    } catch {
      setError(t.showAllFailed);
    }
    setLoadingMore(false);
  }

  async function apply() {
    if (saving) return;
    setSaving(true);
    setError(null);
    const res = await saveBackgrounds(itemId, picked);
    setSaving(false);
    if (!res.ok) setError(res.error ?? t.failed);
    else {
      setOpen(false);
      onChanged();
    }
  }

  return (
    <div className="flex flex-col">
      {photos.status === "failed" && (
        <p role="alert" className="mt-3 rounded-xl bg-[#fbeaea] px-3 py-2 text-sm text-[#8a1f1f]">
          {t.failed}
        </p>
      )}
      <details className="group text-sm" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
        <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-dv-teal">
          {t.title}
          <span aria-hidden="true" className="text-dv-muted transition-transform group-open:rotate-45">+</span>
        </summary>
        {open && (
          <div className="pb-3">
            <p className="text-xs text-dv-muted">{t.hint}</p>
            {/* The suggestions scroll sideways; with "Show all photos" the library wraps into a grid that scrolls
                inside its own box (about 90 photos), so Apply stays in reach below it. */}
            <ul className={`-mx-1 mt-2 gap-2 px-1 pb-2 pt-1 ${all ? "grid max-h-[60vh] grid-cols-[repeat(auto-fill,minmax(72px,1fr))] overflow-y-auto overscroll-contain" : "flex snap-x overflow-x-auto"}`} aria-label={t.title} data-photos={all ? "all" : "suggested"}>
              {shown.map((id, i) => {
                const order = picked.indexOf(id);
                const on = order >= 0;
                const full = pickIsFull(picked, id);
                return (
                  <li key={id} className="shrink-0 snap-start">
                    <button
                      type="button"
                      disabled={updating || saving}
                      onClick={() => toggle(id)}
                      aria-pressed={on}
                      aria-disabled={full || undefined}
                      className={`relative block overflow-hidden rounded-lg ring-offset-2 transition disabled:cursor-not-allowed ${all ? "aspect-[9/16] w-full" : "h-32 w-[72px]"} ${on ? "ring-2 ring-dv-teal" : full ? "cursor-default opacity-40 ring-1 ring-dv-edge" : "ring-1 ring-dv-edge opacity-90 hover:opacity-100"}`}
                    >
                      <Image src={backgroundSrc(id)} alt={fmt(t.photoAlt, { n: i + 1 })} width={72} height={128} sizes="72px" className="h-full w-full object-cover" />
                      {on && (
                        <span aria-hidden="true" className="absolute end-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-dv-teal text-xs font-semibold text-white shadow">
                          {order + 1}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              onClick={() => (all ? setAll(false) : more ? setAll(true) : void showAll())}
              disabled={loadingMore}
              className="-ms-2 mb-1 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-dv-teal underline-offset-4 hover:underline disabled:opacity-60"
              data-photos-all={all ? "fewer" : "all"}
            >
              {all ? t.showFewer : t.showAll}
            </button>
            {/* With the library open the bar stays at the bottom of the screen while the page scrolls. */}
            {/* The error sits inside the sticky bar, so it is on screen with it. */}
            <div className={all ? "sticky bottom-0 z-10 -mx-3 border-t border-dv-line bg-dv-paper px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:-mx-4 sm:px-4" : ""} data-photos-actions>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={apply}
                  disabled={!changed || picked.length === 0 || saving || updating}
                  className="dv-btn dv-btn-primary px-5 py-2.5 text-sm"
                >
                  {saving ? t.applying : t.apply}
                </button>
                <span className="text-xs text-dv-muted" aria-live="polite">{fmt(t.selected, { n: picked.length })}</span>
              </div>
              {error && <p role="alert" className="mt-2 text-sm text-[#8a1f1f]">{error}</p>}
            </div>
          </div>
        )}
      </details>
    </div>
  );
}
