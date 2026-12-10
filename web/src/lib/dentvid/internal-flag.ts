// dv-internal=1: internal browser (internal-traffic.ts). On every page: keep tiny.
export const INTERNAL_KEY = "dv-internal";

export function isInternalBrowser(s?: Pick<Storage, "getItem">): boolean {
  try {
    return (s ?? localStorage).getItem(INTERNAL_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Is this page view ours, not a clinic's? A browser flagged internal, or one
 * driven by automation (navigator.webdriver: QA scripts, e2e, headless
 * checks). The one check for everything the browser reports or measures:
 * funnel events, the sign-up's internal mark, ad clicks, the Meta pixel.
 */
export function isInternalClient(s?: Pick<Storage, "getItem">, nav?: { webdriver?: boolean } | null): boolean {
  if (isInternalBrowser(s)) return true;
  try {
    return (nav === undefined ? navigator : nav)?.webdriver === true;
  } catch {
    return false;
  }
}

export function markInternalBrowser(on = true, s?: Pick<Storage, "setItem" | "removeItem">): void {
  try {
    const st = s ?? localStorage;
    if (on) st.setItem(INTERNAL_KEY, "1");
    else st.removeItem(INTERNAL_KEY);
  } catch {
    // storage blocked
  }
}
