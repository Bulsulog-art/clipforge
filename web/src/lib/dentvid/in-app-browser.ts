/**
 * The browsers built into Instagram, Facebook, Messenger and TikTok (a link
 * tapped in a bio, a DM or an ad opens there, not in Safari or Chrome).
 *
 * They cannot save a file: a download link or a blob download does nothing
 * at all, and none of them offers the system share sheet with a file. The
 * app said "Video downloaded" there while nothing had happened, so a dentist
 * coming from our Meta ads would wait for a video that never arrived.
 * Detected from the user agent (these apps add their own token to it), so
 * the save buttons can say how to open the page in the phone's browser
 * instead. Tiny and pure: it ships with the library and the post page.
 *
 *   Instagram   "Instagram 300.0.0..." (iOS and Android)
 *   Messenger   "FBAN/MessengerForiOS", "FB_IAB/MESSENGER", "Orca-Android"
 *   Facebook    "FBAN/FBIOS", "FBAV/...", "FB_IAB/FB4A"
 *   TikTok      "musical_ly_...", "BytedanceWebview", "TikTok ..."
 */
export type InAppBrowser = "instagram" | "facebook" | "messenger" | "tiktok";

export function inAppBrowser(ua: string | null | undefined): InAppBrowser | null {
  const s = ua ?? "";
  if (!s) return null;
  // Instagram first: its Android user agent can carry Facebook's tokens too.
  if (/\bInstagram\b/i.test(s)) return "instagram";
  if (/MessengerForiOS|MessengerLiteForiOS|FB_IAB\/MESSENGER|\bOrca-Android\b|\bMessenger\b/i.test(s)) return "messenger";
  if (/FBAN\/|FBAV\/|FB_IAB|FBIOS|FB4A/.test(s)) return "facebook";
  if (/musical_ly|BytedanceWebview|\bTikTok\b|trill_\d/i.test(s)) return "tiktok";
  return null;
}

/** iPhone, iPad or iPod (an iPad asking for the desktop site says "Macintosh" and has touch). */
export function isIos(ua: string | null | undefined, touchPoints = 0): boolean {
  const s = ua ?? "";
  return /iPhone|iPad|iPod/.test(s) || (/Macintosh/.test(s) && touchPoints > 1);
}

/** This browser, read once in the page (null on the server). */
export function currentInAppBrowser(): { app: InAppBrowser; ios: boolean } | null {
  if (typeof navigator === "undefined") return null;
  const app = inAppBrowser(navigator.userAgent);
  return app ? { app, ios: isIos(navigator.userAgent, navigator.maxTouchPoints ?? 0) } : null;
}
