import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The VPS runs on 2 cores under heavy CPU steal. Starting a node process for each
// health check took over 10 s and marked a working worker "unhealthy" (2026-11-30).
describe("worker Dockerfile health check", () => {
  const docker = readFileSync(resolve(__dirname, "../Dockerfile"), "utf8");
  // The HEALTHCHECK instruction and its continued CMD line, without the comments around it.
  const start = docker.search(/^HEALTHCHECK /m);
  const block = docker.slice(start, docker.indexOf("\n", docker.indexOf("CMD", start)));

  it("does not start node to check health", () => {
    expect(block).toContain("HEALTHCHECK");
    expect(block).not.toMatch(/\bnode\b/);
  });

  it("looks for the worker's own entry point and cannot match itself", () => {
    expect(block).toContain("dist/[i]ndex.js");
    expect(docker).toMatch(/CMD \["node", "dist\/index\.js"\]/);
  });
});
