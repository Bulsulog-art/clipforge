-- ============================================================
-- DentVideo: email that could not reach a clinic (Liman) — NOT applied automatically.
-- Additive and idempotent; safe to run twice. Apply by hand AFTER the web deploy (the web
-- app works without it: the Resend webhook logs "apply migration 0037", still alerts the
-- owner and answers 200, and the app shows no banner). Changes no existing row.
--
-- dentvid_email_issues: at most one row per clinic, written by POST
--   /api/dentvideo/resend/webhook (web/src/lib/dentvid/email-issues.ts) when Resend reports
--   that an email to the clinic's account address bounced, was marked as spam, or is being
--   delayed. The app shows a banner while the row exists AND its address hash still matches
--   the account's address; the clinic clears it with "This address is right"
--   (POST /api/dentvideo/email-status), and a changed address no longer matches, so the
--   banner goes away by itself.
--
-- Privacy: no address is stored, only its SHA-256 (lower-cased, trimmed), and no email
--   content; `detail` is Resend's short bounce reason (≤ 300 chars). Deleted with the clinic
--   (on delete cascade). Service role only: RLS on, no policies, no grants to anon or
--   authenticated.
--
-- Idempotency: `last_event_id` is the Svix message id (svix-id) of the last event applied;
--   the webhook skips an event whose id it already holds (Redis also deduplicates).
-- ============================================================

set lock_timeout = '5s';

create table if not exists public.dentvid_email_issues (
  clinic_id      uuid primary key references public.dentvid_clinics(id) on delete cascade,
  address_hash   text not null check (address_hash ~ '^[0-9a-f]{64}$'),
  kind           text not null check (kind in ('bounced', 'complained', 'delayed')),
  detail         text check (detail is null or length(detail) <= 300),
  last_event_id  text not null check (length(last_event_id) between 1 and 200),
  events         integer not null default 1 check (events >= 1),
  first_at       timestamptz not null default now(),
  last_at        timestamptz not null default now()
);

alter table public.dentvid_email_issues enable row level security;
-- No policies on purpose: only the service role (which bypasses RLS) reads or writes.
revoke all on public.dentvid_email_issues from anon, authenticated;

comment on table public.dentvid_email_issues is 'DentVideo: an email to the clinic''s account address bounced / was marked as spam / is delayed (Resend webhook). SHA-256 of the address only. Service role only.';

-- Checks (run after applying) -------------------------------------------------
-- select relrowsecurity from pg_class where relname = 'dentvid_email_issues';                     -- t
-- select count(*) from pg_policies where tablename = 'dentvid_email_issues';                       -- 0
-- select has_table_privilege('anon', 'public.dentvid_email_issues', 'select');                    -- f
-- select has_table_privilege('authenticated', 'public.dentvid_email_issues', 'select');           -- f
-- select has_table_privilege('authenticated', 'public.dentvid_email_issues', 'insert');           -- f
-- select count(*) from public.dentvid_email_issues;                                                -- 0 until the first bounce
-- Existing rows are untouched (run before and after; must match):
-- select plan, count(*) from public.dentvid_clinics group by plan order by plan;
--
-- Guards (rolled back; expect each insert to fail with a check violation, 23514):
-- begin;
--   insert into public.dentvid_email_issues (clinic_id, address_hash, kind, last_event_id)
--     select id, 'not-a-hash', 'bounced', 'msg_1' from public.dentvid_clinics limit 1;               -- 23514
-- rollback;
-- begin;
--   insert into public.dentvid_email_issues (clinic_id, address_hash, kind, last_event_id)
--     select id, repeat('a', 64), 'opened', 'msg_1' from public.dentvid_clinics limit 1;            -- 23514
-- rollback;
