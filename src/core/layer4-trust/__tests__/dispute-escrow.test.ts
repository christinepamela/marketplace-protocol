/**
 * D70: disputes go through the two database functions.
 *
 * `openDispute` used to write the dispute, then call `pauseEscrow`, which
 * updated the order and the escrow and logged to `escrow_log`, each its own
 * write with every error ignored. `resolveDispute` updated the dispute, logged
 * the event, then `executeResolution` wrote five more tables in separate calls
 * and logged the errors instead of raising them. A failure part-way left a
 * dispute resolved with the order and escrow unmoved.
 *
 * Now each is one `supabase.rpc` call: `open_dispute_with_escrow`
 * (`supabase/migrations/0004`) and `resolve_dispute_with_escrow`
 * (`supabase/migrations/0003`). These tests stub `rpc` with a transcription of
 * the SQL and assert on the rows it leaves.
 *
 * What the stub proves: the arguments the service sends, what it does with the
 * result and with each SQLSTATE, and the actor recorded on open and resolve.
 * What it does not prove: the SQL itself (Pam ran both functions on the real
 * database, 25 and 32 checks, S45), real locking or concurrency, and the
 * routes' runtime behaviour, which needs a database. The stub's tables come
 * from the read-back cited in `../__fixtures__/fake-supabase.ts`.
 */

import {
  DisputeService,
  DisputeError,
  SYSTEM_DISPUTE_ACTOR,
} from '../dispute.service';
import {
  createStubClient,
  makeState,
  makeEscrow,
  makeDispute,
  STUB_ARBITER,
  STUB_BUYER,
  STUB_DISPUTE_ID,
  STUB_ORDER,
  STUB_VENDOR,
  type Row,
  type StubState,
} from '../../layer2-transaction/__fixtures__/fake-supabase';

const HOUR = 60 * 60 * 1000;
/** Two hours ago: inside the 72-hour window, and clearly not at the edge. */
const DELIVERED_AT = new Date(Date.now() - 2 * HOUR).toISOString();

const INPUT = {
  order_id: STUB_ORDER,
  buyer_did: STUB_BUYER,
  dispute_type: 'quality' as const,
  description: 'Two of the five units arrived cracked',
  evidence: { photo_urls: ['https://example.com/a.jpg'] },
};

/** A delivered order with its escrow still held: what opening requires. */
function openable(orderOverrides: Row = {}): StubState {
  const state = makeState('delivered', {
    delivered_at: DELIVERED_AT,
    ...orderOverrides,
  });
  state.escrows.push(makeEscrow());
  return state;
}

/** A disputed order with a held escrow and a dispute awaiting resolution. */
function resolvable(
  disputeOverrides: Row = {},
  orderOverrides: Row = {}
): StubState {
  const state = makeState('disputed', {
    delivered_at: DELIVERED_AT,
    escrow_status: 'disputed',
    ...orderOverrides,
  });
  state.escrows.push(makeEscrow({ status: 'disputed', dispute_id: STUB_DISPUTE_ID }));
  state.disputes.push(makeDispute(disputeOverrides));
  return state;
}

