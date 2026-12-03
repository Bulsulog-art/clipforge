/** Coarse device kind (events.ts DV_DEVICES) from the pointer and screen; never the user agent. */
export function deviceKind(w: Pick<Window, "matchMedia" | "screen"> = window): "mobile" | "tablet" | "desktop" | undefined {
  try {
    const touch = w.matchMedia("(pointer: coarse)").matches && !w.matchMedia("(any-pointer: fine)").matches;
    if (!touch) return "desktop";
    return Math.min(w.screen.width, w.screen.height) < 600 ? "mobile" : "tablet";
  } catch {
    return undefined;
  }
}
