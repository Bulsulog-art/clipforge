import { describe, expect, it } from "vitest";
import { alertsEnabled } from "./ops-alert.js";
import { NON_SECRET, RULES, SAME_ON_BOTH, configProblems, crossAppProblems, dodoRefusal, isProduction, problemLines, shown, type App, type Env } from "./config-guard.js";

/**
 * Every configuration rule, both ways: a production environment that passes,
 * and for each rule the smallest change that must break it (and only it).
 * The incident behind this file: a worker with DODO_API_KEY and no
 * DODO_ENVIRONMENT for a month (docs/KNOWN_MISTAKES.md C-01).
 */

const SECRET = "s3cr3t-value-that-must-never-be-printed";

const WEB: Env = {
  NODE_ENV: "production",
  DODO_ENVIRONMENT: "live",
  DODO_API_KEY: SECRET,
  DODO_WEBHOOK_SECRET: SECRET,
  RESEND_API_KEY: SECRET,
  RESEND_WEBHOOK_SECRET: SECRET,
  OWNER_ALERT_EMAIL: "owner@example.com",
  WORKER_INTERNAL_TOKEN: SECRET,
  REDIS_URL: "redis://redis.internal:6379",
  NEXT_PUBLIC_DENTVID_SUPABASE_URL: "https://liman.example",
  NEXT_PUBLIC_DENTVID_SUPABASE_ANON_KEY: "anon",
  DENTVID_SERVICE_ROLE_KEY: SECRET,
  NEXT_PUBLIC_SUPABASE_URL: "https://supabase.example",
  SUPABASE_SERVICE_ROLE_KEY: SECRET,
  ANTHROPIC_API_KEY: SECRET,
  DENTVID_ASSISTANT: "1",
  REVENUECAT_WEBHOOK_AUTH: "clipforge-auth",
  DENTVID_REVENUECAT_WEBHOOK_AUTH: "dentvideo-auth",
  APNS_KEY_ID: "K",
  APNS_TEAM_ID: "T",
  APNS_KEY_P8: SECRET,
  TURNSTILE_SECRET_KEY: SECRET,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site",
  DENTVIDEO_AGENT_TOKEN: SECRET,
  DENTVIDEO_AGENT_USER_ID: "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d",
  META_CAPI_TOKEN: SECRET,
  NEXT_PUBLIC_META_PIXEL_ID: "123",
};

const WORKER: Env = {
  NODE_ENV: "production",
  DODO_ENVIRONMENT: "live",
  DODO_API_KEY: SECRET,
  RESEND_API_KEY: SECRET,
  OWNER_ALERT_EMAIL: "owner@example.com",
  WORKER_INTERNAL_TOKEN: SECRET,
  REDIS_URL: "redis://redis.internal:6379",
  DENTVID_SUPABASE_URL: "https://liman.example",
  DENTVID_SERVICE_ROLE_KEY: SECRET,
  NEXT_PUBLIC_SUPABASE_URL: "https://supabase.example",
  SUPABASE_SERVICE_ROLE_KEY: SECRET,
  ANTHROPIC_API_KEY: SECRET,
  ELEVENLABS_API_KEY: SECRET,
  LLM_PROVIDER: "anthropic",
  DENTVID_REVENUECAT_RECONCILE: "on",
  DENTVID_REVENUECAT_API_KEY: SECRET,
  APNS_KEY_ID: "K",
  APNS_TEAM_ID: "T",
  APNS_KEY_P8: SECRET,
  APNS_BUNDLE_ID: "com.example.app",
  APNS_ENV: "production",
  DENTVID_WEB_NOTICES: "1",
};

const GOOD: Record<App, Env> = { web: WEB, worker: WORKER };

/** `set`: variables changed (undefined removes one). */
type Break = { rule: string; app: App; why: string; set: Env; vars: string[] };