describe('D70 openDispute runs open_dispute_with_escrow', () => {
  it('calls the function once, with the dispute number and the window and vendor deadline as arguments', async () => {
    const state = openable();
    const client = createStubClient(state);
    const rpc = jest.spyOn(client as any, 'rpc');
    const service = new DisputeService(client);
    const before = Date.now();

    await service.openDispute(INPUT);

    expect(rpc).toHaveBeenCalledTimes(1);
    const [name, args] = rpc.mock.calls[0] as [string, Row];
    expect(name).toBe('open_dispute_with_escrow');
    expect(Object.keys(args).sort()).toEqual([
      'p_buyer_did',
      'p_description',
      'p_dispute_number',
      'p_dispute_type',
      'p_evidence',
      'p_order_id',
      'p_vendor_due_at',
      'p_window_hours',
    ]);
    expect(args.p_order_id).toBe(STUB_ORDER);
    expect(args.p_buyer_did).toBe(STUB_BUYER);
    expect(args.p_dispute_type).toBe('quality');
    expect(args.p_description).toBe(INPUT.description);
    expect(args.p_evidence).toEqual(INPUT.evidence);
    expect(args.p_window_hours).toBe(72);

    // Today's DIS-<time>-<random> format, made by the code.
    expect(args.p_dispute_number).toMatch(/^DIS-[0-9A-Z]+-[0-9A-Z]{3}$/);
    expect(state.disputes[0].dispute_number).toBe(args.p_dispute_number);

    // The 48-hour vendor deadline is the code's, not the function's.
    const due = new Date(args.p_vendor_due_at).getTime();
    expect(due).toBeGreaterThanOrEqual(before + 48 * HOUR - 5000);
    expect(due).toBeLessThanOrEqual(Date.now() + 48 * HOUR + 5000);
  });

  it('writes the dispute, the order, its history, the escrow, the escrow log and the event together', async () => {
    const state = openable();
    const service = new DisputeService(createStubClient(state));

    const dispute = await service.openDispute(INPUT);

    // The stored row is what the caller gets back, not a guess.
    expect(dispute.id).toBe(state.disputes[0].id);
    expect(dispute.status).toBe('awaiting_vendor');
    expect(dispute.vendor_did).toBe(STUB_VENDOR);
    expect(state.disputes).toHaveLength(1);

    expect(state.orders[0].status).toBe('disputed');
    expect(state.orders[0].escrow_status).toBe('disputed');

    expect(state.order_status_log).toHaveLength(1);
    expect(state.order_status_log[0]).toMatchObject({
      order_id: STUB_ORDER,
      from_status: 'delivered',
      to_status: 'disputed',
      changed_by: STUB_BUYER,
    });

    expect(state.escrows[0].status).toBe('disputed');
    expect(state.escrows[0].dispute_id).toBe(dispute.id);

    expect(state.escrow_log).toHaveLength(1);
    expect(state.escrow_log[0]).toMatchObject({
      escrow_id: state.escrows[0].id,
      action: 'disputed',
    });

    expect(state.dispute_events).toHaveLength(1);
    expect(state.dispute_events[0]).toMatchObject({
      dispute_id: dispute.id,
      event_type: 'opened',
      actor_did: STUB_BUYER,
    });
  });

  it('refuses a caller who is not the buyer with RK403 and writes nothing (the check the old service never had)', async () => {
    const state = openable();
    const service = new DisputeService(createStubClient(state));

    const failure = await service
      .openDispute({ ...INPUT, buyer_did: 'did:rangkai:someone-else' })
      .then(() => null, (error: unknown) => error);

    expect(failure).toBeInstanceOf(DisputeError);
    expect((failure as DisputeError).code).toBe('RK403');

    expect(state.disputes).toHaveLength(0);
    expect(state.orders[0].status).toBe('delivered');
    expect(state.escrows[0].status).toBe('held');
    expect(state.escrow_log).toHaveLength(0);
    expect(state.order_status_log).toHaveLength(0);
    expect(state.dispute_events).toHaveLength(0);
  });

  it('refuses an order that is not delivered with RK409 and writes nothing', async () => {
    const state = openable({ status: 'shipped', delivered_at: null });
    const service = new DisputeService(createStubClient(state));

    await expect(service.openDispute(INPUT)).rejects.toMatchObject({
      name: 'DisputeError',
      code: 'RK409',
    });

    expect(state.disputes).toHaveLength(0);
    expect(state.orders[0].status).toBe('shipped');
  });

  it('uses the window setting, so a custom window can be shorter than 72 hours', async () => {
    const state = openable({
      delivered_at: new Date(Date.now() - 10 * HOUR).toISOString(),
    });
    const service = new DisputeService(createStubClient(state), {
      disputeWindowHours: 6,
    });

    await expect(service.openDispute(INPUT)).rejects.toMatchObject({
      name: 'DisputeError',
      code: 'RK409',
    });
    expect(state.disputes).toHaveLength(0);

    // The same order is inside the default 72-hour window.
    const relaxed = new DisputeService(createStubClient(state));
    await expect(relaxed.openDispute(INPUT)).resolves.toMatchObject({
      status: 'awaiting_vendor',
    });
  });

  it('uses the vendor-response setting for the deadline it passes in', async () => {
    const state = openable();
    const client = createStubClient(state);
    const rpc = jest.spyOn(client as any, 'rpc');
    const service = new DisputeService(client, { vendorResponseHours: 2 });

    const before = Date.now();
    await service.openDispute(INPUT);

    const due = new Date((rpc.mock.calls[0][1] as Row).p_vendor_due_at).getTime();
    expect(due).toBeGreaterThanOrEqual(before + 2 * HOUR - 5000);
    expect(due).toBeLessThanOrEqual(Date.now() + 2 * HOUR + 5000);
  });

  it('refuses an order with no escrow with RK404', async () => {
    const state = openable();
    state.escrows = [];
    const service = new DisputeService(createStubClient(state));

    await expect(service.openDispute(INPUT)).rejects.toMatchObject({
      name: 'DisputeError',
      code: 'RK404',
    });
    expect(state.disputes).toHaveLength(0);
  });

  it('refuses an escrow that is not held with RK409', async () => {
    const state = openable();
    state.escrows[0].status = 'released';
    const service = new DisputeService(createStubClient(state));

    await expect(service.openDispute(INPUT)).rejects.toMatchObject({
      name: 'DisputeError',
      code: 'RK409',
    });
    expect(state.disputes).toHaveLength(0);
  });

  it('refuses a second dispute for the same order with RK409', async () => {
    const state = openable();
    state.disputes.push(makeDispute({ status: 'resolved', resolution: 'no_refund' }));
    const service = new DisputeService(createStubClient(state));

    await expect(service.openDispute(INPUT)).rejects.toMatchObject({
      name: 'DisputeError',
      code: 'RK409',
    });
    expect(state.disputes).toHaveLength(1);
    expect(state.order_status_log).toHaveLength(0);
  });

  it('maps an unknown order to RK404', async () => {
    const state = openable();
    state.orders = [];
    const service = new DisputeService(createStubClient(state));

    await expect(service.openDispute(INPUT)).rejects.toMatchObject({
      name: 'DisputeError',
      code: 'RK404',
    });
  });

  it('refuses a dispute-number clash through the unique index and writes nothing', async () => {
    const state = openable();
    // The function does not check the number; the unique index does. Pin the
    // clock and the random suffix so the generator's output is known, and give
    // that number to a row for another order.
    const fixedNow = Date.now();
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(fixedNow);
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.5);
    const taken = `DIS-${fixedNow.toString(36).toUpperCase()}-${(0.5)
      .toString(36)
      .substring(2, 5)
      .toUpperCase()}`;
    state.disputes.push(
      makeDispute({ order_id: 'order-other', dispute_number: taken })
    );
    const service = new DisputeService(createStubClient(state));

    try {
      const failure = await service
        .openDispute(INPUT)
        .then(() => null, (error: unknown) => error);

      expect(failure).toBeInstanceOf(Error);
      expect(failure).not.toBeInstanceOf(DisputeError);
      expect((failure as Error).message).toMatch(/disputes_dispute_number_key/);

      expect(state.disputes).toHaveLength(1);
      expect(state.orders[0].status).toBe('delivered');
      expect(state.escrows[0].status).toBe('held');
    } finally {
      nowSpy.mockRestore();
      randomSpy.mockRestore();
    }
  });

  it('surfaces a database error it does not recognise instead of treating it as success', async () => {
    const state = openable();
    const service = new DisputeService(
      createStubClient(state, {
        rpcError: { code: 'XX000', message: 'connection reset by peer' },
      })
    );

    await expect(service.openDispute(INPUT)).rejects.toThrow(
      /connection reset by peer/
    );
    expect(state.disputes).toHaveLength(0);
  });
});

