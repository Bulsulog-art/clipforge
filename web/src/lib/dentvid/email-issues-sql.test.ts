import { execFile, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

// Migration 0037: precedence is decided in ONE SQL function under a row lock, so a delay can
// never overwrite a bounce, even when both arrive at once (review of PR #332, item 4).
// The static half always runs. The live half runs against a throwaway Postgres only when
// DV_PG_TEST_URL is set (e.g. postgresql://postgres@127.0.0.1:55437/postgres; never Liman).

const SQL = readFileSync(join(__dirname, "../../../../supabase/liman/0037_dentvid_email_issues.sql"), "utf8");
const fn = SQL.slice(SQL.indexOf("create or replace function public.dentvid_flag_email_issue"), SQL.indexOf("$$;") + 3);

describe("0037 (static)", () => {
  it("writes only through a locked, conditional path", () => {
    expect(fn).toMatch(/on conflict \(clinic_id\) do nothing/);
    expect(fn).toMatch(/for update/);
    expect(fn).toMatch(/if r\.kind <> 'delayed' then\s+return query select 'kept'/);
    expect(fn).toMatch(/confirmed_at = null/);
    // A row removed between the insert and the lock: insert again, never 'flagged' without a row.
    expect(fn).toMatch(/loop\s+insert into public\.dentvid_email_issues[\s\S]*for update;\s+exit when found;\s+end loop;/);
  });
  it("invoker's rights and a pinned search_path (pg_catalog first)", () => {
    expect(fn).toMatch(/\nsecurity invoker\n/);
    expect(fn).not.toMatch(/security definer/);
    expect(fn).toMatch(/set search_path = pg_catalog, public/);
  });
  it("service role only, and the check queries prove it", () => {
    expect(SQL).toMatch(/revoke all on public\.dentvid_email_issues from anon, authenticated;/);
    expect(SQL).toMatch(/grant select, insert, update, delete on public\.dentvid_email_issues to service_role;/);
    expect(SQL).toMatch(/revoke all on function public\.dentvid_flag_email_issue\(.*\) from public, anon, authenticated;/);
    expect(SQL).toMatch(/has_table_privilege\('service_role', 'public\.dentvid_email_issues', 'insert'\);\s+-- t/);
  });
  it("detail can never hold an address", () => {
    expect(SQL).toMatch(/detail !~ '\[\^\[:space:\]<>@\]\+@\[\^\[:space:\]<>@\]\+'/);
  });
});

const URL = process.env.DV_PG_TEST_URL;
const PSQL = process.env.DV_PSQL ?? "psql";
const run = (sql: string) => execFileSync(PSQL, [URL!, "-XAtq", "-v", "ON_ERROR_STOP=1", "-c", sql], { encoding: "utf8" }).trim();
const runAsync = (sql: string) => promisify(execFile)(PSQL, [URL!, "-XAtq", "-v", "ON_ERROR_STOP=1", "-c", sql]).then((r) => r.stdout.trim());
const C = "11111111-1111-4111-8111-111111111111";
const H = "a".repeat(64);
const flag = (kind: string, ev: string, at = "now()", hash = H) => `select o_outcome || ',' || o_delays from public.dentvid_flag_email_issue('${C}', '${hash}', '${kind}', null, '${ev}', ${at})`;

describe.skipIf(!URL)("0037 (live, throwaway Postgres)", () => {
  beforeAll(() => {
    run(`drop schema if exists public cascade; create schema public;
         do $$ begin
           if not exists (select from pg_roles where rolname = 'anon') then create role anon; end if;
           if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
           if not exists (select from pg_roles where rolname = 'service_role') then create role service_role; end if;
         end $$;
         -- As on Supabase (Liman): the service role bypasses RLS; the function runs with its rights.
         alter role service_role bypassrls;
         grant usage on schema public to anon, authenticated, service_role;
         create table public.dentvid_clinics (id uuid primary key, plan text);
         insert into public.dentvid_clinics values ('${C}', 'active');`);
    run(SQL);
    run(SQL); // idempotent
  });
  const reset = () => run(`delete from public.dentvid_email_issues`);

  it("precedence, duplicates, delay counting and the 7-day window", () => {
    reset();
    expect(run(flag("delayed", "d1"))).toBe("flagged,1");
    expect(run(flag("delayed", "d2"))).toBe("flagged,2");
    expect(run(flag("delayed", "d2"))).toBe("duplicate,2");
    expect(run(flag("delayed", "d3", "now() + interval '8 days'"))).toBe("flagged,1");
    expect(run(flag("bounced", "b1"))).toBe("flagged,0");
    expect(run(flag("delayed", "d4"))).toBe("kept,0");
    expect(run(`select kind || ',' || events from public.dentvid_email_issues`)).toBe("bounced,4");
    run(`update public.dentvid_email_issues set confirmed_at = now()`);
    expect(run(flag("complained", "c1"))).toBe("flagged,0");
    expect(run(`select kind || ',' || (confirmed_at is null) from public.dentvid_email_issues`)).toBe("complained,true");
  });

  it("a bounce and a delay at the same time: the bounce wins in either order", async () => {
    for (const [first, second] of [["bounced", "delayed"], ["delayed", "bounced"]]) {
      reset();
      // The first transaction holds its write open; the second starts while it is uncommitted.
      const a = runAsync(`begin; ${flag(first, `${first}-1`)}; select pg_sleep(0.8); commit;`);
      await new Promise((r) => setTimeout(r, 250));
      const b = runAsync(flag(second, `${second}-2`));
      await Promise.all([a, b]);
      expect(run(`select kind from public.dentvid_email_issues`)).toBe("bounced");
    }
  });

  it("a row deleted while the event waits for its lock: the event inserts it again (never 'flagged' without a row)", async () => {
    reset();
    run(flag("delayed", "d0"));
    // Session A locks the row, then deletes it (email.delivered); session B's bounce finds the row
    // on insert, waits on A's lock, and finds it gone when the lock is released.
    const a = runAsync(`begin; select 1 from public.dentvid_email_issues where clinic_id = '${C}' for update; select pg_sleep(0.8); delete from public.dentvid_email_issues where clinic_id = '${C}'; commit;`);
    await new Promise((r) => setTimeout(r, 250));
    const b = runAsync(flag("bounced", "b-race"));
    const [, outcome] = await Promise.all([a, b]);
    expect(outcome).toBe("flagged,0");
    expect(run(`select kind || ',' || last_event_id || ',' || events from public.dentvid_email_issues`)).toBe("bounced,b-race,1");
  });

  it("runs with the caller's rights", () => {
    expect(run(`select prosecdef::text || ',' || array_to_string(proconfig, ';') from pg_proc where proname = 'dentvid_flag_email_issue'`)).toBe("false,search_path=pg_catalog, public");
  });

  it("service_role can write; anon and authenticated cannot read, write or call", () => {
    expect(run(`select has_table_privilege('service_role', 'public.dentvid_email_issues', 'insert')`)).toBe("t");
    expect(run(`select has_function_privilege('service_role', 'public.dentvid_flag_email_issue(uuid,text,text,text,text,timestamptz)', 'execute')`)).toBe("t");
    for (const role of ["anon", "authenticated"]) {
      expect(run(`select has_table_privilege('${role}', 'public.dentvid_email_issues', 'select,insert,update,delete,truncate')`)).toBe("f");
      expect(run(`select has_function_privilege('${role}', 'public.dentvid_flag_email_issue(uuid,text,text,text,text,timestamptz)', 'execute')`)).toBe("f");
    }
    reset();
    expect(run(`begin; set local role service_role; ${flag("bounced", "s1")}; commit;`)).toBe("flagged,0");
  });

  it("refuses a detail that contains an address, and an unknown kind", () => {
    reset();
    expect(() => run(`select * from public.dentvid_flag_email_issue('${C}', '${H}', 'bounced', '550 <dr@clinic.example>', 'x', now())`)).toThrow(/check/);
    expect(() => run(flag("opened", "x"))).toThrow(/kind/);
  });
});
