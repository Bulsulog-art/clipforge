import { describe, expect, it } from "vitest";
import { PRACTICE_WEEK_VIDEOS } from "./entitlements";
import { LIFECYCLE_COPY, LIFECYCLE_LANGUAGES, lifecycleText } from "@/content/dentvideo-lifecycle";
import { LOCALES } from "@/content/dentvideo";
import { appLabels, money, monthLabel, notPostedEmail, objectionsEmail, sampleEmail, startEmail, unsubscribePage, welcomeEmail } from "./lifecycle-email";
import { lowestMonthlyFor, lowestMonthlyUsd, renderNudge, SEQUENCE, type ClinicForMail, type NudgeKind } from "./lifecycle";
import { APP_TEXT } from "@/content/dentvideo-app";
import type { Locale } from "@/content/dentvideo";
import { DV_PRICES_USD } from "./billing";
import { SAMPLE_KINDS, sampleEmailFor } from "./email-samples";
import { EMAIL_LANGUAGES } from "./email";

/** Every leaf string with its path, e.g. "offer.terms" or "welcome.steps.2.body". */
function leaves(o: unknown, path = ""): [string, string][] {
  if (typeof o === "string") return [[path, o]];
  if (Array.isArray(o)) return o.flatMap((v, i) => leaves(v, `${path}.${i}`));
  if (o && typeof o === "object") return Object.entries(o).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  return [];
}
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const en = new Map(leaves(LIFECYCLE_COPY.en));

describe("lifecycle copy parity", () => {
  it("covers exactly the site's eight languages", () => {
    expect([...LIFECYCLE_LANGUAGES].sort()).toEqual([...LOCALES].sort());
    expect(LOCALES).toHaveLength(8);
  });

  for (const lang of LIFECYCLE_LANGUAGES) {
    it(`${lang}: same structure and placeholders as English, nothing empty`, () => {
      const mine = new Map(leaves(LIFECYCLE_COPY[lang]));
      expect([...mine.keys()]).toEqual([...en.keys()]);
      for (const [k, v] of mine) {
        expect(v.trim(), `${lang}.${k}`).not.toBe("");
        expect(placeholders(v), `${lang}.${k}`).toEqual(placeholders(en.get(k)!));
      }
    });
  }

  it("is really translated: no non-English language reuses an English sentence", () => {
    for (const lang of LIFECYCLE_LANGUAGES.filter((l) => l !== "en")) {
      for (const [k, v] of leaves(LIFECYCLE_COPY[lang])) {
        if (v.length > 12) expect(v, `${lang}.${k}`).not.toBe(en.get(k));
      }
    }
  });

  it("makes no promises it cannot keep (guarantees, painless, patient numbers, fake urgency)", () => {
    const banned = [
      /guarant/i, /painless/i, /garanti/i, /schmerzfrei/i, /sin dolor/i, /indolore/i, /ağrısız/i, /bezbol/i, /痛みのない/, /保証/, /بدون ألم/, /مضمون/, /ضمان/,
      /more patients/i, /new patients/i, /mehr Patienten/i, /más pacientes/i, /plus de patients/i, /daha fazla hasta/i, /więcej pacjentów/i, /患者さんが増/, /مرضى أكثر|مزيد من المرضى/,
      /only \d+ left/i, /hurry/i, /last chance/i, /expires (today|tonight)/i, /\b\d+ spots?\b/i, /ends (today|tonight|soon)/i, /\bact now\b/i,
      /letzte chance/i, /última oportunidad/i, /dernière chance/i, /son fırsat/i, /ostatnia szansa/i, /今だけ/, /本日限り/, /الفرصة الأخيرة/,
    ];
    for (const lang of LIFECYCLE_LANGUAGES) for (const [k, v] of leaves(LIFECYCLE_COPY[lang])) for (const b of banned) expect(v, `${lang}.${k}`).not.toMatch(b);
  });

  it("no founding offer, discount code or seat count anywhere in the lifecycle copy", () => {
    for (const lang of LIFECYCLE_LANGUAGES) {
      expect(Object.keys(LIFECYCLE_COPY[lang]), lang).not.toContain("offer");
      for (const [k, v] of leaves(LIFECYCLE_COPY[lang])) {
        expect(v, `${lang}.${k}`).not.toMatch(/KURUCU|\{(code|left|clinics|months|then)\}|founding|\bGründungs|fundador|kurucu|fondateur|創業|先行導入|المؤسسين|założyciel/i);
      }
    }
  });

  it("falls back to English for languages without copy (it, pt)", () => {
    expect(lifecycleText("it").lang).toBe("en");
    expect(lifecycleText(undefined).lang).toBe("en");
    expect(lifecycleText("ja").lang).toBe("ja");
  });
});

