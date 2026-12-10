"use client";

import { useEffect } from "react";
import { DV_ENGAGED_SCROLL, DV_ENGAGED_SECONDS } from "@/lib/dentvid/events";
import { trackDv } from "@/lib/dentvid/events-client";

/** Share of the page seen so far, in % (the bottom of the viewport against the page's height). */
export function scrolledPercent(scrollY: number, viewport: number, pageHeight: number): number {
  if (!(pageHeight > 0)) return 0;
  return Math.max(0, Math.min(100, ((scrollY + viewport) / pageHeight) * 100));
}

/** The buckets reached and not yet sent. */
export function bucketsReached(value: number, buckets: readonly number[], sent: ReadonlySet<number>): number[] {
  return buckets.filter((b) => value >= b && !sent.has(b));
}

/** What watchEngagement needs from the browser (the real window and document; stand-ins in the tests). */
export type EngagementEnv = {
  now: () => number;
  every: (fn: () => void, ms: number) => number;
  stop: (id: number) => void;
  frame: (fn: () => void) => number;
  cancelFrame: (id: number) => void;
  visible: () => boolean;
  onVisibility: (fn: () => void) => () => void;
  onScroll: (fn: () => void) => () => void;
  scroll: () => { y: number; viewport: number; height: number };
};

const browserEnv = (): EngagementEnv => ({
  now: () => performance.now(),
  every: (fn, ms) => window.setInterval(fn, ms),
  stop: (id) => window.clearInterval(id),
  frame: (fn) => window.requestAnimationFrame(fn),
  cancelFrame: (id) => window.cancelAnimationFrame(id),
  visible: () => document.visibilityState === "visible",
  onVisibility: (fn) => {
    document.addEventListener("visibilitychange", fn);
    return () => document.removeEventListener("visibilitychange", fn);
  },
  onScroll: (fn) => {
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  },
  scroll: () => ({ y: window.scrollY, viewport: window.innerHeight, height: document.documentElement.scrollHeight }),
});

/**
 * Watches one landing view and calls `send` once per bucket reached: seconds of the page actually in view
 * (a hidden tab does not count) and how far down it was seen. Returns the clean-up.
 */
export function watchEngagement(send: (prop: "seconds" | "scroll", bucket: number) => void, env: EngagementEnv = browserEnv()): () => void {
  const sentTime = new Set<number>();
  const sentScroll = new Set<number>();

  // Time in view: summed over the periods the tab is visible.
  let shown = 0;
  let since: number | null = env.visible() ? env.now() : null;
  const elapsed = () => (shown + (since === null ? 0 : env.now() - since)) / 1000;
  let timer: number | undefined;
  const tick = () => {
    for (const b of bucketsReached(elapsed(), DV_ENGAGED_SECONDS, sentTime)) {
      sentTime.add(b);
      send("seconds", b);
    }
    if (sentTime.size === DV_ENGAGED_SECONDS.length && timer !== undefined) {
      env.stop(timer);
      timer = undefined;
    }
  };
  timer = env.every(tick, 1000);
  const offVisibility = env.onVisibility(() => {
    if (env.visible()) {
      if (since === null) since = env.now();
    } else if (since !== null) {
      shown += env.now() - since;
      since = null;
    }
  });

  // Scroll depth, read at most once a frame.
  let frame: number | undefined;
  let offScroll: (() => void) | undefined;
  const measure = () => {
    frame = undefined;
    const s = env.scroll();
    for (const b of bucketsReached(scrolledPercent(s.y, s.viewport, s.height), DV_ENGAGED_SCROLL, sentScroll)) {
      sentScroll.add(b);
      send("scroll", b);
    }
    if (sentScroll.size === DV_ENGAGED_SCROLL.length) offScroll?.();
  };
  offScroll = env.onScroll(() => {
    if (frame === undefined) frame = env.frame(measure);
  });

  return () => {
    if (timer !== undefined) env.stop(timer);
    if (frame !== undefined) env.cancelFrame(frame);
    offVisibility();
    offScroll?.();
  };
}

/**
 * Did a landing visitor stay or read on? landing_engaged with one coarse bucket per event: `seconds`
 * (10, 30, 60) of the page actually in view, or `scroll` (50, 90) for how far down the page was seen.
 * Each bucket at most once per tab and landing (trackDv `once`), through the usual pipeline
 * (/api/dentvideo/event: allow-list, internal tagging, rate limits). No id, no timestamp of its own,
 * nothing sent to Meta. Renders nothing.
 */
export function LandingEngagement({ locale }: { locale: string }) {
  useEffect(
    () => watchEngagement((prop, b) => trackDv("landing_engaged", { locale, props: { [prop]: b }, once: `engaged:${locale}:${prop}${b}` })),
    [locale],
  );
  return null;
}
