-- 0004_open_dispute_with_escrow.sql   (S45, D70, function 3 of 3)
-- Opens a dispute and freezes the order and its escrow in ONE transaction: either every write
-- below happens or none does. Replaces DisputeService.openDispute + pauseEscrow, which wrote
-- five tables in separate calls and ignored most errors.
--
-- Writes: disputes, orders, order_status_log, escrows, escrow_log, dispute_events.
-- The caller passes the dispute number (keeps today's DIS-<time>-<random> format; the unique
-- index on dispute_number rejects a clash) and the window in hours (today 72; B33 will change
-- the setting, not this function).
--
-- Errors (SQLSTATE): RK400 bad input; RK403 caller is not the order's buyer;
-- RK404 no such order / no escrow; RK409 wrong state (order not 'delivered', window expired,
-- a dispute already exists for the order, escrow not 'held').
-- No idempotent "already done": a second call for the same order is refused (RK409).

create or replace function public.open_dispute_with_escrow(
  p_order_id       uuid,
  p_buyer_did      text,
  p_dispute_type   text,
  p_description    text,
  p_evidence       jsonb,
  p_dispute_number text,
  p_window_hours   integer,
  p_vendor_due_at  timestamptz)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_order     public.orders%rowtype;
  v_escrow    public.escrows%rowtype;
  v_dispute   uuid;
begin
  if p_order_id is null
     or p_buyer_did is null or btrim(p_buyer_did) = ''
     or p_dispute_type is null or p_dispute_type not in ('quality','non_receipt','logistics','change_of_mind','other')
     or p_description is null or btrim(p_description) = ''
     or p_dispute_number is null or btrim(p_dispute_number) = ''
     or p_window_hours is null or p_window_hours <= 0
     or p_vendor_due_at is null then
    raise exception 'order id, buyer, a valid dispute type, a description, a dispute number, a window and a vendor deadline are all required'
      using errcode = 'RK400';
  end if;

  -- Lock order: order, then escrow. (The resolve function locks dispute, order, escrow; this one
  -- takes no lock on a dispute row, so the two cannot wait on each other.)
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'RK404';
  end if;
  if v_order.buyer_did <> p_buyer_did then
    raise exception 'only the buyer of order % can open a dispute', p_order_id using errcode = 'RK403';
  end if;
  if v_order.status <> 'delivered' or v_order.delivered_at is null then
    raise exception 'order % is %, only a delivered order can be disputed', p_order_id, v_order.status
      using errcode = 'RK409';
  end if;
  if now() - v_order.delivered_at > make_interval(hours => p_window_hours) then
    raise exception 'the dispute window (% hours after delivery) has expired for order %', p_window_hours, p_order_id
      using errcode = 'RK409';
  end if;
  if exists (select 1 from public.disputes where order_id = p_order_id) then
    raise exception 'a dispute already exists for order %', p_order_id using errcode = 'RK409';
  end if;

  select * into v_escrow from public.escrows where order_id = p_order_id for update;
  if not found then
    raise exception 'order % has no escrow to freeze', p_order_id using errcode = 'RK404';
  end if;
  if v_escrow.status <> 'held' then
    raise exception 'escrow for order % is %, not held', p_order_id, v_escrow.status using errcode = 'RK409';
  end if;

  insert into public.disputes (dispute_number, order_id, buyer_did, vendor_did, dispute_type,
                               description, evidence, status, vendor_response_due_at)
    values (p_dispute_number, p_order_id, p_buyer_did, v_order.vendor_did, p_dispute_type,
            p_description, coalesce(p_evidence, '{}'::jsonb), 'awaiting_vendor', p_vendor_due_at)
    returning id into v_dispute;

  update public.orders set status = 'disputed', escrow_status = 'disputed' where id = p_order_id;

  insert into public.order_status_log (order_id, from_status, to_status, changed_by, reason, metadata)
    values (p_order_id, 'delivered', 'disputed', p_buyer_did,
            'Dispute ' || p_dispute_number || ' opened by buyer',
            jsonb_build_object('disputeId', v_dispute, 'disputeType', p_dispute_type));

  update public.escrows set status = 'disputed', dispute_id = v_dispute::text where id = v_escrow.id;

  insert into public.escrow_log (escrow_id, action, reason, "timestamp")
    values (v_escrow.id, 'disputed', 'Dispute ' || p_dispute_number || ' opened for order ' || p_order_id, now());

  insert into public.dispute_events (dispute_id, event_type, actor_did, description, occurred_at)
    values (v_dispute, 'opened', p_buyer_did, 'Dispute opened by buyer', now());

  return jsonb_build_object('result','opened','dispute_id',v_dispute,'dispute_number',p_dispute_number,'order_id',p_order_id);
end;
$$;

revoke all on function public.open_dispute_with_escrow(uuid,text,text,text,jsonb,text,integer,timestamptz) from public, anon, authenticated;
grant execute on function public.open_dispute_with_escrow(uuid,text,text,text,jsonb,text,integer,timestamptz) to service_role;