describe("every email, every language", () => {
  const langs = [...new Set([...LOCALES, ...EMAIL_LANGUAGES])];

  for (const lang of langs) {
    it(`${lang}: all ${SAMPLE_KINDS.length} emails render completely, accessibly, in the right direction`, () => {
      for (const kind of SAMPLE_KINDS) {
        const m = sampleEmailFor(kind, lang);
        const at = `${lang} ${kind}`;
        for (const part of [m.subject, m.html, m.text]) expect(part, at).not.toMatch(/\{\w+\}|undefined|NaN|\[object/);
        expect(m.subject.length, at).toBeLessThanOrEqual(90);
        expect(m.subject.trim(), at).not.toBe("");
        // Language and direction: Arabic flips, the brand and links stay LTR.
        const shown = (LOCALES as readonly string[]).includes(lang) || ["ready", "ready-recording", "ready-practice"].includes(kind) ? lang : "en";
        expect(m.html, at).toContain(`<html lang="${shown}" dir="${shown === "ar" ? "rtl" : "ltr"}"`);
        expect(m.html, at).toContain('<span dir="ltr"');
        // Preheader, title, dark mode, mobile, accessible tables.
        expect(m.html, at).toMatch(/class="dv-pre" aria-hidden="true" style="display:none/);
        expect(m.html, at).toContain(`<title>`);
        expect(m.html, at).toContain('name="color-scheme" content="light dark"');
        expect(m.html, at).toContain("@media (prefers-color-scheme:dark)");
        expect(m.html, at).toContain("@media (max-width:600px)");
        expect(m.html, at).toContain('role="presentation"');
        expect(m.html.match(/<h1/g)?.length ?? 0, at).toBeLessThanOrEqual(1);
        for (const img of m.html.match(/<img [^>]*>/g) ?? []) expect(img, at).toMatch(/ alt="[^"]*"/);
        // Every link goes to dentvideo.com (or our own mailto).
        for (const [, href] of m.html.matchAll(/href="([^"]+)"/g)) expect(href, at).toMatch(/^(https:\/\/dentvideo\.com\/|mailto:hello@dentvideo\.com)/);
        for (const url of m.text.match(/https?:\/\/\S+/g) ?? []) expect(url, at).toMatch(/^https:\/\/dentvideo\.com\//);
        // Plain-text part: no markup.
        expect(m.text, at).not.toMatch(/<[a-z][^>]*>/i);
      }
    });
  }

  it("marketing mail carries unsubscribe and the postal address; transactional mail does not unsubscribe", () => {
    for (const lang of LOCALES) {
      for (const kind of ["start", "sample", "objections", "not-posted", "monthly"] as const) {
        const m = sampleEmailFor(kind, lang);
        expect(m.html, `${lang} ${kind}`).toContain("/api/dentvideo/unsubscribe?t=");
        expect(m.text, `${lang} ${kind}`).toContain("/api/dentvideo/unsubscribe?t=");
        expect(m.text, `${lang} ${kind}`).toContain("Neznanih Junaka 60");
      }
      for (const kind of ["code", "reset", "welcome", "ready", "payment-failed", "payment-hold"] as const) {
        expect(sampleEmailFor(kind, lang).html, `${lang} ${kind}`).not.toContain("unsubscribe");
      }
    }
  });

  it("inbox-ready: subject at most 50 characters, a preheader that adds something, no shorteners, mostly text", () => {
    for (const lang of LOCALES) {
      for (const kind of SAMPLE_KINDS) {
        const m = sampleEmailFor(kind, lang);
        const at = `${lang} ${kind}`;
        expect([...m.subject].length, `${at}: ${m.subject}`).toBeLessThanOrEqual(50);
        expect(m.subject, at).not.toMatch(/!{2,}|\bfree\b|\bURGENT\b|^\s*(RE|FW):/i);
        const pre = /class="dv-pre"[^>]*>([^<]*?)(?:&#847;|<)/.exec(m.html)?.[1]?.trim() ?? "";
        expect(pre.length, at).toBeGreaterThan(10);
        expect(pre, at).not.toBe(m.subject);
        for (const [, href] of m.html.matchAll(/href="([^"]+)"/g)) expect(href, at).not.toMatch(/bit\.ly|tinyurl|t\.co\/|goo\.gl|ow\.ly|rebrand\.ly|lnkd\.in/);
        // Images are a handful of posters at most; the words carry the message (and survive images off).
        // A Practice week has seven videos: the mark and one poster each.
        const imgs = m.html.match(/<img /g)?.length ?? 0;
        expect(imgs, at).toBeLessThanOrEqual(kind === "ready-practice" ? 1 + PRACTICE_WEEK_VIDEOS : 6);
        expect(m.text.length, at).toBeGreaterThan(200 + imgs * 60);
        // Every email says how to reach a person.
        expect(m.text, at).toContain("hello@dentvideo.com");
      }
    }
  });

  it("the welcome says what happens next: first videos timing, review and approve, posting, Mondays, how to reach us", () => {
    for (const lang of LOCALES) {
      const m = sampleEmailFor("welcome", lang);
      const w = LIFECYCLE_COPY[lang].welcome;
      expect(w.steps, lang).toHaveLength(4);
      // The honest promise: usually within an hour (it was "about 15 minutes").
      expect(w.steps[0].body, lang).toMatch(/within an hour|innerhalb einer Stunde|höchstens eine Stunde|menos de una hora|bir saat içinde|moins d'une heure|1時間以内|خلال ساعة|w ciągu godziny|mniej niż godzinę/);
      expect(w.steps[0].body, lang).not.toMatch(/15/);
      expect(w.help, lang).toContain("{email}");
      expect(m.text, lang).toContain("hello@dentvideo.com");
      expect(m.text, lang).toContain("https://dentvideo.com/app");
      expect(m.subject, lang).not.toContain("Smile & Co"); // short, never cut off by a long clinic name
    }
    expect(sampleEmailFor("welcome", "en").text).toMatch(/software-assisted check[\s\S]*approve[\s\S]*Tap “Post it” on an approved video[\s\S]*Monday/);
  });

  it("the ready email lets the dentist act in one tap: a per-video action and an approve-all button", () => {
    for (const lang of LOCALES) {
      const m = sampleEmailFor("ready", lang);
      expect(m.html, lang).toMatch(/class="dv-chip"/);
      expect(m.html, lang).toMatch(/class="dv-btn2"[\s\S]*\/api\/dentvideo\/approve\?t=/);
    }
  });

  it("each email has at most one primary button", () => {
    for (const kind of SAMPLE_KINDS) expect(sampleEmailFor(kind, "en").html.match(/class="dv-btnc" bgcolor/g)?.length ?? 0, kind).toBeLessThanOrEqual(1);
  });
});

describe("activation emails", () => {
  const unsub = "https://dentvideo.com/api/dentvideo/unsubscribe?t=x.y";

  it("takes the starting price from pricing.ts, never hard-coded, in the clinic's billing currency: Starter's", () => {
    expect(lowestMonthlyUsd()).toBe(DV_PRICES_USD.starter.month);
    expect(lowestMonthlyUsd()).toBe(49);
    expect(lowestMonthlyFor("US")).toEqual({ currency: "USD", amount: 49 });
    expect(lowestMonthlyFor(null)).toEqual({ currency: "USD", amount: 49 });
    expect(lowestMonthlyFor("DE")).toEqual({ currency: "EUR", amount: 49 });
    expect(lowestMonthlyFor("TR")).toEqual({ currency: "TRY", amount: 1490 });
  });

  it("day 0 links to the preview; the clinic name is escaped", () => {
    const m = startEmail({ language: "en", clinicName: "Smile & <Co>", url: "https://dentvideo.com/start?step=preview&lang=en", unsubscribeUrl: unsub });
    expect(m.subject).toBe("Your clinic's video preview is saved");
    expect(m.html).toContain('href="https://dentvideo.com/start?step=preview&amp;lang=en"');
    expect(m.html).toContain("Smile &amp; &lt;Co&gt;");
    expect(m.html).not.toContain("<Co>");
  });

  it("day 1 lists the clinic's own preview videos", () => {
    const m = sampleEmail({ language: "de", clinicName: "Praxis Mitte", url: "https://dentvideo.com/start?step=preview&lang=de", unsubscribeUrl: unsub, titles: ["Implantate erklärt", "Bleaching-Mythen"] });
    expect(m.text).toContain("• Implantate erklärt");
    expect(m.text).toContain("Praxis Mitte");
    // Without titles it still reads well: no dangling "these are the videos:" line.
    const none = sampleEmail({ language: "en", clinicName: "A", url: "https://dentvideo.com/x", unsubscribeUrl: unsub, titles: [] });
    expect(none.text).not.toContain("These are the videos");
  });

  it("day 3 answers three objections with the real starting price", () => {
    for (const lang of LOCALES) {
      const m = objectionsEmail({ language: lang, clinicName: "A", url: "https://dentvideo.com/start?step=plan", unsubscribeUrl: unsub, from: { currency: "USD", amount: 59 } });
      expect(LIFECYCLE_COPY[lang].objections.qa, lang).toHaveLength(3);
      expect(m.text, lang).toContain(money(lang, { currency: "USD", amount: 59 }));
      const tl = objectionsEmail({ language: lang, clinicName: "A", url: "https://dentvideo.com/start?step=plan", unsubscribeUrl: unsub, from: { currency: "TRY", amount: 1490 } });
      expect(tl.text, lang).toContain("1.490 TL");
    }
  });

  it("there is no day-7 offer email any more", () => {
    expect(SAMPLE_KINDS as readonly string[]).not.toContain("offer");
    for (const lang of LOCALES) {
      const m = sampleEmailFor("objections", lang);
      expect(m.text, lang).toContain(money(lang, lowestMonthlyFor(lang === "tr" ? "TR" : lang === "de" ? "DE" : null)));
      expect(m.text, lang).not.toMatch(/KURUCU|\b29\b|\b149\b|4[.,]490|990/);
    }
  });

  it("the welcome is transactional and links the library", () => {
    const m = welcomeEmail({ language: "ar", clinicName: "عيادة أسنان تجريبية", appUrl: "https://dentvideo.com/app" });
    expect(m.html).toContain('dir="rtl"');
    expect(m.html).toContain("mailto:hello@dentvideo.com");
    expect(m.html).not.toContain("unsubscribe");
  });

  it("month names come out in the reader's language", () => {
    expect(monthLabel("en", 2026, 10)).toBe("October 2026");
    expect(monthLabel("de", 2026, 10)).toBe("Oktober 2026");
    expect(monthLabel("tr", 2026, 10)).toBe("Ekim 2026");
    expect(monthLabel("ar", 2026, 10)).toMatch(/2026/);
  });

  it("unsubscribe page in each state, and it says what still arrives", () => {
    expect(unsubscribePage({ language: "ar", state: "done", homeUrl: "https://dentvideo.com" })).toContain('dir="rtl"');
    expect(unsubscribePage({ language: "de", state: "done", homeUrl: "https://dentvideo.com" })).toContain("Erledigt");
    expect(unsubscribePage({ language: "en", state: "confirm", homeUrl: "https://dentvideo.com", action: "/x" })).toContain("ready videos still arrive");
    expect(unsubscribePage({ language: "en", state: "invalid", homeUrl: "https://dentvideo.com" })).toContain("mailto:hello@dentvideo.com");
  });
});

describe("every email looks and signs like DentVideo", () => {
  it("each kind in each site language: the DentVideo mark, the serif headline, signed by the DentVideo team, the operator in the footer, no clinic restyling", () => {
    for (const lang of LOCALES) {
      for (const kind of SAMPLE_KINDS) {
        const m = sampleEmailFor(kind, lang);
        const at = `${lang} ${kind}`;
        expect(m.html, at).toContain('src="https://dentvideo.com/dentvideo/email/mark.png" alt="DentVideo"');
        expect(m.html, at).toMatch(/<h1 class="dv-ink dv-h1"/);
        expect(m.text.replace(/’/g, "'"), at).toContain(LIFECYCLE_COPY[lang].signoff);
        expect(m.text, at).toContain('"BLS AI AUTOMATION" DOO PODGORICA');
        expect(m.text, at).toContain("DentVideo · hello@dentvideo.com");
        // The sample clinic's colour (#2E7D6B) never replaces DentVideo teal.
        expect(m.html.toLowerCase(), at).not.toContain("#2e7d6b");
        if (m.html.includes("v:roundrect")) expect(m.html, at).toContain('bgcolor="#0f5c5c"');
      }
    }
  });

  it("the copy DentVideo writes in its emails has no em dashes (the sample captions are generated content, not ours)", () => {
    for (const lang of LOCALES) {
      for (const kind of ["code", "reset", "welcome", "payment-failed", "payment-hold"] as const) {
        expect(sampleEmailFor(kind, lang).text, `${lang} ${kind}`).not.toContain("—");
      }
    }
  });

  it("the verification code is big, spaced and kept left to right, with how long it works next to it", () => {
    for (const lang of LOCALES) {
      const m = sampleEmailFor("code", lang);
      expect(m.html, lang).toMatch(/<span dir="ltr" class="dv-code dv-mark"[^>]*font-size:40px[^>]*>482 913<\/span>/);
      expect(m.subject, lang).toContain("482913");
    }
  });
});

describe("the emails say what the product really does", () => {
  /** Count words, by language, for the activation footer ("at most three short emails"). */
  const COUNT_WORDS: Record<string, Record<number, string>> = {
    en: { 2: "two", 3: "three", 4: "four", 5: "five" },
    de: { 2: "zwei", 3: "drei", 4: "vier", 5: "fünf" },
    es: { 2: "dos", 3: "tres", 4: "cuatro", 5: "cinco" },
    fr: { 2: "deux", 3: "trois", 4: "quatre", 5: "cinq" },
    tr: { 2: "iki", 3: "üç", 4: "dört", 5: "beş" },
    ja: { 2: "2通", 3: "3通", 4: "4通", 5: "5通" },
    ar: { 2: "رسالتين", 3: "ثلاث", 4: "أربع", 5: "خمس" },
    pl: { 2: "dwie", 3: "trzy", 4: "cztery", 5: "pięć" },
  };
  const has = (text: string, word: string) => (/^[\p{Script=Latin}]+$/u.test(word) ? new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, "u").test(text) : text.includes(word));

  it("the activation footer's 'at most N emails' is the number of emails the sequence can send, in every language", () => {
    // The kinds the sequence can still send: SEQUENCE, each rendering an email (the retired day-7 offer renders nothing).
    const clinic: ClinicForMail = { id: "c", owner_id: "o", profile: { name: "A", language: "en" }, plan: "trial", created_at: "2026-11-01T00:00:00Z", email_opt_out_at: null };
    const cfg = { enabled: true, base: "https://dentvideo.com", apiOrigin: "https://dentvideo.com", secret: "s", maxPerRun: 50 };
    const sendable = (["nudge_start", "nudge_preview", "nudge_objections", "nudge_offer"] as NudgeKind[]).filter((k) => renderNudge(cfg, clinic, k, "https://dentvideo.com/u") !== null);
    expect(sendable).toEqual(SEQUENCE.map((s) => s.kind));
    const n = SEQUENCE.length;
    for (const lang of LIFECYCLE_LANGUAGES) {
      const footer = LIFECYCLE_COPY[lang].nudgeFooter;
      const words = COUNT_WORDS[lang];
      expect(words, lang).toBeDefined();
      expect(has(footer, words[n]), `${lang}: ${footer}`).toBe(true);
      for (const [m, w] of Object.entries(words)) if (Number(m) !== n) expect(has(footer, w), `${lang} says ${w}: ${footer}`).toBe(false);
    }
    // And the footer is what the three activation emails carry.
    for (const kind of ["start", "sample", "objections"] as const) expect(sampleEmailFor(kind, "en").text, kind).toContain("at most three short emails");
  });

  it("the welcome, the objections answer and the weekly nudge name the app's real post button, in every language", () => {
    const unsub = "https://dentvideo.com/api/dentvideo/unsubscribe?t=x.y";
    for (const lang of LOCALES) {
      const post = APP_TEXT[lang as Locale].library.review.openPost;
      expect(appLabels(lang).post, lang).toBe(post);
      const welcome = welcomeEmail({ language: lang, clinicName: "A", appUrl: "https://dentvideo.com/app" });
      const objections = objectionsEmail({ language: lang, clinicName: "A", url: "https://dentvideo.com/start?step=plan", unsubscribeUrl: unsub, from: { currency: "USD", amount: 49 } });
      const nudge = notPostedEmail({ language: lang, clinicName: "A", url: "https://dentvideo.com/app", unsubscribeUrl: unsub, approved: 2, pending: 1 });
      for (const [what, m] of [["welcome", welcome], ["objections", objections], ["not posted", nudge]] as const) {
        expect(m.text, `${lang} ${what}`).toContain(post);
        expect(m.text, `${lang} ${what}`).not.toMatch(/\{post\}|\{mark\}/);
      }
    }
    // The old label ("tap Share") is gone from the copy that tells the dentist where to tap.
    const old = /Tap Share|tap Share|„Teilen“|toca Compartir|Paylaş'a dokunun|touchez Partager|toucher Partager|「共有」をタップ|«مشاركة»|„Udostępnij”/;
    for (const lang of LIFECYCLE_LANGUAGES) for (const [k, v] of leaves(LIFECYCLE_COPY[lang])) expect(v, `${lang}.${k}`).not.toMatch(old);
  });

  it("no copy speaks of sharing 'from the app' any more, and the new lines use no dashes as punctuation", () => {
    for (const lang of LIFECYCLE_LANGUAGES) {
      const c = LIFECYCLE_COPY[lang];
      for (const v of [c.monthly.sharedNone, c.monthly.postedLine, c.monthly.posted, c.monthly.preheader, c.monthly.preheaderMadeApproved, c.notPosted.how, c.notPosted.footer, c.nudgeFooter, c.welcome.steps[2].body, c.objections.qa[1].a]) {
        expect(v, lang).not.toMatch(/ [—–] |—/);
      }
      // The two-number preview is its own line in every language, and promises no third number.
      expect(c.monthly.preheaderMadeApproved.trim(), lang).not.toBe("");
      expect(c.monthly.preheaderMadeApproved, lang).not.toBe(c.monthly.preheader);
      if (lang !== "en") expect(c.monthly.preheaderMadeApproved, lang).not.toBe(LIFECYCLE_COPY.en.monthly.preheaderMadeApproved);
    }
    expect(LIFECYCLE_COPY.en.monthly.sharedNone).not.toMatch(/from the app/i);
    expect(LIFECYCLE_COPY.de.monthly.sharedNone).not.toMatch(/Aus der App/);
  });
});

describe("welcome: Practice timing, changes and a weekend payment (journey C1/C3/C4)", () => {
  it("says Practice weeks take longer (no hour figure for it) and names the weekly changes in every language", () => {
    for (const lang of LOCALES) {
      const w = lifecycleText(lang).copy.welcome;
      expect(w.steps[0].body, lang).toMatch(/Practice/);
      // Nothing in the worker bounds a Practice first week, so no "up to two hours" in any language.
      expect(JSON.stringify(w), lang).not.toMatch(/two hours|zwei Stunden|dos horas|iki saat|deux heures|2時間|dwóch godzin|ساعتين/);
      expect(w.steps[1].body, lang).toMatch(/3/);
      expect(w.weekendFirst.body, lang).toContain("{monday}");
      expect(w.weekendFirst.body, lang).toContain("{next}");
    }
  });
  it("a payment on Saturday evening says which Monday and when the next ones come", () => {
    // Saturday 5 Dec 2026, 20:00 UTC: the coming Monday is 7 Dec, the next 14 Dec.
    const sat = welcomeEmail({ language: "en", clinicName: "A", appUrl: "https://dentvideo.com/app", now: new Date("2026-12-05T20:00:00Z") });
    expect(sat.text).toMatch(/week of Monday 7 December/);
    expect(sat.text).toMatch(/Monday 14 December/);
    expect(sat.text).not.toMatch(/\{monday\}|\{next\}/);
    // A Wednesday payment keeps "Today: your first videos".
    const wed = welcomeEmail({ language: "en", clinicName: "A", appUrl: "https://dentvideo.com/app", now: new Date("2026-12-02T10:00:00Z") });
    expect(wed.text).toMatch(/Today: your first videos/);
    expect(wed.text).not.toMatch(/over the weekend/);
    const tr = welcomeEmail({ language: "tr", clinicName: "A", appUrl: "https://dentvideo.com/app", now: new Date("2026-12-06T09:00:00Z") });
    expect(tr.text).toMatch(/7 Aralık pazartesi/);
  });
});
