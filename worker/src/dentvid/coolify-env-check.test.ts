import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

/**
 * scripts/coolify-env-check.mjs, the pre-deploy check of what Coolify holds
 * for the web app and the worker, run on fixture files (no network, no token).
 * Mutation tests: the known-good fixture passes; take one thing away and the
 * script must exit 1 naming it. The first mutation is the incident itself
 * (docs/KNOWN_MISTAKES.md C-01): the worker without DODO_ENVIRONMENT.
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const script = path.join(root, "scripts/coolify-env-check.mjs");
const okFile = path.join(root, "scripts/fixtures/coolify-env-ok.json");

type Row = { key: string; value: string; real_value?: string; is_preview: boolean; is_runtime: boolean; is_buildtime: boolean };
type Fixture = { web: Row[]; worker: Row[] };
const ok = (): Fixture => JSON.parse(fs.readFileSync(okFile, "utf8")) as Fixture;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "coolify-env-check-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
function run(fixture: unknown, env: Record<string, string> = {}) {
  const file = path.join(tmp, `fixture-${n++}.json`);
  fs.writeFileSync(file, typeof fixture === "string" ? fixture : JSON.stringify(fixture));
  const res = spawnSync(process.execPath, [script, "--fixture", file], { encoding: "utf8", env: { PATH: process.env.PATH ?? "", ...env } });
  return { code: res.status, out: `${res.stdout}\n${res.stderr}` };
}

const production = (rows: Row[]) => rows.filter((r) => !r.is_preview);
const without = (rows: Row[], key: string) => rows.filter((r) => r.is_preview || r.key !== key);
const withValue = (rows: Row[], key: string, value: string) => [...without(rows, key), { key, value, real_value: value, is_preview: false, is_runtime: true, is_buildtime: true }];

/** Every production value of the fixture that is not a mode switch: none may ever be printed. */
const SECRETS = (f: Fixture) =>
  [...production(f.web), ...production(f.worker)].filter((r) => !["NODE_ENV", "DODO_ENVIRONMENT", "APNS_ENV", "DENTVID_WEB_NOTICES"].includes(r.key)).map((r) => r.value);

