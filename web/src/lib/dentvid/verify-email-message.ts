import { fmtAuth, verifyText, VERIFY_COPY } from "@/content/dentvideo-auth";
import { CODE_EMAIL_RESUME, resumeSetupUrl } from "@/content/dentvideo-code-email";
import type { Locale } from "@/content/dentvideo-locales";
import { renderEmail, type Rendered } from "./email-layout";

/**
 * The "here is your 6-digit code" email, in the visitor's language, in the
 * shared template (email-layout.ts). The code stays left to right in Arabic.
 *
 * It goes out the moment the account is made, so it is also the way back for
 * a dentist who stopped before the clinic step: "Continue your setup" opens
 * /start in sign-in mode on any device, which lands on the step the clinic
 * reached (content/dentvideo-code-email.ts). `base` is the public DentVideo
 * address (lifecycleConfig().base); the link is always absolute https.
 */
export function codeEmail(args: { language: string; code: string; base?: string }): Rendered {
  const lang = Object.hasOwn(VERIFY_COPY, args.language) ? args.language : "en";
  const c = verifyText(lang).email;
  const resume = CODE_EMAIL_RESUME[lang as Locale];
  const subject = fmtAuth(c.subject, { code: args.code });
  const spaced = `${args.code.slice(0, 3)} ${args.code.slice(3)}`;
  return renderEmail({
    lang,
    subject,
    // Not the body: in German and Polish it continues the greeting in lower case.
    preheader: c.expires,
    title: c.title,
    hello: c.hello,
    blocks: [
      { kind: "p", text: c.body },
      // How long it works sits with the code itself; the "not you?" line stays quiet underneath.
      { kind: "code", code: spaced, note: c.expires },
      { kind: "p", text: resume.line },
      { kind: "p", text: c.ignore, muted: true },
    ],
    button: { label: resume.button, url: resumeSetupUrl(args.base ?? "https://dentvideo.com", lang) },
    // Right under the code, on a phone's first screen in every language (email-fold.test.ts); the
    // "Not finished yet?" line that explains it follows, then the "not you?" line.
    buttonAfter: 1,
    footer: c.footer,
  });
}
