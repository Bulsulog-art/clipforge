/**
 * Configuration rules for production: every environment variable whose meaning
 * depends on another one, in one pure module.
 *
 * Why: from about 2026-11-09, for some four weeks, the worker had DODO_API_KEY
 * but no DODO_ENVIRONMENT, so the nightly reconcile asked test.dodopayments.com
 * about live subscriptions and every lookup failed. Nothing refused to start,
 * the health check stayed green, and the owner alert added later was not acted
 * on for three days (docs/KNOWN_MISTAKES.md, C-01).
 *
 * Three readers apply the same rules:
 *   - the worker at start-up: the problems go into its heartbeat
 *     (heartbeat.ts), are logged, and the web's GET /api/health?worker=1
 *     answers 503 with a `config` check naming the variables;
 *   - the web app, for its own variables, in the same health check;
 *   - scripts/coolify-env-check.mjs before a deploy, on what Coolify holds for
 *     both apps, including the values that must be the same on both.
 *
 * Rules about what a problem may say: variable NAMES, and the value only of a
 * variable listed in NON_SECRET (a mode switch such as DODO_ENVIRONMENT),
 * stripped, and only while it is as short as a mode is (a key pasted into the
 * wrong field is not shown). Never the value of a key, token, URL or address. The
 * pre-deploy script hands every other value over as a digest, so a rule here
 * can test a secret only for "set" and "the same as".
 *
 * This file is byte-identical in worker/src/dentvid/ and web/src/lib/dentvid/
 * (web and worker are separate Docker contexts; config-guard.test.ts on the
 * web side checks it). No imports, and only type syntax Node can strip, so the
 * script imports the worker copy as it is.
 */

export type App = "web" | "worker";
export type Env = Record<string, string | undefined>;
export type ConfigProblem = {
  /** Where to fix it: one app, or "both" for a value that must match. */
  app: App | "both";
  rule: string;
  /** The variables to look at, by name. */
  vars: string[];
  /** One sentence with names only (and NON_SECRET values). */
  message: string;
};

/** Variables whose value is a mode, not a secret: the only values ever read as text or shown. */
export const NON_SECRET: readonly string[] = [
  "NODE_ENV",
  "DODO_ENVIRONMENT",
  "APNS_ENV",
  "LLM_PROVIDER",
  "DENTVID_REVENUECAT_RECONCILE",
  "DENTVID_WEB_NOTICES",
  "DENTVID_OWNER_ALERTS",
  "DENTVIDEO_DEV_PREVIEW",
  "DENTVID_ASSISTANT",
  "DENTVID_INSPECT",
];

const has = (env: Env, name: string): boolean => !!env[name]?.trim();
const mode = (env: Env, name: string): string => (env[name] ?? "").trim().toLowerCase();

/** The longest value shown: every real mode ("production", "development", "anthropic") fits. */
export const MODE_MAX = 12;

/**
 * A NON_SECRET value for a message, in plain characters; anything else is only "set". A value
 * longer than a mode can be is most likely a key pasted into the wrong field, and the health
 * check is public: only its length is said, not one character of it.
 */
export function shown(env: Env, name: string): string {
  const v = env[name];
  if (v === undefined || v === "") return "not set";
  if (!NON_SECRET.includes(name)) return "set";
  if (v.length > MODE_MAX) return `set to ${v.length} characters, not shown`;
  return `“${v.replace(/[^\w .-]/g, "?")}”`;
}

/** Owner alerts switched off, exactly as ops-alert.ts alertsEnabled reads it ("off", "0", "false", "no"). */
const alertsOff = (env: Env): boolean => ["off", "0", "false", "no"].includes(mode(env, "DENTVID_OWNER_ALERTS"));

/** The rules apply to a production process only (both Docker images set NODE_ENV=production). */
export const isProduction = (env: Env): boolean => env.NODE_ENV === "production";

