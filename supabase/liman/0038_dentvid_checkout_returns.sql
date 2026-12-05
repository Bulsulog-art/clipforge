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
    check (resolution is null or resolution in ('activated', 'not_paid', 'expired')),
  constraint dentvid_checkout_returns_resolved_pair
    check ((resolved_at is null) = (resolution is null))
);

create index if not exists dentvid_checkout_returns_clinic_idx
  on public.dentvid_checkout_returns (clinic_id, returned_at desc);

alter table public.dentvid_checkout_returns enable row level security;
revoke all on table public.dentvid_checkout_returns from anon, authenticated;
grant select, insert, update, delete on table public.dentvid_checkout_returns to service_role;

-- Checks (run after applying) -------------------------------------------------
-- Table, RLS on, no policies (expect: t, 0):
-- select relrowsecurity from pg_class where oid = 'public.dentvid_checkout_returns'::regclass;
-- select count(*) from pg_policies where schemaname = 'public' and tablename = 'dentvid_checkout_returns';
--
-- Clients have no grants (expect: 0 rows):
-- select grantee, privilege_type from information_schema.role_table_grants
--   where table_schema = 'public' and table_name = 'dentvid_checkout_returns' and grantee in ('anon', 'authenticated');
--
-- Guards (each must fail; rolled back):
-- begin;
--   insert into public.dentvid_checkout_returns (clinic_id, subscription_id)
--     select id, 'bad id;drop' from public.dentvid_clinics limit 1;                 -- ERROR 23514 sub_fmt
--   rollback;
-- begin;
--   insert into public.dentvid_checkout_returns (clinic_id, resolution)
--     select id, 'activated' from public.dentvid_clinics limit 1;                   -- ERROR 23514 resolved_pair
-- rollback;
--
-- A valid row goes in (rolled back):
-- begin;
--   insert into public.dentvid_checkout_returns (clinic_id, subscription_id, status)
--     select id, 'sub_0Ntest', 'active' from public.dentvid_clinics limit 1;       -- INSERT 0 1
-- rollback;
--
-- As a client (expect ERROR 42501 permission denied):
-- begin; set local role authenticated; select * from public.dentvid_checkout_returns limit 1; rollback;
