-- 0001_mark_order_paid_with_escrow.sql
-- S45, D71 and B52. Drafted by Claude, reviewed by Pam. NOT yet run anywhere.
--
-- One transaction (Postgres runs a function as one): the order becomes paid,
-- the status history gets its row, and the escrow is created from the order's
-- own total. All of it happens or none of it does.
--
-- Column names come from Pam's read-only queries of S45 (information_schema),
-- not from application code.
--
-- The caller computes the escrow rules and the release time, so the open
-- hold-timing decision (B33) stays out of this SQL.
--
-- Errors carry a custom SQLSTATE so the code can tell them apart:
--   RK400  the order's total is missing or not a number with a currency
--   RK404  no such order
--   RK409  the order is not in a state this function may act on, or an escrow
--          already exists for an order that is still payment_pending

create or replace function public.mark_order_paid_with_escrow(
  p_order_id     uuid,
  p_payment_id   text,
  p_changed_by   text,
  p_escrow_rules jsonb,
  p_release_at   timestamptz
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_order     public.orders%rowtype;
  v_escrow_id uuid;
begin
  if p_changed_by is null or btrim(p_changed_by) = '' then
    raise exception 'changed_by is required' using errcode = 'RK400';
  end if;
  if p_escrow_rules is null then
    raise exception 'escrow rules are required' using errcode = 'RK400';
  end if;

  -- Lock the order row: two callers for one payment (route and scheduler, or a
  -- webhook retry) now run one after the other.
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'RK404';
  end if;

  -- Already done: paid, and its escrow exists. Change nothing.
  if v_order.status = 'paid' then
    select id into v_escrow_id from public.escrows where order_id = p_order_id;
    if v_escrow_id is not null then
      return jsonb_build_object(
        'result', 'already_done',
        'order_id', p_order_id,
        'escrow_id', v_escrow_id
      );
    end if;
  end if;

  if v_order.status <> 'payment_pending' then
    raise exception 'order % cannot be marked paid from status %',
      p_order_id, v_order.status using errcode = 'RK409';
  end if;

  -- Never create an escrow with an empty amount (the B52 failure).
  if v_order.total is null
     or jsonb_typeof(v_order.total -> 'amount') is distinct from 'number'
     or coalesce(v_order.total ->> 'currency', '') = '' then
    raise exception 'order % has no valid total', p_order_id using errcode = 'RK400';
  end if;

  update public.orders
     set status         = 'paid',
         payment_status = 'completed',
         escrow_status  = 'held',
         paid_at        = now()
   where id = p_order_id;

  insert into public.order_status_log
    (order_id, from_status, to_status, changed_by, reason, metadata)
  values
    (p_order_id, 'payment_pending', 'paid', p_changed_by, 'Payment confirmed',
     jsonb_build_object('paymentId', p_payment_id));

  -- The amount is read from the order here, never taken from the caller.
  insert into public.escrows
    (order_id, amount, status, rules, held_at, release_scheduled_at)
  values
    (p_order_id, v_order.total, 'held', p_escrow_rules, now(), p_release_at)
  on conflict (order_id) do nothing
  returning id into v_escrow_id;

  -- With the row lock above a conflict cannot come from a concurrent call. It
  -- means an escrow already exists for an order that was still payment_pending.
  -- Raise, so the whole transaction rolls back, and let a person look.
  if v_escrow_id is null then
    raise exception 'order % is payment_pending but already has an escrow', p_order_id
      using errcode = 'RK409';
  end if;

  return jsonb_build_object(
    'result', 'paid',
    'order_id', p_order_id,
    'escrow_id', v_escrow_id
  );
end;
$$;

comment on function public.mark_order_paid_with_escrow(uuid, text, text, jsonb, timestamptz) is
  'D71/B52: mark a payment_pending order paid, log it, and create its escrow, in one transaction. Backend (service_role) only.';

-- Security. A function created in public is executable by everyone by default.
-- Without these lines anyone holding the public key could mark an order paid.
revoke all on function public.mark_order_paid_with_escrow(uuid, text, text, jsonb, timestamptz)
  from public, anon, authenticated;
grant execute on function public.mark_order_paid_with_escrow(uuid, text, text, jsonb, timestamptz)
  to service_role;
