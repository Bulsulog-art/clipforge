-- ============================================================
-- DentVideo Meta (Facebook / Instagram) ad measurement (Liman) — NOT applied
-- automatically. Additive and idempotent; safe to run twice. Apply by hand
-- after 0019 (it replaces 0019's purge function with one that also purges
-- this table). The web app works without it: the write fails soft (logged
-- "apply migration 0029") and no payment event is sent to Meta.
--
-- dentvid_meta_consents: one row per account whose browser ACCEPTED the Meta
--   prompt before signing up (web/src/lib/dentvid/meta-server.ts
--   recordMetaSignup). It keeps what the later payment event to Meta's
--   Conversions API needs and has no browser for: Meta's own click id (_fbc)
--   and browser id (_fbp), and the browser's user agent. No email (read from
--   the account when the event is sent, and sent only as a SHA-256 hash), no
--   IP, no name, no clinic data. No row = no consent = nothing sent.
--
-- Privacy (privacy policy §2–§5, §7): deleted 90 days after the click (or the
-- consent, when there was no click) by public.dentvid_purge_ad_data(), and
-- with the account (on delete cascade). Service role only: RLS on, no
-- policies, no grants to anon or authenticated.
-- ============================================================

create table if not exists public.dentvid_meta_consents (
  id            bigint generated always as identity primary key,
  owner_id      uuid not null unique references auth.users(id) on delete cascade,
  fbc           text check (fbc is null or fbc ~ '^fb\.[0-9]\.[0-9]{10,13}\.[A-Za-z0-9_.-]{8,500}$'),
  fbp           text check (fbp is null or fbp ~ '^fb\.[0-9]\.[0-9]{10,13}\.[A-Za-z0-9_.-]{4,100}$'),
  user_agent    text check (user_agent is null or length(user_agent) <= 400),
  consented_at  timestamptz not null,
  clicked_at    timestamptz,
  created_at    timestamptz not null default now()
);

create index if not exists dentvid_meta_consents_age on public.dentvid_meta_consents ((coalesce(clicked_at, consented_at)));

alter table public.dentvid_meta_consents enable row level security;
-- No policies on purpose: only the service role (which bypasses RLS) reads or writes.
revoke all on public.dentvid_meta_consents from anon, authenticated;

comment on table public.dentvid_meta_consents is 'DentVideo: accounts that accepted Meta ad measurement before sign-up (fbc, fbp, user agent). Deleted 90 days after the click or consent. Service role only.';

-- Retention (replaces 0019's version): Google click data and Meta consent rows older than 90 days.
create or replace function public.dentvid_purge_ad_data()
returns integer
language sql
security definer
set search_path = public
as $$
  with a as (delete from public.dentvid_ad_clicks where clicked_at < now() - interval '90 days' returning 1),
       b as (delete from public.dentvid_ad_conversions where clicked_at < now() - interval '90 days' returning 1),
       c as (delete from public.dentvid_meta_consents where coalesce(clicked_at, consented_at) < now() - interval '90 days' returning 1)
  select ((select count(*) from a) + (select count(*) from b) + (select count(*) from c))::integer;
$$;

revoke all on function public.dentvid_purge_ad_data() from public, anon, authenticated;
grant execute on function public.dentvid_purge_ad_data() to service_role;

-- Checks (run after applying) -------------------------------------------------
-- select relrowsecurity from pg_class where relname = 'dentvid_meta_consents';                 -- t
-- select count(*) from pg_policies where tablename = 'dentvid_meta_consents';                   -- 0
-- select has_table_privilege('anon', 'public.dentvid_meta_consents', 'select');                -- f
-- select has_table_privilege('authenticated', 'public.dentvid_meta_consents', 'select');       -- f
-- select has_function_privilege('anon', 'public.dentvid_purge_ad_data()', 'execute');          -- f
-- select public.dentvid_purge_ad_data();                                                        -- rows deleted (0019's tables still purged)
-- select count(*) from public.dentvid_meta_consents;                                            -- 0 until the pixel is configured
