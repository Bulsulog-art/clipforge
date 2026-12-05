-- ============================================================
-- DentVideo: email that could not reach a clinic (Liman) — NOT applied automatically.
-- Additive and idempotent; safe to run twice. Apply by hand AFTER the web deploy (the web
-- app works without it: the Resend webhook logs "apply migration 0037", still alerts the
-- owner about bounces and spam reports and answers 200, and the app shows no banner).
-- Changes no existing row.
--
-- dentvid_email_issues: at most one row per clinic, written ONLY through
--   public.dentvid_flag_email_issue() (below) by POST /api/dentvideo/resend/webhook
--   (web/src/lib/dentvid/email-issues.ts):
--     bounced / complained  an email to the clinic's account address bounced or was marked
--                           as spam. The app shows a banner while confirmed_at is null and
--                           the address hash still matches the account's address.
--     delayed               Resend is still retrying. Never shown to the clinic; counted
--                           (delays, delay_since: a rolling 7 days) so the owner hears only
--                           when it keeps happening (3 within 7 days). Removed when Resend
--                           reports email.delivered for that address.
--   "This address is right" in the app sets confirmed_at (a record, not a delete) and alerts
--   the owner to lift Resend's suppression; a new bounce clears confirmed_at again.
--
-- Precedence is decided in ONE statement under a row lock (the function), so two events for
-- the same clinic delivered at once cannot let a delay overwrite a bounce.
--
-- Privacy: no address is stored, only its SHA-256 (lower-cased, trimmed); `detail` is Resend's
--   short bounce reason with every email address in it replaced by "<address>" (the web app
--   redacts before writing; ≤ 300 chars). No email content. Deleted with the clinic (on delete
--   cascade). Service role only: RLS on, no policies, no grants to anon or authenticated.
--
-- Idempotency: `last_event_id` is the Svix message id (svix-id) of the last event applied;
--   the function answers 'duplicate' for an id it already holds (Redis also deduplicates).
-- ============================================================

set lock_timeout = '5s';

create table if not exists public.dentvid_email_issues (
  clinic_id      uuid primary key references public.dentvid_clinics(id) on delete cascade,
  address_hash   text not null check (address_hash ~ '^[0-9a-f]{64}$'),
  kind           text not null check (kind in ('bounced', 'complained', 'delayed')),
  detail         text check (detail is null or (length(detail) <= 300 and detail !~ '[^[:space:]<>@]+@[^[:space:]<>@]+')),
  last_event_id  text not null check (length(last_event_id) between 1 and 200),
  events         integer not null default 1 check (events >= 1),
  delays         integer not null default 0 check (delays >= 0),
  delay_since    timestamptz,
  confirmed_at   timestamptz,
  first_at       timestamptz not null default now(),
  last_at        timestamptz not null default now()
);

alter table public.dentvid_email_issues enable row level security;
-- No policies on purpose: only the service role (which bypasses RLS) reads or writes.
revoke all on public.dentvid_email_issues from anon, authenticated;
grant select, insert, update, delete on public.dentvid_email_issues to service_role;

comment on table public.dentvid_email_issues is 'DentVideo: an email to the clinic''s account address bounced / was marked as spam / keeps being delayed (Resend webhook). SHA-256 of the address only. Service role only.';

-- One event, applied atomically. Returns the outcome and the rolling delay count:
--   flagged    written (a bounce / report replaces anything and clears confirmed_at;
--              a delay is counted)
--   kept       a delay for a clinic whose row is a bounce or a report: nothing changes
--   duplicate  this svix-id was already applied
create or replace function public.dentvid_flag_email_issue(
  p_clinic uuid, p_hash text, p_kind text, p_detail text, p_event text, p_at timestamptz
)
returns table (o_outcome text, o_delays integer)
language plpgsql
-- Invoker's rights: only the service role (granted below) can call it, and it writes with the
-- service role's own table grants. A pinned search_path, pg_catalog first, so no object in another
-- schema can stand in for a built-in.
security invoker
set search_path = pg_catalog, public
as $$
declare
  r public.dentvid_email_issues%rowtype;
  n integer;
