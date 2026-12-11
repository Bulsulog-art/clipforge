import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { dvAdmin, dvServer } from "@/lib/dentvid/supabase";
import { dvErrors, dvLocale } from "@/lib/dentvid/locale-server";
import { appText } from "@/content/dentvideo-app";
import { authText } from "@/content/dentvideo-auth";
import { passwordTooLong } from "@/lib/dentvid/password";
import { recordEvent } from "@/lib/dentvid/events-server";
import { requestCountry } from "@/lib/dentvid/geo-ip";
import { acceptableClick } from "@/lib/dentvid/ad-conversions";
import { recordSignupClick } from "@/lib/dentvid/ad-conversions-server";
import { validMetaSignal } from "@/lib/dentvid/meta-ads";
import { recordMetaSignup } from "@/lib/dentvid/meta-server";
import { LIMITS, clientIp, networkOf } from "@/lib/rate-limit";
import { limitChecks, rateLimited } from "@/lib/rate-limit-server";
import { botSignup } from "@/lib/dentvid/bot-check";
import { asLocale } from "@/lib/dentvid/locale";
import { sendVerificationCode } from "@/lib/dentvid/verify-email-server";
import { isDentvideoUser, signupAppMetadata } from "@/lib/dentvid/membership";
import { joinDentvideo } from "@/lib/dentvid/join";
import { verifyTurnstile } from "@/lib/dentvid/turnstile";
import { dvUrl } from "@/lib/dentvid/host";
import { sendEmail } from "@/lib/dentvid/email";
import { resetEmail } from "@/lib/dentvid/reset-email";
import { MONITOR_HEADER, isMonitorEmail, monitorAuthorised } from "@/lib/dentvid/monitor-account";
import { dvAnonClient } from "@/lib/dentvid/mobile-auth";
import { tokensOf, type MobileTokens } from "@/lib/dentvid/mobile-session";
import { raiseOwnerAlert } from "@/lib/dentvid/ops-server";
import { alerts, cleanError } from "@/lib/dentvid/ops-alert";
import { isInternalEmail } from "@/lib/dentvid/internal-traffic";
import { markedInternal } from "@/lib/dentvid/internal-request";
import { firstTouchFrom, type FirstTouch } from "@/lib/dentvid/first-touch";

// One sign-up for both front doors: the web form (POST /api/dentvideo/signup,
// session cookie) and the iPhone app (POST /api/dentvideo/mobile/v1/signup,
// tokens in the answer, no cookie). Same account, same brakes, same 6-digit
// code. What differs for the app: there is no Turnstile widget and no hidden
// honeypot field in a native form (the fill-time check and every rate limit
// still apply, plus the app's own hourly ceiling), and the answer carries the
// session tokens the app keeps in the Keychain.
//
// Liman has public sign-up disabled (it hosts other apps too), so DentVideo
// accounts are created here with the service role, already "confirmed" in
// Supabase's sense; the browser then signs in with the same email and
// password. Ownership of the address is proven separately: a 6-digit code is
// emailed right away (lib/dentvid/verify-email) and checkout waits for it.
// The DentVideo marker goes into app_metadata (server-only; see
// lib/dentvid/membership) — never user_metadata, which the user can edit.
//
// Bot brakes: per-IP, per-network, per-address and a high global rate limit,
// a hidden honeypot field and a minimum time on the form
// (lib/dentvid/bot-check), and Cloudflare Turnstile when configured
// (lib/dentvid/turnstile; off unless TURNSTILE_SECRET_KEY and
// NEXT_PUBLIC_TURNSTILE_SITE_KEY are set).
//
// An address that already has an account gets { ok: true, existing: true }:
// the form says so plainly (a clinic that forgot it had signed up must not be
// left at a dead end) and offers sign-in / reset.
// If it is a DentVideo account, its mailbox gets a password-reset link
// (counted against the reset limits): the owner of an address someone else
// signed up with first reclaims it by resetting the password
// (lib/dentvid/verify-email-server exchangeRecovery). The browser then tries
// to sign in; with a different password that fails and the form offers
// sign-in / reset without saying whether the account exists.
//
// The synthetic monitor and the smoke test (lib/dentvid/monitor-account)
// sign up as e2e-monitor+…@ addresses: those are never emailed nor counted
// in the funnel, and with the monitor token they skip the per-client brakes
// and get the new user id back (so the monitor can delete the account).
//
// Internal traffic (lib/dentvid/internal-traffic): an address matching the
// internal patterns, a monitor address, or a browser flagged internal
// (body.internal, from localStorage dv-internal) makes an internal account:
// app_metadata.internal = true, its funnel event is tagged internal, and no
// ad click is kept nor any Google Ads conversion recorded for it — ever,
// including its later payment (billing-webhook → recordPaidConversion).
// The browser's claim can only take an account OUT of the measurement.
//
// A step that fails for a real clinic (account not created, server sign-in
// failed, no verification code) is logged and the owner is alerted (once a
// day per step; lib/dentvid/ops-alert signupBroken).
//
// The visit's utm tags become the account's first touch (lib/dentvid/first-touch):
// app_metadata.dv_first_touch, written with the new account (or when an
// existing login joins DentVideo here) and never again. Later steps taken in
// another tab or on another device fall back to it for their campaign credit.
// The browser's device kind rides in `attribution` (lib/dentvid/attribution
// readAttribution) and reaches signup_completed through the event allow-list.
const Body = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8).max(200),
  /** Honeypot: a field humans never see. Must be empty. */
  website: z.string().max(200).optional(),
  /** Milliseconds the form was open before submit (start-form.tsx). */
  elapsedMs: z.number().int().nonnegative().optional(),
  /** Interface language, for the verification email. */
  locale: z.string().max(8).optional(),
  /** Cloudflare Turnstile token, when the widget is on. */
  turnstile: z.string().max(2048).optional(),
  /** The tab's first-touch source (lib/dentvid/attribution); re-sanitised by the event allow-list. */
  attribution: z.record(z.string().max(80)).optional(),
  /**
   * The Google Ads click this visitor came from (lib/dentvid/ad-click), only
   * when it may be kept: consented in the EU/EEA/UK/CH, or no prompt needed.
   * Checked again here (acceptableClick) against the request's own country.
   */
  adClick: z.object({ type: z.string().max(10), id: z.string().max(200), at: z.number(), consent: z.string().max(20) }).optional(),
  /** The browser is flagged internal (lib/dentvid/internal-flag): owner, QA, e2e tooling, the monitor. */
  internal: z.boolean().optional(),
  /**
   * Meta ad measurement (lib/dentvid/meta-ads): sent only after the visitor
   * accepted the Meta prompt — the consent and Meta's ids, kept with the new
   * account. Re-checked by validMetaSignal; ignored unless the pixel is configured.
   */
  metaAds: z.object({ consent: z.string().max(20), eventId: z.string().max(100), fbc: z.string().max(600).optional(), fbp: z.string().max(200).optional() }).optional(),
});

