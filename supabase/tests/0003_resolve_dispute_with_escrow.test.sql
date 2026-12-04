-- Manual test for 0003_resolve_dispute_with_escrow.sql (S45, D70). Run it AFTER the migration.
-- It builds its own throw-away orders, escrows and disputes by copying the test order inside one
-- transaction, and ends with a deliberate error so EVERYTHING is rolled back: nothing is left
-- behind. The "error" message is the report: every line must start with PASS.

create or replace function pg_temp.mk_case(p_order_status text, p_with_escrow boolean,
                                           p_escrow_status text, p_dispute_status text)
returns uuid language plpgsql as $f$
declare v_order uuid := gen_random_uuid(); v_dispute uuid := gen_random_uuid(); r public.orders%rowtype;
begin
  select * into r from public.orders where id = 'f0215cb7-3349-40c2-aab8-1631ef0a4e25';
  r.id := v_order; r.order_number := 'TEST-' || v_order; r.status := p_order_status;
  r.escrow_status := 'held'; r.logistics_quote_id := null; r.completed_at := null;
  insert into public.orders select (r).*;
  if p_with_escrow then
    insert into public.escrows (order_id, amount, status, rules, held_at)
      values (v_order, r.total, p_escrow_status, '{}'::jsonb, now());
  end if;
  insert into public.disputes (id, dispute_number, order_id, buyer_did, vendor_did, dispute_type, description, status)
    values (v_dispute, 'DIS-TEST-' || v_dispute, v_order, r.buyer_did, r.vendor_did, 'non_receipt', 'test', p_dispute_status);
  return v_dispute;
end $f$;

do $$
declare
  out text := '';
  d uuid; o uuid; res jsonb; st text;
  v_state text; n int;
  ok boolean;
