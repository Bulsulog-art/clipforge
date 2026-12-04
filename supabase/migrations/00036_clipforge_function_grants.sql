-- ============================================================
-- ClipForge: the credit functions are callable only with the service key (cloud project).
-- NOT applied automatically. Only if ClipForge still runs on the cloud project: review, then apply
-- by hand (the project's SQL editor) and run the checks at the bottom. Idempotent.
-- Liman needs nothing: its 0017 already grants exactly this (service_role only; redeem_referral
-- also to authenticated).
--
-- Why (security round 2026-12-03, C9; docs/SECURITY.md): 00001 ran
--   alter default privileges in schema clipforge grant all on functions to anon, authenticated, ...
-- so every function created after it is executable by anon and by any signed-in user, and nothing
-- later revoked that (00012 and 00019 revoke only from PUBLIC, which does not touch the explicit
-- anon/authenticated grants). Replaying 00001..00034 on PostgreSQL 16 shows anon may execute
-- grant_credits, consume_credits, record_refund, refill_free_credits and reap_stuck_jobs. With the
-- project's public anon key and the clipforge schema exposed to the API (the apps call rpc() on
-- it), that is: POST /rest/v1/rpc/grant_credits {"p_user_id": <any>, "p_amount": 100000, "p_kind":
-- "purchase"} mints credits for anyone, consume_credits drains anyone's, reap_stuck_jobs('0 s')
-- fails and refunds every running job. Only the worker and the webhooks call these, with the
-- service key; users call only redeem_referral and redeem_promo (web/src/app/api/referrals/apply,
-- web/src/app/api/promo/redeem, with the user's session).
-- ============================================================

set lock_timeout = '5s';

do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'clipforge'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- The two a signed-in user calls (each reads auth.uid() itself).
do $$
begin
  if to_regprocedure('clipforge.redeem_referral(text)') is not null then
    grant execute on function clipforge.redeem_referral(text) to authenticated;
  end if;
  if to_regprocedure('clipforge.redeem_promo(text)') is not null then
    grant execute on function clipforge.redeem_promo(text) to authenticated;
  end if;
end $$;

-- 00001's schema default no longer hands new functions to anon and authenticated by name. A new
-- function still gets PostgreSQL's global default (EXECUTE for PUBLIC, which per-schema defaults
-- cannot take away; checked on PostgreSQL 16), so every new security-definer function needs its own
-- "revoke all ... from public", as Liman's 0017 does.
alter default privileges in schema clipforge revoke execute on functions from anon, authenticated;

-- The same default (00001: "grant all on tables to anon, authenticated") with 00001's policy "profile self
-- update" (no column list) lets a signed-in user set their own credits_balance and tier: PATCH
-- /rest/v1/profiles?id=eq.<own id> {"credits_balance": 100000, "tier": "pro"} (final recheck of round
-- 2026-12-03, C9b; replayed on PostgreSQL 16). Liman's 0017 already allows only the columns below. A
-- column grant does nothing while the table-wide UPDATE stands, so the table privilege goes first.
-- The server writes everything else (tier, credits, signup_source) with the service key.
revoke insert, update, delete on clipforge.profiles from anon, authenticated;
grant update (display_name, avatar_url, niche, brand_color, push_preferences) on clipforge.profiles to authenticated;
-- music_tracks has no row-level security on the cloud project (00007), so the same default let anon and
-- any user rewrite the catalogue the worker reads (storage_path included). Read only, as on Liman.
revoke insert, update, delete on clipforge.music_tracks from anon, authenticated;

-- Checks (run after applying) -------------------------------------------------
-- Who may call what (expect anon false everywhere; authenticated true only for redeem_referral and
-- redeem_promo):
-- select p.oid::regprocedure, has_function_privilege('anon', p.oid, 'execute') as anon,
--        has_function_privilege('authenticated', p.oid, 'execute') as authenticated
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'clipforge' order by 1;
--
-- Profile columns a signed-in user may update (expect exactly: avatar_url, brand_color, display_name,
-- niche, push_preferences) and no table-wide write on profiles or music_tracks for anon/authenticated
-- (expect 0):
-- select column_name from information_schema.column_privileges where table_schema = 'clipforge'
--    and table_name = 'profiles' and grantee = 'authenticated' and privilege_type = 'UPDATE' order by 1;
-- select count(*) from information_schema.role_table_grants where table_schema = 'clipforge'
--    and table_name in ('profiles', 'music_tracks') and grantee in ('anon', 'authenticated')
--    and privilege_type in ('INSERT', 'UPDATE', 'DELETE');
--
-- Credits granted outside the server (read-only; kinds the server never writes from a user call):
-- select kind, count(*), sum(amount) from clipforge.credit_events
--  where created_at > now() - interval '90 days' group by 1 order by 1;
--
-- Then, from the app: redeem a referral code and a promo code (still work), buy credits (the
-- webhook still grants), start a job (the worker still charges).
