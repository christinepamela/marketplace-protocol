-- Title:    Check after 0005
-- Purpose:  Confirm the policies are gone and row-level security is still on for every table.
-- Origin:   S47
-- In repo:  yes
-- Kind:     read-only check
-- Verdict:  keep

-- Changes nothing. Every row must say PASS.

select check_name, found, case when found = 0 then 'PASS' else 'FAIL' end as result
from (
  select 'tables with row-level security off' as check_name,
         (select count(*) from pg_class
          where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity) as found
  union all
  select 'policies left in schema public',
         (select count(*) from pg_policies where schemaname = 'public')
  union all
  select 'table privileges held by anon or authenticated',
         (select count(*) from information_schema.role_table_grants
          where table_schema = 'public' and grantee in ('anon', 'authenticated'))
  union all
  select 'service_role does not bypass row-level security',
         (select count(*) from pg_roles where rolname = 'service_role' and not rolbypassrls)
  union all
  select 'tables service_role cannot read',
         (select count(*) from pg_class
          where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')
            and not has_table_privilege('service_role', oid, 'select'))
) c
order by check_name;
