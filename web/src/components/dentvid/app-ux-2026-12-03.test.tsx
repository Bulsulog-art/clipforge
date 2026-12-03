import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo/app",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import * as React from "react";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { LOCALES, type Locale } from "@/content/dentvideo";
import { APP_TEXT, fmt } from "@/content/dentvideo-app";
import { POSTING_TEXT } from "@/content/dentvideo-posting";
import { versionLabel } from "@/content/dentvideo-practice";
import { Library, NextStep, nextToPostIn, postingOrder, type LibraryItem } from "./library";
import { ReviewPlayer } from "./review-player";
import { FunnelAccount, Onboarding, recapStacks } from "./onboarding";
import { savedNote } from "./share-kit";
import { keepRange } from "./record-upload";
import { VerifyCard, keepPrefix } from "./verify-email";
import { verifyText } from "@/content/dentvideo-auth";

(globalThis as { React?: typeof React }).React = React;

/**
 * The signed-in app and the sign-up wizard on a phone, 2026-12-03: a dentist from an ad walked
 * through every step at 320–430 px (and in Instagram's browser). Each block is one friction item
 * that was fixed; the screenshots are in the PR.
 */

const DIR = path.resolve(__dirname);
const css = readFileSync(path.resolve(DIR, "../../app/dentvideo/dentvideo.css"), "utf8");
const decode = (h: string) => h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const html = (el: React.ReactElement) => decode(renderToStaticMarkup(el));

/** Every opening JSX tag of these elements, whole (attributes may hold arrow functions and nested braces). */
function jsxTags(src: string, names: string[]): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(new RegExp(`<(${names.join("|")})\\b`, "g"))) {
    let depth = 0;
    let quote: string | null = null;
    for (let i = m.index!; i < src.length; i++) {
      const ch = src[i];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "`") quote = ch;
      else if (ch === "{") depth++;
      else if (ch === "}") depth--;
      else if (ch === ">" && depth === 0) {
        out.push(src.slice(m.index!, i + 1));
        break;
      }
    }
  }
  return out;
}

const WEEK = "2026-11-30";
let seq = 0;
const item = (over: Partial<LibraryItem> = {}): LibraryItem => ({
  id: `v${++seq}`,
  kind: "generated",
  status: "ready",
  approval: "approved",
  title: "Bleeding gums",
  week_of: WEEK,
  caption: "Two minutes, twice a day.",
  hashtags: ["dentist"],
  reasons: [],
  videoUrl: "/v.mp4",
  thumbUrl: "/v.jpg",
  ...over,
});

describe("no zoom when a field is tapped (iPhone Safari zooms into anything under 16px)", () => {
  it("on touch screens every dv-field reads at least 16px, below any class that sets its own size", () => {
    const at = css.indexOf("@media (pointer: coarse)");
    expect(at).toBeGreaterThan(-1);
    const block = css.slice(at, css.indexOf("}\n}", at) + 3);
    // One element of specificity: after the reset's `input { font-size: 100% }`, under a class like text-2xl.
    expect(block).toContain(":where(.dv .dv-field):is(input, select, textarea)");
    // Never smaller than what the field inherits.
    expect(block).toContain("font-size: max(1rem, 1em)");
  });

  it("a field in the app or the wizard that sets a small size itself also sets its touch size", () => {
    // Admin screens (desktop) and the public ad checker (another page's design) are not the clinic's app.
    const files = readdirSync(DIR).filter((f) => f.endsWith(".tsx") && !f.includes(".test.") && !f.startsWith("admin") && f !== "ad-checker.tsx");
    let fields = 0;
    const compact: string[] = [];
    for (const f of files) {
      const src = readFileSync(path.join(DIR, f), "utf8");
      for (const tag of jsxTags(src, ["input", "textarea", "select"])) {
        const cls = tag.match(/className=(?:"([^"]*)"|\{`([^`]*)`\})/);
        const c = cls?.[1] ?? cls?.[2] ?? "";
        if (!/\bdv-field\b/.test(c) || /\breadOnly\b/.test(tag)) continue;
        fields++;
        if (/(^|\s)text-(xs|sm)(\s|$)/.test(c)) {
          compact.push(f);
          expect(c, `${f}: ${c}`).toContain("[@media(pointer:coarse)]:text-base");
        }
      }
    }
    // The scan sees the wizard's and Settings' fields, and the three compact notes (topic, change, decline).
    expect(fields).toBeGreaterThan(15);
    expect(compact.sort()).toEqual(["clinic-requests.tsx", "clinic-requests.tsx", "review-player.tsx"]);
  });
});

