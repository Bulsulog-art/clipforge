import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { inspectConfig } from "../dentvid/inspect/config.js";
import { CLAUDE, toClaudeRequest } from "./claude-chat.js";
import { BannedModelError, assertModelAllowed, isBannedModel } from "./model-policy.js";

/**
 * Owner rule: the product never calls a Fable (or Mythos) model through the
 * API. The ids are assembled here so this file does not trip its own scan.
 */
const banned = ["fable-5-2", "fable-5", "fable-5-1", "mythos-5", "fable"].map((s) => `claude-${s}`);
const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, "..");
const ROOT = path.resolve(SRC, "..", "..");

function files(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "dist" || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files(p, out);
    else if (/\.(ts|tsx|mjs|js|json|ya?ml|env|example|toml)$/.test(e.name) || e.name === "Dockerfile") out.push(p);
  }
  return out;
}

describe("no banned model is ever selected", () => {
  it("recognises the banned families and nothing else", () => {
    for (const id of banned) expect(isBannedModel(id)).toBe(true);
    expect(isBannedModel(banned[0].toUpperCase())).toBe(true);
    for (const id of Object.values(CLAUDE)) expect(isBannedModel(id)).toBe(false);
    // "fable" is also the name of a narrator voice label: not a model id.
    expect(isBannedModel("fable")).toBe(false);
    expect(isBannedModel("gpt-4o-mini")).toBe(false);
  });

  it("assertModelAllowed throws for them", () => {
    for (const id of banned) expect(() => assertModelAllowed(id)).toThrow(BannedModelError);
    expect(assertModelAllowed(CLAUDE.sonnet)).toBe(CLAUDE.sonnet);
  });

  it("the text adapter refuses a request that names one, before any network call", () => {
    for (const id of banned) expect(() => toClaudeRequest({ model: id, messages: [{ role: "user", content: "hi" }] } as never)).toThrow(BannedModelError);
  });

  it("the inspector's configuration never yields one, whatever the environment asks for", () => {
    for (const id of banned) expect(isBannedModel(inspectConfig({ DENTVID_INSPECT_MODEL: id }).model)).toBe(false);
    expect(inspectConfig({}).model).toBe("claude-sonnet-5-5");
  });

  it("no worker source, config or compose file names a banned model id", () => {
    const re = /claude[-_. ]?(fable|mythos)/i;
    const scanned = [...files(SRC), ...files(path.join(ROOT, "worker")).filter((f) => !f.startsWith(SRC + path.sep)), ...fs.readdirSync(ROOT).filter((f) => /^(docker-compose.*|\.env.*example|Dockerfile.*)$/.test(f)).map((f) => path.join(ROOT, f))];
    const allowed = new Set([path.join(SRC, "lib", "model-policy.ts")]);
    const hits = [...new Set(scanned)].filter((f) => !allowed.has(f) && fs.statSync(f).isFile() && re.test(fs.readFileSync(f, "utf8")));
    expect(hits.map((f) => path.relative(ROOT, f))).toEqual([]);
    expect(scanned.length).toBeGreaterThan(200);
  });

  it("the scan would catch one (it is not vacuous)", () => {
    expect(/claude[-_. ]?(fable|mythos)/i.test(`model: "${banned[0]}"`)).toBe(true);
  });
});

describe("the known-mistakes register in the prompt", () => {
  it("is in sync with docs/KNOWN_MISTAKES.md", () => {
    expect(() => execFileSync("node", [path.join(ROOT, "scripts", "sync-inspect-register.mjs"), "--check"], { stdio: "pipe" })).not.toThrow();
  });
});
