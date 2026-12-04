-- Manual test for 0004_open_dispute_with_escrow.sql (S45, D70). Run it AFTER the migration
-- (and after 0003, which its last check uses). It builds throw-away orders and escrows by copying
-- the test order inside one transaction and ends with a deliberate error, so EVERYTHING is rolled
-- back: nothing is left behind. The "error" message is the report: every line must say PASS.

create or replace function pg_temp.mk_order(p_status text, p_with_escrow boolean, p_escrow_status text,
                                            p_delivered_at timestamptz)
returns uuid language plpgsql as $f$
declare v_order uuid := gen_random_uuid(); r public.orders%rowtype;
begin
  select * into r from public.orders where id = 'f0215cb7-3349-40c2-aab8-1631ef0a4e25';
  r.id := v_order; r.order_number := 'TEST-' || v_order; r.status := p_status;
  r.escrow_status := 'held'; r.logistics_quote_id := null; r.delivered_at := p_delivered_at; r.completed_at := null;
  insert into public.orders select (r).*;
  if p_with_escrow then
    insert into public.escrows (order_id, amount, status, rules, held_at)
      values (v_order, r.total, p_escrow_status, '{}'::jsonb, now());
  end if;
  return v_order;
end $f$;

do $$
declare
  out text := '';
  o uuid; res jsonb; buyer text; d uuid; cnt int;
  fn text := 'public.open_dispute_with_escrow(uuid,text,text,text,jsonb,text,integer,timestamptz)';