// The worker's Docker image has no scripts/ folder; the repo checkout always does.
describe.skipIf(!fs.existsSync(script))("scripts/coolify-env-check.mjs", () => {
  it("the known-good fixture passes: exit 0, names and mode switches only", () => {
    const f = ok();
    const { code, out } = run(f);
    expect(out).toContain("OK:");
    expect(code).toBe(0);
    expect(out).toContain("DODO_ENVIRONMENT=“live”");
    for (const s of SECRETS(f)) expect(out).not.toContain(s);
    expect(out).not.toMatch(/sha256:|[0-9a-f]{64}/);
  });

  it("MUTATION, the incident: the worker without DODO_ENVIRONMENT: exit 1, naming it", () => {
    const f = ok();
    f.worker = without(f.worker, "DODO_ENVIRONMENT");
    const { code, out } = run(f);
    expect(code).toBe(1);
    expect(out).toContain("[worker] dodo-environment");
    expect(out).toContain("DODO_ENVIRONMENT");
    expect(out).toContain("do not deploy");
    for (const s of SECRETS(f)) expect(out).not.toContain(s);
  });

  it("MUTATION: the preview copy does not count (the fixture's preview rows say test, production says nothing)", () => {
    const f = ok();
    expect(f.worker.some((r) => r.is_preview && r.key === "DODO_ENVIRONMENT")).toBe(true);
    f.web = without(f.web, "DODO_ENVIRONMENT");
    const { code, out } = run(f);
    expect(code).toBe(1);
    expect(out).toContain("[web] dodo-environment");
  });

  it("MUTATION: DODO_ENVIRONMENT set for the build only never reaches the running worker: exit 1, and the build-only name is listed", () => {
    const f = ok();
    f.worker = f.worker.map((r) => (r.key === "DODO_ENVIRONMENT" && !r.is_preview ? { ...r, is_runtime: false } : r));
    const { code, out } = run(f);
    expect(code).toBe(1);
    expect(out).toContain("[worker] dodo-environment");
    expect(out).toMatch(/worker: set for the build only, absent at runtime: DODO_ENVIRONMENT/);
  });

  it("MUTATION: test on the worker, live on the web app: the worker's rule and the must-match rule both fail", () => {
    const f = ok();
    f.worker = withValue(f.worker, "DODO_ENVIRONMENT", "test");
    const { code, out } = run(f);
    expect(code).toBe(1);
    expect(out).toContain("[worker] dodo-environment");
    expect(out).toContain("[both] same:DODO_ENVIRONMENT");
  });

  it("MUTATION: a secret that differs between the apps is caught by digest, and neither value nor digest is printed", () => {
    const f = ok();
    f.worker = withValue(f.worker, "WORKER_INTERNAL_TOKEN", "another-token-entirely");
    const { code, out } = run(f);
    expect(code).toBe(1);
    expect(out).toContain("[both] same:WORKER_INTERNAL_TOKEN");
    expect(out).not.toContain("another-token-entirely");
    for (const s of SECRETS(f)) expect(out).not.toContain(s);
    expect(out).not.toMatch(/sha256:|[0-9a-f]{64}/);
  });

  it("MUTATION: one missing variable per rule family: each exits 1 naming the variable", () => {
    const cases: [keyof Fixture, string, string][] = [
      ["web", "DODO_WEBHOOK_SECRET", "[web] dodo-webhook-secret"],
      ["web", "RESEND_WEBHOOK_SECRET", "[web] resend-webhook-secret"],
      ["worker", "ANTHROPIC_API_KEY", "[worker] anthropic-key"],
      ["worker", "ELEVENLABS_API_KEY", "[worker] elevenlabs-key"],
      ["worker", "OWNER_ALERT_EMAIL", "[worker] owner-alerts"],
      ["worker", "APNS_ENV", "[worker] apns-environment"],
      ["web", "DENTVIDEO_MONITOR_TOKEN", "[both] same:DENTVIDEO_MONITOR_TOKEN"],
    ];
    for (const [app, key, expected] of cases) {
      const f = ok();
      f[app] = without(f[app], key);
      const { code, out } = run(f);
      expect(code, key).toBe(1);
      expect(out, key).toContain(expected);
      expect(out, key).toContain(key);
    }
  });

  it("MUTATION: a NODE_ENV in Coolify that would switch the running guard off: exit 1", () => {
    const f = ok();
    f.worker = withValue(f.worker, "NODE_ENV", "development");
    const { code, out } = run(f);
    expect(code).toBe(1);
    expect(out).toContain("[worker] node-env");
  });

  it("an empty value counts as not set", () => {
    const f = ok();
    f.worker = withValue(f.worker, "ELEVENLABS_API_KEY", "   ");
    expect(run(f).code).toBe(1);
  });

  it("cannot check is never a pass: exit 2 for a broken file, an answer that is not a list, or almost no variables", () => {
    expect(run("{not json").code).toBe(2);
    expect(run({ web: { message: "Unauthenticated." }, worker: [] }).code).toBe(2);
    expect(run({ web: ok().web, worker: ok().worker.slice(0, 2) }).code).toBe(2);
    const missing = spawnSync(process.execPath, [script, "--fixture", path.join(tmp, "nope.json")], { encoding: "utf8" });
    expect(missing.status).toBe(2);
  });

  it("without --fixture and without COOLIFY_TOKEN it refuses (exit 2) before any request", () => {
    const res = spawnSync(process.execPath, [script], { encoding: "utf8", env: { PATH: process.env.PATH ?? "" } });
    expect(res.status).toBe(2);
    expect(res.stdout).toContain("COOLIFY_TOKEN is not set");
  });
});