describe('D70 resolveDispute runs resolve_dispute_with_escrow', () => {
  it('calls the function once with the dispute, resolution, reason and resolver', async () => {
    const state = resolvable();
    const client = createStubClient(state);
    const rpc = jest.spyOn(client as any, 'rpc');
    const service = new DisputeService(client);

    await service.resolveDispute(STUB_DISPUTE_ID, 'full_refund', 'Damaged', STUB_ARBITER);

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0][0]).toBe('resolve_dispute_with_escrow');
    expect(rpc.mock.calls[0][1]).toEqual({
      p_dispute_id: STUB_DISPUTE_ID,
      p_resolution: 'full_refund',
      p_reason: 'Damaged',
      p_resolved_by: STUB_ARBITER,
    });
  });

  it('settles a full refund: dispute, event, escrow, escrow log, order and history in one call', async () => {
    const state = resolvable();
    const service = new DisputeService(createStubClient(state));

    const dispute = await service.resolveDispute(
      STUB_DISPUTE_ID,
      'full_refund',
      'Damaged on arrival',
      STUB_ARBITER
    );

    expect(dispute.status).toBe('resolved');
    expect(dispute.resolution).toBe('full_refund');
    expect(dispute.resolution_reason).toBe('Damaged on arrival');
    expect(dispute.resolved_at).toEqual(expect.any(String));

    expect(state.dispute_events).toHaveLength(1);
    expect(state.dispute_events[0]).toMatchObject({
      event_type: 'resolved',
      actor_did: STUB_ARBITER,
    });

    expect(state.escrows[0].status).toBe('refunded');
    expect(state.escrows[0].refunded_at).toEqual(expect.any(String));
    expect(state.escrows[0].released_at).toBeNull();
    expect(state.escrow_log).toHaveLength(1);
    expect(state.escrow_log[0].action).toBe('refunded');

    expect(state.orders[0].status).toBe('refunded');
    expect(state.orders[0].escrow_status).toBe('refunded');
    // The money state the order already had is not touched by the function.
    expect(state.orders[0].payment_status).toBe('pending');

    expect(state.order_status_log).toHaveLength(1);
    expect(state.order_status_log[0]).toMatchObject({
      from_status: 'disputed',
      to_status: 'refunded',
      changed_by: STUB_ARBITER,
    });
  });

  it('records a partial refund as manual_split_required and writes no second event', async () => {
    const state = resolvable();
    const service = new DisputeService(createStubClient(state));

    await service.resolveDispute(
      STUB_DISPUTE_ID,
      'partial_refund',
      'One of five units damaged',
      STUB_ARBITER
    );

    // Exactly one event: the old code's 'partial_refund_pending' write is not
    // a valid event type in the live table, so it never landed, and the flag
    // now rides on the 'resolved' event's metadata.
    expect(state.dispute_events).toHaveLength(1);
    expect(state.dispute_events[0].event_type).toBe('resolved');
    expect(state.dispute_events[0].metadata).toEqual({
      resolution: 'partial_refund',
      manual_split_required: true,
    });
    expect(state.orders[0].status).toBe('refunded');
    expect(state.escrows[0].status).toBe('refunded');
  });

  it('releases the escrow and completes the order for vendor_wins and no_refund', async () => {
    for (const resolution of ['vendor_wins', 'no_refund'] as const) {
      const state = resolvable();
      const service = new DisputeService(createStubClient(state));

      await service.resolveDispute(STUB_DISPUTE_ID, resolution, 'Policy says so', STUB_ARBITER);

      expect(state.orders[0].status).toBe('completed');
      expect(state.orders[0].escrow_status).toBe('released');
      expect(state.orders[0].completed_at).toEqual(expect.any(String));
      expect(state.escrows[0].status).toBe('released');
      expect(state.escrows[0].released_at).toEqual(expect.any(String));
      expect(state.escrows[0].refunded_at).toBeNull();
      expect(state.escrow_log[0].action).toBe('released');
    }
  });

  it('treats a repeat call with the same resolution as success and changes nothing', async () => {
    const state = resolvable();
    const service = new DisputeService(createStubClient(state));

    await service.resolveDispute(STUB_DISPUTE_ID, 'full_refund', 'Damaged', STUB_ARBITER);
    const second = await service.resolveDispute(
      STUB_DISPUTE_ID,
      'full_refund',
      'Damaged',
      'did:rangkai:someone-later'
    );

    expect(second.status).toBe('resolved');
    expect(second.resolution).toBe('full_refund');
    expect(state.dispute_events).toHaveLength(1);
    expect(state.dispute_events[0].actor_did).toBe(STUB_ARBITER);
    expect(state.order_status_log).toHaveLength(1);
    expect(state.escrow_log).toHaveLength(1);
  });

  it('refuses a repeat call with a different resolution with RK409', async () => {
    const state = resolvable({ status: 'resolved', resolution: 'vendor_wins' });
    const service = new DisputeService(createStubClient(state));

    await expect(
      service.resolveDispute(STUB_DISPUTE_ID, 'full_refund', 'Changed my mind', STUB_ARBITER)
    ).rejects.toMatchObject({ name: 'DisputeError', code: 'RK409' });

    expect(state.disputes[0].resolution).toBe('vendor_wins');
    expect(state.dispute_events).toHaveLength(0);
  });

  it('refuses a closed dispute with RK409', async () => {
    const state = resolvable({ status: 'closed' });
    const service = new DisputeService(createStubClient(state));

    await expect(
      service.resolveDispute(STUB_DISPUTE_ID, 'no_refund', 'Closed', STUB_ARBITER)
    ).rejects.toMatchObject({ name: 'DisputeError', code: 'RK409' });
  });

  it('refuses an order that is not disputed with RK409 and moves nothing', async () => {
    const state = resolvable({}, { status: 'delivered' });
    const service = new DisputeService(createStubClient(state));

    await expect(
      service.resolveDispute(STUB_DISPUTE_ID, 'full_refund', 'Damaged', STUB_ARBITER)
    ).rejects.toMatchObject({ name: 'DisputeError', code: 'RK409' });

    expect(state.disputes[0].status).toBe('awaiting_vendor');
    expect(state.orders[0].status).toBe('delivered');
    expect(state.escrows[0].status).toBe('disputed');
    expect(state.dispute_events).toHaveLength(0);
  });

  it('refuses an escrow that is already settled with RK409', async () => {
    const state = resolvable();
    state.escrows[0].status = 'released';
    const service = new DisputeService(createStubClient(state));

    await expect(
      service.resolveDispute(STUB_DISPUTE_ID, 'full_refund', 'Damaged', STUB_ARBITER)
    ).rejects.toMatchObject({ name: 'DisputeError', code: 'RK409' });
    expect(state.disputes[0].status).toBe('awaiting_vendor');
  });

  it('maps an unknown dispute, and a dispute with no order, to RK404', async () => {
    const missing = resolvable();
    missing.disputes = [];
    await expect(
      new DisputeService(createStubClient(missing)).resolveDispute(
        STUB_DISPUTE_ID,
        'full_refund',
        'Damaged',
        STUB_ARBITER
      )
    ).rejects.toMatchObject({ name: 'DisputeError', code: 'RK404' });

    const orphan = resolvable({ order_id: null });
    await expect(
      new DisputeService(createStubClient(orphan)).resolveDispute(
        STUB_DISPUTE_ID,
        'full_refund',
        'Damaged',
        STUB_ARBITER
      )
    ).rejects.toMatchObject({ name: 'DisputeError', code: 'RK404' });
  });

  it('refuses an order with no escrow with RK404', async () => {
    const state = resolvable();
    state.escrows = [];
    const service = new DisputeService(createStubClient(state));

    await expect(
      service.resolveDispute(STUB_DISPUTE_ID, 'full_refund', 'Damaged', STUB_ARBITER)
    ).rejects.toMatchObject({ name: 'DisputeError', code: 'RK404' });
    expect(state.disputes[0].status).toBe('awaiting_vendor');
  });

  it('surfaces an unrecognised database error, with the resolution unmoved', async () => {
    const state = resolvable();
    const service = new DisputeService(
      createStubClient(state, {
        rpcError: { code: '40P01', message: 'deadlock detected' },
      })
    );

    await expect(
      service.resolveDispute(STUB_DISPUTE_ID, 'full_refund', 'Damaged', STUB_ARBITER)
    ).rejects.toThrow(/deadlock detected/);
    expect(state.disputes[0].status).toBe('awaiting_vendor');
  });

  it('maps RK400 from the function onto DisputeError rather than a generic error', async () => {
    const state = resolvable();
    const service = new DisputeService(createStubClient(state));

    // An empty reason fails the function's own argument check.
    await expect(
      service.resolveDispute(STUB_DISPUTE_ID, 'full_refund', '   ', STUB_ARBITER)
    ).rejects.toMatchObject({ name: 'DisputeError', code: 'RK400' });
    expect(state.disputes[0].status).toBe('awaiting_vendor');
  });
});