export type SignupChannel = "web" | "mobile";

type SignIn = { ok: boolean; error: string; tokens?: MobileTokens | null; dentvideo?: boolean };

export async function signup(req: Request, channel: SignupChannel): Promise<NextResponse> {
  const mobile = channel === "mobile";
  // The form names its language: errors answer in it (the cookie or the
  // browser's language only when the body names none).
  const raw = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const asked = asLocale(typeof raw?.locale === "string" ? raw.locale : null);
  const err = asked ? appText(asked).errors : await dvErrors();
  const ip = clientIp(req.headers);
  const clientLimits = [
    { key: `rl:signup:ip:${ip}`, rule: LIMITS.signupIp },
    { key: `rl:signup:ipday:${ip}`, rule: LIMITS.signupIpDay },
    { key: `rl:signup:net:${networkOf(ip)}`, rule: LIMITS.signupNetDay },
  ];
  const withToken = monitorAuthorised(req.headers.get(MONITOR_HEADER));
  // Per client first: these are the real brake.
  if (!withToken) {
    const limited = await rateLimited(clientLimits, () => err.tooMany);
    if (limited) return limited;
  }

  const parsed = Body.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: err.badSignup }, { status: 400 });
  const body = parsed.data;
  // Liman (GoTrue, bcrypt) refuses passwords over 72 bytes: say so, instead of
  // "could not create the account" and an alert to the owner.
  if (passwordTooLong(body.password)) {
    return NextResponse.json({ error: authText(asked ?? (await dvLocale().catch(() => "en"))).passwordTooLong, code: "password_too_long" }, { status: 400 });
  }
  const testAccount = isMonitorEmail(body.email);
  // The token only ever helps a monitor address.
  const monitor = withToken && testAccount;
  if (withToken && !monitor) {
    const limited = await rateLimited(clientLimits, () => err.tooMany);
    if (limited) return limited;
  }
  if (!monitor) {
    const refused = await brakes(body, ip, err, channel);
    if (refused) return refused;
  }

  const locale = asLocale(body.locale) ?? (await dvLocale().catch(() => "en" as const));
  // Also our scripts' marker (x-dv-internal: 1, or utm_source=internal in the tab's first touch). Not the
  // bot rule: the iPhone app's own requests carry no browser user agent.
  const internal = testAccount || body.internal === true || isInternalEmail(body.email) || markedInternal(req.headers, body.attribution) !== null;
  // Only the visit's utm tags, each checked by the event allow-list's rules (lib/dentvid/first-touch).
  const firstTouch = firstTouchFrom(body.attribution);
  let metaEventId: string | null = null;
  const { data: created, error } = await dvAdmin().auth.admin.createUser({
    email: body.email,
    password: body.password,
    email_confirm: true,
    // Server-only metadata: the account stays internal for its whole life (events, ad conversions),
    // and keeps the campaign it came from.
    app_metadata: signupAppMetadata(internal, firstTouch, locale),
  });
  if (error) {
    const exists = /already|registered|exists/i.test(error.message);
    if (!exists) {
      console.error("[dentvideo signup] createUser failed", error.message);
      if (!testAccount) ownerHears("create_account", error.message);
      return NextResponse.json({ error: err.createFailed }, { status: 500 });
    }
    if (!testAccount) {
      // The address already has a login — maybe made by another app on Liman
      // with the same address. The right password proves the account is
      // theirs: sign in here and add DentVideo to it. Otherwise mail the
      // address a reset link, which proves it from the mailbox instead.
      const here = await signInHere(body.email, body.password, channel);
      if (here.ok && (await joinSignedIn(channel, here, firstTouch))) {
        return NextResponse.json({ ok: true, existing: true, signedIn: true, ...(mobile && here.tokens ? { session: here.tokens } : {}) });
      }
      await mailExistingOwner(body.email, locale);
    }
    return NextResponse.json({ ok: true, existing: true });
  }
  if (!testAccount) {
    // The country from our own IP lookup (geo-ip.ts), never from a header the browser could set.
    const geo = requestCountry(req.headers);
    // Funnel: no email, no user id — just that an account was made, in which language.
    void recordEvent("signup_completed", { locale, props: body.attribution, geo, ...(internal ? { internal } : {}) });
    // From a Google ad: keep the click against the account and count the sign-up conversion (never blocks the sign-up).
    // Never for internal traffic: QA runs used real ad tags and test gclids.
    const click = internal ? null : acceptableClick(body.adClick, geo);
    if (click && created?.user) await recordSignupClick(created.user.id, click).catch(() => "failed");
    // Meta (consent only, never internal): the consent and Meta's ids are kept with the account. Nothing goes
    // to Meta yet: the address is not proven, and could be someone else's (security round 2026-12-02 M3a).
    // CompleteRegistration's server copy, with the hashed email, waits for the code (handlers/verify-email.ts);
    // the browser sends its own (no user data) with the event id answered here, so Meta keeps one of the two.
    const meta = internal ? null : validMetaSignal(body.metaAds);
    if (meta && created?.user) {
      const kept = await recordMetaSignup(dvAdmin(), { ownerId: created.user.id, signal: meta, userAgent: req.headers.get("user-agent") }).catch(() => null);
      metaEventId = kept?.eventId ?? null;
    }
    // The code email. Not fatal if it fails: the plan step asks for one again — but the owner hears about it.
    if (created?.user) {
      const code = await sendVerificationCode({ userId: created.user.id, email: body.email, language: locale }).catch((e: Error) => ({ ok: false as const, reason: e.message }));
      if (!code.ok && code.reason !== "cooldown" && code.reason !== "pending") {
        console.error("[dentvideo signup] verification code not sent", code.reason);
        ownerHears("verification_code", code.reason);
      }
    }
  }
  // Open the session here and set the dv-auth cookie on this response, so the
  // new clinic is signed in without a second request from the browser (that
  // second call failed on some phones — private tabs, flaky mobile networks,
  // password managers rewriting the field). The browser falls back to signing
  // in itself only if this did not work.
  const signIn = await signInHere(body.email, body.password, channel);
  if (!signIn.ok && !testAccount) ownerHears("server_sign_in", signIn.error);
  return NextResponse.json({
    ok: true,
    signedIn: signIn.ok,
    ...(mobile && signIn.tokens ? { session: signIn.tokens } : {}),
    ...(monitor && created?.user ? { userId: created.user.id } : {}),
    ...(metaEventId ? { metaEventId } : {}),
  });
}

