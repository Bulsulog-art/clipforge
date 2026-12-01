#!/usr/bin/env node
/**
 * DentVideo outside-in uptime probe, run from GitHub Actions
 * (.github/workflows/dentvideo-uptime.yml, every 10 minutes), i.e. from OFF
 * the server.
 *
 * Why: every other alarm runs on the one VPS. The worker's own alerts, its
 * synthetic monitor and the host watchdog (/opt/dentvideo-ops/watchdog.sh,
 * host cron) all live on 72.62.39.172 and all send through the same Resend key.
 * If the VPS itself is down (Hostinger outage, kernel panic, network, a full
 * disk that stops cron) or Resend refuses that key, nothing tells the owner.
 * A failed run of this script fails the workflow, and GitHub emails the
 * account that owns the workflow's schedule.
 *
 * Checks (read-only, harmless GETs; no secret needed):
 *   pages     /, /tr, /start answer 200
 *   health    /api/health answers 200
 *   worker    /api/health?worker=1 answers 200 with ok:true. 503 names the
 *             failing checks (heartbeat, dispatch, queue, database). 429 (rate
 *             limit, shared runner address) is inconclusive, never a failure.
 *   liman     https://liman.bulsulabs.com/auth/v1/health answers below 500
 *             (401 without an apikey is the normal answer)
 *   tls       dentvideo.com and liman.bulsulabs.com certificates valid for
 *             at least 14 more days
 *
 * A check fails only when every one of ATTEMPTS tries fails (RETRY_MS apart),
 * so one dropped packet between GitHub and the VPS is not an alarm.
 *
 *   node scripts/dentvideo-uptime.mjs            probe production
 *   UPTIME_BASE=https://staging.example node scripts/dentvideo-uptime.mjs
 *   node --test scripts/dentvideo-uptime.test.mjs
 *
 * Exit 0 all good, 1 something is down. Writes a Markdown summary to
 * $GITHUB_STEP_SUMMARY when set.
 */
import tls from "node:tls";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const BASE = (process.env.UPTIME_BASE || "https://dentvideo.com").replace(/\/+$/, "");
export const LIMAN = (process.env.UPTIME_LIMAN || "https://liman.bulsulabs.com").replace(/\/+$/, "");
export const ATTEMPTS = 3;
export const RETRY_MS = Number(process.env.UPTIME_RETRY_MS ?? 45_000);
export const TIMEOUT_MS = 20_000;
export const TLS_MIN_DAYS = 14;
const UA = "dentvideo-outside-monitor (github-actions)";

/**
 * Judge one HTTP answer. `kind`: "page" (200), "worker" (200 + ok:true; 429
 * inconclusive), "liman" (anything below 500). Returns
 * { ok: true } | { ok: false, detail } | { ok: null, detail } (inconclusive).
 */
export function judgeHttp(kind, status, bodyText) {
  if (status === 0) return { ok: false, detail: "no answer (network error or timeout)" };
  if (kind === "liman") return status < 500 ? { ok: true } : { ok: false, detail: `HTTP ${status}` };
  if (kind === "worker") {
    if (status === 429) return { ok: null, detail: "rate limited (inconclusive)" };
    let json = null;
    try {
      json = JSON.parse(bodyText);
    } catch {
      // not JSON: judged by the status below
    }
    if (status === 200 && json?.ok === true) return { ok: true };
    const failing = json && json.checks && typeof json.checks === "object"
      ? Object.entries(json.checks).filter(([, c]) => c && c.ok === false).map(([n, c]) => (c.detail ? `${n}: ${c.detail}` : n))
      : [];
    return { ok: false, detail: `HTTP ${status}${failing.length ? ` (${failing.join("; ")})` : ""}` };
  }
  return status === 200 ? { ok: true } : { ok: false, detail: `HTTP ${status}` };
}

/** Days from `now` until a certificate's notAfter string; NaN when unreadable. */
export function daysLeft(validTo, now = new Date()) {
  const end = Date.parse(validTo);
  return Number.isFinite(end) ? Math.floor((end - now.getTime()) / 86_400_000) : NaN;
}

export function judgeTls(validTo, now = new Date()) {
  const d = daysLeft(validTo, now);
  if (!Number.isFinite(d)) return { ok: false, detail: "certificate unreadable" };
  return d >= TLS_MIN_DAYS ? { ok: true, detail: `${d} days left` } : { ok: false, detail: `expires in ${d} days` };
}

/** All attempts of one check: ok as soon as one passes; failed only when every attempt failed; else inconclusive. */
export async function withRetries(run, { attempts = ATTEMPTS, waitMs = RETRY_MS, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let last = { ok: false, detail: "not run" };
  let sawFailure = false;
  for (let i = 1; i <= attempts; i++) {
    last = await run();
    if (last.ok === true) return last;
    if (last.ok === false) sawFailure = true;
    if (i < attempts) await sleep(waitMs);
  }
  return sawFailure && last.ok === false ? last : { ok: null, detail: last.detail };
}

/** Exit code and report lines for a finished set of results. Inconclusive never fails the run. */
export function summarize(results) {
  const down = results.filter((r) => r.ok === false);
  const lines = results.map((r) => `${r.ok === true ? "OK  " : r.ok === false ? "DOWN" : "??  "} ${r.name}${r.detail ? ` - ${r.detail}` : ""}`);
  return { code: down.length ? 1 : 0, down: down.map((r) => r.name), lines };
}

async function http(kind, url) {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, "x-dv-internal": "1", "cache-control": "no-cache" }, redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS) });
    const text = kind === "worker" ? await res.text() : (await res.arrayBuffer(), "");
    return judgeHttp(kind, res.status, text);
  } catch {
    return judgeHttp(kind, 0, "");
  }
}

function certValidTo(host) {
  return new Promise((resolve) => {
    const s = tls.connect({ host, port: 443, servername: host, timeout: TIMEOUT_MS }, () => {
      const c = s.getPeerCertificate();
      const ok = s.authorized;
      s.end();
      resolve(ok ? c?.valid_to ?? "" : "");
    });
    s.on("error", () => resolve(""));
    s.on("timeout", () => (s.destroy(), resolve("")));
  });
}

export function checks(base = BASE, liman = LIMAN) {
  const host = (u) => new URL(u).hostname;
  return [
    { name: "page /", run: () => http("page", `${base}/`) },
    { name: "page /tr", run: () => http("page", `${base}/tr`) },
    { name: "page /start", run: () => http("page", `${base}/start`) },
    { name: "api /api/health", run: () => http("page", `${base}/api/health`) },
    { name: "worker /api/health?worker=1", run: () => http("worker", `${base}/api/health?worker=1`) },
    { name: "liman auth", run: () => http("liman", `${liman}/auth/v1/health`) },
    { name: `tls ${host(base)}`, run: async () => judgeTls(await certValidTo(host(base))) },
    { name: `tls ${host(liman)}`, run: async () => judgeTls(await certValidTo(host(liman))) },
  ];
}

export async function main() {
  const results = await Promise.all(checks().map(async (c) => ({ name: c.name, ...(await withRetries(c.run)) })));
  const { code, down, lines } = summarize(results);
  console.log(lines.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## DentVideo uptime ${code ? "DOWN: " + down.join(", ") : "OK"}\n\n\`\`\`\n${lines.join("\n")}\n\`\`\`\n`);
  }
  if (code) console.error(`DOWN: ${down.join(", ")}. Open https://dentvideo.com and Coolify; if the server does not answer, check the VPS in Hostinger hPanel.`);
  return code;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().then((c) => process.exit(c), (e) => (console.error(e), process.exit(1)));
}
