/**
 * D71/B52: an order becomes paid only together with its escrow.
 *
 * `OrderService.markAsPaid` used to write the status through `updateStatus`
 * and leave the escrow to its caller (`createEscrow` in five different
 * places). If the second step failed the order was `paid` with no escrow, and
 * nothing retried it; the Bitcoin payment-status route even built the escrow
 * amount from `orders.total_amount` and `orders.total_currency`, columns that
 * do not exist, so it wrote an escrow of `{}` (the live row Pam found, B52).
 *
 * Now `markAsPaid` is one `supabase.rpc('mark_order_paid_with_escrow', ...)`
 * and the function does the whole thing in one transaction. These tests stub
 * `rpc` with a transcription of the SQL and assert on the rows it leaves.
 *
 * What the stub proves: the arguments the service sends, and what the service
 * does with the function's result and errors (including `already_done`).
 * What it does not prove: the SQL itself (Pam ran that on the real database,
 * 12 checks, commit `95a5b3a`), real locking or concurrency between the route
 * and the scheduler, and the routes' runtime behaviour, which needs a
 * database. The stub's column lists come from the migration's INSERT and the
 * B52 note; see `../__fixtures__/fake-supabase.ts`.
 */

import { DEFAULT_ESCROW_RULES } from '../types';
import { OrderService, OrderPaymentError } from '../order.service';
import {
  createStubClient,
  makeState,
  STUB_BUYER as BUYER,
  STUB_ORDER as ORDER,
} from '../__fixtures__/fake-supabase';

const TOTAL = { amount: 10.3, currency: 'USD' };
const DAY = 24 * 60 * 60 * 1000;