describe("the wizard's preview step: 'Looks good' right under the preview on a phone", () => {
  it.each(LOCALES)("%s: a second submit button sits under the preview (phones and tablets), tied to the step's form", (l: Locale) => {
    const t = APP_TEXT[l].onboarding;
    const h = html(<Onboarding locale={l} step="preview" plans={[]} initial={{ name: "Sample Dental Practice", country: "GB", language: l, services: ["Implants"] }} />);
    const top = h.match(/<div class="([^"]*)" data-preview-next="top"><button type="submit" form="([^"]+)"[^>]*>([\s\S]*?)<\/button>/);
    expect(top, l).not.toBeNull();
    // Hidden from lg, where the preview and the form sit side by side.
    expect(top![1]).toContain("lg:hidden");
    expect(top![3]).toContain(t.previewNext);
    // The form it submits is the step's own (the same checks, saved when changed), and it keeps its own button.
    expect(h).toContain(`<form id="${top![2]}"`);
    expect(h.split(t.previewNext).length - 1).toBe(2);
  });
});

describe("the plan step's 'Your preview' line on a phone", () => {
  it("a name with a long compound goes on its own line, with 'Back' under it; a usual name stays beside it", () => {
    expect(recapStacks("Demo Zahnarztpraxis")).toBe(true);
    expect(recapStacks("Przykładowy Gabinet Stomatologiczny")).toBe(true);
    expect(recapStacks("Clínica Odontológica Sol")).toBe(true);
    expect(recapStacks("Sample Dental Practice")).toBe(false);
    expect(recapStacks("Örnek Diş Kliniği")).toBe(false);
    expect(recapStacks("عيادة أسنان تجريبية")).toBe(false);
    expect(recapStacks("")).toBe(false);
  });

  it("renders stacked on phones for a German compound, and only under 360 px for a usual name", () => {
    const de = html(<Onboarding locale="de" step="plan" plans={[]} initial={{ name: "Demo Zahnarztpraxis", country: "DE", language: "de" }} account={{ email: "praxis@example.de", verified: true }} />);
    expect(de).toContain('data-recap-stacked="true"');
    expect(de).toMatch(/data-recap-stacked="true" class="[^"]*max-sm:flex-wrap/);
    expect(de).toContain("max-sm:ms-16");
    const en = html(<Onboarding locale="en" step="plan" plans={[]} initial={{ name: "Sample Dental Practice", country: "GB", language: "en" }} account={{ email: "dr@example.com", verified: true }} />);
    expect(en).not.toContain("data-recap-stacked");
    expect(en).toContain("max-[359px]:flex-wrap");
    expect(en).not.toContain("max-sm:flex-wrap");
  });
});

describe("the wizard's account line", () => {
  it.each(LOCALES)("%s: one line; a long address is shortened, so '· Sign out' never opens a line of its own", (l: Locale) => {
    const email = "e2e-monitor+a-very-long-address-1794948225413@bulsulabs.com";
    const h = html(<FunnelAccount locale={l} email={email} />);
    const row = h.match(/^<p class="([^"]*)"/);
    expect(row![1]).not.toContain("flex-wrap");
    expect(h).toMatch(new RegExp(`<span dir="ltr" title="${email.replace(/[+.]/g, "\\$&")}" class="min-w-0 truncate">`));
  });
});

