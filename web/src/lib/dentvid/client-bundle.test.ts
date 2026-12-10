import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { chromeText } from "./chrome-text";

/**
 * What DentVideo's public pages send to the browser as JavaScript.
 *
 * The walk follows static imports from each page's server files; a module
 * marked "use client" starts the browser bundle, and everything it imports
 * statically ships with it. Dynamic import() (next/dynamic, a lazy
 * `await import()`) is a separate chunk loaded later, so the walk stops there.
 * Type-only imports are erased and not followed.
 *
 * This guards the work that took the landing from ~390 KB of compressed
 * JavaScript to a fraction of it: the content modules (every language's
 * landing copy, the whole guide library, the app's interface text) and
 * libraries the page never runs (Supabase, sonner, Remotion) must not creep
 * back in through a header, a footer or a tracking link.
 */

const SRC = path.resolve(__dirname, "../..");
const APP = path.join(SRC, "app");

type Graph = { client: Set<string>; packages: Set<string> };

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = path.join(path.dirname(from), spec);
  else return null;
  for (const ext of [".ts", ".tsx", "/index.ts", "/index.tsx", ""]) {
    const f = base + ext;
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  }
  throw new Error(`cannot resolve ${spec} from ${from}`);
}

const IMPORT = /^\s*(?:import|export)\s+([^;]*?)\s+from\s+["']([^"']+)["']|^\s*import\s+["']([^"']+)["']/gm;

/** Static value imports of a file: [specifier, resolved file or null for a package]. */
function imports(file: string): [string, string | null][] {
  const src = fs.readFileSync(file, "utf8");
  const out: [string, string | null][] = [];
  for (const m of src.matchAll(IMPORT)) {
    const clause = m[1];
    const spec = m[2] ?? m[3];
    if (clause) {
      if (/^type\s/.test(clause)) continue;
      // `import { type A, type B } from` is erased too.
      const named = clause.match(/^\{([^}]*)\}$/s);
      if (named && named[1].split(",").map((s) => s.trim()).filter(Boolean).every((s) => s.startsWith("type "))) continue;
    }
    if (/\.css$/.test(spec)) continue;
    out.push([spec, resolveImport(file, spec)]);
  }
  return out;
}

const isClient = (file: string) => /^\s*["']use client["']/.test(fs.readFileSync(file, "utf8"));

/** The browser bundle reachable from these server entry files. */
function clientGraph(entries: string[]): Graph {
  const g: Graph = { client: new Set(), packages: new Set() };
  const server = new Set<string>();
  const walkClient = (f: string) => {
    if (g.client.has(f)) return;
    g.client.add(f);
    for (const [spec, to] of imports(f)) {
      if (to) walkClient(to);
      else g.packages.add(spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]);
    }
  };
  const walkServer = (f: string) => {
    if (server.has(f)) return;
    if (isClient(f)) return walkClient(f);
    server.add(f);
    for (const [, to] of imports(f)) if (to) walkServer(to);
  };
  for (const e of entries) walkServer(e);
  return g;
}

const rel = (f: string) => path.relative(SRC, f);
const kb = (files: Iterable<string>) => [...files].reduce((n, f) => n + fs.statSync(f).size, 0) / 1024;

/**
 * The root layout and DentVideo's layout wrap every page below, and the 404 boundary's chunk is
 * loaded with every one of them too (Next fetches a segment's not-found.tsx up front): it once
 * pulled content/dentvideo.ts, ~200 KB of compressed JavaScript, into every DentVideo page.
 */
const LAYOUTS = [path.join(APP, "layout.tsx"), path.join(APP, "dentvideo/layout.tsx"), path.join(APP, "dentvideo/not-found.tsx")];
const PAGES: Record<string, string[]> = {
  landing: ["dentvideo/page.tsx", "dentvideo/[locale]/page.tsx", "dentvideo/ar/layout.tsx", "dentvideo/ar/page.tsx", "dentvideo/ja/layout.tsx", "dentvideo/ja/page.tsx"],
  guide: ["dentvideo/guides/[slug]/page.tsx", "dentvideo/guides/page.tsx"],
  commercial: ["dentvideo/videos/[slug]/page.tsx"],
  about: ["dentvideo/about/page.tsx"],
  examples: [
    "dentvideo/examples/page.tsx",
    "dentvideo/examples/[slug]/page.tsx",
    "dentvideo/[locale]/examples/page.tsx",
    "dentvideo/[locale]/examples/[slug]/page.tsx",
    "dentvideo/ar/examples/page.tsx",
    "dentvideo/ar/examples/[slug]/page.tsx",
    "dentvideo/ja/examples/page.tsx",
    "dentvideo/ja/examples/[slug]/page.tsx",
  ],
  checker: ["dentvideo/ad-checker/page.tsx", "dentvideo/[locale]/ad-checker/page.tsx", "dentvideo/ar/ad-checker/page.tsx", "dentvideo/ja/ad-checker/page.tsx"],
};

