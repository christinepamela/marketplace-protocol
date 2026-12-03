-- 0002 check (S45). READ-ONLY: changes nothing. Run it BEFORE the migration to see FAIL lines,
-- and AFTER it: every line must say PASS.
-- Known limit (S45): Supabase does not let postgres change the default privileges of its internal
-- role supabase_admin (error 42501), so those are not counted here. They only matter for objects
-- that supabase_admin itself creates; the dashboard and SQL editor create objects as postgres.
-- Later, a table created after 0002 starts with row-level security off (but with no anon access);
-- this check will then show FAIL on the first line until that table gets 'enable row level security'.
select 'tables with row-level security off' as check_name,
       count(*) as found, 'must be 0' as expected,
       case when count(*) = 0 then 'PASS' else 'FAIL' end as result
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity
union all
select 'table privileges held by anon or authenticated', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon','authenticated')
union all
select 'functions anon, authenticated or PUBLIC can execute', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and (has_function_privilege('anon', p.oid, 'execute')
    or has_function_privilege('authenticated', p.oid, 'execute'))
union all
select 'tables service_role cannot read', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','p')
  and not has_table_privilege('service_role', c.oid, 'select, insert, update, delete')
union all
select 'functions service_role cannot execute', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and not has_function_privilege('service_role', p.oid, 'execute')
union all
select 'default privileges of role postgres still granting anon or authenticated', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace,
     lateral aclexplode(d.defaclacl) a
where n.nspname = 'public'
  and d.defaclrole = 'postgres'::regrole::oid
  and a.grantee in ('anon'::regrole::oid, 'authenticated'::regrole::oid)
order by 1;