/** Tell the owner a sign-up step failed for a real clinic (once a day per step). Never throws, never waits. */
function ownerHears(step: "create_account" | "server_sign_in" | "verification_code", error: string) {
  void raiseOwnerAlert(alerts.signupBroken({ step, error: cleanError(error) })).catch(() => {});
}

/** Bot brakes and the per-address / global limits. A response when refused. */
async function brakes(body: z.infer<typeof Body>, ip: string, err: Awaited<ReturnType<typeof dvErrors>>, channel: SignupChannel): Promise<NextResponse | null> {
  // The app's native form has no hidden honeypot field, but it does report how long the form was open.
  const bot = botSignup({ honeypot: channel === "web" ? body.website : undefined, elapsedMs: body.elapsedMs });
  if (bot) {
    console.warn("[dentvideo signup] refused as automated", channel, bot, ip);
    return NextResponse.json({ error: err.createFailed }, { status: 400 });
  }
  // Turnstile is a browser widget: the web form only.
  if (channel === "web") {
    const human = await verifyTurnstile(body.turnstile, ip);
    if (!human.ok) {
      if (human.reason !== "missing") console.warn("[dentvideo signup] turnstile", human.reason);
      return NextResponse.json({ error: err.createFailed, code: "turnstile" }, { status: 400 });
    }
  }

  // Per address and the global backstop: counted only for requests that got this far.
  return rateLimited(
    [
      { key: `rl:signup:email:${body.email}`, rule: LIMITS.signupEmail },
      { key: "rl:signup:global", rule: LIMITS.signupGlobal },
      ...(channel === "mobile" ? [{ key: "rl:signup:mobile:global", rule: LIMITS.mobileSignupGlobal }] : []),
    ],
    () => err.tooMany,
  );
}