/** Content modules that hold every language's copy: server-only. */
const SERVER_ONLY_CONTENT = [
  "content/dentvideo.ts",
  "content/dentvideo-app.ts",
  "content/dentvideo-auth.ts",
  "content/guides/index.ts",
  "content/solutions/index.ts",
  "content/legal/index.ts",
  "content/dentvideo-checker.ts",
  "content/dentvideo-checker-extra.ts",
  "content/dentvideo-examples.ts",
];
/** Libraries the public pages never run on load. */
const NOT_ON_LOAD = ["@supabase/supabase-js", "@supabase/ssr", "sonner", "remotion", "@remotion/player", "framer-motion", "@tanstack/react-query"];

describe("DentVideo public pages: browser bundle", () => {
  for (const [name, pages] of Object.entries(PAGES)) {
    const entries = [...LAYOUTS, ...pages.map((p) => path.join(APP, p))].filter((f) => fs.existsSync(f));
    const g = clientGraph(entries);

    it(`${name}: ships no content module and no library it does not run`, () => {
      const files = [...g.client].map(rel);
      for (const c of SERVER_ONLY_CONTENT) expect(files, c).not.toContain(c);
      // No guide text either (content/guides/<lang>.ts and friends); its small UI/path module is fine.
      expect(files.filter((f) => f.startsWith("content/guides/") && f !== "content/guides/ui.ts" && f !== "content/guides/operator.ts")).toEqual([]);
      for (const p of NOT_ON_LOAD) expect([...g.packages], p).not.toContain(p);
    });

    it(`${name}: captures attribution, but loads the ad-click consent code only for ad visitors`, () => {
      const files = [...g.client].map(rel);
      // The layout's AdCapture (first-touch source on every entry page) ships everywhere…
      expect(files).toContain("components/dentvid/ad-consent.tsx");
      expect(files).toContain("lib/dentvid/attribution.ts");
      // …the click-id rules and the 8-language prompt are a separate chunk (dynamic import).
      expect(files).not.toContain("components/dentvid/ad-consent-prompt.tsx");
      expect(files).not.toContain("lib/dentvid/ad-click.ts");
      // ?dv_internal= handling and the pattern rules are not on load (only the tiny flag reader, via events-client).
      expect(files).not.toContain("lib/dentvid/internal-optin.ts");
      expect(files).not.toContain("lib/dentvid/internal-traffic.ts");
    });

    it(`${name}: client source stays within budget`, () => {
      // Our own modules in the page's browser bundle, before minification (React, Next and
      // lucide icons not counted). ~800 KB before the content modules were kept on the server.
      // 155: the server-rendered <html lang> root and the payment/retry states added ~0.3 KB.
      // 160: ad-click attribution on every page and the per-currency price tags added ~2 KB of source.
      // 170: the 404 boundary (loaded with every page) is counted now, ~7 KB of source. Before it was
      // counted, it shipped content/dentvideo.ts and the guide library: ~640 KB minified, unseen by this test.
      // 171: the event allow-list (events.ts, on every page via attribution) gained the checker's share
      // event and its market/banned counts, ~0.35 KB; the landing sat at 169.99 before.
      // 171 (also): the event allow-list (shared with the browser) names the paying channel, dodo or apple (~0.1 KB).
      // 173: the live preview waits for the visitor's first scroll or tap (~0.6 KB) and events carry a
      // coarse device label (~0.7 KB); off the first load that took ~170 KB of built JS and fonts.
      // 174: the shared event allow-list names the server-only video_declined event (~0.45 KB) and
      // the header gained its start button and skip link (~0.26 KB); landing 173.37 with both merged.
      // 176: Meta ad measurement (docs/ADS_TRACKING.md §9): the layout's shell and the landing's two event
      // hooks, ~1.2 KB; the pixel, the prompt and the consent rules are separate chunks fetched only when
      // NEXT_PUBLIC_META_PIXEL_ID was set at build (never in production until the owner sets it).
      // 177: the logo step (score and hint, before and after, the way back to the original) in the
      // landing's teaser, ~0.1 KB over 176 once merged with the 2026-12-02 polish (#303); the pipeline
      // itself and its marker are chunks fetched only when a logo is chosen.
      // 179: the phone pass (2026-12-03): the footer's Instagram link, prefetch={false} on the footer and
      // phone-menu links, and the samples row's posters waiting for the row (~1.2 KB of source; 178.2 with all).
      // 183: the funnel follow-up (2026-12-03): the teaser brings the preview into view after a name or a logo
      // and counts a logo it cannot read (~2 KB), and five new browser events in the shared allow-list
      // (consent shown and answered, preview failed, sample played, samples link; ~1.3 KB); 182.75 with all.
      // 184: the same, merged with #314's device kind on every event (lib/dentvid/device.ts); 183.15 with all.
      // 190 (2026-12-09, funnel QA before the first ads): the pixel guard tells a private address from a harmless
      // unknown parameter and cleans the address instead of switching off (meta-ads.ts, meta-client.ts, ~3 KB), the
      // hero opens with the sample the clicked ad showed (hero-ad-sample.ts and AdHeroVideo in phone.tsx, ~2 KB),
      // the teaser's phone wording and the Lead on a typed name (~0.6 KB), isInternalClient (~0.3 KB). 189.01 with all.
      // 202 (2026-12-10, paid social landing): landing_engaged (time in view and scroll depth, components/dentvid/engagement.tsx,
      // ~3 KB), the first screen's clinic-name field for a paid social visit (hero-name.tsx, ~2.5 KB) and the preview
      // taking that name (~0.8 KB), the event's buckets in the shared allow-list (~0.6 KB), and the plate over the hero video
      // showing the typed name in place of the demo clinic's (~1.4 KB). 200.6 with all.
      expect(kb(g.client)).toBeLessThan(202);
    });
  }

  it("the ad checker loads its rules and its result image on demand, not with the page", () => {
    const g = clientGraph([...LAYOUTS, ...PAGES.checker.map((p) => path.join(APP, p))]);
    const files = [...g.client].map(rel);
    expect(files).toContain("components/dentvid/ad-checker.tsx");
    // Small and needed at once: the market table and the #fragment reader.
    expect(files).toContain("lib/dentvid/checker-markets.ts");
    expect(files).toContain("lib/dentvid/checker-share.ts");
    // The engine (every language's patterns) and the canvas card are dynamic imports.
    for (const f of ["lib/dentvid/ad-checker.ts", "lib/dentvid/hard-rules.ts", "components/dentvid/checker-card.ts"]) expect(files, f).not.toContain(f);
  });

  it("the sign-up page ships the account form, not the wizard, the guides or Supabase", () => {
    const g = clientGraph([...LAYOUTS, path.join(APP, "dentvideo/start/layout.tsx"), path.join(APP, "dentvideo/start/page.tsx")]);
    const files = [...g.client].map(rel);
    // The wizard (signed-in clinics only) is its own chunk: components/dentvid/onboarding-lazy.
    for (const f of ["components/dentvid/onboarding.tsx", "components/dentvid/plan-panel.tsx", "components/dentvid/clinic-form.tsx", "content/dentvideo.ts", "content/guides/index.ts"]) {
      expect(files, f).not.toContain(f);
    }
    // Sign-in loads the Supabase client when the form is sent.
    for (const p of NOT_ON_LOAD) expect([...g.packages], p).not.toContain(p);
    // The account form still carries the app's and the sign-up's interface text (every language).
    // 401: the Meta shell (layout) and the form's lazy Meta signal, ~0.4 KB (docs/ADS_TRACKING.md §9).
    // 403: Practice's plan card now says seven videos and the second language, in every language (~0.5 KB of text).
    // 404: the footer's Instagram link and its links' prefetch={false} (chrome.tsx, ~0.4 KB of source).
    // 405: five new browser events in the shared allow-list (events.ts, ~0.3 KB here; 404.31 with them).
    // 406: "Undo" says what it undoes (undo approval / undo decline) in every language, ~0.4 KB of text (405.42 with it).
    // 411 (2026-12-05, journey fixes): the app text's Practice notes ("longer on Practice"), the it/pt note under
    // the language field and the one support line, every language (~4.5 KB). The first-week card's own lines live
    // in content/dentvideo-first-week.ts, passed in by the server, so they stay off this page. 409.93 with it.
    // 412 (2026-12-06, customer control): the photo picker's "Show all photos", "Show fewer" and the failure line
    // in the app text, every language (~1.3 KB). The topic choice's own copy (who chooses, the 24 ideas, topics
    // to leave out) is in content/dentvideo-topic-choice.ts and reaches the app as props, so none of it is here.
    // 411.79 with it.
    // 413 (2026-12-07, panel sweep): the app's tabs show a spinner while their screen loads (useLinkStatus in
    // chrome.tsx, the header every page shares; ~0.4 KB of source). 412.18 with it.
    // 415 (2026-12-08, panel readiness): the plan's fine print says, in eight languages, that the exact total with
    // tax is shown at checkout, and the decline form says the video is not replaced this week (both in
    // dentvideo-app.ts, which this page carries; ~1.4 KB). 413.55 with it.
    // 418 (2026-12-09, funnel QA): the same pixel guard and isInternalClient as the landing (~3 KB). 416.58 with it.
    expect(kb(g.client)).toBeLessThan(418);
  });

  it("the middleware (run on every request) does not bundle the content modules", () => {
    const seen = new Set<string>();
    const walk = (f: string) => {
      if (seen.has(f)) return;
      seen.add(f);
      for (const [, to] of imports(f)) if (to) walk(to);
    };
    walk(path.join(SRC, "middleware.ts"));
    const files = [...seen].map(rel);
    for (const c of SERVER_ONLY_CONTENT) expect(files, c).not.toContain(c);
  });

  it("the header and footer get their words as one small table, not the content modules", () => {
    const json = JSON.stringify(chromeText());
    // Every language, passed once per page (React de-duplicates it between header and footer).
    expect(json.length / 1024).toBeLessThan(12);
  });
});