describe('D70 the three actors', () => {
  it('records the buyer as the actor when a dispute is opened', async () => {
    const state = openable();
    const service = new DisputeService(createStubClient(state));

    const dispute = await service.openDispute(INPUT);

    expect(state.dispute_events[0].actor_did).toBe(STUB_BUYER);
    expect(state.order_status_log[0].changed_by).toBe(STUB_BUYER);
    expect(state.disputes[0].buyer_did).toBe(STUB_BUYER);
    expect(dispute.id).toBe(state.disputes[0].id);
  });

  it('records the person who resolved it when a dispute is resolved by hand', async () => {
    const state = resolvable();
    const service = new DisputeService(createStubClient(state));

    await service.resolveDispute(STUB_DISPUTE_ID, 'vendor_wins', 'Tracking is clear', STUB_ARBITER);

    expect(state.dispute_events[0].actor_did).toBe(STUB_ARBITER);
    expect(state.order_status_log[0].changed_by).toBe(STUB_ARBITER);
    expect(state.dispute_events[0].actor_did).not.toBe('system');
    expect(state.order_status_log[0].changed_by).not.toBe('system');
  });

  it('records system:dispute when the automatic path resolves', async () => {
    const state = resolvable(
      {
        dispute_type: 'change_of_mind',
        status: 'awaiting_vendor',
      },
      { status: 'disputed' }
    );
    const service = new DisputeService(createStubClient(state));

    await service.submitVendorResponse({
      dispute_id: STUB_DISPUTE_ID,
      vendor_did: STUB_VENDOR,
      response_text: 'Buyer changed their mind after delivery',
    });

    const resolved = state.dispute_events.find(e => e.event_type === 'resolved');
    expect(resolved).toBeDefined();
    expect(resolved!.actor_did).toBe(SYSTEM_DISPUTE_ACTOR);
    expect(SYSTEM_DISPUTE_ACTOR).toBe('system:dispute');
    expect(state.order_status_log[0].changed_by).toBe(SYSTEM_DISPUTE_ACTOR);
    // change_of_mind is non-refundable per policy: the order completes.
    expect(state.orders[0].status).toBe('completed');
  });

  it('records system:dispute when the automatic path escalates instead of resolving', async () => {
    const state = resolvable(
      {
        dispute_type: 'quality',
        evidence: { photo_urls: ['https://example.com/buyer.jpg'] },
        status: 'awaiting_vendor',
      },
      { status: 'disputed' }
    );
    const service = new DisputeService(createStubClient(state));

    await service.submitVendorResponse({
      dispute_id: STUB_DISPUTE_ID,
      vendor_did: STUB_VENDOR,
      response_text: 'The units were fine when they left us',
      counter_evidence: { photo_urls: ['https://example.com/vendor.jpg'] },
    });

    const escalated = state.dispute_events.find(e => e.event_type === 'escalated');
    expect(escalated).toBeDefined();
    expect(escalated!.actor_did).toBe(SYSTEM_DISPUTE_ACTOR);
    expect(state.disputes[0].status).toBe('arbitration');
    expect(state.disputes[0].requires_arbitration).toBe(true);
    expect(state.escrows[0].status).toBe('disputed');
  });
});