describe('D71/B52 markAsPaid runs mark_order_paid_with_escrow', () => {
  it('creates exactly one held escrow for the order total, with the default rules and a 7-day release', async () => {
    const state = makeState('payment_pending', { total: TOTAL });
    const service = new OrderService(createStubClient(state));
    const before = Date.now();

    const result = await service.markAsPaid(ORDER, 'payment-1', BUYER);

    expect(result.result).toBe('paid');
    expect(state.escrows).toHaveLength(1);

    const escrow = state.escrows[0];
    expect(escrow.id).toBe(result.escrow_id);
    expect(escrow.order_id).toBe(ORDER);
    // Not `{}`: the amount is the order's real total, as a number.
    expect(escrow.amount).toEqual({ amount: 10.3, currency: 'USD' });
    expect(escrow.status).toBe('held');
    expect(escrow.rules).toEqual(DEFAULT_ESCROW_RULES);

    const release = new Date(escrow.release_scheduled_at).getTime();
    expect(release).toBeGreaterThanOrEqual(before + 7 * DAY - 5000);
    expect(release).toBeLessThanOrEqual(Date.now() + 7 * DAY + 5000);

    expect(state.orders[0].status).toBe('paid');
    expect(state.orders[0].escrow_status).toBe('held');
    expect(state.orders[0].payment_status).toBe('completed');
    expect(state.orders[0].paid_at).toEqual(expect.any(String));
  });

  it('writes exactly one history row, with the actor and the payment id, in the same call as the escrow', async () => {
    const state = makeState('payment_pending', { total: TOTAL });
    const service = new OrderService(createStubClient(state));

    const result = await service.markAsPaid(ORDER, 'payment-1', BUYER);

    expect(state.order_status_log).toHaveLength(1);
    const log = state.order_status_log[0];
    expect(log.order_id).toBe(ORDER);
    expect(log.from_status).toBe('payment_pending');
    expect(log.to_status).toBe('paid');
    expect(log.changed_by).toBe(BUYER);
    expect(log.changed_by).not.toBe('system');
    expect(log.metadata).toEqual({ paymentId: 'payment-1' });

    // The history row and the escrow are the one transaction's output.
    expect(state.escrows).toHaveLength(1);
    expect(state.escrows[0].id).toBe(result.escrow_id);
  });

  it('creates no second escrow and no second history row on a repeat call', async () => {
    const state = makeState('payment_pending', { total: TOTAL });
    const service = new OrderService(createStubClient(state));

    const first = await service.markAsPaid(ORDER, 'payment-1', BUYER);
    const second = await service.markAsPaid(ORDER, 'payment-2', BUYER);

    expect(first.result).toBe('paid');
    expect(second.result).toBe('already_done');
    expect(second.escrow_id).toBe(first.escrow_id);
    expect(state.escrows).toHaveLength(1);
    expect(state.order_status_log).toHaveLength(1);
    // The first payment is the one on record; a retry does not rewrite it.
    expect(state.order_status_log[0].metadata).toEqual({ paymentId: 'payment-1' });
  });

  it('surfaces a database error from the function instead of treating it as success', async () => {
    const state = makeState('payment_pending', { total: TOTAL });
    const service = new OrderService(
      createStubClient(state, {
        rpcError: { code: 'XX000', message: 'connection reset by peer' },
      })
    );

    await expect(service.markAsPaid(ORDER, 'payment-1', BUYER)).rejects.toThrow(
      /connection reset by peer/
    );

    expect(state.orders[0].status).toBe('payment_pending');
    expect(state.escrows).toHaveLength(0);
    expect(state.order_status_log).toHaveLength(0);
  });

  it('stays paid and changes nothing when the scheduler got there first', async () => {
    const state = makeState('paid', { total: TOTAL });
    state.escrows.push({
      id: 'escrow-existing',
      order_id: ORDER,
      amount: TOTAL,
      status: 'held',
      rules: DEFAULT_ESCROW_RULES,
      held_at: '2026-12-01T00:00:00.000Z',
      release_scheduled_at: '2026-12-08T00:00:00.000Z',
    });
    const service = new OrderService(createStubClient(state));

    const result = await service.markAsPaid(ORDER, 'payment-late', BUYER);

    expect(result).toEqual({
      result: 'already_done',
      order_id: ORDER,
      escrow_id: 'escrow-existing',
    });
    expect(state.escrows).toHaveLength(1);
    expect(state.order_status_log).toHaveLength(0);
    expect(state.orders[0].status).toBe('paid');
  });

  it('refuses an order with no valid total and writes nothing (the B52 failure)', async () => {
    const state = makeState('payment_pending', { total: {} });
    const service = new OrderService(createStubClient(state));

    await expect(service.markAsPaid(ORDER, 'payment-1', BUYER)).rejects.toMatchObject({
      name: 'OrderPaymentError',
      code: 'RK400',
    });

    expect(state.orders[0].status).toBe('payment_pending');
    expect(state.escrows).toHaveLength(0);
    expect(state.order_status_log).toHaveLength(0);
  });

  it('maps RK409 from the function to OrderPaymentError and leaves the order alone', async () => {
    const state = makeState('confirmed');
    const service = new OrderService(createStubClient(state));

    const failure = await service
      .markAsPaid(ORDER, 'payment-1', BUYER)
      .then(() => null, (error: unknown) => error);

    expect(failure).toBeInstanceOf(OrderPaymentError);
    expect((failure as OrderPaymentError).code).toBe('RK409');

    expect(state.orders[0].status).toBe('confirmed');
    expect(state.escrows).toHaveLength(0);
    expect(state.order_status_log).toHaveLength(0);
  });

  it('maps an unknown order to RK404', async () => {
    const state = makeState('payment_pending');
    state.orders = [];
    const service = new OrderService(createStubClient(state));

    await expect(service.markAsPaid(ORDER, 'payment-1', BUYER)).rejects.toMatchObject({
      name: 'OrderPaymentError',
      code: 'RK404',
    });
  });

  it('models the escrows table: a column it does not have is rejected', () => {
    // The B41 guard, on the table that gets the money row: `escrow_status`
    // lives on `orders`, not on `escrows`, so a query on it must not find a
    // row here.
    const client = createStubClient(makeState('paid')) as any;

    expect(() =>
      client.from('escrows').select('*').eq('escrow_status', 'held')
    ).toThrow(/escrows has no column "escrow_status"/);
  });
});
