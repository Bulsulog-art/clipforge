import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, test, vi } from "vitest";

// A fake Supabase that records every column the job reads or sorts by on
// trend_snapshots, so the test fails if the code names a column the table
// does not have (it read "created_at" for a week: every lookup errored, every
// worker start paid for ten new snapshots, and no trend push ever went out).
const state = vi.hoisted(() => ({
  latest: null as string | null,
  insertError: null as { message: string } | null,
  columns: new Set<string>(),
  inserts: 0,
}));

vi.mock("../supabase.js", () => {
  const builder = (table: string) => {
    const b: Record<string, unknown> = {};
    const note = (cols: string) => {
      if (table === "trend_snapshots") cols.split(",").forEach((c) => state.columns.add(c.trim()));
    };
    b.select = (cols: string) => (note(cols), b);
    b.eq = () => b;
    b.gte = () => b;
    b.order = (col: string) => (note(col), b);
    b.limit = () => b;
    b.maybeSingle = async () =>
      table === "trend_snapshots"
        ? { data: state.latest ? { generated_at: state.latest, items: [] } : null, error: null }
        : { data: null, error: null };
    b.insert = async () => {
      state.inserts += 1;
      return { error: state.insertError };
    };
    b.then = undefined;
    return b;
  };
  return { supabase: { from: (t: string) => builder(t) } };
});

const create = vi.hoisted(() => vi.fn());
vi.mock("../lib/text-llm.js", () => ({
  clipforgeModel: () => "test-model",
  textClient: () => ({ chat: { completions: { create } } }),
}));
vi.mock("../push.js", () => ({ sendPush: vi.fn() }));

import { buildAllSnapshots, buildTrendSnapshot } from "./trend-snapshot.js";

const H = 60 * 60 * 1000;

beforeEach(() => {
  state.latest = null;
  state.insertError = null;
  state.columns.clear();
  state.inserts = 0;
  create.mockReset();
  create.mockResolvedValue({
    choices: [{ message: { content: JSON.stringify({ items: [{ hook: "h", title: "t" }] }) } }],
  });
});

describe("trend snapshots", () => {
  test("a worker restart after today's snapshots makes no model call", async () => {
    state.latest = new Date(Date.now() - 2 * H).toISOString();
    await buildAllSnapshots();
    expect(create).not.toHaveBeenCalled();
    expect(state.inserts).toBe(0);
  });

  test("stale snapshots are rebuilt, one model call per niche", async () => {
    state.latest = new Date(Date.now() - 30 * H).toISOString();
    await buildAllSnapshots();
    expect(create).toHaveBeenCalledTimes(10);
    expect(state.inserts).toBe(10);
  });

  test("every trend_snapshots column the job uses exists in both schemas", async () => {
    state.latest = new Date(Date.now() - 30 * H).toISOString();
    await buildAllSnapshots();
    const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
    const liman = readFileSync(join(root, "supabase/liman/0017_clipforge_schema.sql"), "utf8");
    const cloud = readFileSync(join(root, "supabase/migrations/00004_trends_and_cron.sql"), "utf8");
    const table = (sql: string) => {
      const m = sql.match(/create table (?:if not exists )?clipforge\.trend_snapshots \(([\s\S]*?)\);/);
      if (!m) throw new Error("trend_snapshots table not found");
      return new Set(m[1].split(/,(?![^(]*\))/).map((l) => l.replace(/--.*$/gm, "").trim().split(/\s+/)[0]));
    };
    expect(state.columns.size).toBeGreaterThan(0);
    for (const col of state.columns) {
      expect(table(liman), `liman lacks ${col}`).toContain(col);
      expect(table(cloud), `cloud schema lacks ${col}`).toContain(col);
    }
  });

  test("a failed insert is an error, not a silent 'ready'", async () => {
    state.insertError = { message: "permission denied" };
    await expect(buildTrendSnapshot("tech")).rejects.toThrow(/not stored/);
  });
});
