import { useEffect, useRef } from "react";

/** Scrolls a message fully into view when it is not (also inside a scrolling sheet); instant under prefers-reduced-motion. */
export function scrollErrorIntoView(el: HTMLElement | null): void {
  if (!el || typeof window === "undefined") return;
  if (isInView(el.getBoundingClientRect(), window.innerHeight, scrollBox(el)?.getBoundingClientRect())) return;
  const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "nearest" });
}

type Edges = { top: number; bottom: number };

/** Fully on screen, and fully inside the scrolling box around it when there is one. */
export function isInView(r: Edges, viewportHeight: number, box?: Edges | null): boolean {
  if (r.top < 0 || r.bottom > viewportHeight) return false;
  return !box || (r.top >= box.top && r.bottom <= box.bottom);
}

/** The nearest ancestor that scrolls its content up and down, if any. */
function scrollBox(el: HTMLElement): HTMLElement | null {
  for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(a).overflowY) && a.scrollHeight > a.clientHeight + 1) return a;
  }
  return null;
}

/** A ref for a message: when `shown` turns truthy (or changes), the message is brought on screen. */
export function useReveal<T extends HTMLElement = HTMLParagraphElement>(shown: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (shown) scrollErrorIntoView(ref.current);
  }, [shown]);
  return ref;
}
