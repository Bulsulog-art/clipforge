import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Tests only: the few supabase-js calls the reminder's video list
 * (nudge-videos.ts) and the approve page's "still to post" list
 * (approve-link.ts) make on dentvid_items: select, eq, in, order, limit, and
 * signed poster URLs. `noPostedAt` answers like a database without 0012
 * whenever posted_at is selected; `fail` makes every read fail. Every query
 * is recorded with its filters, so a test can prove nothing was read outside
 * one clinic and week.
 */
type Row = Record<string, unknown>;
export type FakeQuery = { table: string; cols: string; eq: Record<string, unknown>; in: Record<string, unknown[]>; range?: Record<string, { gte?: unknown; lt?: unknown }> };

/**
 * `tables` gives other tables their own rows (the first argument stays dentvid_items, and any table
 * not named there); `missing` lists tables that answer "relation does not exist" (a migration not applied).
 */
export function fakeItemsDb(rows: Row[], opts: { noPostedAt?: boolean; fail?: boolean; tables?: Record<string, Row[]>; missing?: string[] } = {}) {
  const queries: FakeQuery[] = [];
  const signed: string[][] = [];
  const db = {
    from(table: string) {
      const rec: FakeQuery = { table, cols: "", eq: {}, in: {} };
      let max = Infinity;
      let by: string | null = null;
      const q = {
        select: (cols: string) => ((rec.cols = cols), q),
        eq: (k: string, v: unknown) => ((rec.eq[k] = v), q),
        in: (k: string, vs: unknown[]) => ((rec.in[k] = vs), q),
        order: (k: string) => ((by = k), q),
        limit: (n: number) => ((max = n), q),
        gte: (k: string, v: unknown) => (((rec.range ??= {})[k] = { ...rec.range[k], gte: v }), q),
        lt: (k: string, v: unknown) => (((rec.range ??= {})[k] = { ...rec.range[k], lt: v }), q),
        maybeSingle: () => new Promise((resolve) => q.then((r) => resolve({ ...(r as { error: unknown }), data: ((r as { data: Row[] | null }).data ?? [])[0] ?? null }))),
        then(resolve: (v: unknown) => void) {
          queries.push(rec);
          if (opts.missing?.includes(table)) return resolve({ data: null, error: { code: "42P01", message: `relation "public.${table}" does not exist` } });
          if (opts.fail) return resolve({ data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } });
          if (opts.noPostedAt && /\bposted_at\b/.test(rec.cols)) return resolve({ data: null, error: { code: "42703", message: "column dentvid_items.posted_at does not exist" } });
          const keep = (opts.tables?.[table] ?? rows)
            .filter((r) => Object.entries(rec.eq).every(([k, v]) => r[k] === v) && Object.entries(rec.in).every(([k, vs]) => vs.includes(r[k])))
            .filter((r) => Object.entries(rec.range ?? {}).every(([k, b]) => (b.gte === undefined || String(r[k]) >= String(b.gte)) && (b.lt === undefined || String(r[k]) < String(b.lt))))
            .sort((a, b) => (by ? String(a[by]).localeCompare(String(b[by])) : 0))
            .slice(0, max)
            .map((r) => (opts.noPostedAt ? Object.fromEntries(Object.entries(r).filter(([k]) => k !== "posted_at")) : r));
          return resolve({ data: keep, error: null });
        },
      };
      return q;
    },
    storage: {
      from: () => ({
        createSignedUrls: async (paths: string[]) => (signed.push(paths), { data: paths.map((path) => ({ path, signedUrl: `https://liman.example/${path}?sig=1` })) }),
      }),
    },
  } as unknown as SupabaseClient;
  return { db, queries, signed };
}
