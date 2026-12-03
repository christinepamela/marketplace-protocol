-- 0002_lock_down_public_schema.sql   (S45, B55)
-- Closes the public Supabase API: anyone holding the anon key can no longer read or write
-- any table, or run any function, in schema public. The backend is unaffected: it connects
-- as service_role, which bypasses row-level security and keeps its own grants.
-- Safe to run twice. Changes no data, no table structure, no policy.

do $$
declare r record;
begin
  -- 1. Row-level security on for every ordinary and partitioned table in public
  --    (skips tables that belong to an extension).
  for r in
    select c.oid::regclass as tbl
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
  loop
    execute format('alter table %s enable row level security', r.tbl);
  end loop;
end $$;

-- 2. Take every privilege on existing tables, sequences and functions away from the API roles.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- 3. The backend role keeps full access (explicit, so nothing depends on defaults).
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;

-- 4. Same for everything created from now on by the postgres role (what the SQL editor uses).
alter default privileges for role postgres in schema public revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
-- Postgres gives PUBLIC execute on every new function through a global default; a schema-level
-- revoke cannot remove it, so this one is global (it only affects functions postgres creates later).
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public grant  all on tables    to service_role;
alter default privileges for role postgres in schema public grant  all on sequences to service_role;
alter default privileges for role postgres in schema public grant  all on functions to service_role;
