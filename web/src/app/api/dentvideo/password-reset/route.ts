import { NextResponse } from "next/server";
import { z } from "zod";
import { dvAdmin } from "@/lib/dentvid/supabase";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { appText } from "@/content/dentvideo-app";
import { asLocale } from "@/lib/dentvid/locale";
import { dvUrl } from "@/lib/dentvid/host";
import { LIMITS, clientIp } from "@/lib/rate-limit";
import { rateLimited } from "@/lib/rate-limit-server";
import { sendEmail } from "@/lib/dentvid/email";
import { resetEmail } from "@/lib/dentvid/reset-email";
import { verifyText } from "@/content/dentvideo-auth";

// POST /api/dentvideo/password-reset — email a "choose a new password" link.
//
// Liman's own mailer is not set up for DentVideo (it hosts other apps), so the
// recovery token comes from the admin API and the email goes out through
// Resend in the clinic's language. The link opens /reset, which exchanges the
// token for a session in the browser. The answer is the same whether or not
// the account exists, so the form can't be used to discover who has one.
// Only a provider failure differs (503): the auth admin API down, or Resend
// refusing the mail. The second can only happen for an existing account, a
// narrow leak accepted on purpose: telling a clinic "the link is on its way"
// when it is not was the worse failure (docs/SECURITY.md, 2026-11-30).
//
// An account another app made with the same address (Liman is shared) gets
// the link too: opening it from that mailbox proves the address is theirs,
// and the exchange then adds DentVideo to the account (lib/dentvid/join).

const Body = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  locale: z.string().max(8).optional(),
});

const MIN = 60;

export async function POST(req: Request) {
  const raw = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  // Errors ("too many attempts") in the form's language; the form shows them.
  const asked = asLocale(typeof raw?.locale === "string" ? raw.locale : null);
  const err = asked ? appText(asked).errors : await dvErrors();
  const ip = clientIp(req.headers);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: err.badSignup }, { status: 400 });
  const { email } = parsed.data;
  const language = asked ?? "en";

  const limited = await rateLimited(
    [
      { key: `rl:reset:ip:${ip}`, rule: { limit: 5, windowSec: 60 * MIN } },
      { key: `rl:reset:email:${email}`, rule: LIMITS.resetEmail },
      { key: `rl:reset:emailday:${email}`, rule: LIMITS.resetEmailDay },
      { key: "rl:reset:global", rule: { limit: 200, windowSec: 60 * MIN } },
    ],
    () => err.tooMany,
  );
  if (limited) return limited;

  // "The link is on its way" only when it is. No account behind the address is the same
  // 200 as a sent link (no enumeration); a provider failure (Liman auth, Resend) is a 503,
  // which the web form and the app show as "try again" instead of a link that never comes.
  const unavailable = () => NextResponse.json({ error: verifyText(language).failed }, { status: 503 });
  try {
    const { data, error } = await dvAdmin().auth.admin.generateLink({ type: "recovery", email });
    if (error) {
      if (noSuchUser(error)) return NextResponse.json({ ok: true });
      console.error("[dentvideo reset] recovery link failed", error.message);
      return unavailable();
    }
    if (!data?.user) return NextResponse.json({ ok: true });
    const hashed = data.properties?.hashed_token;
    if (!hashed) {
      console.error("[dentvideo reset] recovery link came back without a token");
      return unavailable();
    }
    const link = dvUrl(`/dentvideo/reset?token_hash=${encodeURIComponent(hashed)}&lang=${encodeURIComponent(language)}`);
    if (!(await sendEmail(email, resetEmail({ language, link })))) {
      console.error("[dentvideo reset] email not sent");
      return unavailable();
    }
  } catch (e) {
    console.error("[dentvideo reset] failed", (e as Error).message);
    return unavailable();
  }
  return NextResponse.json({ ok: true });
}

/** GoTrue's answer for an address with no login (404 user_not_found). */
const noSuchUser = (e: { status?: number; code?: string; message?: string }) =>
  e.status === 404 || e.code === "user_not_found" || /not.?found/i.test(e.message ?? "");