const BREAKS: Break[] = [
  // The incident, and its variants: every reader compares with exactly "live".
  { rule: "dodo-environment", app: "worker", why: "the incident: a Dodo key and no environment", set: { DODO_ENVIRONMENT: undefined }, vars: ["DODO_ENVIRONMENT"] },
  { rule: "dodo-environment", app: "worker", why: "test in production", set: { DODO_ENVIRONMENT: "test" }, vars: ["DODO_ENVIRONMENT"] },
  { rule: "dodo-environment", app: "worker", why: "a capital letter reads as test", set: { DODO_ENVIRONMENT: "Live" }, vars: ["DODO_ENVIRONMENT"] },
  { rule: "dodo-environment", app: "worker", why: "a trailing space reads as test", set: { DODO_ENVIRONMENT: "live " }, vars: ["DODO_ENVIRONMENT"] },
  { rule: "dodo-environment", app: "worker", why: "set to test even without a key (the monitor probes the test checkout)", set: { DODO_API_KEY: undefined, DODO_ENVIRONMENT: "test" }, vars: ["DODO_ENVIRONMENT"] },
  { rule: "dodo-environment", app: "web", why: "missing on the web app", set: { DODO_ENVIRONMENT: undefined }, vars: ["DODO_ENVIRONMENT"] },
  { rule: "dodo-environment", app: "web", why: "no API key either: the static checkout link would be the test one", set: { DODO_API_KEY: undefined, DODO_ENVIRONMENT: undefined }, vars: ["DODO_ENVIRONMENT"] },
  { rule: "node-env", app: "worker", why: "a NODE_ENV that switches the guard off", set: { NODE_ENV: "development" }, vars: ["NODE_ENV"] },
  { rule: "node-env", app: "web", why: "a NODE_ENV that switches the guard off", set: { NODE_ENV: "staging" }, vars: ["NODE_ENV"] },
  { rule: "dodo-webhook-secret", app: "web", why: "payments taken, webhooks refused", set: { DODO_WEBHOOK_SECRET: undefined }, vars: ["DODO_WEBHOOK_SECRET"] },
  { rule: "dodo-webhook-secret", app: "web", why: "blank counts as missing", set: { DODO_WEBHOOK_SECRET: "  " }, vars: ["DODO_WEBHOOK_SECRET"] },
  { rule: "resend-webhook-secret", app: "web", why: "the Resend key without its webhook secret", set: { RESEND_WEBHOOK_SECRET: undefined }, vars: ["RESEND_WEBHOOK_SECRET"] },
  { rule: "owner-alerts", app: "worker", why: "no address: alerts only logged", set: { OWNER_ALERT_EMAIL: undefined }, vars: ["OWNER_ALERT_EMAIL"] },
  { rule: "owner-alerts", app: "worker", why: "no Resend key: alerts only logged", set: { RESEND_API_KEY: undefined }, vars: ["RESEND_API_KEY"] },
  { rule: "owner-alerts", app: "web", why: "no address on the web app", set: { OWNER_ALERT_EMAIL: undefined }, vars: ["OWNER_ALERT_EMAIL"] },
  { rule: "worker-internal-token", app: "worker", why: "the worker cannot reach the web app", set: { WORKER_INTERNAL_TOKEN: undefined }, vars: ["WORKER_INTERNAL_TOKEN"] },
  { rule: "worker-internal-token", app: "web", why: "the web app refuses the worker", set: { WORKER_INTERNAL_TOKEN: undefined }, vars: ["WORKER_INTERNAL_TOKEN"] },
  { rule: "redis", app: "worker", why: "no Redis", set: { REDIS_URL: undefined }, vars: ["REDIS_URL"] },
  { rule: "redis", app: "web", why: "no Redis", set: { REDIS_URL: undefined }, vars: ["REDIS_URL"] },
  { rule: "liman-pair", app: "worker", why: "the URL without the key", set: { DENTVID_SERVICE_ROLE_KEY: undefined }, vars: ["DENTVID_SERVICE_ROLE_KEY"] },
  { rule: "liman-set", app: "web", why: "the anon key missing", set: { NEXT_PUBLIC_DENTVID_SUPABASE_ANON_KEY: undefined }, vars: ["NEXT_PUBLIC_DENTVID_SUPABASE_ANON_KEY"] },
  { rule: "liman-set", app: "web", why: "the service role key missing", set: { DENTVID_SERVICE_ROLE_KEY: undefined }, vars: ["DENTVID_SERVICE_ROLE_KEY"] },
  { rule: "clipforge-supabase-pair", app: "worker", why: "the URL without the key", set: { SUPABASE_SERVICE_ROLE_KEY: undefined }, vars: ["SUPABASE_SERVICE_ROLE_KEY"] },
  { rule: "clipforge-supabase-pair", app: "web", why: "the key without the URL", set: { NEXT_PUBLIC_SUPABASE_URL: undefined }, vars: ["NEXT_PUBLIC_SUPABASE_URL"] },
  { rule: "anthropic-key", app: "worker", why: "no Claude key: no scripts", set: { ANTHROPIC_API_KEY: undefined }, vars: ["ANTHROPIC_API_KEY"] },
  { rule: "elevenlabs-key", app: "worker", why: "no ElevenLabs key: no narration", set: { ELEVENLABS_API_KEY: undefined }, vars: ["ELEVENLABS_API_KEY"] },
  { rule: "llm-provider", app: "worker", why: "the test seam in production", set: { LLM_PROVIDER: "openai" }, vars: ["LLM_PROVIDER"] },
  { rule: "video-inspector", app: "worker", why: "a switch value nothing reads: looks on, holds nothing", set: { DENTVID_INSPECT: "true" }, vars: ["DENTVID_INSPECT"] },
  { rule: "assistant-key", app: "web", why: "the assistant switched on without a key", set: { ANTHROPIC_API_KEY: undefined }, vars: ["ANTHROPIC_API_KEY"] },
  { rule: "revenuecat-reconcile", app: "worker", why: "on without a key", set: { DENTVID_REVENUECAT_API_KEY: undefined }, vars: ["DENTVID_REVENUECAT_API_KEY"] },
  { rule: "revenuecat-reconcile", app: "worker", why: "a key without the switch looks on and is off", set: { DENTVID_REVENUECAT_RECONCILE: undefined }, vars: ["DENTVID_REVENUECAT_RECONCILE"] },
  { rule: "revenuecat-reconcile", app: "worker", why: "a switch value nothing reads", set: { DENTVID_REVENUECAT_RECONCILE: "true" }, vars: ["DENTVID_REVENUECAT_RECONCILE"] },
  { rule: "revenuecat-webhook-distinct", app: "web", why: "ClipForge's secret reused", set: { DENTVID_REVENUECAT_WEBHOOK_AUTH: "clipforge-auth" }, vars: ["DENTVID_REVENUECAT_WEBHOOK_AUTH", "REVENUECAT_WEBHOOK_AUTH"] },
  { rule: "apns-set", app: "web", why: "the key without its id", set: { APNS_KEY_ID: undefined }, vars: ["APNS_KEY_ID"] },
  { rule: "apns-set", app: "worker", why: "the key without its team", set: { APNS_TEAM_ID: undefined }, vars: ["APNS_TEAM_ID"] },
  { rule: "apns-environment", app: "worker", why: "the APNs key with the host left to the sandbox default", set: { APNS_ENV: undefined }, vars: ["APNS_ENV"] },
  { rule: "apns-environment", app: "worker", why: "no topic", set: { APNS_BUNDLE_ID: undefined }, vars: ["APNS_BUNDLE_ID"] },
  { rule: "apns-environment", app: "worker", why: "a host name nothing reads", set: { APNS_ENV: "prod" }, vars: ["APNS_ENV"] },
  { rule: "web-notices", app: "worker", why: "\"true\" is not \"1\": no clinic notices", set: { DENTVID_WEB_NOTICES: "true" }, vars: ["DENTVID_WEB_NOTICES"] },
  { rule: "turnstile-pair", app: "web", why: "the widget without the server check", set: { TURNSTILE_SECRET_KEY: undefined }, vars: ["TURNSTILE_SECRET_KEY"] },
  { rule: "agent-pair", app: "web", why: "the token without the user", set: { DENTVIDEO_AGENT_USER_ID: undefined }, vars: ["DENTVIDEO_AGENT_USER_ID"] },
  { rule: "meta-capi", app: "web", why: "the token without the pixel", set: { NEXT_PUBLIC_META_PIXEL_ID: undefined }, vars: ["NEXT_PUBLIC_META_PIXEL_ID"] },
  { rule: "dev-preview", app: "web", why: "the dev pages open in production", set: { DENTVIDEO_DEV_PREVIEW: "1" }, vars: ["DENTVIDEO_DEV_PREVIEW"] },
];