describe('D70 the stub models the tables', () => {
  it('rejects a column the disputes table does not have', () => {
    const client = createStubClient(makeState('delivered')) as any;

    expect(() =>
      client.from('disputes').select('*').eq('resolved_by', 'x')
    ).toThrow(/disputes has no column "resolved_by"/);
  });

  it('accepts escalated and refuses an event type the valid_event_type check rejects', async () => {
    const state = makeState('disputed');
    const client = createStubClient(state) as any;

    // The type the old code wrote, which the live table refuses and whose
    // insert error `logEvent` dropped.
    const refused = await client.from('dispute_events').insert({
      dispute_id: null,
      event_type: 'partial_refund_pending',
      actor_did: 'system',
    });
    expect(refused.error.code).toBe('23514');
    expect(refused.error.message).toMatch(/valid_event_type|check constraint/);
    expect(state.dispute_events).toHaveLength(0);

    // The type escalateToArbitration writes, which the table allows.
    const accepted = await client.from('dispute_events').insert({
      dispute_id: null,
      event_type: 'escalated',
      actor_did: 'system:dispute',
    });
    expect(accepted.error).toBeNull();
    expect(state.dispute_events).toHaveLength(1);
  });

  it('refuses an escrow status the escrows_status_check forbids', async () => {
    const state = makeState('disputed');
    const client = createStubClient(state) as any;

    // This is the value a `pauseEscrow`-style reintroduction would reach for.
    // The live table's check allows only none, held, released, refunded and
    // disputed, so pausing cannot be done by writing a status at all.
    const refused = await client.from('escrows').insert({ status: 'paused' });
    expect(refused.error.code).toBe('23514');
    expect(refused.error.message).toMatch(/escrows|check constraint/);

    const accepted = await client.from('escrows').insert({
      status: 'disputed',
      order_id: null,
    });
    expect(accepted.error).toBeNull();
  });

  it('refuses a dispute status and a resolution the live checks forbid', async () => {
    const state = makeState('disputed');
    const client = createStubClient(state) as any;

    // Neither is in valid_status or valid_resolution, so the real table would
    // reject the write. Since D79 `escalateToArbitration` checks its update
    // error, so a typo there would fail loudly instead of silently.
    const badStatus = await client.from('disputes').insert({
      dispute_number: 'DIS-X-001',
      status: 'escalated',
    });
    expect(badStatus.error.code).toBe('23514');

    const badResolution = await client.from('disputes').insert({
      dispute_number: 'DIS-X-002',
      resolution: 'partial_refund_pending',
    });
    expect(badResolution.error.code).toBe('23514');

    const accepted = await client.from('disputes').insert({
      dispute_number: 'DIS-X-003',
      status: 'arbitration',
      resolution: 'full_refund',
    });
    expect(accepted.error).toBeNull();
  });

  it('rejects a column the dispute_events table does not have', () => {
    const client = createStubClient(makeState('delivered')) as any;

    expect(() =>
      client.from('dispute_events').insert({ dispute_id: 'd', type: 'opened' })
    ).toThrow(/dispute_events has no column "type"/);
  });
});


