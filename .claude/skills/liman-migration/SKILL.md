---
name: liman-migration
description: Apply a reviewed SQL file from supabase/liman/ to the Liman (self-hosted Supabase) database safely, run its check queries and prove existing rows are untouched. Use when a migration in supabase/liman/ must go live.
---

# Applying a Liman migration

Liman's Postgres runs in the `supabase-db` container on the VPS. Files in `supabase/liman/` are never
applied automatically.

1. **Order.** Read the file's header: some must follow a web deploy (the code tolerates the table
   missing), some must precede it. Check the previous file in the sequence is applied
   (e.g. `select to_regclass('public.<table from the previous file>')`).
2. **Review.** Idempotent (`if not exists`, `on conflict do nothing`, guarded `do $$` blocks)? Additive?
   Every new table: RLS on, grants revoked from `anon`/`authenticated` unless the code needs them.
   Does every existing row still pass every new check constraint and guard?
3. **Before numbers.** Record counts the migration must not change (rows per tier/plan, row totals).
4. **Apply as the table owner, in one transaction:**
   ```
   OWNER=$(psql -At -c "select tableowner from pg_tables where schemaname='<schema>' and tablename='<existing table>'")
   ( echo "set role \"$OWNER\";"; cat file.sql ) > /tmp/m.sql
   docker exec supabase-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -1 -f /tmp/m.sql
   ```
   Owner matters: a table created by a different role breaks later `alter`s and grants.
5. **Checks.** Run every check query at the bottom of the file; each must return its stated result.
   Then the before numbers again: they must be identical. Remove the temp file from the container.
6. **Record.** Note in the PR or `docs/KOMUTA.md` log: file, date, check results.

If any step fails: the `-1` transaction rolled everything back. Read the error, fix the file on a
branch, and start again. Never edit the database by hand to "make it fit".
