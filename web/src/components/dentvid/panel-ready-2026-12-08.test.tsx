import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { LOCALES } from "@/content/dentvideo-locales";
import { APP_TEXT } from "@/content/dentvideo-app";
import { REQUESTS_TEXT } from "@/content/dentvideo-requests";
import { PANEL_NOTES } from "@/content/dentvideo-panel-notes";
import { LIBRARY_WEEKS_TEXT } from "@/content/dentvideo-library-weeks";
import { reviewQueue, weekSummary } from "@/lib/dentvid/app-ui";
import type { LibraryItem } from "./library";

/**
 * Panel readiness audit, 2026-12-08: the defects a clinic would meet in its first week, and the
 * sentences added where it hesitated. Each sentence says what the code does; the code facts are
 * pinned next to the words, so one cannot change without the other.
 */

const here = (file: string) => fs.readFileSync(path.join(__dirname, file), "utf8");
const repo = (file: string) => fs.readFileSync(path.join(__dirname, "../../../..", file), "utf8");

describe("the photo picker on a phone", () => {
  it("the cards sit in a column that cannot grow past the screen (a bare grid track is as wide as the picker's thumbnail strip)", () => {
    const list = here("library.tsx").match(/<ul className="([^"]+)" data-video-cards>/)?.[1] ?? "";
    expect(list.split(" ")).toContain("grid-cols-1");
    const card = here("library.tsx").match(/<li className="([^"]+)" data-video-card>/)?.[1] ?? "";
    expect(card.split(" ")).toContain("min-w-0");
  });

  it("the layout check unfolds the cards and the picker at 360 and 390, and fails if it opened none", () => {
    const check = repo("web/scripts/dentvideo-overflow-check.mjs");
    expect(check).toContain("const PHONES = [360, 390];");
    expect(check).toContain("[data-video-card] details:not([open]) > summary:visible");
    expect(check).toContain("(!unfolded || !pickers)");
  });
});