describe('D79 escalateToArbitration checks its update error', () => {
  const REASON = 'Conflicting evidence from both parties';
  const UPDATE_ERROR = { code: 'XX000', message: 'deadlock detected' };

  it('rejects with the failure message, logs no escalated event and leaves the row unchanged', async () => {
    const state = resolvable({ status: 'under_review' });
    const client = createStubClient(state, {
      updateError: { table: 'disputes', error: UPDATE_ERROR },
    });
    const service = new DisputeService(client);

    await expect(
      service.escalateToArbitration(STUB_DISPUTE_ID, REASON, SYSTEM_DISPUTE_ACTOR)
    ).rejects.toThrow('Failed to escalate dispute: deadlock detected');

    expect(state.dispute_events).toHaveLength(0);
    expect(state.disputes[0].status).toBe('under_review');
    expect(state.disputes[0].requires_arbitration).toBe(false);
  });

  it('moves the row to arbitration and logs one escalated event with the actor and reason', async () => {
    const state = resolvable({ status: 'under_review' });
    const service = new DisputeService(createStubClient(state));

    await service.escalateToArbitration(STUB_DISPUTE_ID, REASON, SYSTEM_DISPUTE_ACTOR);

    expect(state.disputes[0].status).toBe('arbitration');
    expect(state.disputes[0].requires_arbitration).toBe(true);
    expect(state.dispute_events).toHaveLength(1);
    expect(state.dispute_events[0]).toMatchObject({
      dispute_id: STUB_DISPUTE_ID,
      event_type: 'escalated',
      actor_did: SYSTEM_DISPUTE_ACTOR,
      description: REASON,
    });
  });

  it('rejects submitVendorResponse when escalation fails, leaving the row under_review with vendor_responded logged', async () => {
    const state = resolvable(
      {
        dispute_type: 'quality',
        evidence: { photo_urls: ['https://example.com/buyer.jpg'] },
        status: 'awaiting_vendor',
      },
      { status: 'disputed' }
    );
    // Only the escalation's update fails; storing the response succeeds.
    const client = createStubClient(state, {
      updateError: {
        table: 'disputes',
        payload: { status: 'arbitration' },
        error: UPDATE_ERROR,
      },
    });
    const service = new DisputeService(client);

    await expect(
      service.submitVendorResponse({
        dispute_id: STUB_DISPUTE_ID,
        vendor_did: STUB_VENDOR,
        response_text: 'The units were fine when they left us',
        counter_evidence: { photo_urls: ['https://example.com/vendor.jpg'] },
      })
    ).rejects.toThrow('Failed to escalate dispute: deadlock detected');

    expect(state.disputes[0].status).toBe('under_review');
    expect(state.disputes[0].requires_arbitration).toBe(false);
    expect(state.disputes[0].vendor_response).toMatchObject({
      response_text: 'The units were fine when they left us',
    });
    expect(state.dispute_events).toHaveLength(1);
    expect(state.dispute_events[0]).toMatchObject({
      dispute_id: STUB_DISPUTE_ID,
      event_type: 'vendor_responded',
      actor_did: STUB_VENDOR,
      description: 'Vendor submitted response',
    });
    expect(state.dispute_events.some(e => e.event_type === 'escalated')).toBe(false);
  });
});

describe('D79 the stub checks constraints on update too', () => {
  it('refuses an update to a dispute status valid_status forbids and leaves the row unchanged', async () => {
    const state = makeState('disputed');
    state.disputes.push(makeDispute());
    const client = createStubClient(state) as any;

    const refused = await client
      .from('disputes')
      .update({ status: 'escalated' })
      .eq('id', STUB_DISPUTE_ID);

    expect(refused.error.code).toBe('23514');
    expect(refused.error.message).toMatch(/disputes|check constraint/);
    expect(state.disputes[0].status).toBe('awaiting_vendor');
  });
});
