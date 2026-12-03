import { describe, expect, it } from "vitest";
import { LOCALES } from "@/content/dentvideo";
import { CODE_EMAIL_RESUME } from "@/content/dentvideo-code-email";
import { LIFECYCLE_COPY } from "@/content/dentvideo-lifecycle";
import { SAMPLE_KINDS, sampleEmailFor, type SampleKind } from "./email-samples";
import { delayEmail, languageName, readyEmail } from "./email";
import { renderEmail, typeset } from "./email-layout";
import { codeEmail } from "./verify-email-message";
import { notPostedEmail } from "./lifecycle-email";
import { cancelledEmail } from "./billing-confirm-email";
import { retentionEmail } from "./retention-email";

/**
 * Every DentVideo email as a phone shows it (iPhone Mail, the Gmail app),
 * checked in all eight languages. The screenshots (375 and 414 px, light,
 * dark and Gmail's forced inversion) were reviewed by eye on 2026-12-03;
 * these are the parts a test can see, so none of the defects found then
 * comes back:
 *
 *   the action sat 1,300–2,400 px down the ready emails (below the fold on
 *   every phone), per-video actions were 36 px tall, text went down to 12 px,
 *   "1 marcados" / "1 new videos", a Practice week listed six of its seven
 *   videos and never mentioned its second-language versions, "e-/mail" and
 *   "10 / December" split over lines, French lost its space before ":",
 *   Polish lines ended on "w", the Japanese inbox line ended "）. ", the
 *   help-center link broke inside a word ("動/画を…"), and the not-posted
 *   lines repeated "In your library this week:" twice.
 */

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&middot;/g, "·")
    .replace(/&#8226;/g, "•")
    .replace(/&amp;/g, "&");

/** What the reader sees: no head, no hidden preheader, no comments (Outlook's VML copy), no tags. */
function visible(html: string): string {
  return decode(
    html
      .replace(/<head>[\s\S]*?<\/head>/, "")
      .replace(/<div class="dv-pre"[\s\S]*?<\/div>/, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<br>/g, "\n")
      .replace(/<[^>]+>/g, " "),
  );
}

const preheaderOf = (html: string) => decode(/class="dv-pre"[^>]*>([^<]*?)(?:&#847;|<)/.exec(html)?.[1] ?? "").trim();
const primaryHref = (html: string) => /class="dv-btnc"[^>]*><a href="([^"]+)"/.exec(html)?.[1];
/** Emails with nothing to do, on purpose (email.ts delayEmail): no button. */
const NO_ACTION: SampleKind[] = ["week-late", "first-week-late"];

describe("every email in every language, on a phone", () => {
  for (const lang of LOCALES) {
    it(`${lang}: a subject, a clean preheader, a plain-text part and an absolute https action`, () => {
      for (const kind of SAMPLE_KINDS) {
        const m = sampleEmailFor(kind, lang);
        const at = `${lang} ${kind}`;
        expect(m.subject.trim(), at).not.toBe("");
        expect(m.subject, at).not.toMatch(/[\r\n]/);
        // A phone's inbox shows about 60 characters (lifecycle-copy.test.ts holds them to 50).
        expect([...m.subject].length, `${at}: ${m.subject}`).toBeLessThanOrEqual(60);
        expect(m.subject, at).not.toMatch(/\b[A-ZÄÖÜÇŞİĞ]{4,}\b/); // no shouting

        const pre = preheaderOf(m.html);
        expect(pre.length, at).toBeGreaterThanOrEqual(10);
        expect(pre, `${at}: ${pre}`).not.toMatch(/undefined|null|NaN|\[object|\s[.,;!]|\.\.|·\s*[.·]|^[.,·]/);
        // Japanese sentences end with 。, never a Latin ". " after Japanese text.
        if (lang === "ja") expect(pre, at).not.toMatch(/[぀-ヿ一-鿿）]\.\s/);

        expect(m.text.trim().length, at).toBeGreaterThan(150);
        expect(m.text, at).not.toMatch(/<[a-z][^>]*>/i);
        // No placeholder left anywhere, in any form.
        for (const part of [m.subject, m.html, m.text]) expect(part, at).not.toMatch(/\{\{|\}\}|\{[a-z]\w*\}/i);

        // Every link is absolute: https on dentvideo.com, or our own mailto.
        for (const [, href] of m.html.matchAll(/href="([^"]+)"/g)) expect(href, at).toMatch(/^(https:\/\/dentvideo\.com\/|mailto:hello@dentvideo\.com)/);
        const action = primaryHref(m.html);
        if (NO_ACTION.includes(kind)) expect(action, at).toBeUndefined();
        else {
          expect(action, at).toMatch(/^https:\/\/dentvideo\.com\/\S+/);
          expect(m.text, at).toContain(decode(action!));
        }
      }
    });

    it(`${lang}: nothing under 14 px, 44 px tap targets, images with width, height and alt text`, () => {
      for (const kind of SAMPLE_KINDS) {
        const m = sampleEmailFor(kind, lang);
        const at = `${lang} ${kind}`;
        const body = m.html.replace(/<div class="dv-pre"[\s\S]*?<\/div>/, "");
        for (const [, px] of body.matchAll(/font-size:(\d+)px/g)) expect(Number(px), at).toBeGreaterThanOrEqual(14);
        for (const img of m.html.match(/<img [^>]*>/g) ?? []) {
          expect(img, at).toMatch(/ width="\d+"/);
          expect(img, at).toMatch(/ height="\d+"/);
          expect(img, at).toMatch(/ alt="[^"]+"/);
        }
        // The per-video action: 18 px line + 2 × 12 px padding + 2 × 1.5 px border = 45 px.
        for (const chip of m.html.match(/<a [^>]*class="dv-chip"[^>]*>/g) ?? []) {
          const [, v] = /padding:(\d+)px/.exec(chip)!;
          const [, lh] = /line-height:(\d+)px/.exec(chip)!;
          expect(Number(lh) + 2 * Number(v) + 3, at).toBeGreaterThanOrEqual(44);
        }
        // The main button: 20 px line + 2 × 16 px padding.
        const btn = /class="dv-btnc"[^>]*><a [^>]*style="([^"]+)"/.exec(m.html)?.[1];
        if (btn) expect(btn, at).toContain("padding:16px");
      }
    });

    it(`${lang}: the action sits on the first screen, before the details`, () => {
      for (const kind of SAMPLE_KINDS.filter((k) => !NO_ACTION.includes(k))) {
        const m = sampleEmailFor(kind, lang);
        const at = `${lang} ${kind}`;
        const html = m.html.replace(/<!--[\s\S]*?-->/g, "");
        const button = html.indexOf('class="dv-btnc"');
        // Before the per-video list, the steps and the questions and answers.
        for (const detail of ['class="dv-chip"', 'width="44" valign="top"', 'class="dv-ink" style="margin:4px 0 4px']) {
          const i = html.indexOf(detail);
          if (i >= 0) expect(button, `${at} ${detail}`).toBeLessThan(i);
        }
        // A coarse stand-in for email-fold.test.ts, which measures the button in pixels (at most 520 px
        // down at 375 px wide) and is the real check: about a phone's first screen of words above it.
        // The code box is tall with six characters in it, so it counts as the lines of text it displaces.
        const above = [...visible(html.slice(0, button)).replace(/\s+/g, "")].length;
        const box = html.slice(0, button).includes('class="dv-code') ? (lang === "ja" ? 40 : 150) : 0;
        const budget = lang === "ja" ? 165 : 320;
        expect(above + box, `${at}: ${above} characters (+${box} for the code box) above the button`).toBeLessThanOrEqual(budget);
      }
    });

    it(`${lang}: typography a native reader expects`, () => {
      for (const kind of SAMPLE_KINDS) {
        const m = sampleEmailFor(kind, lang);
        const at = `${lang} ${kind}`;
        // "e-mail", "E-Mail", "e-posta" never break at their hyphen.
        expect(m.html.replace(/<span style="white-space:nowrap">[eE]-[\p{L}]+<\/span>/gu, ""), at).not.toMatch(/(^|[\s>(„«"])[eE]-\p{L}/u);
        const text = visible(m.html);
        if (lang === "fr") {
          // A no-break space before : ; ? ! (and never none), outside URLs and times.
          expect(text.replace(/https?:\/\/\S+/g, ""), at).not.toMatch(/[^ \d\s][:;?!](\s|$)/);
          expect(text, at).not.toMatch(/ [:;?!](\s|$)/);
          expect(text, at).not.toMatch(/« | »/);
          // The plain-text part keeps plain spaces, but never none ("enregistré: de", "Valider et partager: https://…").
          expect(m.text.replace(/https?:\/\/\S+/g, ""), `${at} text`).not.toMatch(/[^ \d\s][:;?!](\s|$)/);
        }
        // Polish: no line can end on a one-letter word.
        if (lang === "pl") expect(text, at).not.toMatch(/(^|[\s(„])[aiouwzAIOUWZ] /);
        // "Dodo Payments" stays on one line.
        expect(text, at).not.toContain("Dodo Payments");
      }
    });
  }

  it("dates keep their day and month together, in every language", () => {
    for (const lang of LOCALES) {
      for (const m of [
        sampleEmailFor("plan-cancelled", lang),
        sampleEmailFor("retention-14", lang),
        cancelledEmail({ language: lang, clinicName: "Smile", endsAt: new Date("2026-12-10T12:00:00Z"), timeZone: "UTC", country: "US", appUrl: "https://dentvideo.com/app" }),
      ]) {
        const text = visible(m.html);
        expect(text, lang).not.toMatch(/\b\d{1,2}\.? (de )?\p{L}{3,} \d{4}/u);
        // Japanese breaks anywhere, so a date is one unbreakable piece ("プランは2026年12 / 月10日に…" in a headline).
        if (lang === "ja") {
          const body = m.html.replace(/<head>[\s\S]*?<\/head>/, "").replace(/<div class="dv-pre"[\s\S]*?<\/div>/, "").replace(/<!--[\s\S]*?-->/g, "");
          expect(body.replace(/<span style="white-space:nowrap">[^<]*<\/span>/g, ""), lang).not.toMatch(/\d{4}年\d{1,2}月|\d{1,2}月\d{1,2}日/);
        }
      }
    }
    const ja = cancelledEmail({ language: "ja", clinicName: "Smile", endsAt: new Date("2026-12-10T12:00:00Z"), timeZone: "UTC", appUrl: "https://dentvideo.com/app" }).html;
    expect(ja).toMatch(/<h1[^>]*>[^<]*<span style="white-space:nowrap">2026年12月10日<\/span>/);
    expect(typeset("en", "until 10 December 2026")).toBe("until 10 December 2026");
    expect(typeset("en", "until December 10, 2026")).toBe("until December 10, 2026");
    expect(typeset("de", "bis zum 10. Dezember 2026")).toBe("bis zum 10. Dezember 2026");
    expect(typeset("es", "el 10 de diciembre de 2026")).toBe("el 10 de diciembre de 2026");
    expect(typeset("pl", "do 10 grudnia 2026 i w tym")).toBe("do 10 grudnia 2026 i w tym");
    expect(typeset("fr", "enregistré: de courtes vidéos ? « Publier »")).toBe("enregistré : de courtes vidéos ? « Publier »");
    // Never inside a URL or a time.
    expect(typeset("fr", "https://dentvideo.com/fr/help?x=1 à 19:30")).toBe("https://dentvideo.com/fr/help?x=1 à 19:30");
  });

  it("where the client can, body text never ends a paragraph on one short word (text-wrap: pretty, as on the site)", () => {
    for (const kind of SAMPLE_KINDS) expect(sampleEmailFor(kind, "en").html, kind).toContain(".dv-card{text-wrap:pretty}");
    // A Japanese headline breaks between phrases, not inside a word ("よくい / ただく").
    expect(sampleEmailFor("objections", "ja").html).toContain(".dv-h1{word-break:auto-phrase}");
  });

  it("the unsubscribe link is one piece (\"配/信停止\" broke over two lines)", () => {
    for (const lang of LOCALES) {
      const html = sampleEmailFor("monthly", lang).html;
      expect(html, lang).toMatch(/<a href="https:\/\/dentvideo\.com\/api\/dentvideo\/unsubscribe[^"]*" class="dv-muted" style="[^"]*white-space:nowrap">/);
    }
  });

  it("a headline starts with a capital (French months are lower case)", () => {
    const m = sampleEmailFor("monthly", "fr");
    expect(/<h1[^>]*>([^<]*)</.exec(m.html)![1]).toMatch(/^Octobre 2026/);
    expect(m.text).toMatch(/^Octobre 2026/);
  });
});

describe("the ready email", () => {
  const base = { kind: "week" as const, clinicName: "Smile", appUrl: "https://dentvideo.com/app" };

  it("counts read right for one video in every language (never '1 new videos', '1 marcados')", () => {
    const one: Record<string, string> = {
      en: "1 new video is ready for your review",
      de: "1 neues Video wartet auf Ihre Freigabe",
      es: "1 vídeo nuevo espera tu revisión",
      fr: "1 nouvelle vidéo attend votre validation",
    };
    for (const [lang, subject] of Object.entries(one)) expect(readyEmail({ ...base, language: lang, counts: { ready: 1, flagged: 0 } })!.subject, lang).toBe(subject);
    expect(readyEmail({ ...base, kind: "recording", language: "en", counts: { ready: 1, flagged: 0 } })!.subject).toBe("1 clip from your recording is ready");
    const es = readyEmail({ ...base, language: "es", counts: { ready: 1, flagged: 1 } })!.text;
    expect(es).toContain("1 listo para aprobar");
    expect(es).toContain("1 marcado para un vistazo rápido");
    expect(readyEmail({ ...base, language: "fr", counts: { ready: 1, flagged: 0 } })!.text).toContain("1 prête à valider");
    // Two or more: the plural, as before.
    expect(readyEmail({ ...base, language: "en", counts: { ready: 4, flagged: 1 } })!.subject).toBe("5 new videos are ready for your review");
  });

  it("a Practice week lists all seven videos and names its second-language versions, in the reader's language", () => {
    for (const lang of LOCALES) {
      const m = sampleEmailFor("ready-practice", lang);
      expect(m.html.match(/class="dv-chip"/g)?.length, lang).toBe(7);
      const second = lang === "es" ? "de" : "es";
      expect(m.text, lang).toContain(languageName(lang, second));
      expect(m.text, lang).toMatch(/7/);
    }
    expect(sampleEmailFor("ready-practice", "en").text).toContain("7 Spanish versions, to approve in the app");
    expect(sampleEmailFor("ready-practice", "de").text).toContain("7 Fassungen auf Spanisch, zur Freigabe in der App");
    expect(sampleEmailFor("ready-practice", "ja").text).toContain("スペイン語版：7本");
    // No versions, no line; a recording never has one.
    expect(sampleEmailFor("ready", "en").text).not.toContain("versions");
    expect(readyEmail({ ...base, kind: "recording", language: "en", counts: { ready: 2, flagged: 0 }, versions: { count: 2, language: "es" } })!.text).not.toContain("Spanish");
  });

  it("the Japanese inbox line uses Japanese punctuation", () => {
    const pre = preheaderOf(sampleEmailFor("ready", "ja").html);
    expect(pre).toBe("承認待ち：4本、要確認：1本（理由を表示しています）。院長先生が承認されるまで、何も公開されません。");
  });

  it("the help-center question sits on its own line, so it never breaks inside a word", () => {
    for (const lang of LOCALES) expect(sampleEmailFor("ready", lang).html, lang).toMatch(/<br><a href="https:\/\/dentvideo\.com\/(?:[a-z]{2}\/)?help#approve"/);
    // The help center itself is linked by the line's own words, not "…help center: Help center".
    const welcome = sampleEmailFor("welcome", "en");
    expect(welcome.text).toContain("Step-by-step answers in our help center: https://dentvideo.com/help");
    expect(welcome.text).not.toMatch(/help center: Help center/i);
  });

  it("the delay notice has nothing to do and says so: no button", () => {
    const m = delayEmail({ kind: "late", queued: true, clinicName: "Smile", language: "en" });
    expect(primaryHref(m.html)).toBeUndefined();
  });
});

describe("the sign-up code email: a way back into the setup", () => {
  it("every language has 'Continue your setup', absolute https, to /start in sign-in mode in its own language", () => {
    for (const lang of LOCALES) {
      const m = codeEmail({ language: lang, code: "482913", base: "https://dentvideo.com" });
      const url = `https://dentvideo.com/start?mode=signin&amp;lang=${lang}`;
      expect(primaryHref(m.html), lang).toBe(url);
      expect(visible(m.html), lang).toContain(CODE_EMAIL_RESUME[lang].button);
      expect(m.text, lang).toContain(`https://dentvideo.com/start?mode=signin&lang=${lang}`);
      expect(m.text, lang).toContain(CODE_EMAIL_RESUME[lang].line);
      // The code stays the first thing: above the link.
      expect(m.html.indexOf("482 913"), lang).toBeLessThan(m.html.indexOf('class="dv-btnc"'));
      // The button right under the code (on a phone's first screen, email-fold.test.ts); the line that explains it follows.
      const line = m.html.indexOf(typeset(lang, CODE_EMAIL_RESUME[lang].line).replace(/&/g, "&amp;").slice(0, 12));
      expect(line, lang).toBeGreaterThan(m.html.indexOf('class="dv-btnc"'));
    }
  });

  it("never a relative or plain-http link, whatever the configured base", () => {
    for (const base of ["https://dentvideo.com/", "/dentvideo", "http://localhost:3000/dentvideo", ""]) {
      const href = primaryHref(codeEmail({ language: "de", code: "123456", base }).html)!;
      expect(href, base).toMatch(/^https:\/\/[^/]+\/(?:[^?]*\/)?start\?mode=signin&amp;lang=de$/);
    }
    // Italian and Portuguese visitors get the English email, and the English page.
    expect(primaryHref(codeEmail({ language: "it", code: "123456" }).html)).toBe("https://dentvideo.com/start?mode=signin&amp;lang=en");
  });

  it("adds no new recipient and no reminder: still one transactional email, no unsubscribe", () => {
    const m = codeEmail({ language: "en", code: "482913", base: "https://dentvideo.com" });
    expect(m.html).not.toContain("unsubscribe");
    expect(m.subject).toBe("Your DentVideo verification code: 482913");
  });
});

describe("the not-posted nudge", () => {
  it("says 'In your library this week' once, and each line reads right for 1", () => {
    for (const lang of LOCALES) {
      const c = LIFECYCLE_COPY[lang].notPosted;
      const m = notPostedEmail({ language: lang, clinicName: "Smile", url: "https://dentvideo.com/app", unsubscribeUrl: "https://dentvideo.com/api/dentvideo/unsubscribe?t=x", approved: 1, pending: 1 });
      expect(m.text.split(c.lead.replace(/[\s\u00a0]*[:：]\s*$/, "")).length - 1, lang).toBe(1);
      expect(c.approved, lang).not.toContain(c.lead.replace(/[:：]\s*$/, ""));
    }
    const es = notPostedEmail({ language: "es", clinicName: "Smile", url: "https://dentvideo.com/app", unsubscribeUrl: "https://dentvideo.com/u", approved: 1, pending: 1 }).text;
    expect(es).not.toMatch(/\b1 (aprobados|esperan)\b/);
  });
});

describe("the retention notices", () => {
  it("fit a phone's inbox (at most 50 characters) in every language, whatever the month", () => {
    for (const lang of LOCALES) {
      for (const country of [null, "US"]) {
        for (let month = 0; month < 12; month++) {
          // The 28th: two digits, in every month (the longest dates: "28 de septiembre de 2027", "28 października 2027").
          const deleteOn = new Date(Date.UTC(2027, month, 28, 12));
          for (const days of [14, 1] as const) {
            const m = retentionEmail({ language: lang, clinicName: "Smile", days, endedAt: new Date("2026-12-10T12:00:00Z"), deleteOn, country, appUrl: "https://dentvideo.com/app" });
            expect([...m.subject].length, `${lang} ${days}: ${m.subject}`).toBeLessThanOrEqual(50);
          }
        }
      }
    }
    // The sender is "DentVideo": the subject says what happens, not who we are.
    expect(retentionEmail({ language: "en", clinicName: "Smile", days: 14, endedAt: new Date("2026-12-10T12:00:00Z"), deleteOn: new Date("2027-09-28T12:00:00Z"), appUrl: "https://dentvideo.com/app" }).subject).toBe("Your videos will be deleted on 28 September 2027");
  });
});

describe("the ready email's action comes before the versions, a short week's line and the videos", () => {
  it("in every language: what is waiting, the action, then the rest", () => {
    for (const lang of LOCALES) {
      for (const kind of ["ready-practice", "ready-short", "ready-first"] as const) {
        const html = sampleEmailFor(kind, lang).html.replace(/<!--[\s\S]*?-->/g, "");
        const button = html.indexOf('class="dv-btnc"');
        const at = `${lang} ${kind}`;
        // The summary list (what is waiting) sits above the action.
        expect(html.indexOf("&#8226;"), at).toBeLessThan(button);
        // The per-video list comes after it.
        expect(html.indexOf('class="dv-chip"'), at).toBeGreaterThan(button);
      }
    }
  });

  it("the versions line and the short-week line follow the button, before the video list (English, read directly)", () => {
    const practice = sampleEmailFor("ready-practice", "en").html;
    const b = practice.indexOf('class="dv-btnc"');
    const v = practice.indexOf("Spanish versions, to approve in the app");
    expect(v).toBeGreaterThan(b);
    expect(v).toBeLessThan(practice.indexOf('class="dv-chip"'));
    const short = sampleEmailFor("ready-short", "en").html;
    const sb = short.indexOf('class="dv-btnc"');
    const line = short.indexOf("did not pass our checks");
    expect(line).toBeGreaterThan(sb);
    expect(line).toBeLessThan(short.indexOf('class="dv-chip"'));
  });
});

describe("the layout's action placement", () => {
  it("buttonAfter puts the action after that block, the details after it, in the HTML and in the text part", () => {
    const m = renderEmail({
      lang: "en",
      subject: "S",
      preheader: "Preheader words",
      blocks: [
        { kind: "p", text: "Summary first." },
        { kind: "p", text: "Details after." },
      ],
      button: { label: "Act", url: "https://dentvideo.com/app" },
      buttonAfter: 0,
      footer: "F",
    });
    expect(m.html.indexOf("Summary first.")).toBeLessThan(m.html.indexOf('class="dv-btnc"'));
    expect(m.html.indexOf('class="dv-btnc"')).toBeLessThan(m.html.indexOf("Details after."));
    expect(m.text.indexOf("Act: https://dentvideo.com/app")).toBeLessThan(m.text.indexOf("Details after."));
    // The written-out link for a client that cannot open the button comes after the details.
    expect(m.html.indexOf("Details after.")).toBeLessThan(m.html.indexOf("Button not working?"));
  });
});
