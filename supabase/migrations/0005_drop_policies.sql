-- Title:    Drop the 29 row-level security policies (B55, option A)
-- Purpose:  Leave no access rule on any table, so only service_role and the database owner can reach data.
-- Origin:   S47, Pam's decision of 14 Dec 2026
-- In repo:  yes
-- Kind:     migration
-- Verdict:  keep

-- Row-level security stays ON. This drops rules only: no table, column or row is touched.
-- The saved definitions are in supabase/undo/0005_drop_policies.undo.sql. Commit and push that file first.
-- Two runs: leave c_commit = false first. That run changes NOTHING: it stops on purpose with a message.
-- Then change c_commit to true in the editor and run again.
-- It refuses to run if the live policies are not exactly the saved ones.

do $m0005$
declare
  c_commit constant boolean := false;
  c_saved  constant text := 'a10e16eeb2b225b9d45ba3a24fb03c54';  -- fingerprint of the saved definitions
  v_hash text;
  v_count int;
begin
  select count(*) into v_count from pg_policies where schemaname = 'public';
  if v_count = 0 then
    raise exception 'Nothing to do: there are no policies in schema public.';
  end if;

  select md5(coalesce(string_agg(format('%s | %s | %s | %s | roles=%s | using=%s | check=%s',
             tablename, policyname, permissive, cmd, array_to_string(roles, ','),
             coalesce(qual, '-'), coalesce(with_check, '-')),
             E'\n' order by tablename, policyname), ''))
    into v_hash from pg_policies where schemaname = 'public';
  if v_hash <> c_saved then
    raise exception 'STOP: the live policies differ from the saved copy (% found, 29 saved). Nothing was dropped.', v_count;
  end if;

  drop policy "Participants can view escrows" on public.escrows;
  drop policy "Admin can view fee distributions" on public.fee_distributions;
  drop policy "Authenticated users can insert identities" on public.identities;
  drop policy "Identity owner or admin can update" on public.identities;
  drop policy "Public identities are viewable by everyone" on public.identities;
  drop policy "Admin can insert status logs" on public.identity_status_log;
  drop policy "Admin can view status logs" on public.identity_status_log;
  drop policy "Participants can view order history" on public.order_status_log;
  drop policy "Buyers can create orders" on public.orders;
  drop policy "Participants can update orders" on public.orders;
  drop policy "Users can view own orders" on public.orders;
  drop policy "Participants can view payments" on public.payments;
  drop policy "Public index viewable by everyone" on public.product_index;
  drop policy "Anyone can create inquiries" on public.product_inquiries;
  drop policy "Vendors can view own inquiries" on public.product_inquiries;
  drop policy "Anyone can record views" on public.product_views;
  drop policy "Public products viewable by everyone" on public.products;
  drop policy "Vendors can create products" on public.products;
  drop policy "Vendors can update own products" on public.products;
  drop policy "Vendors can view own products" on public.products;
  drop policy "Providers can view open quote requests" on public.quote_requests;
  drop policy "Sellers can manage their own quote requests" on public.quote_requests;
  drop policy "Participants can view refunds" on public.refunds;
  drop policy "Only protocol can insert proofs" on public.reputation_proofs;
  drop policy "Public proofs are viewable" on public.reputation_proofs;
  drop policy "Only protocol can update reputations" on public.reputations;
  drop policy "Public reputations are viewable by everyone" on public.reputations;
  drop policy "Admin can insert verification records" on public.verification_records;
  drop policy "Admin can view verification records" on public.verification_records;

  select count(*) into v_count from pg_policies where schemaname = 'public';
  if v_count <> 0 then
    raise exception 'CHECK FAILED: % policies left. Nothing was dropped.', v_count;
  end if;

  if not c_commit then
    raise exception 'DRY RUN, nothing changed. All checks passed: a real run would drop 29 policies on 16 tables.';
  end if;
end
$m0005$;
