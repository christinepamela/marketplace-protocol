-- Title:    D73 baseline query 9, columns
-- Purpose:  Exact column types, defaults and order, which the dashboard export does not report reliably.
-- Origin:   S47
-- In repo:  yes
-- Kind:     read-only check
-- Verdict:  keep

-- Q9. One row, one cell. It changes nothing.
select string_agg(format('%s | %s | %s | %s | notnull=%s | identity=%s | generated=%s | default=%s',
         c.relname, a.attnum, a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull,
         coalesce(nullif(a.attidentity::text, ''), '-'), coalesce(nullif(a.attgenerated::text, ''), '-'),
         coalesce(pg_get_expr(d.adbin, d.adrelid), '-')),
         E'\n' order by c.relname, a.attnum) as result
from pg_attribute a
join pg_class c on c.oid = a.attrelid
left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
  and a.attnum > 0 and not a.attisdropped;