describe("DentVideo signed-in app: browser bundle", () => {
  // The page a clinic lands on after sign-in. review-player, post-now and share-kit imported dirOf from
  // content/dentvideo.ts: that pulled the whole landing and guide library (every language, ~1.3 MB of
  // source, a 983 KB chunk / 322 KB gzipped) into /dentvideo/app, which first-loaded 721 KB of JavaScript.
  const pages = ["dentvideo/app/layout.tsx", "dentvideo/app/page.tsx", "dentvideo/app/settings/page.tsx", "dentvideo/app/record/page.tsx", "dentvideo/post/page.tsx"];
  const g = clientGraph([...LAYOUTS, ...pages.map((p) => path.join(APP, p))].filter((f) => fs.existsSync(f)));
  const files = [...g.client].map(rel);

  it("ships neither the landing copy nor the guide library", () => {
    for (const f of ["content/dentvideo.ts", "content/guides/index.ts", "content/solutions/index.ts", "content/dentvideo-checker.ts", "content/dentvideo-examples.ts"]) expect(files, f).not.toContain(f);
    expect(files.filter((f) => f.startsWith("content/guides/") && f !== "content/guides/ui.ts" && f !== "content/guides/operator.ts")).toEqual([]);
  });

  it("the share notes and the preview's voice note stay on the server (the page passes its own language's lines)", () => {
    for (const f of ["content/dentvideo-posting-notes.ts", "content/dentvideo-voice-note.ts"]) expect(files, f).not.toContain(f);
    // The funnel's pages too: the voice note reaches the wizard as a prop.
    const start = clientGraph([...LAYOUTS, path.join(APP, "dentvideo/start/page.tsx")].filter((f) => fs.existsSync(f)));
    expect([...start.client].map(rel)).not.toContain("content/dentvideo-voice-note.ts");
  });

  it("client source stays within budget", () => {
    // The app's own screens and their interface text in every language: ~985 KB of source (2,250 KB before).
    // 1110 (2026-12-02): background library round 3, 17 photo entries (library.ts) and the photo-set and
    // opening rules (suggest.ts), ~8 KB of source that ships with the photo picker; 1100.3 with both.
    // The logo quality UI in Settings and the wizard (score, hint and fixes in every language,
    // before/after, "Use my original file", logos on their chip): ~7 KB of source. The pipeline
    // (remotion/logo-normalise.ts, ~60 KB) and its marker stay out of it, fetched when a logo is chosen.
    // The round 3 reviews' topic rules for the photos (stems in eight languages, the allow-list for
    // instruments, KM-99): ~11 KB of commented source in suggest.ts. 1127.5 with all three.
    // 1136 (2026-12-03, the app on a phone): copying that says when it did not copy (copy-text.ts and two
    // lines in eight languages), "Looks good" under the wizard's preview, the plan step's name line, the
    // second-language label in the player and checklist, the started week, the code card's heading: ~7 KB
    // of source. 1134.8 with it.
    // 1140 (its review): the copy checked inside the player's dialog, the started week as one capped poll
    // paused by the player, the save error under the button tapped, posting order by the clock. 1138.6.
    // 1131 (2026-12-03): the live preview counts a preview it cannot load or draw (preview_failed) and the
    // shared event allow-list names five new browser events (~0.6 KB); 1130.08 with both.
    // 1142: both merged (the phone pass's review, the five new events, #313's emails) with the wizard's
    // Enter fix (the top button's own submit, the error scrolled into view); 1141.22 with all.
    // Logo review round 3/4: logo-prepare.ts reads the file's origin (EXIF camera, format) before the
    // pipeline runs, ~1.5 KB of commented source; the pipeline itself still loads lazily.
    // 1160 (2026-12-05, journey fixes): the "confirming your payment" panel and refusal text, the 90-day and
    // support lines, the Practice notes and the change dialog's time note, every language (~10 KB of text), and the
    // first-week card's states (~1.8 KB of source). Kept off it: the change and downgrade email copy, the
    // second-language banner text and the first-week card's extra lines (passed in one language by the server),
    // and the checkout-return rule (billing.ts takes a flag). 1157.70 with all.
    // 1148 (2026-12-05, R5 email bounces): the email banner's "This address is right" button
    // (email-issue-banner.tsx, ~2.6 KB); its copy in eight languages stays on the server (app-notices.tsx).
    // 1163: journey fixes merged with main's #332 (email banner); 1161.83 with both.
    // 1166 (2026-12-05, first-customer audit): code only, ~3 KB of source. The first-week card's "while you
    // wait" list, the share screens' two notes and the Türkiye WhatsApp step (posting-notes.tsx), the preview's
    // worded "sound on" button and larger name chip. Their copy in eight languages stays on the server
    // (dentvideo-posting-notes.ts, dentvideo-voice-note.ts, dentvideo-first-week.ts). 1164.85 with all.
    // 1169 (2026-12-06, in-app assistant): the "Ask" button only (assistant-button.tsx, ~2 KB). The sheet
    // (assistant.tsx, ~11 KB) is a lazy chunk fetched on the first tap, and its text in eight languages
    // stays on the server (dentvideo-assistant.ts). With DENTVID_ASSISTANT off the button is not rendered.
    // 1167.41 with it.
    // 1176 (2026-12-06, customer control, merged with the assistant above): ~7.2 KB more. The topics card's wiring for ideas and the choice
    // (clinic-requests.tsx, ~3 KB), "Show all photos" / "Show fewer" with the sticky Apply bar in the photo
    // picker (~3 KB) and that button's three lines in the app text (~1.3 KB). The three choices themselves
    // (topic-choice.tsx, ~9 KB) are a chunk of their own, loaded where the card is shown (next/dynamic, as the
    // wizard), and their copy in eight languages with the 24 ideas (~40 KB) stays on the server
    // (dentvideo-topic-choice.ts; dentvideo-topic-choice.test.ts checks both). 1174.59 with both.
    // 1188 (2026-12-07, panel sweep): failure handling only, ~11.6 KB of source. A decision's outcome (signed out,
    // a stray second tap) with the sign-in link, errors brought on screen (lib/dentvid/reveal.ts), the photo save
    // and the topic removal as functions that never throw, where a topic note is shown, the save bar's "Saved",
    // fetchOrSay, one "that didn't work" line in eight languages (dentvideo-requests.ts) and "the video couldn't
    // be downloaded" in eight (dentvideo-posting.ts, ~1 KB). 1186.23 with all.
    // 1201 (2026-12-08, panel readiness): sentences where a clinic hesitated, in eight languages, ~12.9 KB of
    // source: dentvideo-panel-notes.ts (own account, caption edit, translation note, "still being made", ~5 KB),
    // the longer fine print, decline lead, refused-change reason and phone bullet (~5 KB), and the caption box's
    // scroll cue, the flagged card's button and the logo tile's dark plate (~3 KB). 1199.12 with all.
    // 1205 (2026-12-08, its review): ~4.2 KB of source. The caption box measured when it gets its size
    // (share-kit.tsx), the width asked for a flagged video's script (review-player.tsx: useWideScreen, scriptOpen),
    // the week's bars while videos are being made, the spacer row's rule (library.tsx), the shared logo chip
    // (lib/dentvid/logo-chip.ts, ~1 KB) and the longer caption note in eight languages. 1203.33 with all.
    // 1216 (2026-12-08, the clinic edits its caption): ~10.7 KB of source. "Edit text" and "Edited by you" and
    // the new caption note in eight languages, the old note kept for the email's page (dentvideo-panel-notes.ts,
    // ~5.5 KB), the button and the review's editable caption (caption-edit-lazy.tsx, ~3.5 KB), the edit state in
    // the caption tabs (share-kit.tsx, ~1 KB) and the limits (lib/dentvid/caption-limits.ts). The editor, its
    // words in every language and the ad rules are NOT here: a chunk fetched on the tap, and the checks run on
    // the server. 1213.98 with all. 1220 (its review): the caption note says plainly in eight languages that
    // only the forbidden phrases are looked for and the meaning is the clinic's (~2.5 KB), and the review's
    // caption shows new text from the server after a refresh (~0.3 KB). 1217.63 with all.
    // 1211 (2026-12-08, one-tap change choices and its review): code only, ~6.7 KB of source. The change form's chosen-choices
    // state, canSendChange, the list of four codes (dentvideo-change-presets-list.ts) and presetOff
    // (lib/dentvid/preset-off.ts). The chips and their words in eight languages (components/dentvid/change-presets.tsx,
    // content/dentvideo-change-presets.ts, ~11 KB, with the "photos stay" line under the note) are a chunk of
    // their own, fetched after the page settles (React.lazy); the review added the note's fallback label and
    // the line's place in the form. 1210.04 with all.
    // 1228: both together (the caption edit merged with the change choices), plus textHash in caption-limits.ts
    // for the editor's "changed since you opened it" check (second review of the caption edit). 1226.14 with all.
    // 1234 (2026-12-09, funnel QA): the email code is asked on the clinic step right after sign-up (EarlyVerify in
    // onboarding.tsx, three more lines of copy in eight languages in dentvideo-auth.ts, `where` on the confirm
    // call; ~3.5 KB), plus the pixel guard above. 1232.96 with all.
    // 1236: the same, merged with #354 (post-now.tsx posts the week from the email, ~1.1 KB of source) and the
    // Lead docstring in meta-client.ts. 1234.04 with all.
    // 1241 (2026-12-09, replacement, skip a week, waiting-room and patient links): code only, ~13.2 KB of source.
    // The "Skip a week" card (skip-weeks.tsx, ~3.5 KB), the two link cards (share-links.tsx, ~6.6 KB) and the
    // library's replacement note, chip and patient-link row (~3 KB). Their words in eight languages
    // (dentvideo-week-options.ts, dentvideo-share-pages.ts, ~29 KB) and the rules (lib/dentvid/skip-weeks.ts,
    // share-links.ts, replacement.ts, ~41 KB) stay on the server: the page passes one language's lines.
    // 1239.37 with all.
    // 1250: replacement, skip-week and share links merged with main's funnel QA (#354, 1236 above). 1247.38 with all.
    expect(kb(g.client)).toBeLessThan(1250);
  });

  it("the replacement, skip-week and share-link words and rules stay on the server", () => {
    for (const f of ["content/dentvideo-week-options.ts", "content/dentvideo-share-pages.ts", "lib/dentvid/share-links.ts", "lib/dentvid/skip-weeks.ts", "lib/dentvid/replacement.ts"]) expect(files, f).not.toContain(f);
  });
});