/**
 * The account just signed in here becomes a DentVideo account (it proved its password). Joining now
 * is its DentVideo sign-up, so it may take the visit's first touch; an account that is already
 * DentVideo's keeps the one it has (or none).
 */
async function joinSignedIn(channel: SignupChannel, signedIn: SignIn, firstTouch: FirstTouch | null): Promise<boolean> {
  try {
    if (channel === "mobile") {
      // The app's session is a token set, not a cookie: the user comes back with the sign-in itself.
      const user = signedIn.tokens ? signedIn.tokens.user : null;
      if (!user) return false;
      return signedIn.dentvideo === true || (await joinDentvideo(user.id, firstTouch));
    }
    const { data } = await dvServer(await cookies()).auth.getUser();
    if (!data?.user) return false;
    return isDentvideoUser(data.user) || (await joinDentvideo(data.user.id, firstTouch));
  } catch (e) {
    console.error("[dentvideo signup] join failed", (e as Error).message);
    return false;
  }
}

/**
 * Signs the account in on the server. Web: the session cookie rides on this response. App: the
 * token set comes back in the answer (no cookie), exactly what POST mobile/v1/session returns.
 */
async function signInHere(email: string, password: string, channel: SignupChannel): Promise<SignIn & { dentvideo?: boolean }> {
  try {
    if (channel === "mobile") {
      const { data, error } = await dvAnonClient().auth.signInWithPassword({ email, password });
      if (error) console.error("[dentvideo signup] app sign-in failed", error.message);
      const tokens = error ? null : tokensOf(data.session, data.user);
      return { ok: !!tokens, error: error?.message ?? (tokens ? "" : "no session"), tokens, dentvideo: !!data?.user && isDentvideoUser(data.user) };
    }
    const { error } = await dvServer(await cookies()).auth.signInWithPassword({ email, password });
    if (error) console.error("[dentvideo signup] server sign-in failed", error.message);
    return { ok: !error, error: error?.message ?? "" };
  } catch (e) {
    console.error("[dentvideo signup] server sign-in failed", (e as Error).message);
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Someone signed up with an address that already has a login (DentVideo's or
 * another app's on Liman) and the password did not match. Mail it a
 * password-reset link (within the reset limits): the real owner gets in from
 * the mailbox — opening the link also adds DentVideo to another app's
 * account — or takes the address back from whoever registered it first.
 */
async function mailExistingOwner(email: string, language: string): Promise<void> {
  try {
    const ok = await limitChecks([
      { key: `rl:reset:email:${email}`, rule: LIMITS.resetEmail },
      { key: `rl:reset:emailday:${email}`, rule: LIMITS.resetEmailDay },
    ]);
    if (!ok.ok) return;
    const { data, error } = await dvAdmin().auth.admin.generateLink({ type: "recovery", email });
    const hashed = data?.properties?.hashed_token;
    if (error || !hashed || !data?.user) return;
    const link = dvUrl(`/dentvideo/reset?token_hash=${encodeURIComponent(hashed)}&lang=${encodeURIComponent(language)}`);
    if (!(await sendEmail(email, resetEmail({ language, link })))) console.error("[dentvideo signup] reset email for an existing account not sent");
  } catch (e) {
    console.error("[dentvideo signup] existing-account mail failed", (e as Error).message);
  }
}