begin
  select buyer_did into buyer from public.orders where id = 'f0215cb7-3349-40c2-aab8-1631ef0a4e25';

  -- A unknown order
  begin perform public.open_dispute_with_escrow(gen_random_uuid(), buyer, 'quality', 'x', '{}', 'DIS-T-A', 72, now()+interval '48 hours');
    out := out || E'FAIL A unknown order accepted\n';
  exception when others then out := out || case when sqlstate='RK404' then E'PASS A unknown order refused (RK404)\n' else format(E'FAIL A got %s\n', sqlstate) end; end;

  -- B bad input
  o := pg_temp.mk_order('delivered', true, 'held', now());
  begin perform public.open_dispute_with_escrow(o, buyer, 'refund_me', 'x', '{}', 'DIS-T-B1', 72, now()+interval '48 hours'); out := out || E'FAIL B bad type accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B bad dispute type refused (RK400)\n' else format(E'FAIL B type got %s\n', sqlstate) end; end;
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', '  ', '{}', 'DIS-T-B2', 72, now()+interval '48 hours'); out := out || E'FAIL B blank description accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B blank description refused (RK400)\n' else format(E'FAIL B desc got %s\n', sqlstate) end; end;
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', '', 72, now()+interval '48 hours'); out := out || E'FAIL B blank number accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B blank dispute number refused (RK400)\n' else format(E'FAIL B number got %s\n', sqlstate) end; end;
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-B4', 0, now()+interval '48 hours'); out := out || E'FAIL B zero window accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B zero window refused (RK400)\n' else format(E'FAIL B window got %s\n', sqlstate) end; end;

  -- C not the buyer (the vendor, and a stranger)
  begin perform public.open_dispute_with_escrow(o, (select vendor_did from public.orders where id=o), 'quality', 'x', '{}', 'DIS-T-C', 72, now()+interval '48 hours'); out := out || E'FAIL C the vendor opened a dispute\n';
  exception when others then
    out := out || case when sqlstate='RK403' and (select status from public.orders where id=o)='delivered' and (select count(*) from public.disputes where order_id=o)=0
      then E'PASS C only the buyer can open (RK403), nothing changed\n' else format(E'FAIL C got %s\n', sqlstate) end; end;

  -- D order not delivered
  o := pg_temp.mk_order('shipped', true, 'held', null);
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-D', 72, now()+interval '48 hours'); out := out || E'FAIL D disputed an order that is not delivered\n';
  exception when others then out := out || case when sqlstate='RK409' and (select status from public.orders where id=o)='shipped' then E'PASS D order not delivered refused (RK409), nothing changed\n' else format(E'FAIL D got %s\n', sqlstate) end; end;

  -- E window expired
  o := pg_temp.mk_order('delivered', true, 'held', now() - interval '73 hours');
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-E', 72, now()+interval '48 hours'); out := out || E'FAIL E expired window accepted\n';
  exception when others then out := out || case when sqlstate='RK409' and (select count(*) from public.disputes where order_id=o)=0 then E'PASS E window expired refused (RK409)\n' else format(E'FAIL E got %s\n', sqlstate) end; end;
  -- ... and the same order is fine with a longer window (the window is the caller's setting)
  begin
    res := public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-E2', 168, now()+interval '48 hours');
    out := out || case when res->>'result'='opened' then E'PASS E the same order opens with a 168-hour window\n' else E'FAIL E2\n' end;
  exception when others then out := out || format(E'FAIL E2 stopped with %s: %s\n', sqlstate, sqlerrm); end;

  -- F no escrow, G escrow not held
  o := pg_temp.mk_order('delivered', false, null, now());
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-F', 72, now()+interval '48 hours'); out := out || E'FAIL F opened with no escrow\n';
  exception when others then out := out || case when sqlstate='RK404' and (select status from public.orders where id=o)='delivered' then E'PASS F no escrow refused (RK404), nothing changed\n' else format(E'FAIL F got %s\n', sqlstate) end; end;
  o := pg_temp.mk_order('delivered', true, 'released', now());
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-G', 72, now()+interval '48 hours'); out := out || E'FAIL G opened on a released escrow\n';
  exception when others then out := out || case when sqlstate='RK409' and (select status from public.orders where id=o)='delivered' then E'PASS G escrow not held refused (RK409), nothing changed\n' else format(E'FAIL G got %s\n', sqlstate) end; end;

  -- H happy path
  begin
    o := pg_temp.mk_order('delivered', true, 'held', now() - interval '10 hours');
    res := public.open_dispute_with_escrow(o, buyer, 'non_receipt', 'box was empty', '{"photos":2}', 'DIS-T-H', 72, now()+interval '48 hours');
    d := (res->>'dispute_id')::uuid;
    out := out || case when res->>'result'='opened' then E'PASS H result=opened\n' else format(E'FAIL H result %s\n', res) end;
    out := out || case when (select status||'/'||dispute_type||'/'||buyer_did||'/'||dispute_number||'/'||(evidence->>'photos') from public.disputes where id=d)
        = 'awaiting_vendor/non_receipt/'||buyer||'/DIS-T-H/2' and (select vendor_did from public.disputes where id=d)=(select vendor_did from public.orders where id=o)
        then E'PASS H dispute row: awaiting_vendor, vendor taken from the order, evidence kept\n' else E'FAIL H dispute row\n' end;
    out := out || case when (select status||'/'||escrow_status from public.orders where id=o)='disputed/disputed' then E'PASS H order disputed, escrow_status disputed\n' else E'FAIL H order row\n' end;
    out := out || case when (select status||'/'||dispute_id from public.escrows where order_id=o)='disputed/'||d::text then E'PASS H escrow disputed and linked to the dispute\n' else E'FAIL H escrow row\n' end;
    out := out || case when (select count(*) from public.escrow_log l join public.escrows e on e.id=l.escrow_id where e.order_id=o and l.action='disputed')=1 then E'PASS H one escrow_log row\n' else E'FAIL H escrow_log\n' end;
    out := out || case when (select count(*) from public.order_status_log where order_id=o and from_status='delivered' and to_status='disputed' and changed_by=buyer)=1 and (select count(*) from public.order_status_log where order_id=o)=1 then E'PASS H one history row delivered -> disputed by the buyer\n' else E'FAIL H history\n' end;
    out := out || case when (select count(*) from public.dispute_events where dispute_id=d and event_type='opened' and actor_did=buyer)=1 and (select count(*) from public.dispute_events where dispute_id=d)=1 then E'PASS H one dispute event "opened", actor = the buyer\n' else E'FAIL H events\n' end;

    -- I a second dispute for the same order is refused
    begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'again', '{}', 'DIS-T-I', 72, now()+interval '48 hours'); out := out || E'FAIL I second dispute accepted\n';
    exception when others then out := out || case when sqlstate='RK409' and (select count(*) from public.disputes where order_id=o)=1 then E'PASS I second dispute for the same order refused (RK409)\n' else format(E'FAIL I got %s\n', sqlstate) end; end;

    -- N the full flow: the dispute just opened can be resolved by function 2
    res := public.resolve_dispute_with_escrow(d, 'full_refund', 'box was empty', 'did:rangkai:arbiter-1');
    out := out || case when res->>'result'='resolved' and (select status from public.orders where id=o)='refunded' and (select status from public.escrows where order_id=o)='refunded'
        then E'PASS N open then resolve: order refunded, escrow refunded\n' else format(E'FAIL N %s\n', res) end;
  exception when others then out := out || format(E'FAIL H-N stopped with %s: %s\n', sqlstate, sqlerrm); end;

  -- I2 an existing dispute row blocks a new one even when the order and escrow still look openable
  o := pg_temp.mk_order('delivered', true, 'held', now());
  insert into public.disputes (dispute_number, order_id, buyer_did, vendor_did, dispute_type, description, status)
    select 'DIS-T-I2', o, buyer_did, vendor_did, 'other', 'earlier', 'open' from public.orders where id = o;
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-I3', 72, now()+interval '48 hours'); out := out || E'FAIL I2 a second dispute row was created\n';
  exception when others then out := out || case when sqlstate='RK409' and (select count(*) from public.disputes where order_id=o)=1 and (select status from public.escrows where order_id=o)='held'
      then E'PASS I2 an existing dispute row blocks a new one (RK409)\n' else format(E'FAIL I2 got %s\n', sqlstate) end; end;

  -- J duplicate dispute number: refused, nothing changed
  o := pg_temp.mk_order('delivered', true, 'held', now());
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-H', 72, now()+interval '48 hours'); out := out || E'FAIL J duplicate dispute number accepted\n';
  exception when others then out := out || case when sqlstate='23505' and (select status from public.orders where id=o)='delivered' and (select status from public.escrows where order_id=o)='held'
      then E'PASS J duplicate dispute number refused (23505), nothing changed\n' else format(E'FAIL J got %s\n', sqlstate) end; end;

  -- K all or nothing: make the LAST write fail, check that no earlier write survives
  o := pg_temp.mk_order('delivered', true, 'held', now());
  execute 'create function public.zz_fail() returns trigger language plpgsql as $t$ begin raise exception ''forced failure'' using errcode = ''RK999''; end $t$';
  execute 'create trigger zz_fail before insert on public.dispute_events for each row execute function public.zz_fail()';
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-K', 72, now()+interval '48 hours'); out := out || E'FAIL K forced failure was not raised\n';
  exception when others then
    out := out || case when sqlstate='RK999'
      and (select count(*) from public.disputes where order_id=o)=0
      and (select status||'/'||escrow_status from public.orders where id=o)='delivered/held'
      and (select status from public.escrows where order_id=o)='held'
      and (select count(*) from public.escrow_log l join public.escrows e on e.id=l.escrow_id where e.order_id=o)=0
      and (select count(*) from public.order_status_log where order_id=o)=0
      then E'PASS K a failure in the last write undid every earlier write\n' else format(E'FAIL K partial write survived (%s)\n', sqlstate) end;
  end;
  execute 'drop trigger zz_fail on public.dispute_events';
  execute 'drop function public.zz_fail()';

  -- L grants, M search_path
  out := out || format(E'%s L execute: anon=%s authenticated=%s service_role=%s\n',
    case when not has_function_privilege('anon', fn, 'execute') and not has_function_privilege('authenticated', fn, 'execute')
          and has_function_privilege('service_role', fn, 'execute') then 'PASS' else 'FAIL' end,
    has_function_privilege('anon', fn, 'execute'), has_function_privilege('authenticated', fn, 'execute'), has_function_privilege('service_role', fn, 'execute'));
  out := out || case when (select proconfig::text from pg_proc where proname='open_dispute_with_escrow')='{search_path=public}'
      then E'PASS M search_path pinned\n' else E'FAIL M search_path\n' end;

  raise exception E'TEST FINISHED, everything rolled back on purpose. Results:\n%', out;
end $$;