const apply = (env: Env, set: Env): Env => {
  const out = { ...env, ...set };
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
};

describe("configuration rules: a correct production environment", () => {
  it("web and worker pass every rule", () => {
    expect(configProblems("web", WEB)).toEqual([]);
    expect(configProblems("worker", WORKER)).toEqual([]);
  });

  it("optional features left out entirely pass too (a pair is all or nothing)", () => {
    const { APNS_KEY_ID: _a, APNS_TEAM_ID: _b, APNS_KEY_P8: _c, TURNSTILE_SECRET_KEY: _d, NEXT_PUBLIC_TURNSTILE_SITE_KEY: _e, DENTVIDEO_AGENT_TOKEN: _f, DENTVIDEO_AGENT_USER_ID: _g, META_CAPI_TOKEN: _h, DENTVID_ASSISTANT: _i, DENTVID_REVENUECAT_WEBHOOK_AUTH: _j, ...web } = WEB;
    expect(configProblems("web", web)).toEqual([]);
    const { APNS_KEY_ID: _k, APNS_TEAM_ID: _l, APNS_KEY_P8: _m, APNS_BUNDLE_ID: _n, APNS_ENV: _o, DENTVID_REVENUECAT_RECONCILE: _p, DENTVID_REVENUECAT_API_KEY: _q, LLM_PROVIDER: _r, DENTVID_WEB_NOTICES: _s, DODO_API_KEY: _t, DODO_ENVIRONMENT: _u, ...worker } = WORKER;
    expect(configProblems("worker", worker)).toEqual([]);
  });

  it("explicit off switches pass: RevenueCat reconcile off with a key, notices 0, owner alerts off without an address", () => {
    expect(configProblems("worker", apply(WORKER, { DENTVID_REVENUECAT_RECONCILE: "off", DENTVID_WEB_NOTICES: "0" }))).toEqual([]);
    expect(configProblems("worker", apply(WORKER, { DENTVID_OWNER_ALERTS: "off", OWNER_ALERT_EMAIL: undefined }))).toEqual([]);
  });

  it("a worker without DentVideo (no Liman) needs no Claude, ElevenLabs or internal token", () => {
    const env = apply(WORKER, { DENTVID_SUPABASE_URL: undefined, DENTVID_SERVICE_ROLE_KEY: undefined, ANTHROPIC_API_KEY: undefined, ELEVENLABS_API_KEY: undefined, WORKER_INTERNAL_TOKEN: undefined, OWNER_ALERT_EMAIL: undefined });
    expect(configProblems("worker", env)).toEqual([]);
  });
});

