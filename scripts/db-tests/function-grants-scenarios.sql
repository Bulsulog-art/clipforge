-- Who may call the ClipForge credit functions (security round 2026-12-03, C9). Prints, for anon and
-- for a signed-in user, whether each call is allowed; every call is undone.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
insert into auth.users (id, email) values ('11111111-1111-4111-8111-111111111111', 'grants@example.test') on conflict do nothing;
insert into clipforge.profiles (id, email) values ('11111111-1111-4111-8111-111111111111', 'grants@example.test') on conflict do nothing;

create temp table result (name text, allowed boolean);
grant all on result to anon, authenticated;
create function pg_temp.try(r text, call text) returns boolean language plpgsql as $$
begin
  begin
    execute format('set local role %I', r);
    execute call;
    raise exception using errcode = 'P0099';
  exception
    when sqlstate 'P0099' then reset role; return true;
    when insufficient_privilege then reset role; return false;
  end;
end $$;

insert into result
select r || ' ' || f, pg_temp.try(r, c)
  from (values ('anon'), ('authenticated')) roles(r),
       (values
         ('grant_credits', $c$select clipforge.grant_credits('11111111-1111-4111-8111-111111111111', 100000, 'purchase', 'poc', null)$c$),
         ('consume_credits', $c$select clipforge.consume_credits('11111111-1111-4111-8111-111111111111', 1, 'poc', null)$c$),
         ('reap_stuck_jobs', $c$select clipforge.reap_stuck_jobs('0 seconds')$c$),
         -- C9b (final recheck): cloud 00001 + "profile self update" let a user set their own credits and tier.
         ('profiles credits_balance', $c$update clipforge.profiles set credits_balance = 100000 where id = '11111111-1111-4111-8111-111111111111'$c$),
         ('profiles display_name', $c$update clipforge.profiles set display_name = 'x' where id = '11111111-1111-4111-8111-111111111111'$c$),
         ('profiles tier', $c$update clipforge.profiles set tier = tier where id = '11111111-1111-4111-8111-111111111111'$c$),
         ('music_tracks insert', $c$insert into clipforge.music_tracks (name, duration_sec, storage_path) values ('poc', 1, 'poc.mp3')$c$)
       ) calls(f, c);

\pset tuples_only on
\pset format unaligned
select name || '|' || case when allowed then 'allowed' else 'refused' end from result order by name;