describe("Practice: a second-language version is named as such wherever its title shows", () => {
  it.each(LOCALES)("%s: the review player's header says which language the video is in", (l: Locale) => {
    const lang = l === "en" ? "es" : "en";
    const original = item({ approval: "pending" });
    const version = item({ approval: "pending", kind: "translation", lang });
    const h = html(<ReviewPlayer locale={l} queue={[original, version]} index={1} onIndex={() => {}} onClose={() => {}} decide={async () => true} posted={{}} onPosted={() => {}} />);
    expect(h).toContain(`${fmt(APP_TEXT[l].library.review.position, { n: 2, total: 2 })}<span data-version="${lang}">`);
    expect(h).toContain(versionLabel(l, lang));
    const first = html(<ReviewPlayer locale={l} queue={[original, version]} index={0} onIndex={() => {}} onClose={() => {}} decide={async () => true} posted={{}} onPosted={() => {}} />);
    expect(first).not.toContain("data-version=");
  });

  it.each(LOCALES)("%s: the week's posting checklist lists the version with its language, not as a second copy of the title", (l: Locale) => {
    const lang = l === "en" ? "es" : "en";
    const a = item();
    const v = item({ kind: "translation", lang });
    const h = html(<NextStep locale={l} action="share" thisWeek={[a, v]} marks={{}} currentWeek={WEEK} onReview={() => {}} onPost={() => {}} />);
    expect(h).toContain(`<span class="block text-xs text-dv-muted" data-version="true">${versionLabel(l, lang)}</span>`);
  });
});

describe("'Post the next one' opens the checklist's next video", () => {
  it("in posting order (Monday first), the version without a day last; the first unticked one", () => {
    const mon = { id: "mon" };
    const tue = { id: "tue" };
    const version = { id: "version" };
    const slots = new Map([
      ["mon", "Mon 19:00"],
      ["tue", "Tue 12:30"],
    ]);
    // The library lists the version right after its original; the checklist lists it last.
    const order = postingOrder([mon, version, tue], slots);
    expect(order.map((i) => i.id)).toEqual(["mon", "tue", "version"]);
    expect(nextToPostIn(order, { mon: WEEK })?.id).toBe("tue");
    expect(nextToPostIn(order, {})?.id).toBe("mon");
    // Everything ticked: the first again (to open and check).
    expect(nextToPostIn(order, { mon: WEEK, tue: WEEK, version: WEEK })?.id).toBe("mon");
    expect(nextToPostIn([], {})).toBeUndefined();
  });

  it("the week card uses that order for its button and its checklist", () => {
    const src = readFileSync(path.join(DIR, "library.tsx"), "utf8");
    expect(src).toContain("const nextToPost = nextToPostIn(toPost, marks);");
    expect(src).toContain("plan={toPost.map(");
  });

  it("without suggested times the order is the library's", () => {
    const a = { id: "a" };
    const b = { id: "b" };
    expect(postingOrder([a, b], undefined).map((i) => i.id)).toEqual(["a", "b"]);
  });
});

describe("taking an approval back is said in words", () => {
  it.each(LOCALES)("%s: an approved card offers 'Post it' and a labelled 'Undo', not a bare circular arrow", (l: Locale) => {
    const t = APP_TEXT[l].library;
    const h = html(<Library locale={l} items={[item()]} canStartWeek={false} currentWeek={WEEK} />);
    const undo = h.match(/<button type="button" data-undo-approval="true" class="([^"]*)">([\s\S]*?)<\/button>/);
    expect(undo, l).not.toBeNull();
    expect(undo![2]).toContain(t.undo);
    expect(undo![2]).toContain("lucide-rotate-ccw");
    expect(h).not.toContain(`aria-label="${t.undo}"`);
  });
});