describe("configuration rules: each one broken", () => {
  for (const b of BREAKS) {
    it(`${b.app} ${b.rule}: ${b.why}`, () => {
      // node-env is what the gate reads, so only the pre-deploy script (assumeProduction) can see it.
      const problems = configProblems(b.app, apply(GOOD[b.app], b.set), { assumeProduction: true });
      expect(problems.map((p) => p.rule)).toEqual([b.rule]);
      expect(problems[0].app).toBe(b.app);
      expect(problems[0].vars).toEqual(b.vars);
      // The message names every variable to fix, and never a secret's value.
      for (const v of b.vars) expect(problems[0].message).toContain(v);
      expect(JSON.stringify(problems)).not.toContain(SECRET);
      expect(JSON.stringify(problems)).not.toContain("redis.internal");
    });
  }

  it("every rule has a case that breaks it, on every app it applies to", () => {
    for (const r of RULES) for (const app of r.apps) expect(BREAKS.some((b) => b.rule === r.id && b.app === app), `${r.id} on ${app}`).toBe(true);
  });

  it("several broken rules are all reported", () => {
    const problems = configProblems("worker", apply(WORKER, { DODO_ENVIRONMENT: undefined, ELEVENLABS_API_KEY: undefined, REDIS_URL: undefined }));
    expect(problems.map((p) => p.rule).sort()).toEqual(["dodo-environment", "elevenlabs-key", "redis"]);
    expect(problemLines(problems)).toHaveLength(3);
  });
});

