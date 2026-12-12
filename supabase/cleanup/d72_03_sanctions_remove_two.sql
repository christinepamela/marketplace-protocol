-- Title:    D72 step 3: remove two entries from the sanctions list
-- Purpose:  Removes 'Islamic State of Iraq' (UN) and 'Muammar Gaddafi Estate' (UN) from sanctions_list, at Pam's request. Stops if any sanctions_checks row points at them. DO NOT RUN without a backup (step 1).
-- Origin:   S46
-- In repo:  supabase/cleanup/d72_03_sanctions_remove_two.sql
-- Kind:     destructive
-- Verdict:  add to repo

-- DO NOT RUN without a backup: run d72_01_backup.sql first.
-- Same two-run pattern as step 2: c_commit = false first (changes nothing, reports), then true.

do $d72$
declare
  c_commit constant boolean := false;
  n int; refs int;
begin
  if to_regclass('backup_2026_12.sanctions_list') is null then
    raise exception 'STOP: backup_2026_12 does not exist. Run d72_01_backup.sql first.';
  end if;
  select count(*) into refs from public.sanctions_checks c
   where c.matched_entity_id in (select id from public.sanctions_list
     where (entity_name = 'Islamic State of Iraq' and list_source = 'UN')
        or (entity_name = 'Muammar Gaddafi Estate' and list_source = 'UN'));
  if refs > 0 then
    raise exception 'STOP: % sanctions_checks row(s) point at these entries. Nothing was deleted. Tell Claude.', refs;
  end if;
  delete from public.sanctions_list
   where (entity_name = 'Islamic State of Iraq' and list_source = 'UN')
      or (entity_name = 'Muammar Gaddafi Estate' and list_source = 'UN');
  get diagnostics n = row_count;
  if n <> 2 or (select count(*) from public.sanctions_list) <> 7 then
    raise exception 'CHECK FAILED, nothing deleted: removed % row(s), % left (expected 2 and 7).', n, (select count(*) from public.sanctions_list);
  end if;
  if not c_commit then
    raise exception 'DRY RUN, nothing deleted. All checks passed. A real run removes 2 entries and leaves 7.';
  end if;
end
$d72$;
