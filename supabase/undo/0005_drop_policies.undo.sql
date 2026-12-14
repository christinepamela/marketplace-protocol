-- Title:    Saved policy definitions, and the way back from 0005
-- Purpose:  Keep the 29 policies as they were on the live database, and recreate them if ever needed.
-- Origin:   S47, from the Q3 query result of 13 Dec 2026
-- In repo:  yes
-- Kind:     migration
-- Verdict:  keep

-- Run only to reverse 0005_drop_policies.sql. All or nothing: it stops if a policy already exists.

begin;

create policy "Participants can view escrows" on public.escrows
  as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM orders
  WHERE ((orders.id = escrows.order_id) AND ((orders.buyer_did = (auth.uid())::text) OR (orders.vendor_did = (auth.uid())::text))))));

create policy "Admin can view fee distributions" on public.fee_distributions
  as permissive for select to public
  using (((auth.jwt() ->> 'role'::text) = 'admin'::text));

create policy "Authenticated users can insert identities" on public.identities
  as permissive for insert to public
  with check ((auth.role() = 'authenticated'::text));

create policy "Identity owner or admin can update" on public.identities
  as permissive for update to public
  using ((((auth.uid())::text = client_id) OR ((auth.jwt() ->> 'role'::text) = 'admin'::text)));

create policy "Public identities are viewable by everyone" on public.identities
  as permissive for select to public
  using (true);

create policy "Admin can insert status logs" on public.identity_status_log
  as permissive for insert to public
  with check (((auth.jwt() ->> 'role'::text) = 'admin'::text));

create policy "Admin can view status logs" on public.identity_status_log
  as permissive for select to public
  using (((auth.jwt() ->> 'role'::text) = 'admin'::text));

create policy "Participants can view order history" on public.order_status_log
  as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM orders
  WHERE ((orders.id = order_status_log.order_id) AND ((orders.buyer_did = (auth.uid())::text) OR (orders.vendor_did = (auth.uid())::text))))));

create policy "Buyers can create orders" on public.orders
  as permissive for insert to public
  with check ((buyer_did = (auth.uid())::text));

create policy "Participants can update orders" on public.orders
  as permissive for update to public
  using (((buyer_did = (auth.uid())::text) OR (vendor_did = (auth.uid())::text)));

create policy "Users can view own orders" on public.orders
  as permissive for select to public
  using (((buyer_did = (auth.uid())::text) OR (vendor_did = (auth.uid())::text)));

create policy "Participants can view payments" on public.payments
  as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM orders
  WHERE ((orders.id = payments.order_id) AND ((orders.buyer_did = (auth.uid())::text) OR (orders.vendor_did = (auth.uid())::text))))));

create policy "Public index viewable by everyone" on public.product_index
  as permissive for select to public
  using (((status = 'active'::text) AND (visibility = 'public'::text)));

create policy "Anyone can create inquiries" on public.product_inquiries
  as permissive for insert to public
  with check (true);

create policy "Vendors can view own inquiries" on public.product_inquiries
  as permissive for select to public
  using ((vendor_did = (auth.uid())::text));

create policy "Anyone can record views" on public.product_views
  as permissive for insert to public
  with check (true);

create policy "Public products viewable by everyone" on public.products
  as permissive for select to public
  using (((status = 'active'::text) AND (visibility = 'public'::text)));

create policy "Vendors can create products" on public.products
  as permissive for insert to public
  with check ((vendor_did = (auth.uid())::text));

create policy "Vendors can update own products" on public.products
  as permissive for update to public
  using ((vendor_did = (auth.uid())::text));

create policy "Vendors can view own products" on public.products
  as permissive for select to public
  using ((vendor_did = (auth.uid())::text));

create policy "Providers can view open quote requests" on public.quote_requests
  as permissive for select to public
  using ((status = 'open'::text));

create policy "Sellers can manage their own quote requests" on public.quote_requests
  as permissive for all to public
  using ((requester_did = current_setting('app.current_user_did'::text, true)))
  with check ((requester_did = current_setting('app.current_user_did'::text, true)));

create policy "Participants can view refunds" on public.refunds
  as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM orders
  WHERE ((orders.id = refunds.order_id) AND ((orders.buyer_did = (auth.uid())::text) OR (orders.vendor_did = (auth.uid())::text))))));

create policy "Only protocol can insert proofs" on public.reputation_proofs
  as permissive for insert to public
  with check (((auth.jwt() ->> 'role'::text) = 'service_role'::text));

create policy "Public proofs are viewable" on public.reputation_proofs
  as permissive for select to public
  using ((revoked = false));

create policy "Only protocol can update reputations" on public.reputations
  as permissive for update to public
  using (((auth.jwt() ->> 'role'::text) = 'service_role'::text));

create policy "Public reputations are viewable by everyone" on public.reputations
  as permissive for select to public
  using (true);

create policy "Admin can insert verification records" on public.verification_records
  as permissive for insert to public
  with check (((auth.jwt() ->> 'role'::text) = 'admin'::text));

create policy "Admin can view verification records" on public.verification_records
  as permissive for select to public
  using (((auth.jwt() ->> 'role'::text) = 'admin'::text));

commit;
