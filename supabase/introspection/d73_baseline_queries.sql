-- Title:    D73 baseline queries
-- Purpose:  Read what the live database holds that the repo does not: functions, triggers, policies, grants, indexes, constraints.
-- Origin:   S47
-- In repo:  yes
-- Kind:     read-only check
-- Verdict:  keep

-- How to run: one query at a time. Select from its "-- Q" line down to its semicolon, then Run.
-- Every query returns ONE row with ONE cell, so the 100-row limit cannot cut anything off.
-- Open the cell, copy all of it, and paste it back with its Q number. None of them changes anything.

-- Q1. Function definitions (all of them, so the three in the repo can be compared too)
select string_agg(pg_get_functiondef(p.oid), E';\n\n' order by p.proname) as result
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prokind = 'f';

-- Q2. Trigger definitions
select string_agg(pg_get_triggerdef(t.oid) || '; -- enabled=' || t.tgenabled::text, E'\n'
                  order by c.relname, t.tgname) as result
from pg_trigger t join pg_class c on c.oid = t.tgrelid
where c.relnamespace = 'public'::regnamespace and not t.tgisinternal;

-- Q3. Policies in full (old SQL 157)
select string_agg(format('%s | %s | %s | %s | roles=%s | using=%s | check=%s',
         tablename, policyname, permissive, cmd, array_to_string(roles, ','),
         coalesce(qual, '-'), coalesce(with_check, '-')),
         E'\n' order by tablename, policyname) as result
from pg_policies where schemaname = 'public';

-- Q4. Table, view and sequence grants (old SQL 150 and 155)
select string_agg(line, E'\n' order by line) as result
from (
  select format('%s | %s | %s', c.relname,
           case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
           string_agg(a.privilege_type, ',' order by a.privilege_type)) as line
  from pg_class c, lateral aclexplode(c.relacl) a
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'S', 'p')
  group by c.relname, a.grantee
) g;

-- Q5. Function grants (old SQL 153)
select string_agg(format('%s(%s) | security_definer=%s | acl=%s', p.proname,
         pg_get_function_identity_arguments(p.oid), p.prosecdef,
         coalesce(p.proacl::text, 'default')), E'\n' order by p.proname) as result
from pg_proc p where p.pronamespace = 'public'::regnamespace;

-- Q6. Indexes (old SQL 151; it includes the unique ones, so 156 is not needed)
select string_agg(indexdef || ';', E'\n' order by tablename, indexname) as result
from pg_indexes where schemaname = 'public';

-- Q7. Constraints with their delete rules (the dashboard export leaves ON DELETE out)
select string_agg(format('%s | %s | %s', conrelid::regclass, conname, pg_get_constraintdef(oid)),
         E'\n' order by conrelid::regclass::text, conname) as result
from pg_constraint
where connamespace = 'public'::regnamespace and conrelid <> 0;

-- Q8. The rest the export cannot show: security flags, array and custom types,
--     extensions, sequences, views, enums, default privileges
select string_agg(line, E'\n' order by line) as result
from (
  select format('rls | %s | enabled=%s forced=%s', relname, relrowsecurity, relforcerowsecurity) as line
    from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')
  union all
  select format('type | %s.%s | %s', table_name, column_name, udt_name)
    from information_schema.columns
    where table_schema = 'public' and data_type in ('ARRAY', 'USER-DEFINED')
  union all
  select format('extension | %s | schema=%s', e.extname, n.nspname)
    from pg_extension e join pg_namespace n on n.oid = e.extnamespace
  union all
  select format('sequence | %s', sequencename) from pg_sequences where schemaname = 'public'
  union all
  select format('view | %s | %s', viewname, definition) from pg_views where schemaname = 'public'
  union all
  select format('enum | %s | %s', t.typname, string_agg(e.enumlabel, ',' order by e.enumsortorder))
    from pg_type t join pg_enum e on e.enumtypid = t.oid
    where t.typnamespace = 'public'::regnamespace group by t.typname
  union all
  select format('default_acl | creator=%s | type=%s | %s', pg_get_userbyid(d.defaclrole),
           d.defaclobjtype, d.defaclacl::text)
    from pg_default_acl d where d.defaclnamespace = 'public'::regnamespace
) x;