describe("only production is judged in a running process", () => {
  it("tests, a laptop and a preview have their own incomplete environment: no problems", () => {
    for (const NODE_ENV of [undefined, "test", "development"]) {
      expect(configProblems("worker", { NODE_ENV, DODO_API_KEY: "k" })).toEqual([]);
      expect(configProblems("web", { NODE_ENV, DODO_API_KEY: "k" })).toEqual([]);
    }
    expect(isProduction({ NODE_ENV: "production" })).toBe(true);
    expect(isProduction({})).toBe(false);
  });

  it("the pre-deploy script judges Coolify's settings whatever NODE_ENV says", () => {
    expect(configProblems("worker", { DODO_API_KEY: "k", REDIS_URL: "r" }, { assumeProduction: true }).map((p) => p.rule)).toEqual(["dodo-environment"]);
  });
});

describe("what a problem may show", () => {
  it("a mode switch's value, shortened and stripped; a secret only as set / not set", () => {
    expect(shown({ DODO_ENVIRONMENT: "test" }, "DODO_ENVIRONMENT")).toBe("“test”");
    expect(shown({}, "DODO_ENVIRONMENT")).toBe("not set");
    expect(shown({ DODO_ENVIRONMENT: "" }, "DODO_ENVIRONMENT")).toBe("not set");
    expect(shown({ DODO_API_KEY: SECRET }, "DODO_API_KEY")).toBe("set");
    expect(shown({ DODO_ENVIRONMENT: "<live>" }, "DODO_ENVIRONMENT")).toBe("“?live?”");
    // Every value a mode switch really takes is short enough to be shown.
    for (const v of ["production", "development", "anthropic", "openai", "live", "test", "on", "off", "1"]) expect(shown({ APNS_ENV: v }, "APNS_ENV")).toBe(`“${v}”`);
  });

  it("a key pasted into a mode switch is not shown at all, not even its first characters (the health check is public)", () => {
    // Built at run time and not shaped like any provider's key (push protection reads this file).
    const key = ["pasted", "by", "mistake", "not", "a", "real", "key"].join("-");
    const said = shown({ DODO_ENVIRONMENT: key }, "DODO_ENVIRONMENT");
    expect(said).toBe(`set to ${key.length} characters, not shown`);
    for (const env of [{ NODE_ENV: "production", DODO_API_KEY: "k", REDIS_URL: "r", DODO_ENVIRONMENT: key }]) {
      const text = JSON.stringify([configProblems("worker", env), configProblems("web", env), dodoRefusal(env)]);
      expect(text).toContain("DODO_ENVIRONMENT");
      expect(text).not.toContain("pasted");
      expect(text).not.toContain(key.slice(0, 6));
    }
    expect(shown({ DODO_ENVIRONMENT: `<script>${"x".repeat(80)}` }, "DODO_ENVIRONMENT")).not.toMatch(/[<x]{2}/);
  });

  it("owner alerts are off for the guard whenever ops-alert.ts reads them as off: no address is asked for", () => {
    for (const off of ["off", "0", "false", "no", "OFF", " No "]) {
      expect(alertsEnabled({ DENTVID_OWNER_ALERTS: off })).toBe(false);
      expect(configProblems("worker", apply(WORKER, { DENTVID_OWNER_ALERTS: off, OWNER_ALERT_EMAIL: undefined, RESEND_API_KEY: undefined }))).toEqual([]);
      expect(configProblems("web", apply(WEB, { DENTVID_OWNER_ALERTS: off, OWNER_ALERT_EMAIL: undefined }))).toEqual([]);
    }
    // Anything else is on (as in ops-alert.ts), and the address is still required.
    for (const on of ["on", "1", "", "offf"]) {
      expect(alertsEnabled({ DENTVID_OWNER_ALERTS: on })).toBe(true);
      expect(configProblems("worker", apply(WORKER, { DENTVID_OWNER_ALERTS: on, OWNER_ALERT_EMAIL: undefined })).map((p) => p.rule)).toEqual(["owner-alerts"]);
    }
  });

  it("an empty DENTVID_WEB_NOTICES is unset (off), not a wrong value; a value that only looks on is still a problem", () => {
    expect(configProblems("worker", apply(WORKER, { DENTVID_WEB_NOTICES: "" }))).toEqual([]);
    expect(configProblems("worker", apply(WORKER, { DENTVID_WEB_NOTICES: " 1" })).map((p) => p.rule)).toEqual(["web-notices"]);
  });

  it("no key, token, secret, URL or address is on the non-secret list", () => {
    for (const n of NON_SECRET) expect(n).not.toMatch(/KEY|TOKEN|SECRET|PASSWORD|AUTH|URL|EMAIL|P8|DSN/);
  });
});

