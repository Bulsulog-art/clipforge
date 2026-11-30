-- ============================================================
-- ClipForge: Dodo subscription ledger (security finding N5, docs/SECURITY.md).
-- NOT applied automatically. Apply by hand after review (Liman SQL editor or
-- psql), then run the checks at the bottom. Idempotent; safe to run twice.
--
-- Why: the Dodo webhook used to set profiles.tier = 'free' for whichever
-- account a subscription.cancelled / on_hold / expired / failed event named
-- (metadata user_id, or the checkout email, which Dodo does not verify).
-- Someone who paid one week under a victim's id or address and then cancelled
-- dropped the victim to free. With this ledger a deactivation applies only to
-- the user the subscription belongs to, only if it was that user's active
-- subscription, and only if the user has no other active one
-- (web/src/lib/dodo-ledger.ts).
--
-- Order: deploy the web app first, then apply this file. Until it is applied
-- the webhook keeps the old behaviour (and logs that the ledger is missing);
-- the backfill below then picks up every subscription paid so far, including
-- the ones activated between the deploy and this file.
--
-- clipforge.dodo_subscriptions: one row per Dodo subscription, the ClipForge
-- user it belongs to and its last status. Written only by the service role
-- (the Dodo webhook). RLS on, no policies, no anon/authenticated grants.
-- ============================================================

create table if not exists clipforge.dodo_subscriptions (
  subscription_id  text primary key check (subscription_id ~ '^[A-Za-z0-9_-]{1,120}$'),
  user_id          uuid not null references clipforge.profiles(id) on delete cascade,
  product_id       text,
  -- active, on_hold, cancelled, expired, failed (Dodo's names); inactive = a
  -- pre-ledger subscription that was not the user's latest (backfill only).
  status           text not null check (status in ('active', 'on_hold', 'cancelled', 'expired', 'failed', 'inactive')),
  last_event_type  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists dodo_subscriptions_user_status on clipforge.dodo_subscriptions (user_id, status);

alter table clipforge.dodo_subscriptions enable row level security;
-- 0017 granted every table in the schema to authenticated; this one is service role only.
revoke all on clipforge.dodo_subscriptions from public, anon, authenticated;
grant all on clipforge.dodo_subscriptions to service_role;

comment on table clipforge.dodo_subscriptions is
  'ClipForge: Dodo subscription id -> user -> last status. Deactivations only downgrade the owner of an active subscription (N5). Service role only.';

-- Backfill: every Dodo subscription that ever granted credits (reference
-- dodo:sub:<id>:<period>). A user who is on a paid tier now gets their most
-- recently paid subscription as 'active'; everything else is 'inactive'. So
-- a pre-ledger subscriber can still cancel (their latest subscription is
-- active), and a stranger's cancel of a subscription that never paid for
-- this user changes nothing.
with grants as (
  select ce.user_id,
         substring(ce.reference from '^dodo:sub:([A-Za-z0-9_-]{1,120}):') as subscription_id,
         ce.metadata ->> 'type' as event_type,
         ce.created_at
    from clipforge.credit_events ce
   where ce.kind = 'subscription_grant'
     and ce.reference like 'dodo:sub:%'
), per_sub as (
  -- A subscription belongs to the user its grants went to (one per id; the earliest wins if ever split).
  select distinct on (subscription_id) subscription_id, user_id
    from grants
   where subscription_id is not null
   order by subscription_id, created_at asc
), last_paid as (
  select g.subscription_id, max(g.created_at) as last_at
    from grants g
   where g.subscription_id is not null
   group by g.subscription_id
), latest_per_user as (
  select distinct on (p.user_id) p.user_id, p.subscription_id
    from per_sub p join last_paid l using (subscription_id)
   order by p.user_id, l.last_at desc
)
insert into clipforge.dodo_subscriptions (subscription_id, user_id, status, last_event_type)
select p.subscription_id,
       p.user_id,
       case when lpu.subscription_id is not null and pr.tier <> 'free' then 'active' else 'inactive' end,
       'backfill'
  from per_sub p
  join clipforge.profiles pr on pr.id = p.user_id
  left join latest_per_user lpu on lpu.user_id = p.user_id and lpu.subscription_id = p.subscription_id
on conflict (subscription_id) do nothing;

-- Checks (run after applying) -----------------------------------------------------
-- select relname, relrowsecurity from pg_class where oid = 'clipforge.dodo_subscriptions'::regclass;   -- t
-- select count(*) from pg_policies where schemaname = 'clipforge' and tablename = 'dodo_subscriptions';  -- 0
-- select grantee, privilege_type from information_schema.role_table_grants
--  where table_schema = 'clipforge' and table_name = 'dodo_subscriptions' and grantee in ('anon', 'authenticated', 'PUBLIC');  -- 0 rows
-- Backfill: every subscription that granted credits has a row (0 missing):
-- select count(distinct substring(reference from '^dodo:sub:([A-Za-z0-9_-]{1,120}):')) from clipforge.credit_events ce
--  where kind = 'subscription_grant' and reference like 'dodo:sub:%'
--    and not exists (select 1 from clipforge.dodo_subscriptions s where s.subscription_id = substring(ce.reference from '^dodo:sub:([A-Za-z0-9_-]{1,120}):'));  -- 0
-- At most one active row per user after the backfill:
-- select user_id, count(*) from clipforge.dodo_subscriptions where status = 'active' group by user_id having count(*) > 1;  -- 0 rows
-- Existing rows are untouched (profiles and credits unchanged; compare before/after):
-- select tier, count(*) from clipforge.profiles group by tier;
-- Paid users with no active Dodo row (expected: only users paying through RevenueCat/App Store):
-- select p.id, p.tier, p.revenuecat_app_user_id is not null as has_rc from clipforge.profiles p
--  where p.tier <> 'free' and not exists (select 1 from clipforge.dodo_subscriptions s where s.user_id = p.id and s.status = 'active');
