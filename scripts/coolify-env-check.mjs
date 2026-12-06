#!/usr/bin/env node
/**
 * Pre-deploy check of the production configuration in Coolify, for both apps
 * (web y11bhiffmpb3u2hdekwhjhdq, worker aeoe3zdfhbhqzi89g32gkuwx). A required
 * step of the release flow (CLAUDE.md "Release flow" step 2).
 *
 * Why: the worker ran for a month with DODO_API_KEY but no DODO_ENVIRONMENT,
 * so its nightly reconcile asked Dodo's test API about live subscriptions
 * (docs/KNOWN_MISTAKES.md C-01). Nothing looked at what Coolify actually held.
 *
 * It applies the rules of worker/src/dentvid/config-guard.ts (the same module
 * the running worker and web app use: imported, not copied) to what Coolify
 * will give each app at runtime, plus the values that must be the same on
 * both apps.
 *
 *   COOLIFY_TOKEN=… node scripts/coolify-env-check.mjs       check production
 *   node scripts/coolify-env-check.mjs --fixture <file.json> check a file
 *                                                            ({ web: [rows], worker: [rows] },
 *                                                            rows as the Coolify API returns them)
 *
 * Secrets: only variable NAMES are printed, and the values of the few mode
 * switches listed in config-guard.ts NON_SECRET (DODO_ENVIRONMENT, NODE_ENV…).
 * Every other value is replaced by a SHA-256 digest before any rule sees it:
 * a rule can only ask "is it set" and "is it the same on both apps". Neither
 * the values nor their digests are printed or written anywhere.
 *
 * Exit 0: every rule holds. 1: a rule is broken (do not deploy). 2: the check
 * itself could not run (no token, Coolify unreachable, an unexpected answer):
 * never read that as "fine".
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const COOLIFY_API = "https://coolify.bulsulabs.com/api/v1";
export const APPS = { web: "y11bhiffmpb3u2hdekwhjhdq", worker: "aeoe3zdfhbhqzi89g32gkuwx" };
/** Fewer variables than this for an app means the answer is not what we think it is. */
const MIN_VARS = 5;

class CannotCheck extends Error {}

/** The rules: the worker's TypeScript module, as it is (Node 22.18+ strips the types). */
async function loadGuard() {
  try {
    return await import(pathToFileURL(path.join(root, "worker/src/dentvid/config-guard.ts")).href);
  } catch (e) {
    throw new CannotCheck(`could not load worker/src/dentvid/config-guard.ts (Node 22.18 or newer is needed; this is ${process.version}): ${e.message}`);
  }
}

const digest = (value) => `sha256:${createHash("sha256").update(value).digest("hex")}`;

/**
 * What one app gets at runtime, from Coolify's rows: production rows only (not
 * the preview copies), and only rows Coolify passes to the running container.
 * Values of NON_SECRET names stay as text; every other value becomes a digest.
 * Returns the environment and the names set for the build only.
 */
export function runtimeEnv(rows, nonSecret) {
  if (!Array.isArray(rows)) throw new CannotCheck("Coolify did not answer with a list of variables");
  const env = {};
  const buildOnly = [];
  for (const row of rows) {
    if (!row || typeof row.key !== "string" || row.is_preview) continue;
    if (row.is_runtime === false) {
      buildOnly.push(row.key);
      continue;
    }
    const value = String(row.value ?? row.real_value ?? "");
    env[row.key] = nonSecret.includes(row.key) ? value : value.trim() ? digest(value.trim()) : "";
  }
  if (Object.keys(env).length < MIN_VARS) throw new CannotCheck(`only ${Object.keys(env).length} runtime variables found for an app: not a real answer`);
  return { env, buildOnly };
}

/** Every problem for the two apps' rows. */
export function judge(guard, rows) {
  const web = runtimeEnv(rows.web, guard.NON_SECRET);
  const worker = runtimeEnv(rows.worker, guard.NON_SECRET);
  const problems = [
    ...guard.configProblems("web", web.env, { assumeProduction: true }),
    ...guard.configProblems("worker", worker.env, { assumeProduction: true }),
    ...guard.crossAppProblems(web.env, worker.env),
  ];
  return { problems, web, worker };
}

async function fetchRows(app, token, fetchImpl) {
  let res;
  try {
    res = await fetchImpl(`${COOLIFY_API}/applications/${APPS[app]}/envs`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    throw new CannotCheck(`Coolify unreachable for ${app}: ${e.name === "TimeoutError" ? "timeout" : "network error"}`);
  }
  if (!res.ok) throw new CannotCheck(`Coolify answered HTTP ${res.status} for ${app}`);
  try {
    return await res.json();
  } catch {
    throw new CannotCheck(`Coolify's answer for ${app} is not JSON`);
  }
}

/** Runs the check; returns the exit code. Everything it says goes through `out`. */
export async function main(argv = process.argv.slice(2), deps = {}) {
  const out = deps.out ?? ((line) => console.log(line));
  const env = deps.env ?? process.env;
  try {
    const guard = await loadGuard();
    let rows;
    const at = argv.indexOf("--fixture");
    if (at >= 0) {
      const file = argv[at + 1];
      if (!file) throw new CannotCheck("--fixture needs a file");
      try {
        rows = JSON.parse(fs.readFileSync(file, "utf8"));
      } catch (e) {
        throw new CannotCheck(`fixture not readable: ${e.code ?? "bad JSON"}`);
      }
    } else {
      const token = env.COOLIFY_TOKEN?.trim();
      if (!token) throw new CannotCheck("COOLIFY_TOKEN is not set");
      const fetchImpl = deps.fetchImpl ?? fetch;
      rows = { web: await fetchRows("web", token, fetchImpl), worker: await fetchRows("worker", token, fetchImpl) };
    }
    if (!rows || typeof rows !== "object") throw new CannotCheck("no rows for web and worker");

    const { problems, web, worker } = judge(guard, rows);
    for (const [app, got] of [["web", web], ["worker", worker]]) {
      const modes = guard.NON_SECRET.filter((n) => got.env[n] !== undefined).map((n) => `${n}=${guard.shown(got.env, n)}`);
      out(`${app}: ${Object.keys(got.env).length} runtime variables${modes.length ? `; ${modes.join(", ")}` : ""}`);
      if (got.buildOnly.length) out(`${app}: set for the build only, absent at runtime: ${got.buildOnly.sort().join(", ")}`);
    }
    if (!problems.length) {
      out(`OK: ${guard.RULES.length} rules and ${guard.SAME_ON_BOTH.length} values that must match hold.`);
      return 0;
    }
    out(`\n${problems.length} configuration problem${problems.length === 1 ? "" : "s"} — do not deploy until fixed in Coolify:`);
    for (const p of problems) out(`  [${p.app}] ${p.rule}: ${p.message}`);
    return 1;
  } catch (e) {
    if (!(e instanceof CannotCheck)) throw e;
    out(`CANNOT CHECK: ${e.message}`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (code) => process.exit(code),
    (e) => {
      // An unexpected error is not a pass either. Its message could carry anything: only its name.
      console.error(`CANNOT CHECK: unexpected ${e?.name ?? "error"}`);
      process.exit(2);
    },
  );
}
