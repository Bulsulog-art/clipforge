#!/usr/bin/env bash
# Database tests for the migrations of security round 2026-12-03 (docs/SECURITY.md). They replay the
# migrations on a THROWAWAY PostgreSQL 16 server, with stand-ins for what Supabase provides
# (supabase-stubs.sql), and compare what the reaper refunds, who may insert into the dentvid bucket and
# who may call the credit functions, before and after the new files.
#
# Never point this at Liman or the cloud project: it creates and drops its own databases.
#   DB_TESTS_THROWAWAY=1 PGHOST=/path/to/socket-dir PGPORT=54329 PGUSER=postgres scripts/db-tests/run.sh
# A throwaway server: initdb -D <dir> -A trust -U postgres; pg_ctl -D <dir> -o "-p 54329 -k <dir> -c listen_addresses=''" start
set -euo pipefail
[[ "${DB_TESTS_THROWAWAY:-}" == "1" ]] || { echo "set DB_TESTS_THROWAWAY=1 (and PGHOST/PGPORT of a throwaway server)" >&2; exit 2; }
case "${PGHOST:-}" in /*|localhost|127.0.0.1) ;; *) echo "PGHOST must be a local socket directory or localhost" >&2; exit 2 ;; esac
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
psql_q=(psql -X -q -v ON_ERROR_STOP=1)
tag="dbt_$$"
# The databases are made inside $(...) subshells, so they are found by name to be dropped.
cleanup() {
  local d
  for d in $("${psql_q[@]}" -At -d postgres -c "select datname from pg_database where datname like '${tag}\_%'"); do
    "${psql_q[@]}" -d postgres -c "drop database if exists $d" >/dev/null 2>&1 || true
  done
}
trap cleanup EXIT
fail=0

newdb() { # name uuid_schema
  local d="${tag}_$1"
  "${psql_q[@]}" -d postgres -c "create database $d" -c "alter database $d set search_path = \"\$user\", public, extensions" >/dev/null
  "${psql_q[@]}" -d "$d" -v uuid_schema="$2" -f "$here/supabase-stubs.sql" >/dev/null
  echo "$d"
}
# Both take $without (a file name, optional) to leave one of the base migrations out.
liman() { # name [extra migration files...]
  local d; d="$(newdb "liman_$1" extensions)"; shift
  for f in "$repo"/supabase/liman/*.sql; do
    case "$f" in *0015_studio_*|*0035_clipforge_reaper_refund.sql|*0036_dentvid_storage_no_direct_logo.sql) continue ;; esac
    [[ -n "${without:-}" && "$f" == *"/$without" ]] && continue
    "${psql_q[@]}" -d "$d" -f "$f" >/dev/null 2>&1 || { echo "could not apply $f" >&2; exit 1; }
  done
  for f in "$@"; do "${psql_q[@]}" -d "$d" -f "$f" >/dev/null 2>&1 && "${psql_q[@]}" -d "$d" -f "$f" >/dev/null 2>&1; done # twice: idempotent
  echo "$d"
}
cloud() { # name [extra migration files...]
  local d; d="$(newdb "cloud_$1" public)"; shift
  for f in "$repo"/supabase/migrations/*.sql; do
    case "$f" in *00009_storage_rls.sql|*00035_*|*00036_*) continue ;; esac # 00009: storage policies only, not replayable here
    [[ -n "${without:-}" && "$f" == *"/$without" ]] && continue
    grep -viE "create extension.*pg_cron" "$f" | "${psql_q[@]}" -d "$d" >/dev/null 2>&1 || { echo "could not apply $f" >&2; exit 1; }
  done
  for f in "$@"; do "${psql_q[@]}" -d "$d" -f "$f" >/dev/null 2>&1 && "${psql_q[@]}" -d "$d" -f "$f" >/dev/null 2>&1; done
  echo "$d"
}
expect() { # label db scenario expected
  local got; got="$("${psql_q[@]}" -d "$2" -f "$here/$3" 2>&1)"
  if [[ "$got" == "$4" ]]; then echo "ok   $1"; else echo "FAIL $1"; diff <(echo "$4") <(echo "$got") || true; fail=1; fi
}

reaper_after="A retried job, refunded by the worker before|net=0|failed
B generate, narration refunded, then stuck|net=0|failed
C clips job with a long-source charge, stuck|net=0|failed
D ordinary stuck job|net=0|failed
E stuck translation|net=0|failed
F job running for 10 minutes|net=-1|queued
G reaped before, retried, stuck again|net=0|failed
second pass reaped|0"
reaper_before="${reaper_after/A retried job, refunded by the worker before|net=0/A retried job, refunded by the worker before|net=1}"
reaper_before="${reaper_before/B generate, narration refunded, then stuck|net=0/B generate, narration refunded, then stuck|net=2}"
reaper_before="${reaper_before/C clips job with a long-source charge, stuck|net=0/C clips job with a long-source charge, stuck|net=-2}"

# The reaper attacked with user-written rows (C7b): the writes are refused once 0034 is in, and the reaper
# alone (0035 without 0034) refunds neither another account's charges nor a job whose id is in two
# tables; what is left then (1: an avatar row reusing the id of one's own DELETED paid job) is why 0034
# goes first.
attack_after="1 avatar row on own paid clips job|refused
2 avatar row on victim's paid job|refused
3 avatar row on own deleted job|refused
4 avatar row on victim's deleted job|refused
5 translation row on own generate job|refused
6 job row on own paid translation|refused
7 paid translation made stuck again|refused
attacker got back|0
victim got back|0
paid jobs still ready|3"
attack_before="${attack_after//refused/allowed}"
attack_before="${attack_before/attacker got back|0/attacker got back|7}"
attack_reaper_only="${attack_before/attacker got back|7/attacker got back|1}"

storage_after="paying Practice clinic, direct logo upload|refused
paying Practice clinic, direct recording upload|allowed
paying clinic, a file in another account's folder|refused
unpaid account, direct logo upload|refused
unpaid account, direct recording upload|refused
old logo still stored|1"
storage_before="${storage_after/paying Practice clinic, direct logo upload|refused/paying Practice clinic, direct logo upload|allowed}"
storage_before="${storage_before/unpaid account, direct logo upload|refused/unpaid account, direct logo upload|allowed}"

grants_after="anon consume_credits|refused
anon grant_credits|refused
anon music_tracks insert|refused
anon profiles credits_balance|refused
anon profiles display_name|refused
anon profiles tier|refused
anon reap_stuck_jobs|refused
authenticated consume_credits|refused
authenticated grant_credits|refused
authenticated music_tracks insert|refused
authenticated profiles credits_balance|refused
authenticated profiles display_name|allowed
authenticated profiles tier|refused
authenticated reap_stuck_jobs|refused"
grants_before="${grants_after//refused/allowed}"

expect "Liman reaper before 0035 (double refunds: the bug)" "$(liman reaper_old)" reaper-scenarios.sql "$reaper_before"
expect "Liman reaper after 0035" "$(liman reaper_new "$repo/supabase/liman/0035_clipforge_reaper_refund.sql")" reaper-scenarios.sql "$reaper_after"
expect "cloud reaper before 00035 (the bug)" "$(cloud reaper_old)" reaper-scenarios.sql "$reaper_before"
expect "cloud reaper after 00035" "$(cloud reaper_new "$repo/supabase/migrations/00035_clipforge_reaper_refund.sql")" reaper-scenarios.sql "$reaper_after"
expect "Liman reaper attacked, before 0034 and 0035 (the bug)" "$(without=0034_clipforge_owner_writes.sql liman attack_old)" reaper-attack-scenarios.sql "$attack_before"
expect "Liman reaper attacked, 0034 only" "$(liman attack_0034)" reaper-attack-scenarios.sql "$attack_after"
expect "Liman reaper attacked, 0035 without 0034" "$(without=0034_clipforge_owner_writes.sql liman attack_0035 "$repo/supabase/liman/0035_clipforge_reaper_refund.sql")" reaper-attack-scenarios.sql "$attack_reaper_only"
expect "Liman reaper attacked, 0034 and 0035" "$(liman attack_new "$repo/supabase/liman/0035_clipforge_reaper_refund.sql")" reaper-attack-scenarios.sql "$attack_after"
expect "cloud reaper attacked, before 00034 and 00035 (the bug)" "$(without=00034_clipforge_owner_writes.sql cloud attack_old)" reaper-attack-scenarios.sql "$attack_before"
expect "cloud reaper attacked, 00035 without 00034" "$(without=00034_clipforge_owner_writes.sql cloud attack_0035 "$repo/supabase/migrations/00035_clipforge_reaper_refund.sql")" reaper-attack-scenarios.sql "$attack_reaper_only"
expect "cloud reaper attacked, 00034 and 00035" "$(cloud attack_new "$repo/supabase/migrations/00035_clipforge_reaper_refund.sql")" reaper-attack-scenarios.sql "$attack_after"
expect "dentvid direct uploads before 0036 (the bug)" "$(liman storage_old)" storage-scenarios.sql "$storage_before"
expect "dentvid direct uploads after 0036" "$(liman storage_new "$repo/supabase/liman/0036_dentvid_storage_no_direct_logo.sql")" storage-scenarios.sql "$storage_after"
expect "cloud credit functions before 00036 (the bug)" "$(cloud grants_old)" function-grants-scenarios.sql "$grants_before"
expect "cloud credit functions after 00036" "$(cloud grants_new "$repo/supabase/migrations/00036_clipforge_function_grants.sql")" function-grants-scenarios.sql "$grants_after"
expect "Liman credit functions (0017, unchanged)" "$(liman grants_liman)" function-grants-scenarios.sql "$grants_after"
exit $fail