describe("a video that needs a look", () => {
  it("its notice on the card opens the player, and the player shows the text the notice is about", () => {
    expect(here("library.tsx")).toMatch(/state === "look" && \(\s*<button type="button" onClick=\{onOpen\} data-open-flagged/);
    expect(here("review-player.tsx")).toContain('open={marked || item.status === "flagged" || undefined}');
    for (const l of LOCALES) expect(PANEL_NOTES[l].openVideo.length).toBeGreaterThan(8);
  });
});

describe("one count on the Videos screen", () => {
  const item = (over: Partial<LibraryItem>): LibraryItem => ({ status: "ready", approval: "pending", videoUrl: "https://example.test/v.mp4", ...over }) as LibraryItem;
  const week = [
    item({ approval: "approved" }),
    item({}),
    item({ status: "flagged" }),
    item({ approval: "rejected" }),
    item({ status: "working" }),
    item({ status: "failed" }),
  ];

  it("the hero counts the videos the player steps through: a declined one is in, one still being made is not", () => {
    const s = weekSummary(week);
    expect(reviewQueue(week).length).toBe(4);
    expect(reviewQueue(week).length).toBe(s.approved + s.look + s.review + s.updating + s.declined);
    expect(here("library.tsx")).toContain("const total = reviewQueue(counted).length;");
    expect(here("review-player.tsx")).toContain("total: queue.length");
  });

  it("the one still being made is said in words next to it, in every language", () => {
    expect(here("library.tsx")).toContain("{s.making > 0 && (");
    for (const l of LOCALES) expect(PANEL_NOTES[l].stillMaking).toContain("{n}");
  });
});

describe("what the panel says where a clinic hesitated", () => {
  it("every note exists in all 8 languages, with no promise words", () => {
    const keys = Object.keys(PANEL_NOTES.en) as (keyof typeof PANEL_NOTES.en)[];
    for (const l of LOCALES) {
      for (const k of keys) {
        expect(PANEL_NOTES[l][k], `${l}.${k}`).toBeTruthy();
        if (l !== "en") expect(PANEL_NOTES[l][k], `${l}.${k}`).not.toBe(PANEL_NOTES.en[k]);
      }
    }
    expect(Object.values(PANEL_NOTES.en).join(" ")).not.toMatch(/guarantee|free|refund|best|#1/i);
  });

  it("price: the total with tax is shown at checkout (Dodo, the merchant of record, adds it there)", () => {
    expect(repo("web/src/lib/dentvid/pricing.ts")).toMatch(/Dodo, as merchant of record, adds the tax at\s+\* checkout/);
    expect(APP_TEXT.en.billing.fineprint).toContain("The exact total with tax for your country is shown at checkout, before you pay.");
    const words: Record<string, string> = { de: "an der Kasse", es: "página de pago", tr: "ödeme sayfasında", fr: "page de paiement", ja: "決済画面", ar: "صفحة الدفع", pl: "stronie płatności" };
    for (const [l, w] of Object.entries(words)) expect(APP_TEXT[l as keyof typeof APP_TEXT].billing.fineprint, l).toContain(w);
  });

  it("card (Türkiye): how to open it for online and foreign purchases, with no bank named", () => {
    expect(APP_TEXT.tr.billing.fineprint).toContain("Kapalıysa bankanızın uygulamasından açabilirsiniz.");
    expect(APP_TEXT.tr.billing.fineprint).not.toMatch(/Garanti|Akbank|İş Bankası|Ziraat|Yapı Kredi/);
  });

  it("decline: the video is set aside and not replaced this week (the handler only records the decision)", () => {
    const handler = repo("web/src/lib/dentvid/handlers/item-patch.ts");
    expect(handler).toContain('"rejected"');
    expect(handler).not.toMatch(/enqueue|queueJob|insert\(\{[^}]*kind: "generated"/);
    expect(APP_TEXT.en.library.declineForm.lead).toMatch(/^The video is set aside and is not replaced this week\./);
    for (const l of LOCALES) expect(APP_TEXT[l].library.declineForm.lead.split(/[.。;؛]/).filter((x) => x.trim()).length, l).toBeGreaterThanOrEqual(2);
  });

  it("a change the checks refused: it counted, and the hint says how to ask again", () => {
    // clinic-requests.ts changesSince: a request the checks refused used one of the week's changes.
    expect(repo("web/src/lib/dentvid/clinic-requests.ts")).toMatch(/checks/);
    expect(REQUESTS_TEXT.en.change.reasons.checks).toContain("It counts as one of this week's changes.");
    expect(REQUESTS_TEXT.en.change.reasons.checks).toContain("without a promise, a result or a comparison");
    for (const l of LOCALES) expect(REQUESTS_TEXT[l].change.reasons.checks.length, l).toBeGreaterThan(l === "ja" ? 50 : 110);
  });

  it("the second-language version says a change to the original does not reach it", () => {
    expect(here("library.tsx")).toMatch(/item\.kind === "translation" && !declining && \(\s*<p[^>]*data-translation-note/);
    // The worker changes generated videos only.
    expect(repo("worker/src/dentvid/jobs.ts")).toMatch(/kind !== "generated"|kind === "generated"/);
  });

  it("sharing: the clinic posts from its own account, said before the button, in the app and on the email's page", () => {
    const player = here("review-player.tsx");
    expect(player.indexOf("data-own-account")).toBeGreaterThan(-1);
    expect(player.indexOf("data-own-account")).toBeLessThan(player.indexOf("onClick={() => void share.run()}"));
    const page = here("post-now.tsx");
    expect(page.indexOf("data-own-account")).toBeLessThan(page.indexOf("onClick={() => void actions.tap()}"));
  });

  it("the caption: it can be edited, the health sentences stay; the box shows when it scrolls", () => {
    const kit = here("share-kit.tsx");
    expect(kit).toContain("data-caption-edit");
    expect(kit).toContain("data-caption-more");
    expect(kit).toContain("el.scrollHeight - el.scrollTop - el.clientHeight > 4");
  });

  it("the scroll cue is measured again when the box gets its size (in the player it starts inside a folded “More options”)", () => {
    const kit = here("share-kit.tsx");
    const player = here("review-player.tsx");
    // The fact: the player renders the caption box inside a <details> that starts closed.
    const fold = player.slice(player.indexOf("<details ref={more}"));
    expect(fold.indexOf("<CaptionTabs")).toBeGreaterThan(-1);
    expect(fold.indexOf("<CaptionTabs")).toBeLessThan(fold.indexOf("</details>"));
    // So a measurement at mount (height 0) and on window resize alone would never show the cue there.
    expect(kit).toMatch(/new ResizeObserver\(measure\)/);
    expect(kit).toMatch(/seen\.observe\(el\)/);
    expect(kit).toMatch(/seen\?\.disconnect\(\)/);
  });

  it("no “remake this week” button was added", () => {
    for (const f of ["clinic-form.tsx", "second-language.tsx", "library.tsx"]) expect(here(f)).not.toMatch(/remake|regenerateWeek/i);
  });
});

describe("smaller defects", () => {
  it("German: “Die Videos Ihrer ersten Woche”, never “Ihre erste Woche Videos”", () => {
    for (const f of ["dentvideo-app.ts", "dentvideo-lifecycle-sequence.ts", "dentvideo-delivery-notices.ts"]) {
      expect(repo(`web/src/content/${f}`), f).not.toContain("Ihre erste Woche Videos");
    }
    expect(APP_TEXT.de.onboarding.planLead).toContain("Die Videos Ihrer ersten Woche entstehen");
  });

  it("German bulk approve fits one line on a phone", () => {
    const t = LIBRARY_WEEKS_TEXT.de.approveReady;
    for (const s of [t.one ?? "", t.two ?? "", t.other.replace("{n}", "7")]) expect(s.length).toBeLessThanOrEqual(28);
  });

  it("a card without the change row keeps its height beside the others (md and up)", () => {
    expect(here("library.tsx")).toContain('className="mt-2 hidden min-h-11 md:block" data-action-spacer');
  });

  it("a light logo gets the dark plate in the Settings tile", () => {
    expect(here("clinic-form.tsx")).toContain('(logoFixed?.treatment ?? colors?.treatment) === "dark"');
  });

  it("the error page has no empty band above its message", () => {
    const main = repo("web/src/app/dentvideo/error.tsx");
    expect(main).not.toContain("min-h-[60vh]");
    expect(main).not.toContain("justify-center px-4");
  });

  it("Settings: the second-language button names what it saves", () => {
    expect(here("second-language.tsx")).toContain("PANEL_NOTES[locale].saveSecondLanguage");
    for (const l of LOCALES) expect(PANEL_NOTES[l].saveSecondLanguage, l).not.toBe(APP_TEXT[l].form.save);
  });
});
