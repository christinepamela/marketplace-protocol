-- 0003_resolve_dispute_with_escrow.sql   (S45, D70, function 2 of 3)
-- Resolves a dispute and settles the order and its escrow in ONE transaction: either every
-- write below happens or none does. Replaces DisputeService.resolveDispute + executeResolution,
-- which wrote five tables in separate calls and ignored most errors.
--
-- Writes: disputes, dispute_events, escrows, escrow_log, orders, order_status_log.
-- Reproduces today's behaviour (D60 rebuilds disputes later): full_refund and partial_refund
-- mark the order 'refunded' and the escrow refunded; no_refund and vendor_wins mark the order
-- 'completed' and the escrow released. partial_refund still only FLAGS the split as manual
-- (the 'resolved' dispute event carries metadata manual_split_required = true); no money is moved
-- by this function or by the code. (The old code tried to write a separate 'partial_refund_pending'
-- event, but the live table's check constraint valid_event_type refuses that type, and the error was
-- ignored, so the flag was never recorded.)
--
-- Errors (SQLSTATE): RK400 bad input, RK404 no such dispute / order / escrow,
-- RK409 wrong state (order not 'disputed', dispute closed or resolved differently,
-- escrow already settled).
-- Repeat call with the same resolution on a resolved dispute: returns 'already_done', changes nothing.

create or replace function public.resolve_dispute_with_escrow(
  p_dispute_id  uuid,
  p_resolution  text,
  p_reason      text,
  p_resolved_by text)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_dispute      public.disputes%rowtype;
  v_order        public.orders%rowtype;
  v_escrow       public.escrows%rowtype;
  v_refund       boolean;
  v_new_status   text;
  v_new_escrow   text;
begin
  if p_dispute_id is null
     or p_resolution is null or p_resolution not in ('full_refund','partial_refund','no_refund','vendor_wins')
     or p_reason is null or btrim(p_reason) = ''
     or p_resolved_by is null or btrim(p_resolved_by) = '' then
    raise exception 'dispute id, a valid resolution, a reason and resolved_by are all required'
      using errcode = 'RK400';
  end if;

  -- Lock order: dispute, then order, then escrow (the same order every function that touches
  -- these rows must use, so two of them can never wait on each other).
  select * into v_dispute from public.disputes where id = p_dispute_id for update;
  if not found then
    raise exception 'dispute % not found', p_dispute_id using errcode = 'RK404';
  end if;

  if v_dispute.status = 'resolved' then
    if v_dispute.resolution = p_resolution then
      return jsonb_build_object('result','already_done','dispute_id',p_dispute_id);
    end if;
    raise exception 'dispute % is already resolved as %', p_dispute_id, v_dispute.resolution
      using errcode = 'RK409';
  end if;
  if v_dispute.status = 'closed' then
    raise exception 'dispute % is closed', p_dispute_id using errcode = 'RK409';
  end if;
  if v_dispute.order_id is null then
    raise exception 'dispute % has no order', p_dispute_id using errcode = 'RK404';
  end if;

  select * into v_order from public.orders where id = v_dispute.order_id for update;
  if not found then
    raise exception 'order % not found', v_dispute.order_id using errcode = 'RK404';
  end if;
  if v_order.status <> 'disputed' then
    raise exception 'order % is %, not disputed', v_order.id, v_order.status using errcode = 'RK409';
  end if;

  select * into v_escrow from public.escrows where order_id = v_order.id for update;
  if not found then
    raise exception 'order % has no escrow to settle', v_order.id using errcode = 'RK404';
  end if;
  if v_escrow.status in ('released','refunded') then
    raise exception 'escrow for order % is already %', v_order.id, v_escrow.status using errcode = 'RK409';
  end if;

  v_refund     := p_resolution in ('full_refund','partial_refund');
  v_new_status := case when v_refund then 'refunded' else 'completed' end;
  v_new_escrow := case when v_refund then 'refunded' else 'released' end;

  update public.disputes
     set status = 'resolved', resolution = p_resolution, resolution_reason = p_reason, resolved_at = now()
   where id = p_dispute_id;

  insert into public.dispute_events (dispute_id, event_type, actor_did, description, metadata, occurred_at)
    values (p_dispute_id, 'resolved', p_resolved_by,
            'Resolved: ' || p_resolution
              || case when p_resolution = 'partial_refund'
                      then '. Partial refund flagged: requires manual payout split calculation' else '' end,
            jsonb_build_object('resolution', p_resolution)
              || case when p_resolution = 'partial_refund'
                      then jsonb_build_object('manual_split_required', true) else '{}'::jsonb end,
            now());

  update public.escrows
     set status = v_new_escrow,
         refunded_at = case when v_refund then now() else refunded_at end,
         released_at = case when v_refund then released_at else now() end
   where id = v_escrow.id;

  insert into public.escrow_log (escrow_id, action, reason, "timestamp")
    values (v_escrow.id, v_new_escrow,
            'Dispute ' || v_dispute.dispute_number || ' resolved: ' || p_resolution, now());

  update public.orders
     set status = v_new_status,
         escrow_status = v_new_escrow,
         completed_at = case when v_new_status = 'completed' then now() else completed_at end
   where id = v_order.id;

  insert into public.order_status_log (order_id, from_status, to_status, changed_by, reason, metadata)
    values (v_order.id, 'disputed', v_new_status, p_resolved_by,
            'Dispute ' || v_dispute.dispute_number || ' resolved: ' || p_resolution,
            jsonb_build_object('disputeId', p_dispute_id, 'resolution', p_resolution));

  return jsonb_build_object('result','resolved','dispute_id',p_dispute_id,'order_id',v_order.id,
                            'order_status',v_new_status,'escrow_status',v_new_escrow);
end;
$$;

revoke all on function public.resolve_dispute_with_escrow(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.resolve_dispute_with_escrow(uuid,text,text,text) to service_role;
