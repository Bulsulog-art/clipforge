-- ============================================================
-- 0038  dentvid_checkout_returns: a durable "the clinic came back from checkout" marker
--
-- Why: when a clinic returns from Dodo's hosted checkout (/app?billing=success&subscription_id=…)
-- but the webhook has not arrived yet, the app used to show the plan picker again after 15 minutes
-- and let the clinic pay a second time. The web app now records the return here and, while the
-- marker holds (up to 48 h, nothing activated, Dodo does not say the payment failed), refuses a new
-- checkout and shows "We're confirming your payment. Please don't pay again."
-- Code: web/src/lib/dentvid/checkout-return.ts (store + live lookup) and checkout-return-rule.ts.
--
-- Only the service role writes or reads this table (the app server). No client policy: RLS on,
-- anon/authenticated revoked. Until this file is applied the web app falls back to a 48 h Redis key
-- and logs "apply supabase/liman/0038_dentvid_checkout_returns.sql" once.
-- New table, no existing rows: nothing to backfill.
--
-- A marker is recorded only when the URL names a Dodo subscription or payment AND the clinic opened a
-- checkout in the last two hours (so a forged ?billing=success link blocks nobody). The owner can settle a
-- marker from /dentvideo/admin/clinic/<id> ("Clear payment-confirming hold", resolution 'cleared').
--
-- Number: 0038 depends on nothing in 0037 (PR #332, dentvid_email_issues); either order is fine.
-- Switch-over: markers written to Redis before this file is applied are still read for their 48 h
-- (the store consults Redis when the table has no row for the clinic).
-- ============================================================

set lock_timeout = '5s';

create table if not exists public.dentvid_checkout_returns (
  id               uuid primary key default gen_random_uuid(),
  clinic_id        uuid not null references public.dentvid_clinics(id) on delete cascade,
  returned_at      timestamptz not null default now(),
  subscription_id  text,
  payment_id       text,
  status           text,
  params           jsonb not null default '{}'::jsonb,
  last_checked_at  timestamptz,
  resolved_at      timestamptz,
  resolution       text,
  constraint dentvid_checkout_returns_sub_fmt
    check (subscription_id is null or subscription_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  constraint dentvid_checkout_returns_pay_fmt
    check (payment_id is null or payment_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  constraint dentvid_checkout_returns_status_fmt
    check (status is null or status ~ '^[a-z_]{1,40}$'),
  constraint dentvid_checkout_returns_params_obj
    check (jsonb_typeof(params) = 'object' and pg_column_size(params) <= 2048),
  constraint dentvid_checkout_returns_resolution
    check (resolution is null or resolution in ('activated', 'not_paid', 'not_ours', 'cleared', 'expired')),
  constraint dentvid_checkout_returns_resolved_pair
    check ((resolved_at is null) = (resolution is null))
);

create index if not exists dentvid_checkout_returns_clinic_idx
  on public.dentvid_checkout_returns (clinic_id, returned_at desc);

alter table public.dentvid_checkout_returns enable row level security;
revoke all on table public.dentvid_checkout_returns from anon, authenticated;
grant select, insert, update, delete on table public.dentvid_checkout_returns to service_role;

-- Checks (run after applying) -------------------------------------------------
-- 1. Table, RLS on, no policies (expect: t, 0):
-- select relrowsecurity from pg_class where oid = 'public.dentvid_checkout_returns'::regclass;
-- select count(*) from pg_policies where schemaname = 'public' and tablename = 'dentvid_checkout_returns';
--
-- 2. Clients have no table grants and no column grants (expect: 0 rows, 0 rows):
-- select grantee, privilege_type from information_schema.role_table_grants
--   where table_schema = 'public' and table_name = 'dentvid_checkout_returns' and grantee in ('anon', 'authenticated');
-- select grantee, column_name, privilege_type from information_schema.role_column_grants
--   where table_schema = 'public' and table_name = 'dentvid_checkout_returns' and grantee in ('anon', 'authenticated');
--
-- 3. The guards need a clinic to point at (expect: 1 or more; with 0 every guard below would be
--    "INSERT 0 0" and prove nothing, so stop here):
-- select count(*) from public.dentvid_clinics;
--
-- 4. Guards (each must fail with ERROR 23514 naming the constraint; each is rolled back):
-- begin; insert into public.dentvid_checkout_returns (clinic_id, subscription_id)
--   select id, 'bad id;drop' from public.dentvid_clinics limit 1; rollback;          -- sub_fmt
-- begin; insert into public.dentvid_checkout_returns (clinic_id, payment_id)
--   select id, 'pay 1' from public.dentvid_clinics limit 1; rollback;                -- pay_fmt
-- begin; insert into public.dentvid_checkout_returns (clinic_id, status)
--   select id, 'ACTIVE<x>' from public.dentvid_clinics limit 1; rollback;            -- status_fmt
-- begin; insert into public.dentvid_checkout_returns (clinic_id, params)
--   select id, '[1]'::jsonb from public.dentvid_clinics limit 1; rollback;           -- params_obj
-- begin; insert into public.dentvid_checkout_returns (clinic_id, resolved_at, resolution)
--   select id, now(), 'paid' from public.dentvid_clinics limit 1; rollback;          -- resolution
-- begin; insert into public.dentvid_checkout_returns (clinic_id, resolution)
--   select id, 'activated' from public.dentvid_clinics limit 1; rollback;            -- resolved_pair
--
-- 5. Valid rows go in (expect INSERT 0 1 each; rolled back):
-- begin; insert into public.dentvid_checkout_returns (clinic_id, subscription_id, status)
--   select id, 'sub_0Ntest', 'active' from public.dentvid_clinics limit 1; rollback;
-- begin; insert into public.dentvid_checkout_returns (clinic_id, payment_id, resolved_at, resolution)
--   select id, 'pay_0Ntest', now(), 'cleared' from public.dentvid_clinics limit 1; rollback;
--
-- 6. As a client (expect ERROR 42501 permission denied, both):
-- begin; set local role authenticated; select * from public.dentvid_checkout_returns limit 1; rollback;
-- begin; set local role anon; select * from public.dentvid_checkout_returns limit 1; rollback;
--
-- 7. Open holds right now (normally 0 or a handful; each settles within 48 h):
-- select clinic_id, returned_at, status from public.dentvid_checkout_returns
--   where resolved_at is null and returned_at > now() - interval '48 hours' order by returned_at desc;