begin
  if p_kind not in ('bounced', 'complained', 'delayed') then
    raise exception 'dentvid_flag_email_issue: kind %', p_kind using errcode = '22023';
  end if;

  -- Insert, or lock the existing row. If the row is removed between the two (email.delivered
  -- deleting a delay row, or the clinic deleted), try the insert again: this event is never lost
  -- and 'flagged' is never returned without a row.
  loop
    insert into public.dentvid_email_issues as t (clinic_id, address_hash, kind, detail, last_event_id, events, delays, delay_since, first_at, last_at)
    values (p_clinic, p_hash, p_kind, p_detail, p_event, 1,
            case when p_kind = 'delayed' then 1 else 0 end,
            case when p_kind = 'delayed' then p_at end,
            p_at, p_at)
    on conflict (clinic_id) do nothing;
    if found then
      return query select 'flagged'::text, (case when p_kind = 'delayed' then 1 else 0 end)::integer;
      return;
    end if;
    -- The row exists: lock it, so a concurrent event for this clinic waits for this one.
    select * into r from public.dentvid_email_issues t where t.clinic_id = p_clinic for update;
    exit when found;
  end loop;
  if r.last_event_id = p_event then
    return query select 'duplicate'::text, r.delays;
    return;
  end if;

  if p_kind = 'delayed' then
    -- A delay never replaces a bounce or a spam report.
    if r.kind <> 'delayed' then
      return query select 'kept'::text, r.delays;
      return;
    end if;
    n := case when r.address_hash = p_hash and r.delay_since is not null and r.delay_since > p_at - interval '7 days' then r.delays + 1 else 1 end;
    update public.dentvid_email_issues t
       set address_hash = p_hash, detail = p_detail, last_event_id = p_event, events = r.events + 1,
           delays = n, delay_since = case when n = 1 then p_at else r.delay_since end, last_at = p_at
     where t.clinic_id = p_clinic;
    return query select 'flagged'::text, n;
    return;
  end if;

  update public.dentvid_email_issues t
     set kind = p_kind, address_hash = p_hash, detail = p_detail, last_event_id = p_event, events = r.events + 1,
         delays = 0, delay_since = null, confirmed_at = null, last_at = p_at
   where t.clinic_id = p_clinic;
  return query select 'flagged'::text, 0;
end;
$$;

revoke all on function public.dentvid_flag_email_issue(uuid, text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.dentvid_flag_email_issue(uuid, text, text, text, text, timestamptz) to service_role;

-- Checks (run after applying) -------------------------------------------------
-- select relrowsecurity from pg_class where relname = 'dentvid_email_issues';                          -- t
-- select count(*) from pg_policies where tablename = 'dentvid_email_issues';                            -- 0
-- select has_table_privilege('anon', 'public.dentvid_email_issues', 'select');                         -- f
-- select has_table_privilege('authenticated', 'public.dentvid_email_issues', 'select');                -- f
-- select has_table_privilege('authenticated', 'public.dentvid_email_issues', 'insert,update,delete,truncate'); -- f
-- select has_table_privilege('service_role', 'public.dentvid_email_issues', 'insert');                    -- t
-- select has_table_privilege('service_role', 'public.dentvid_email_issues', 'update');                    -- t
-- select has_function_privilege('service_role', 'public.dentvid_flag_email_issue(uuid,text,text,text,text,timestamptz)', 'execute');   -- t
-- select has_function_privilege('authenticated', 'public.dentvid_flag_email_issue(uuid,text,text,text,text,timestamptz)', 'execute'); -- f
-- select rolbypassrls from pg_roles where rolname = 'service_role';                                     -- t (Supabase default; the invoker function relies on it)
-- select prosecdef, proconfig from pg_proc where proname = 'dentvid_flag_email_issue';                    -- f, {"search_path=pg_catalog, public"}
-- select count(*) from public.dentvid_email_issues;                                                     -- 0 until the first event
-- Existing rows are untouched (run before and after; must match):
-- select plan, count(*) from public.dentvid_clinics group by plan order by plan;
--
-- The service role can write, and precedence holds (rolled back; take any clinic id):
-- begin;
--   set local role service_role;
--   select * from public.dentvid_flag_email_issue('<clinic id>', repeat('a', 64), 'bounced', null, 'msg_1', now()); -- flagged, 0
--   select * from public.dentvid_flag_email_issue('<clinic id>', repeat('a', 64), 'delayed', null, 'msg_2', now()); -- kept, 0
--   select * from public.dentvid_flag_email_issue('<clinic id>', repeat('a', 64), 'bounced', null, 'msg_1', now()); -- duplicate, 0
--   select kind from public.dentvid_email_issues where clinic_id = '<clinic id>';                                    -- bounced
-- rollback;
--
-- Guards (rolled back; expect each insert to fail with a check violation, 23514):
-- begin;
--   insert into public.dentvid_email_issues (clinic_id, address_hash, kind, last_event_id)
--     select id, 'not-a-hash', 'bounced', 'msg_1' from public.dentvid_clinics limit 1;                       -- 23514
-- rollback;
-- begin;
--   insert into public.dentvid_email_issues (clinic_id, address_hash, kind, detail, last_event_id)
--     select id, repeat('a', 64), 'bounced', '550 <dr@clinic.example> unknown', 'msg_1' from public.dentvid_clinics limit 1; -- 23514
-- rollback;