/** DentVideo is switched on for this app (its Liman backend is configured). */
const dentvideoOn = (app: App, env: Env): boolean => has(env, app === "web" ? "NEXT_PUBLIC_DENTVID_SUPABASE_URL" : "DENTVID_SUPABASE_URL");

type Found = { vars: string[]; message: string } | null;
type Rule = { id: string; apps: readonly App[]; check: (env: Env, app: App) => Found };

/** All of `names` set, or none of them. */
function together(env: Env, names: string[], why: string): Found {
  const set = names.filter((n) => has(env, n));
  if (!set.length || set.length === names.length) return null;
  const missing = names.filter((n) => !has(env, n));
  return { vars: missing, message: `${missing.join(", ")} must be set together with ${set.join(", ")}: ${why}` };
}

/** `needed` set whenever `when` holds. */
function needs(env: Env, when: boolean, needed: string[], why: string): Found {
  const missing = when ? needed.filter((n) => !has(env, n)) : [];
  return missing.length ? { vars: missing, message: `${missing.join(", ")} must be set: ${why}` } : null;
}

const BOTH: readonly App[] = ["web", "worker"];

export const RULES: readonly Rule[] = [
  {
    // Seen only by the pre-deploy script: a running process with another NODE_ENV is not judged at
    // all, so a wrong value in Coolify would switch this whole guard off in silence.
    id: "node-env",
    apps: BOTH,
    check: (env) =>
      env.NODE_ENV === undefined || env.NODE_ENV === "production"
        ? null
        : { vars: ["NODE_ENV"], message: `NODE_ENV must be “production” or left to the Docker image (it is ${shown(env, "NODE_ENV")}): any other value switches the production safeguards off` },
  },
  {
    // The incident. Every reader compares with exactly "live" (web lib/dodo.ts, worker reconcile.ts):
    // missing, "test", "Live" or "live " all mean the test API and the test checkout.
    id: "dodo-environment",
    apps: BOTH,
    check: (env, app) => {
      const used = has(env, "DODO_API_KEY") || (app === "web" && dentvideoOn(app, env)) || env.DODO_ENVIRONMENT !== undefined;
      if (!used || env.DODO_ENVIRONMENT === "live") return null;
      return {
        vars: ["DODO_ENVIRONMENT"],
        message: `DODO_ENVIRONMENT must be exactly “live” in production (it is ${shown(env, "DODO_ENVIRONMENT")}): otherwise Dodo's test API and test checkout are used`,
      };
    },
  },
  {
    id: "dodo-webhook-secret",
    apps: ["web"],
    check: (env, app) => needs(env, has(env, "DODO_API_KEY") || dentvideoOn(app, env), ["DODO_WEBHOOK_SECRET"], "without it every Dodo webhook is refused and a paid plan is never switched on"),
  },
  {
    id: "resend-webhook-secret",
    apps: ["web"],
    check: (env, app) => needs(env, has(env, "RESEND_API_KEY") && dentvideoOn(app, env), ["RESEND_WEBHOOK_SECRET"], "without it Resend's bounce and complaint webhooks are refused"),
  },
  {
    id: "owner-alerts",
    apps: BOTH,
    check: (env, app) =>
      needs(env, dentvideoOn(app, env) && !alertsOff(env), ["RESEND_API_KEY", "OWNER_ALERT_EMAIL"], "without both, owner alerts are only written to the log"),
  },
  {
    id: "worker-internal-token",
    apps: BOTH,
    check: (env, app) => needs(env, dentvideoOn(app, env), ["WORKER_INTERNAL_TOKEN"], "the worker's calls to the web app (clinic emails, digest, retention) are refused without it"),
  },
  {
    id: "redis",
    apps: BOTH,
    check: (env) => needs(env, true, ["REDIS_URL"], "queues, rate limits, heartbeats and the spend guard live in Redis"),
  },
  {
    id: "liman-pair",
    apps: ["worker"],
    check: (env) => together(env, ["DENTVID_SUPABASE_URL", "DENTVID_SERVICE_ROLE_KEY"], "the DentVideo database needs both"),
  },
  {
    id: "liman-set",
    apps: ["web"],
    check: (env) => together(env, ["NEXT_PUBLIC_DENTVID_SUPABASE_URL", "NEXT_PUBLIC_DENTVID_SUPABASE_ANON_KEY", "DENTVID_SERVICE_ROLE_KEY"], "the DentVideo database needs all three"),
  },
  {
    id: "clipforge-supabase-pair",
    apps: BOTH,
    check: (env) => together(env, ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"], "the ClipForge database needs both"),
  },
  {
    id: "anthropic-key",
    apps: ["worker"],
    check: (env, app) => needs(env, dentvideoOn(app, env), ["ANTHROPIC_API_KEY"], "all scripts, reviews and captions run on the Claude API"),
  },
  {
    id: "elevenlabs-key",
    apps: ["worker"],
    check: (env, app) => needs(env, dentvideoOn(app, env), ["ELEVENLABS_API_KEY"], "narration runs on ElevenLabs only, with no fallback provider"),
  },
  {
    id: "llm-provider",
    apps: ["worker"],
    check: (env) =>
      !has(env, "LLM_PROVIDER") || mode(env, "LLM_PROVIDER") === "anthropic"
        ? null
        : { vars: ["LLM_PROVIDER"], message: `LLM_PROVIDER must be unset or “anthropic” in production (it is ${shown(env, "LLM_PROVIDER")}): OpenAI is the test suite's seam only` },
  },
  {
    // worker inspect/config.ts reads exactly these; anything else is treated as "shadow", so a
    // typo meant as "on" would look switched on and hold nothing.
    id: "video-inspector",
    apps: ["worker"],
    check: (env) =>
      env.DENTVID_INSPECT === undefined || ["shadow", "on", "enforce", "off"].includes(mode(env, "DENTVID_INSPECT"))
        ? null
        : { vars: ["DENTVID_INSPECT"], message: `DENTVID_INSPECT must be “shadow”, “on” or “off” (it is ${shown(env, "DENTVID_INSPECT")}): any other value is read as “shadow”, which reports and holds nothing` },
  },
  {
    id: "assistant-key",
    apps: ["web"],
    check: (env) => needs(env, env.DENTVID_ASSISTANT === "1", ["ANTHROPIC_API_KEY"], "DENTVID_ASSISTANT=1 does nothing without it"),
  },
  {
    // A key without the switch looks on and is off; the switch without the key is off too.
    id: "revenuecat-reconcile",
    apps: ["worker"],
    check: (env) => {
      const on = mode(env, "DENTVID_REVENUECAT_RECONCILE") === "on";
      if (on) return needs(env, true, ["DENTVID_REVENUECAT_API_KEY"], "DENTVID_REVENUECAT_RECONCILE=on does nothing without it");
      if (has(env, "DENTVID_REVENUECAT_API_KEY") && mode(env, "DENTVID_REVENUECAT_RECONCILE") !== "off") {
        return {
          vars: ["DENTVID_REVENUECAT_RECONCILE"],
          message: `DENTVID_REVENUECAT_RECONCILE must be “on” or “off” when DENTVID_REVENUECAT_API_KEY is set (it is ${shown(env, "DENTVID_REVENUECAT_RECONCILE")}): the key alone asks RevenueCat nothing`,
        };
      }
      return null;
    },
  },
  {
    id: "revenuecat-webhook-distinct",
    apps: ["web"],
    check: (env) =>
      has(env, "DENTVID_REVENUECAT_WEBHOOK_AUTH") && env.DENTVID_REVENUECAT_WEBHOOK_AUTH!.trim() === env.REVENUECAT_WEBHOOK_AUTH?.trim()
        ? { vars: ["DENTVID_REVENUECAT_WEBHOOK_AUTH", "REVENUECAT_WEBHOOK_AUTH"], message: "DENTVID_REVENUECAT_WEBHOOK_AUTH must differ from ClipForge's REVENUECAT_WEBHOOK_AUTH: the DentVideo App Store webhook refuses a reused secret" }
        : null,
  },
  {
    id: "apns-set",
    apps: BOTH,
    check: (env) => together(env, ["APNS_KEY_ID", "APNS_TEAM_ID", "APNS_KEY_P8"], "push notifications need all three"),
  },
  {
    // The worker's default APNs host is the sandbox, like Dodo's default was the test API.
    id: "apns-environment",
    apps: ["worker"],
    check: (env) => {
      if (!has(env, "APNS_KEY_P8")) return null;
      const missing = needs(env, true, ["APNS_BUNDLE_ID", "APNS_ENV"], "with the APNs key set, the topic and the host must be chosen, not defaulted");
      if (missing) return missing;
      return env.APNS_ENV === "production" || env.APNS_ENV === "development"
        ? null
        : { vars: ["APNS_ENV"], message: `APNS_ENV must be “production” or “development” (it is ${shown(env, "APNS_ENV")})` };
    },
  },
  {
    // notify.ts compares with exactly "1": "true" or "on" would silently send nothing. Empty is unset.
    id: "web-notices",
    apps: ["worker"],
    check: (env) =>
      !has(env, "DENTVID_WEB_NOTICES") || ["1", "0", "off"].includes(env.DENTVID_WEB_NOTICES!)
        ? null
        : { vars: ["DENTVID_WEB_NOTICES"], message: `DENTVID_WEB_NOTICES must be “1” (on) or “0” (it is ${shown(env, "DENTVID_WEB_NOTICES")}): any other value sends no clinic notices` },
  },
  {
    id: "turnstile-pair",
    apps: ["web"],
    check: (env) => together(env, ["TURNSTILE_SECRET_KEY", "NEXT_PUBLIC_TURNSTILE_SITE_KEY"], "one without the other switches the sign-up check off"),
  },
  {
    id: "agent-pair",
    apps: ["web"],
    check: (env) => together(env, ["DENTVIDEO_AGENT_TOKEN", "DENTVIDEO_AGENT_USER_ID"], "the agent API refuses every call unless both are set"),
  },
  {
    id: "meta-capi",
    apps: ["web"],
    check: (env) => needs(env, has(env, "META_CAPI_TOKEN"), ["NEXT_PUBLIC_META_PIXEL_ID"], "META_CAPI_TOKEN sends nothing without the pixel id"),
  },
  {
    id: "dev-preview",
    apps: ["web"],
    check: (env) =>
      env.DENTVIDEO_DEV_PREVIEW === "1" ? { vars: ["DENTVIDEO_DEV_PREVIEW"], message: "DENTVIDEO_DEV_PREVIEW must not be “1” in production: it opens the dev pages and their stub endpoints" } : null,
  },
];

/**
 * What is wrong with one app's environment. Pure; empty when nothing is.
 * `assumeProduction`: the pre-deploy script judges Coolify's production
 * settings whatever NODE_ENV says; a running process is judged only in
 * production (tests and local runs have their own, incomplete, environment).
 */
export function configProblems(app: App, env: Env, opts: { assumeProduction?: boolean } = {}): ConfigProblem[] {
  if (!opts.assumeProduction && !isProduction(env)) return [];
  const out: ConfigProblem[] = [];
  for (const rule of RULES) {
    if (!rule.apps.includes(app)) continue;
    const found = rule.check(env, app);
    if (found) out.push({ app, rule: rule.id, vars: found.vars, message: found.message });
  }
  return out;
}

/**
 * Values that must be the same on the web app and the worker. `both`: set on
 * one side only is a problem too (the other side falls back to a default or
 * switches the feature off); otherwise only a difference is.
 */
export const SAME_ON_BOTH: readonly { web: string; worker: string; both: boolean; why: string }[] = [
  { web: "DODO_ENVIRONMENT", worker: "DODO_ENVIRONMENT", both: false, why: "one Dodo account, one environment" },
  { web: "DODO_API_KEY", worker: "DODO_API_KEY", both: false, why: "the worker's reconcile asks the same Dodo account the web app sells through" },
  { web: "WORKER_INTERNAL_TOKEN", worker: "WORKER_INTERNAL_TOKEN", both: true, why: "the web app refuses the worker's calls when it differs" },
  { web: "DENTVIDEO_MONITOR_TOKEN", worker: "DENTVIDEO_MONITOR_TOKEN", both: true, why: "the synthetic monitor's sign-up is rate limited or refused when it differs" },
  { web: "NEXT_PUBLIC_DENTVID_SUPABASE_URL", worker: "DENTVID_SUPABASE_URL", both: true, why: "web and worker must use the same DentVideo database" },
  { web: "DENTVID_SERVICE_ROLE_KEY", worker: "DENTVID_SERVICE_ROLE_KEY", both: true, why: "web and worker must use the same DentVideo database" },
  { web: "NEXT_PUBLIC_SUPABASE_URL", worker: "NEXT_PUBLIC_SUPABASE_URL", both: true, why: "web and worker must use the same ClipForge database" },
  { web: "SUPABASE_SERVICE_ROLE_KEY", worker: "SUPABASE_SERVICE_ROLE_KEY", both: true, why: "web and worker must use the same ClipForge database" },
  { web: "REDIS_URL", worker: "REDIS_URL", both: true, why: "the web app queues jobs for, and reads the heartbeat of, the worker on this Redis" },
  { web: "OWNER_ALERT_EMAIL", worker: "OWNER_ALERT_EMAIL", both: true, why: "owner alerts from both apps must reach the same inbox" },
  { web: "DENTVIDEO_DODO_PRODUCT_STARTER_MONTHLY", worker: "DENTVIDEO_DODO_PRODUCT_STARTER_MONTHLY", both: true, why: "the worker's monitor must check the product the web app sells" },
  { web: "DENTVID_IAP_PRODUCT_STARTER", worker: "DENTVID_IAP_PRODUCT_STARTER", both: true, why: "the App Store product ids are read on both sides" },
  { web: "DENTVID_IAP_PRODUCT_PRACTICE", worker: "DENTVID_IAP_PRODUCT_PRACTICE", both: true, why: "the App Store product ids are read on both sides" },
];

/** Problems between the two apps. Compares trimmed values (or their digests: the script passes those). */
export function crossAppProblems(web: Env, worker: Env): ConfigProblem[] {
  const out: ConfigProblem[] = [];
  for (const s of SAME_ON_BOTH) {
    const a = web[s.web]?.trim() || "";
    const b = worker[s.worker]?.trim() || "";
    if (a === b || (!s.both && (!a || !b))) continue;
    const names = s.web === s.worker ? s.web : `${s.web} (web) and ${s.worker} (worker)`;
    const how = !a ? "is set on the worker only" : !b ? "is set on the web app only" : "differs between the web app and the worker";
    out.push({ app: "both", rule: `same:${s.worker}`, vars: [...new Set([s.web, s.worker])], message: `${names} ${how}: ${s.why}` });
  }
  return out;
}

/**
 * Fail safe for Dodo: the reason not to call Dodo at all, or null. In
 * production a DODO_ENVIRONMENT that is not exactly "live" used to mean the
 * test API; now it means no call (worker reconcile.ts dodoLookup, web
 * lib/dodo.ts dodoApiBase and the static checkout link).
 */
export function dodoRefusal(env: Env): string | null {
  if (!isProduction(env) || env.DODO_ENVIRONMENT === "live") return null;
  return `DODO_ENVIRONMENT is ${shown(env, "DODO_ENVIRONMENT")} in production, not “live”: Dodo was not called`;
}

/** What the heartbeat carries and the health check shows: one line per problem, names only. */
export const problemLines = (problems: ConfigProblem[]): string[] => problems.map((p) => p.message);
