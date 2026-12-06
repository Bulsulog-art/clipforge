-- ============================================================
-- 0040  dentvid_assistant_usage: what each in-app assistant message cost, per clinic
--
-- Why: the in-app assistant (owner direction 2026-12-06; web/src/lib/dentvid/assistant*.ts) calls
-- the Claude API for signed-in clinics. Its hard caps live in Redis (assistant-budget.ts); this
-- table is the durable record behind them: one row per message with token counts, the cost in
-- "units" (input-token equivalents), the outcome and the tool names. Numbers and tool names only:
-- no question, no answer, no script text. The conversation itself is stored nowhere.
-- Code: web/src/lib/dentvid/assistant-usage.ts (logAssistantUsage).
--
-- Only the service role writes or reads this table (the app server). RLS on, no client policy,
-- anon/authenticated revoked. Until this file is applied the web app logs the same line to the
-- server log and skips the insert quietly (ten-minute backoff): the assistant works without it.
-- New table, no existing rows: nothing to backfill.
--
-- Number: 0040, leaving 0039 free for the customer-control work that is in flight on another
-- branch. It depends on nothing after 0001's dentvid_clinics; any order is fine.
-- ============================================================

set lock_timeout = '5s';

create table if not exists public.dentvid_assistant_usage (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  clinic_id          uuid not null references public.dentvid_clinics(id) on delete cascade,
  owner_id           uuid not null,
  model              text not null check (char_length(model) between 1 and 80),
  outcome            text not null check (outcome in ('answered', 'refused', 'provider_error', 'internal_error', 'truncated')),
  rounds             smallint not null check (rounds between 0 and 16),
  input_tokens       integer not null check (input_tokens >= 0),
  output_tokens      integer not null check (output_tokens >= 0),
  cache_read_tokens  integer not null check (cache_read_tokens >= 0),
  cache_write_tokens integer not null check (cache_write_tokens >= 0),
  units              integer not null check (units >= 0),
  tools              text[] not null default '{}' check (cardinality(tools) <= 16),
  locale             text not null check (char_length(locale) between 2 and 8)
);

create index if not exists dentvid_assistant_usage_clinic_idx on public.dentvid_assistant_usage (clinic_id, created_at desc);
create index if not exists dentvid_assistant_usage_created_idx on public.dentvid_assistant_usage (created_at desc);

alter table public.dentvid_assistant_usage enable row level security;
revoke all on public.dentvid_assistant_usage from anon, authenticated;
grant select, insert on public.dentvid_assistant_usage to service_role;

comment on table public.dentvid_assistant_usage is 'One row per in-app assistant message: token counts, cost units, outcome, tool names. No message text. Service role only.';

-- ------------------------------------------------------------
-- Check queries (run after applying; each line says what to expect)
--
-- 1. The table exists with RLS on (expect 1 row, relrowsecurity = t):
-- select relname, relrowsecurity from pg_class where oid = 'public.dentvid_assistant_usage'::regclass;
--
-- 2. No client policy (expect 0 rows):
-- select policyname from pg_policies where schemaname = 'public' and tablename = 'dentvid_assistant_usage';
--
-- 3. Clients have no privilege (expect 0 rows):
-- select grantee, privilege_type from information_schema.role_table_grants
--   where table_schema = 'public' and table_name = 'dentvid_assistant_usage' and grantee in ('anon', 'authenticated');
--
-- 4. A valid row goes in (expect INSERT 0 1; rolled back):
-- begin; insert into public.dentvid_assistant_usage (clinic_id, owner_id, model, outcome, rounds, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, units, tools, locale)
--   select id, owner_id, 'claude-haiku-5-5', 'answered', 2, 900, 300, 9000, 0, 3300, array['get_clinic'], 'en' from public.dentvid_clinics limit 1; rollback;
--
-- 5. The guards refuse a bad row (expect ERROR 23514 check constraint, each; rolled back):
-- begin; insert into public.dentvid_assistant_usage (clinic_id, owner_id, model, outcome, rounds, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, units, locale)
--   select id, owner_id, 'claude-haiku-5-5', 'done', 1, 1, 1, 0, 0, 6, 'en' from public.dentvid_clinics limit 1; rollback;        -- outcome
-- begin; insert into public.dentvid_assistant_usage (clinic_id, owner_id, model, outcome, rounds, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, units, locale)
--   select id, owner_id, 'claude-haiku-5-5', 'answered', 1, -1, 1, 0, 0, 6, 'en' from public.dentvid_clinics limit 1; rollback;   -- negative tokens
--
-- 6. As a client (expect ERROR 42501 permission denied, both):
-- begin; set local role authenticated; select * from public.dentvid_assistant_usage limit 1; rollback;
-- begin; set local role anon; select * from public.dentvid_assistant_usage limit 1; rollback;
--
-- 7. Spend per clinic this month, most first (units / 1,000,000 * 0.10 = USD):
-- select clinic_id, count(*) as messages, sum(units) as units, round(sum(units) / 1000000.0 * 0.10, 4) as usd
--   from public.dentvid_assistant_usage where created_at >= date_trunc('month', now()) group by clinic_id order by units desc limit 20;
