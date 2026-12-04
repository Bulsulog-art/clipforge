-- Direct uploads to the 'dentvid' bucket with a user's own token (security round 2026-12-03, D1b).
-- Inserts storage.objects rows the way storage-api does (as the user, under row-level security)
-- and prints whether each was allowed. run-clipforge-money.sh compares it with the expected lines.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
insert into storage.buckets (id, name) values ('dentvid', 'dentvid') on conflict do nothing;
insert into auth.users (id, email, raw_app_meta_data) values
  ('33333333-3333-4333-8333-333333333333', 'trial@example.test', '{"product": "dentvideo"}'),
  ('44444444-4444-4444-8444-444444444444', 'practice@example.test', '{"product": "dentvideo"}')
  on conflict do nothing;
-- As the database owner with service-role claims (the web's own writes), past the clinic guards.
select set_config('request.jwt.claims', '{"role": "service_role"}', false) is not null as claims \gset
insert into public.dentvid_clinics (owner_id, profile, plan) values ('33333333-3333-4333-8333-333333333333', '{}', 'trial') on conflict do nothing;
insert into public.dentvid_clinics (owner_id, profile, plan, plan_tier) values ('44444444-4444-4444-8444-444444444444', '{}', 'active', 'practice') on conflict do nothing;
-- An unpaid account with an old logo already stored (it must keep it).
insert into storage.objects (bucket_id, name, metadata) values ('dentvid', '33333333-3333-4333-8333-333333333333/logo-1731081600000.png', '{"size": 1000}') on conflict do nothing;

create temp table result (name text, allowed boolean);
-- Each attempt runs in its own subtransaction and is always undone (the success is signalled by an
-- exception), so one attempt never counts against the quota of the next.
create function pg_temp.try(who uuid, path text) returns boolean language plpgsql as $$
begin
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
    set local role authenticated;
    insert into storage.objects (bucket_id, name, metadata) values ('dentvid', path, '{"size": 1000}');
    raise exception using errcode = 'P0099';
  exception
    when sqlstate 'P0099' then reset role; return true;
    when insufficient_privilege then reset role; return false;
  end;
end $$;

insert into result values
  ('unpaid account, direct logo upload', pg_temp.try('33333333-3333-4333-8333-333333333333', '33333333-3333-4333-8333-333333333333/logo-1731081600001.png')),
  ('paying Practice clinic, direct logo upload', pg_temp.try('44444444-4444-4444-8444-444444444444', '44444444-4444-4444-8444-444444444444/logo-1731081600001.png')),
  ('paying Practice clinic, direct recording upload', pg_temp.try('44444444-4444-4444-8444-444444444444', '44444444-4444-4444-8444-444444444444/recordings/1731081600001.mp4')),
  ('unpaid account, direct recording upload', pg_temp.try('33333333-3333-4333-8333-333333333333', '33333333-3333-4333-8333-333333333333/recordings/1731081600001.mp4')),
  ('paying clinic, a file in another account''s folder', pg_temp.try('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333/recordings/1731081600001.mp4'));

\pset tuples_only on
\pset format unaligned
select name || '|' || case when allowed then 'allowed' else 'refused' end from result order by name;
select 'old logo still stored|' || count(*) from storage.objects where bucket_id = 'dentvid' and name ~ '/logo(-[0-9]+)?\.[a-z]+$';