describe("values that must be the same on web and worker", () => {
  const web = Object.fromEntries(SAME_ON_BOTH.map((s) => [s.web, `v-${s.worker}`]));
  const worker = Object.fromEntries(SAME_ON_BOTH.map((s) => [s.worker, `v-${s.worker}`]));

  it("all the same (surrounding blanks aside): no problem; both sides without any of them: no problem", () => {
    expect(crossAppProblems(web, worker)).toEqual([]);
    expect(crossAppProblems({ ...web, WORKER_INTERNAL_TOKEN: " v-WORKER_INTERNAL_TOKEN\n" }, worker)).toEqual([]);
    expect(crossAppProblems({}, {})).toEqual([]);
  });

  for (const s of SAME_ON_BOTH) {
    it(`${s.worker}: a different value is a problem naming the variable, not the value`, () => {
      const problems = crossAppProblems(web, { ...worker, [s.worker]: SECRET });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatchObject({ app: "both", rule: `same:${s.worker}` });
      expect(problems[0].vars).toContain(s.worker);
      expect(problems[0].message).toContain(s.worker);
      expect(problems[0].message).toContain("differs");
      expect(JSON.stringify(problems)).not.toContain(SECRET);
      expect(JSON.stringify(problems)).not.toContain("v-");
    });

    it(`${s.worker}: set on one side only is ${s.both ? "a problem" : "allowed"}`, () => {
      const { [s.worker]: _gone, ...without } = worker;
      const problems = crossAppProblems(web, without);
      if (!s.both) return expect(problems).toEqual([]);
      expect(problems.map((p) => p.rule)).toEqual([`same:${s.worker}`]);
      expect(problems[0].message).toContain("web app only");
      const { [s.web]: _gone2, ...webWithout } = web;
      expect(crossAppProblems(webWithout, worker)[0].message).toContain("worker only");
    });
  }

  it("the incident from the other side: live on the web app, test on the worker", () => {
    const problems = crossAppProblems({ DODO_ENVIRONMENT: "live" }, { DODO_ENVIRONMENT: "test" });
    expect(problems.map((p) => p.rule)).toEqual(["same:DODO_ENVIRONMENT"]);
  });
});

describe("dodoRefusal: production never falls back to Dodo's test API", () => {
  it("production without exactly \"live\": refused, naming the variable", () => {
    for (const DODO_ENVIRONMENT of [undefined, "", "test", "Live", "live "]) {
      const r = dodoRefusal({ NODE_ENV: "production", DODO_ENVIRONMENT, DODO_API_KEY: SECRET });
      expect(r).toContain("DODO_ENVIRONMENT");
      expect(r).not.toContain(SECRET);
    }
  });

  it("production with live, and anything outside production: not refused", () => {
    expect(dodoRefusal({ NODE_ENV: "production", DODO_ENVIRONMENT: "live" })).toBeNull();
    expect(dodoRefusal({ DODO_API_KEY: "k" })).toBeNull();
    expect(dodoRefusal({ NODE_ENV: "test", DODO_ENVIRONMENT: "test" })).toBeNull();
    expect(dodoRefusal({ NODE_ENV: "development" })).toBeNull();
  });
});
