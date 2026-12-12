-- Title:    D72 step 2: delete the stacked test data
-- Purpose:  Deletes old test orders, quotes, quote requests, governance test rows and the SatsFleet Express test account. Keeps the 4 working test accounts, all products, the two paid test orders f0215cb7 and e1016ba3, and the setup tables. DO NOT RUN without a backup (step 1).
-- Origin:   S46
-- In repo:  supabase/cleanup/d72_02_delete_test_data.sql
-- Kind:     destructive
-- Verdict:  add to repo

-- DO NOT RUN without a backup: run d72_01_backup.sql first.
-- Two runs: leave c_commit = false first. That run changes NOTHING: it stops on purpose with a message
-- that lists every count it would delete. Read it. Then change c_commit to true and run again to delete for real.
-- Everything is one transaction: if any check fails, nothing is deleted.

do $d72$
declare
  c_commit   constant boolean := false;
  c_orders   constant uuid[]  := array['f0215cb7-3349-40c2-aab8-1631ef0a4e25',   -- the test order the dispute tests copy
                                       'e1016ba3-c2e5-4b5c-b4b2-855bbd229e68']::uuid[];  -- the second paid order (Pam keeps it)
  c_prov     constant uuid    := '199e37cb-a0a4-4962-9dc5-615991f617b1';  -- SatsFleet Express provider
  c_did      constant text    := 'did:rangkai:2366113c-959c-4285-90f0-e7f71432e20e'; -- SatsFleet Express identity
  c_quotes   constant uuid[]  := array[
    'c496790b-05ca-4945-a521-0de17179023f','35ed3cd6-2cef-426b-8c52-c86b6008c275',
    'b9eca1da-a95c-4c02-8a6c-39a34e53cdf9','d09ea582-32e3-415f-aaf0-87bdcea47678',
    'cb878cea-ea02-4c20-9e09-0dfd22da3ada']::uuid[];   -- rejected and buyer-RFQ quotes
  n int; r text := ''; bad text := '';
begin
  -- Guard: the backup must exist and match.
  if to_regclass('backup_2026_12.orders') is null or to_regclass('backup_2026_12.identities') is null then
    raise exception 'STOP: backup_2026_12 does not exist. Run d72_01_backup.sql first.';
  end if;
  if (select count(*) from backup_2026_12.orders) <> (select count(*) from public.orders)
     or (select count(*) from backup_2026_12.governance_proposals) <> (select count(*) from public.governance_proposals) then
    raise exception 'STOP: the backup does not match the live tables. Nothing was deleted.';
  end if;
  if (select count(*) from public.orders where id = any (c_orders)) <> 2 then
    raise exception 'STOP: one of the two kept orders is not there.';
  end if;

  -- 1. Orders other than the two kept orders, and what hangs off them.
  delete from public.bitcoin_payment_addresses where order_id not in (select x::text from unnest(c_orders) x);  get diagnostics n = row_count; r := r || format(E'bitcoin_payment_addresses: %s\n', n);
  delete from public.order_status_log where order_id <> all (c_orders);                 get diagnostics n = row_count; r := r || format(E'order_status_log: %s\n', n);
  delete from public.escrows where order_id <> all (c_orders);                          get diagnostics n = row_count; r := r || format(E'escrows: %s\n', n);
  delete from public.orders where id <> all (c_orders);                                 get diagnostics n = row_count; r := r || format(E'orders: %s\n', n);
  -- 2. Quotes and quote requests.
  delete from public.shipping_quotes where id = any (c_quotes);                  get diagnostics n = row_count; r := r || format(E'shipping_quotes: %s\n', n);
  delete from public.quote_requests;                                             get diagnostics n = row_count; r := r || format(E'quote_requests: %s\n', n);
  -- 3. Governance test runs (children first).
  delete from public.governance_approvals;                                       get diagnostics n = row_count; r := r || format(E'governance_approvals: %s\n', n);
  delete from public.governance_actions;                                         get diagnostics n = row_count; r := r || format(E'governance_actions: %s\n', n);
  delete from public.treasury_movements;                                         get diagnostics n = row_count; r := r || format(E'treasury_movements: %s\n', n);
  delete from public.governance_proposals;                                       get diagnostics n = row_count; r := r || format(E'governance_proposals: %s\n', n);
  -- 4. The SatsFleet Express test account (no email, cannot log in).
  delete from public.shipping_quotes where provider_id = c_prov;                 get diagnostics n = row_count; r := r || format(E'shipping_quotes (SatsFleet): %s\n', n);
  delete from public.logistics_providers where id = c_prov;                      get diagnostics n = row_count; r := r || format(E'logistics_providers: %s\n', n);
  delete from public.logistics_performance where logistics_did = c_did;          get diagnostics n = row_count; r := r || format(E'logistics_performance: %s\n', n);
  delete from public.reputations where vendor_did = c_did;                       get diagnostics n = row_count; r := r || format(E'reputations: %s\n', n);
  delete from public.identity_status_log where did = c_did;                      get diagnostics n = row_count; r := r || format(E'identity_status_log: %s\n', n);
  delete from public.verification_records where did = c_did;                     get diagnostics n = row_count; r := r || format(E'verification_records: %s\n', n);
  delete from public.identities where did = c_did;                               get diagnostics n = row_count; r := r || format(E'identities: %s\n', n);

  -- Checks: what must be left. Any mismatch rolls everything back.
  if (select count(*) from public.orders) <> 2 then bad := bad || ' orders'; end if;
  if (select count(*) from public.escrows) <> 2 then bad := bad || ' escrows'; end if;
  if (select count(*) from public.shipping_quotes) <> 5 then bad := bad || ' shipping_quotes'; end if;
  if (select count(*) from public.quote_requests) <> 0 then bad := bad || ' quote_requests'; end if;
  if (select count(*) from public.governance_proposals) <> 0 then bad := bad || ' governance_proposals'; end if;
  if (select count(*) from public.identities) <> 4 then bad := bad || ' identities'; end if;
  if (select count(*) from public.reputations) <> 4 then bad := bad || ' reputations'; end if;
  if (select count(*) from public.logistics_providers) <> 1 then bad := bad || ' logistics_providers'; end if;
  if (select count(*) from public.products) <> 8 then bad := bad || ' products'; end if;
  if (select count(*) from public.protocol_parameters) <> 7 then bad := bad || ' protocol_parameters'; end if;
  if (select count(*) from public.governance_signers) <> 3 then bad := bad || ' governance_signers'; end if;
  if bad <> '' then
    raise exception E'CHECK FAILED, nothing deleted. Wrong count in:%\nWould have deleted:\n%', bad, r;
  end if;

  if not c_commit then
    raise exception E'DRY RUN, nothing deleted. All checks passed. A real run would delete:\n%', r;
  end if;
end
$d72$;