begin

  -- A unknown dispute
  begin perform public.resolve_dispute_with_escrow(gen_random_uuid(),'full_refund','r','arb');
    out := out || E'FAIL A unknown dispute accepted\n';
  exception when others then
    out := out || case when sqlstate='RK404' then E'PASS A unknown dispute refused (RK404)\n' else format(E'FAIL A got %s\n', sqlstate) end;
  end;

  -- B bad input
  d := pg_temp.mk_case('disputed', true, 'disputed', 'open');
  begin perform public.resolve_dispute_with_escrow(d,'give_money_back','r','arb'); out := out || E'FAIL B bad resolution accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B bad resolution refused (RK400)\n' else format(E'FAIL B resolution got %s\n', sqlstate) end; end;
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','  ','arb'); out := out || E'FAIL B blank reason accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B blank reason refused (RK400)\n' else format(E'FAIL B reason got %s\n', sqlstate) end; end;
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','r',''); out := out || E'FAIL B blank resolved_by accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B blank resolved_by refused (RK400)\n' else format(E'FAIL B resolved_by got %s\n', sqlstate) end; end;

  -- C order not disputed
  d := pg_temp.mk_case('delivered', true, 'held', 'open');
  select order_id into o from public.disputes where id = d;
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','r','arb'); out := out || E'FAIL C accepted an order that is not disputed\n';
  exception when others then
    select status into st from public.disputes where id = d;
    select count(*) into n from public.dispute_events where dispute_id = d;
    out := out || case when sqlstate='RK409' and st='open' and n=0 and (select status from public.orders where id=o)='delivered'
      then E'PASS C order not disputed refused (RK409), nothing changed\n' else format(E'FAIL C state=%s dispute=%s events=%s\n', sqlstate, st, n) end;
  end;

  -- D no escrow
  d := pg_temp.mk_case('disputed', false, null, 'open');
  select order_id into o from public.disputes where id = d;
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','r','arb'); out := out || E'FAIL D resolved with no escrow\n';
  exception when others then
    select status into st from public.disputes where id = d;
    out := out || case when sqlstate='RK404' and st='open' and (select status from public.orders where id=o)='disputed'
      then E'PASS D no escrow refused (RK404), nothing changed\n' else format(E'FAIL D state=%s dispute=%s\n', sqlstate, st) end;
  end;

  -- E escrow already released
  d := pg_temp.mk_case('disputed', true, 'released', 'open');
  select order_id into o from public.disputes where id = d;
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','r','arb'); out := out || E'FAIL E settled an already released escrow\n';
  exception when others then
    select status into st from public.disputes where id = d;
    out := out || case when sqlstate='RK409' and st='open' and (select status from public.escrows where order_id=o)='released'
      then E'PASS E settled escrow refused (RK409), nothing changed\n' else format(E'FAIL E state=%s\n', sqlstate) end;
  end;

  -- F closed dispute
  d := pg_temp.mk_case('disputed', true, 'disputed', 'closed');
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','r','arb'); out := out || E'FAIL F closed dispute accepted\n';
  exception when others then out := out || case when sqlstate='RK409' then E'PASS F closed dispute refused (RK409)\n' else format(E'FAIL F got %s\n', sqlstate) end; end;

  begin
  -- G full_refund, the happy path
  d := pg_temp.mk_case('disputed', true, 'disputed', 'open');
  select order_id into o from public.disputes where id = d;
  res := public.resolve_dispute_with_escrow(d,'full_refund','item never arrived','did:rangkai:arbiter-1');
  out := out || case when res->>'result'='resolved' then E'PASS G result=resolved\n' else format(E'FAIL G result %s\n', res) end;
  out := out || case when (select status||'/'||resolution||'/'||resolution_reason||'/'||(resolved_at is not null) from public.disputes where id=d)
      = 'resolved/full_refund/item never arrived/true' then E'PASS G dispute resolved with resolution, reason and time\n' else E'FAIL G dispute row\n' end;
  out := out || case when (select count(*) from public.dispute_events where dispute_id=d and event_type='resolved' and actor_did='did:rangkai:arbiter-1')=1
      and (select count(*) from public.dispute_events where dispute_id=d)=1 then E'PASS G one dispute event, actor = the arbiter\n' else E'FAIL G dispute events\n' end;
  out := out || case when (select status||'/'||(refunded_at is not null)||'/'||(released_at is null) from public.escrows where order_id=o)='refunded/true/true'
      then E'PASS G escrow refunded, refunded_at set\n' else E'FAIL G escrow row\n' end;
  out := out || case when (select count(*) from public.escrow_log l join public.escrows e on e.id=l.escrow_id where e.order_id=o and l.action='refunded')=1
      then E'PASS G one escrow_log row\n' else E'FAIL G escrow_log\n' end;
  out := out || case when (select status||'/'||escrow_status||'/'||(completed_at is null) from public.orders where id=o)='refunded/refunded/true'
      then E'PASS G order refunded, escrow_status refunded\n' else E'FAIL G order row\n' end;
  out := out || case when (select count(*) from public.order_status_log where order_id=o and from_status='disputed' and to_status='refunded' and changed_by='did:rangkai:arbiter-1' and metadata->>'disputeId'=d::text)=1
      and (select count(*) from public.order_status_log where order_id=o)=1 then E'PASS G one history row disputed -> refunded by the arbiter\n' else E'FAIL G history\n' end;

  -- H repeat, same resolution
  res := public.resolve_dispute_with_escrow(d,'full_refund','item never arrived','did:rangkai:arbiter-1');
  out := out || case when res->>'result'='already_done'
      and (select count(*) from public.dispute_events where dispute_id=d)=1
      and (select count(*) from public.order_status_log where order_id=o)=1
      and (select count(*) from public.escrow_log l join public.escrows e on e.id=l.escrow_id where e.order_id=o)=1
      then E'PASS H repeat = already_done, no new rows\n' else format(E'FAIL H %s\n', res) end;

  -- I repeat, different resolution
  begin perform public.resolve_dispute_with_escrow(d,'vendor_wins','r','arb'); out := out || E'FAIL I changed an existing resolution\n';
  exception when others then out := out || case when sqlstate='RK409' then E'PASS I different resolution on a resolved dispute refused (RK409)\n' else format(E'FAIL I got %s\n', sqlstate) end; end;
  exception when others then out := out || format(E'FAIL G-I stopped with %s: %s\n', sqlstate, sqlerrm); end;

  begin
  -- J vendor_wins and K no_refund: order completed, escrow released
  d := pg_temp.mk_case('disputed', true, 'disputed', 'open');
  select order_id into o from public.disputes where id = d;
  perform public.resolve_dispute_with_escrow(d,'vendor_wins','goods were delivered','did:rangkai:arbiter-1');
  out := out || case when (select status||'/'||escrow_status||'/'||(completed_at is not null) from public.orders where id=o)='completed/released/true'
      and (select status||'/'||(released_at is not null)||'/'||(refunded_at is null) from public.escrows where order_id=o)='released/true/true'
      then E'PASS J vendor_wins: order completed, escrow released\n' else E'FAIL J\n' end;
  d := pg_temp.mk_case('disputed', true, 'held', 'open');
  select order_id into o from public.disputes where id = d;
  perform public.resolve_dispute_with_escrow(d,'no_refund','no fault found','did:rangkai:arbiter-1');
  out := out || case when (select status from public.orders where id=o)='completed' and (select status from public.escrows where order_id=o)='released'
      then E'PASS K no_refund on an escrow that was still held: order completed, escrow released\n' else E'FAIL K\n' end;
  exception when others then out := out || format(E'FAIL J-K stopped with %s: %s\n', sqlstate, sqlerrm); end;

  -- L partial_refund: refunded, and the manual-split flag is recorded on the 'resolved' event
  begin
    d := pg_temp.mk_case('disputed', true, 'disputed', 'open');
    select order_id into o from public.disputes where id = d;
    perform public.resolve_dispute_with_escrow(d,'partial_refund','half damaged','system:dispute');
    out := out || case when (select status from public.orders where id=o)='refunded'
        and (select count(*) from public.dispute_events where dispute_id=d)=1
        and (select count(*) from public.dispute_events where dispute_id=d and event_type='resolved' and metadata->>'manual_split_required'='true')=1
        then E'PASS L partial_refund: refunded and flagged for a manual split\n' else E'FAIL L\n' end;
  exception when others then out := out || format(E'FAIL L stopped with %s: %s\n', sqlstate, sqlerrm); end;

  -- M all or nothing: make the LAST write fail and check that none of the earlier writes survive
  d := pg_temp.mk_case('disputed', true, 'disputed', 'open');
  select order_id into o from public.disputes where id = d;
  execute 'create function public.zz_fail() returns trigger language plpgsql as $t$ begin raise exception ''forced failure'' using errcode = ''RK999''; end $t$';
  execute 'create trigger zz_fail before insert on public.order_status_log for each row execute function public.zz_fail()';
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','r','arb'); out := out || E'FAIL M forced failure was not raised\n';
  exception when others then
    out := out || case when sqlstate='RK999'
      and (select status from public.disputes where id=d)='open'
      and (select count(*) from public.dispute_events where dispute_id=d)=0
      and (select status from public.escrows where order_id=o)='disputed'
      and (select count(*) from public.escrow_log l join public.escrows e on e.id=l.escrow_id where e.order_id=o)=0
      and (select status from public.orders where id=o)='disputed'
      then E'PASS M a failure in the last write undid every earlier write\n' else format(E'FAIL M partial write survived (%s)\n', sqlstate) end;
  end;
  execute 'drop trigger zz_fail on public.order_status_log';
  execute 'drop function public.zz_fail()';

  -- N grants, O search_path
  out := out || format(E'%s N execute: anon=%s authenticated=%s service_role=%s\n',
    case when not has_function_privilege('anon','public.resolve_dispute_with_escrow(uuid,text,text,text)','execute')
          and not has_function_privilege('authenticated','public.resolve_dispute_with_escrow(uuid,text,text,text)','execute')
          and has_function_privilege('service_role','public.resolve_dispute_with_escrow(uuid,text,text,text)','execute') then 'PASS' else 'FAIL' end,
    has_function_privilege('anon','public.resolve_dispute_with_escrow(uuid,text,text,text)','execute'),
    has_function_privilege('authenticated','public.resolve_dispute_with_escrow(uuid,text,text,text)','execute'),
    has_function_privilege('service_role','public.resolve_dispute_with_escrow(uuid,text,text,text)','execute'));
  out := out || case when (select proconfig::text from pg_proc where proname='resolve_dispute_with_escrow')='{search_path=public}'
      then E'PASS O search_path pinned\n' else E'FAIL O search_path\n' end;

  raise exception E'TEST FINISHED, everything rolled back on purpose. Results:\n%', out;
end $$;
