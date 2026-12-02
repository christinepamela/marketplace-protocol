-- 0001_mark_order_paid_with_escrow.test.sql
-- Manual test, run by Pam in the Supabase SQL editor AFTER the migration.
-- It uses the existing test order and changes nothing for good: the whole test
-- is one DO block that ends by raising an error on purpose, which rolls back
-- everything it did. Read the PASS / FAIL lines in the error message.
-- It needs no begin / rollback of your own.

do $test$
declare
  c_order constant uuid  := 'f0215cb7-3349-40c2-aab8-1631ef0a4e25';
  c_fn    constant text  := 'public.mark_order_paid_with_escrow(uuid,text,text,jsonb,timestamptz)';
  c_rules constant jsonb := '{"holdDuration":7,"releaseCondition":"delivery_confirmed","disputeWindow":7,"autoReleaseIfNoDispute":true}';
  v_report text := '';
  v_order  public.orders%rowtype;
  v_total  jsonb;
  v_res    jsonb;
  v_esc    public.escrows%rowtype;
  v_log    public.order_status_log%rowtype;
  v_n      int;
  v_m      int;
begin
  select * into v_order from public.orders where id = c_order;
  if not found then
    raise exception 'test order % not found: nothing was tested', c_order;
  end if;
  v_total := v_order.total;
  v_report := v_report || format(E'start: status=%s escrow_status=%s total=%s\n',
                                 v_order.status, v_order.escrow_status, v_total);

  -- A. Already done: paid and an escrow exists. Nothing may change.
  if v_order.status = 'paid' and exists (select 1 from public.escrows where order_id = c_order) then
    select count(*) into v_n from public.order_status_log where order_id = c_order;
    v_res := public.mark_order_paid_with_escrow(c_order, 'manual-test', 'system:manual-test', c_rules, now() + interval '7 days');
    select count(*) into v_m from public.order_status_log where order_id = c_order;
    v_report := v_report || format(E'%s A already done: result=%s, log rows %s -> %s\n',
      case when v_res ->> 'result' = 'already_done' and v_n = v_m then 'PASS' else 'FAIL' end,
      v_res ->> 'result', v_n, v_m);
  else
    v_report := v_report || E'SKIP A: the test order is not paid with an escrow right now\n';
  end if;

  -- Reset the test order to payment_pending (inside this rolled-back test only).
  delete from public.order_status_log where order_id = c_order;
  delete from public.escrows where order_id = c_order;
  update public.orders
     set status = 'payment_pending', payment_status = 'pending',
         escrow_status = 'none', paid_at = null
   where id = c_order;

  -- B. The main path.
  v_res := public.mark_order_paid_with_escrow(c_order, 'manual-test', 'system:manual-test', c_rules, now() + interval '7 days');
  select * into v_order from public.orders where id = c_order;
  select * into v_esc   from public.escrows where order_id = c_order;
  select * into v_log   from public.order_status_log where order_id = c_order;
  v_report := v_report || format(E'%s B result=%s\n',
    case when v_res ->> 'result' = 'paid' then 'PASS' else 'FAIL' end, v_res ->> 'result');
  v_report := v_report || format(E'%s B order: status=%s payment_status=%s escrow_status=%s paid_at set=%s\n',
    case when v_order.status = 'paid' and v_order.payment_status = 'completed'
          and v_order.escrow_status = 'held' and v_order.paid_at is not null then 'PASS' else 'FAIL' end,
    v_order.status, v_order.payment_status, v_order.escrow_status, v_order.paid_at is not null);
  v_report := v_report || format(E'%s B escrow: amount=%s status=%s held_at set=%s release set=%s\n',
    case when v_esc.amount = v_total and v_esc.status = 'held'
          and v_esc.held_at is not null and v_esc.release_scheduled_at is not null then 'PASS' else 'FAIL' end,
    v_esc.amount, v_esc.status, v_esc.held_at is not null, v_esc.release_scheduled_at is not null);
  v_report := v_report || format(E'%s B history: %s -> %s by %s, paymentId=%s\n',
    case when v_log.from_status = 'payment_pending' and v_log.to_status = 'paid'
          and v_log.changed_by = 'system:manual-test'
          and v_log.metadata ->> 'paymentId' = 'manual-test' then 'PASS' else 'FAIL' end,
    v_log.from_status, v_log.to_status, v_log.changed_by, v_log.metadata ->> 'paymentId');

  -- C. A second call changes nothing and adds no rows.
  v_res := public.mark_order_paid_with_escrow(c_order, 'manual-test-2', 'system:manual-test', c_rules, now() + interval '7 days');
  select count(*) into v_n from public.escrows where order_id = c_order;
  select count(*) into v_m from public.order_status_log where order_id = c_order;
  v_report := v_report || format(E'%s C second call: result=%s, escrows=%s, log rows=%s\n',
    case when v_res ->> 'result' = 'already_done' and v_n = 1 and v_m = 1 then 'PASS' else 'FAIL' end,
    v_res ->> 'result', v_n, v_m);

  -- D. An order that is not payment_pending is refused.
  update public.orders set status = 'confirmed' where id = c_order;
  delete from public.escrows where order_id = c_order;
  begin
    perform public.mark_order_paid_with_escrow(c_order, 'manual-test-3', 'system:manual-test', c_rules, now());
    v_report := v_report || E'FAIL D confirmed order: no error\n';
  exception when sqlstate 'RK409' then
    v_report := v_report || E'PASS D confirmed order refused (RK409)\n';
  end;

  -- E. An order without a valid total never gets an escrow (the B52 failure).
  update public.orders set status = 'payment_pending', total = '{}'::jsonb where id = c_order;
  begin
    perform public.mark_order_paid_with_escrow(c_order, 'manual-test-4', 'system:manual-test', c_rules, now());
    v_report := v_report || E'FAIL E empty total: no error\n';
  exception when sqlstate 'RK400' then
    select count(*) into v_n from public.escrows where order_id = c_order;
    select * into v_order from public.orders where id = c_order;
    v_report := v_report || format(E'%s E empty total refused (RK400), escrows=%s, status still %s\n',
      case when v_n = 0 and v_order.status = 'payment_pending' then 'PASS' else 'FAIL' end,
      v_n, v_order.status);
  end;

  -- F. Atomic rollback: an escrow already exists for a payment_pending order.
  update public.orders set status = 'payment_pending', total = v_total where id = c_order;
  delete from public.escrows where order_id = c_order;
  insert into public.escrows (order_id, amount, status, rules, held_at)
    values (c_order, '{}'::jsonb, 'held', '{}'::jsonb, now());
  begin
    perform public.mark_order_paid_with_escrow(c_order, 'manual-test-5', 'system:manual-test', c_rules, now());
    v_report := v_report || E'FAIL F existing escrow: no error\n';
  exception when sqlstate 'RK409' then
    select * into v_order from public.orders where id = c_order;
    select count(*) into v_n from public.order_status_log where order_id = c_order and metadata ->> 'paymentId' = 'manual-test-5';
    v_report := v_report || format(E'%s F existing escrow refused (RK409); order status=%s, history rows from this call=%s (both must be untouched)\n',
      case when v_order.status = 'payment_pending' and v_n = 0 then 'PASS' else 'FAIL' end,
      v_order.status, v_n);
  end;

  -- G. Unknown order.
  begin
    perform public.mark_order_paid_with_escrow('00000000-0000-0000-0000-000000000000', 'x', 'system:manual-test', c_rules, now());
    v_report := v_report || E'FAIL G unknown order: no error\n';
  exception when sqlstate 'RK404' then
    v_report := v_report || E'PASS G unknown order refused (RK404)\n';
  end;

  -- H. Who may call it.
  v_report := v_report || format(E'%s H execute: anon=%s authenticated=%s PUBLIC=%s service_role=%s\n',
    case when not has_function_privilege('anon', c_fn, 'execute')
          and not has_function_privilege('authenticated', c_fn, 'execute')
          and not exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                           where p.oid = c_fn::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE')
          and has_function_privilege('service_role', c_fn, 'execute') then 'PASS' else 'FAIL' end,
    has_function_privilege('anon', c_fn, 'execute'),
    has_function_privilege('authenticated', c_fn, 'execute'),
    exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
             where p.oid = c_fn::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE'),
    has_function_privilege('service_role', c_fn, 'execute'));

  -- I. search_path is pinned.
  v_report := v_report || format(E'%s I search_path pinned: %s\n',
    case when exists (select 1 from pg_proc where oid = c_fn::regprocedure and 'search_path=public' = any (proconfig))
         then 'PASS' else 'FAIL' end,
    (select proconfig::text from pg_proc where oid = c_fn::regprocedure));

  raise exception E'TEST FINISHED, everything rolled back on purpose. Results:\n%', v_report;
end
$test$;