describe("copying the caption: never 'copied' when it was not", () => {
  it.each(LOCALES)("%s: the words for a refused copy exist, say how to copy by hand, and differ from 'copied'", (l: Locale) => {
    const p = POSTING_TEXT[l];
    expect(p.copyFailed.length).toBeGreaterThan(20);
    expect(p.notCopied.length).toBeGreaterThan(20);
    expect(p.copyFailed).not.toBe(p.copied);
    expect(p.notCopied).not.toBe(p.downloadedHint);
    expect(p.notCopied).not.toBe(p.sharedHint);
    // The note names the button to use, in the button's own words.
    expect(p.notCopied).toContain(p.copy);
  });

  it("after a save that went through: the usual note when the caption was copied, the honest one when not", () => {
    expect(savedNote("Video downloaded and caption copied.", true, "caption", "NOT COPIED")).toBe("Video downloaded and caption copied.");
    expect(savedNote("Video downloaded and caption copied.", false, "caption", "NOT COPIED")).toBe("NOT COPIED");
    // Nothing to copy (a video without a caption): nothing was refused.
    expect(savedNote("Video downloaded.", false, "", "NOT COPIED")).toBe("Video downloaded.");
  });

  it("every save button passes the honest words (app review, post step, email page)", () => {
    for (const f of ["review-player.tsx", "post-now.tsx"]) {
      const src = readFileSync(path.join(DIR, f), "utf8");
      for (const m of src.matchAll(/labels: \{[^}]*\}/g)) expect(m[0], f).toContain("notCopied:");
    }
  });

  it("the copy buttons go through copyText (Clipboard API, then the selection copy) and show the failure", () => {
    for (const f of ["library.tsx", "share-kit.tsx"]) {
      const src = readFileSync(path.join(DIR, f), "utf8");
      expect(src, f).not.toMatch(/navigator\.clipboard\.writeText\(/);
      expect(src, f).toContain("copyText(");
      // The selection copy reads `document`: only copyText calls it, behind its guard.
      expect(src, f).not.toMatch(/selectionCopy\(/);
      expect(src, f).toContain("data-copy-failed");
    }
  });
});

describe("number ranges hold together", () => {
  it("'1–10' never breaks after its dash", () => {
    expect(keepRange("Your recording (vertical or landscape, 1–10 minutes)")).toBe("Your recording (vertical or landscape, 1–⁠10 minutes)");
    expect(keepRange("1 à 10 minutes")).toBe("1 à 10 minutes");
    expect(keepRange("1〜10分")).toBe("1〜10分");
  });
});

describe("making this week's videos from the card", () => {
  it("the button is there before the tap", () => {
    const h = html(<NextStep locale="en" action="start" thisWeek={[]} currentWeek={WEEK} onReview={() => {}} onPost={() => {}} />);
    expect(h).toContain(APP_TEXT.en.library.makeWeek);
  });

  it("once started it gives way (no second tap), and the page looks again every 20 s until the videos are in", () => {
    // State after a tap cannot be rendered without a DOM here: the source holds the two rules.
    const src = readFileSync(path.join(DIR, "library.tsx"), "utf8");
    expect(src).toContain('{action === "start" && !started && (');
    expect(src).toMatch(/if \(!started \|\| action !== "start"\) return;\s*const timer = setInterval\(\(\) => router\.refresh\(\), 20_000\);/);
    expect(src).toMatch(/if \(res\.ok\) \{\s*setStarted\(true\);\s*router\.refresh\(\);/);
  });
});

describe("the email code card's heading on a phone", () => {
  it("a one-character prefix stays with its hyphen ('e-' never ends a line)", () => {
    const J = "\u2060";
    expect(keepPrefix("Potwierdzenie adresu e-mail")).toBe(`Potwierdzenie adresu e-${J}mail`);
    expect(keepPrefix("E-Mail-Adresse bestätigen")).toBe(`E-${J}Mail-Adresse bestätigen`);
    expect(keepPrefix("E-postanızı doğrulayın")).toBe(`E-${J}postanızı doğrulayın`);
    expect(keepPrefix("We sent a 6-digit code to {email}.")).toBe(`We sent a 6-${J}digit code to {email}.`);
    for (const plain of ["Confirm your email", "mid-week", "Check-up", "メールアドレスの確認", "أكّدوا بريدكم الإلكتروني"]) expect(keepPrefix(plain)).toBe(plain);
  });

  it("the card renders its balanced heading and lead through it, in every language", () => {
    for (const l of LOCALES) {
      const h = html(<VerifyCard locale={l} email="praxis@demo-zahnarztpraxis.example" onVerified={() => {}} autoSend={false} />);
      const title = /<h2[^>]*class="([^"]*)"[^>]*>([^<]*)<\/h2>/.exec(h);
      expect(title, l).not.toBeNull();
      expect(title![1], l).toContain("text-balance");
      expect(title![2], l).toBe(keepPrefix(verifyText(l).title));
      expect(h, l).toContain(keepPrefix(verifyText(l).lead).split("{email}")[0]);
    }
    expect(html(<VerifyCard locale="pl" email="a@b.example" onVerified={() => {}} autoSend={false} />)).toContain("e-\u2060mail</h2>");
  });
});
