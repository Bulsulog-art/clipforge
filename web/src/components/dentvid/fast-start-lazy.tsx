"use client";

import dynamic from "next/dynamic";

/**
 * The one-screen start (fast-start.tsx), as a chunk of its own: like the wizard (onboarding-lazy.tsx), its
 * clinic form, plan cards and code card load only on /start?flow=fast, never with the plain account form.
 * Still rendered on the server, so its HTML arrives with the page.
 */
export const LazyFastStart = dynamic(() => import("./fast-start").then((m) => m.FastStart));
