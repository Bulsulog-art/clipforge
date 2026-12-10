// The landing's first screen for a visit from one of our paid social ads (Meta: Facebook, Instagram).
//
// The ad is a short video that promises "patient-education videos with your logo". The landing is the
// same prerendered, CDN-cached HTML for everyone (lib/dentvid/cache-policy), so the server cannot pick
// a layout per visit. Instead PAID_BOOT_SCRIPT, inlined in the root layout's <head> next to the price and
// language boots, reads the address before the body is parsed and sets <html data-dv-paid="1">.
// CSS (dentvideo.css, "Paid social first screen") then puts the playing sample video and the clinic-name
// field on the first screen. Decided before the first paint, so nothing moves (no layout shift); without
// JavaScript, or for any other visitor, the page is exactly the organic one.
//
// A paid social visit: the address carries utm_medium=paid_social (every ad of ours, META_PAID_MEDIUM in
// meta-basis.ts) or Meta's fbclid; or the tab came in that way (sessionStorage dv-attr, lib/dentvid/attribution)
// and is back on a landing. Only on the landing pages, in every language, on both hosts.
//
// Nothing is stored or sent here: the attribute is a layout switch only.

import { META_PAID_MEDIUM } from "./meta-basis";
import { ATTR_KEY } from "./attribution";

export const PAID_ATTR = "data-dv-paid";

/** The landing paths: "/" and "/de" … on dentvideo.com, "/dentvideo" and "/dentvideo/de" … elsewhere. */
export const LANDING_PATH_SOURCE = "^(?:/dentvideo)?(?:/(?:de|es|tr|fr|ja|ar|pl))?/?$";

/**
 * Is this a paid social visit? `search` is location.search, `stored` the tab's dv-attr JSON (or null).
 * Written as plain ES5 source so the very same text runs in the boot script and in the tests.
 */
export const PAID_SOURCE =
  "function(search,stored){var q=String(search||\"\");" +
  "if(/[?&]fbclid=[A-Za-z0-9_.-]{8,}/.test(q))return true;" +
  `var m=/[?&]utm_medium=([^&#]*)/i.exec(q);if(m){try{if(decodeURIComponent(m[1]).trim().toLowerCase()===${JSON.stringify(META_PAID_MEDIUM)})return true}catch(e){}}` +
  `if(stored){try{var a=JSON.parse(stored);if(a&&a.utm_medium===${JSON.stringify(META_PAID_MEDIUM)})return true}catch(e){}}` +
  "return false}";

/** The same rule as PAID_SOURCE, for the tests and any server-side use (the boot script runs the string). */
export function isPaidSocialVisit(search: string, stored: string | null): boolean {
  const q = String(search || "");
  if (/[?&]fbclid=[A-Za-z0-9_.-]{8,}/.test(q)) return true;
  const m = /[?&]utm_medium=([^&#]*)/i.exec(q);
  if (m) {
    try {
      if (decodeURIComponent(m[1]).trim().toLowerCase() === META_PAID_MEDIUM) return true;
    } catch {
      // a malformed escape: not ours
    }
  }
  if (stored) {
    try {
      const a = JSON.parse(stored) as { utm_medium?: unknown } | null;
      if (a && a.utm_medium === META_PAID_MEDIUM) return true;
    } catch {
      // not JSON
    }
  }
  return false;
}

export function isLandingPath(pathname: string): boolean {
  return new RegExp(LANDING_PATH_SOURCE).test(pathname || "/");
}

/** Runs in <head> on every page; sets the attribute only on a landing reached from a paid social ad. */
export const PAID_BOOT_SCRIPT =
  `(function(){try{if(!new RegExp(${JSON.stringify(LANDING_PATH_SOURCE)}).test(location.pathname))return;` +
  `var s=null;try{s=sessionStorage.getItem(${JSON.stringify(ATTR_KEY)})}catch(e){}` +
  `if((${PAID_SOURCE})(location.search,s))document.documentElement.setAttribute(${JSON.stringify(PAID_ATTR)},"1")` +
  `}catch(e){}})()`;
