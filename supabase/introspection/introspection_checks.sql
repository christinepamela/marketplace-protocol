-- Title:    Introspection checks
-- Purpose:  The 17 read-only S45 queries that report the live database: columns, constraints, triggers, policies, grants, indexes, row counts.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

-- How to use: Pam runs these in the Supabase SQL editor. Run ONE query at a time: select it, then Run,
-- because the editor only shows the result of the last statement. None of them changes anything.
-- Each query keeps the number it had in the old inventory (SQL n).

-- ======================================================================
-- Title:    Columns of orders, escrows and disputes
-- Purpose:  S45 introspection 01: columns of the order, escrow and dispute tables.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in ('orders','escrows','order_status_log','escrow_log','disputes','dispute_events')
order by table_name, ordinal_position;

-- ======================================================================
-- Title:    Constraints and foreign keys
-- Purpose:  S45 introspection 02.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition
from pg_constraint where connamespace = 'public'::regnamespace;

-- ======================================================================
-- Title:    Triggers
-- Purpose:  S45 introspection 03.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select event_object_table, trigger_name, action_timing, event_manipulation, action_statement
from information_schema.triggers where trigger_schema = 'public';

-- ======================================================================
-- Title:    Row level security on or off per table
-- Purpose:  S45 introspection 04.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname;

-- ======================================================================
-- Title:    Row level security policies
-- Purpose:  S45 introspection 05.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select tablename, policyname, cmd, roles, qual from pg_policies where schemaname = 'public';

-- ======================================================================
-- Title:    Database functions
-- Purpose:  S45 introspection 06.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select proname from pg_proc where pronamespace = 'public'::regnamespace;

-- ======================================================================
-- Title:    Row estimates per table
-- Purpose:  S45 introspection 07.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select relname, n_live_tup from pg_stat_user_tables order by relname;

-- ======================================================================
-- Title:    Grants on tables
-- Purpose:  S45 introspection 08.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon','authenticated','service_role','PUBLIC')
group by table_name, grantee order by table_name, grantee;

-- ======================================================================
-- Title:    Indexes
-- Purpose:  S45 introspection 09.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select tablename, indexname, indexdef from pg_indexes where schemaname = 'public' order by 1, 2;

-- ======================================================================
-- Title:    Exact row counts
-- Purpose:  S45 introspection 10. Needed for D72.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select table_name,
  (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text::int as exact_rows
from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1;

-- ======================================================================
-- Title:    Function grants
-- Purpose:  S45 introspection 11.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select p.proname, pg_get_function_identity_arguments(p.oid) as args, p.prosecdef as security_definer, p.proacl
from pg_proc p where p.pronamespace = 'public'::regnamespace;

-- ======================================================================
-- Title:    Foreign keys (2b)
-- Purpose:  S45 introspection 2b.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid) as def
from pg_constraint
where contype = 'f' and connamespace = 'public'::regnamespace
order by 1, 2;

-- ======================================================================
-- Title:    Anon and authenticated grants, one row per table
-- Purpose:  S45 introspection 8b.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select table_name,
       string_agg(privilege_type, ',' order by privilege_type) filter (where grantee = 'anon') as anon,
       string_agg(privilege_type, ',' order by privilege_type) filter (where grantee = 'authenticated') as authenticated
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
group by table_name
order by table_name;

-- ======================================================================
-- Title:    Unique indexes only
-- Purpose:  S45 introspection 9b.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public' and indexdef like '%UNIQUE%'
order by 1, 2;

-- ======================================================================
-- Title:    Policies in full
-- Purpose:  S45 introspection 12.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
order by 1, 2;

-- ======================================================================
-- Title:    Default privileges owners
-- Purpose:  S45 B55 read-only check.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select pg_get_userbyid(d.defaclrole) as creator,
       n.nspname as schema,
       d.defaclobjtype as object_type,
       pg_get_userbyid(a.grantee) as grantee,
       a.privilege_type
from pg_default_acl d
join pg_namespace n on n.oid = d.defaclnamespace,
     lateral aclexplode(d.defaclacl) a
where n.nspname = 'public'
  and a.grantee in ('anon'::regrole::oid, 'authenticated'::regrole::oid)
order by 1, 3, 4, 5;

-- ======================================================================
-- Title:    Check constraints
-- Purpose:  S45 introspection 13.
-- Origin:   S45
-- In repo:  supabase/introspection/introspection_checks.sql
-- Kind:     read-only check
-- Verdict:  add to repo

select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid) as def
from pg_constraint
where contype = 'c' and connamespace = 'public'::regnamespace
order by 1, 2;
