/**
 * D57: an order status change must record the DID of the identity that made it,
 * not the string 'system'.
 *
 * `OrderService.updateStatus` wrote `changedBy: 'system'` on every status
 * change, whatever route called it, so `order_status_log.changed_by` could not
 * answer "who marked this shipped" — which is what a dispute needs. The person
 * was already available at every route: `order.routes.ts` computes `userDid`
 * with `getUserDid(req)` before it calls any of these methods.
 *
 * These tests drive the public methods the routes call (the route passes
 * `userDid` through; these tests pass it directly, as the route does) against a
 * stub Supabase client, then assert on the row that lands in
 * `order_status_log`.
 *
 * What the stub does NOT prove:
 * - It is an in-memory table, not PostgREST. The column lists live in
 *   `../__fixtures__/fake-supabase.ts`; its `orders` (33 columns) and
 *   `order_status_log` (8) lists were checked column for column against the
 *   `information_schema` read-back Pam ran on 4 December 2026 (S45), so the
 *   stub rejects a column the real table does not have. `changed_by` itself is
 *   not new: the insert at `order.service.ts` already wrote it before D57.
 * - It does not prove the route passes the right DID. The route code is one
 *   line per call site and was read, not executed: `order.routes.ts` is
 *   `src/`-only, which the root `tsc` covers, but running those routes needs a
 *   database.
 */

import { OrderService } from '../order.service';
import {
  createStubClient,
  makeState,
  type Row,
  type StubState,
} from '../__fixtures__/fake-supabase';

const BUYER = 'did:rangkai:buyer-1';
const VENDOR = 'did:rangkai:vendor-1';
const ORDER = 'order-1';

function lastStatusChange(state: StubState): Row {
  expect(state.order_status_log).toHaveLength(1);
  return state.order_status_log[0];
}

describe('D57 the status log records who changed the status', () => {
  it('models the tables: the stub rejects a filter on a column order_status_log does not have', () => {
    // The B41 guard, applied to this table: if the stub accepted any column
    // name, a wrong one would find a row here and pass.
    const client = createStubClient(makeState('shipped')) as any;

    expect(() =>
      client.from('order_status_log').select('*').eq('changed_by_did', BUYER)
    ).toThrow(/order_status_log has no column "changed_by_did"/);
  });

  it('records the buyer when the buyer marks the order delivered', async () => {
    const state = makeState('shipped');
    const service = new OrderService(createStubClient(state));

    await service.markAsDelivered(ORDER, BUYER);

    const log = lastStatusChange(state);
    expect(log.from_status).toBe('shipped');
    expect(log.to_status).toBe('delivered');
    expect(log.changed_by).toBe(BUYER);
    expect(log.changed_by).not.toBe('system');
  });

  it('records the buyer when the buyer completes the order', async () => {
    const state = makeState('delivered');
    const service = new OrderService(createStubClient(state));

    await service.completeOrder(ORDER, BUYER);

    expect(lastStatusChange(state).changed_by).toBe(BUYER);
  });

  it('records the vendor when the vendor ships the order, and keeps the tracking number', async () => {
    const state = makeState('confirmed');
    const service = new OrderService(createStubClient(state));

    await service.markAsShipped(ORDER, 'TRACK123456', 'provider-1', VENDOR);

    const log = lastStatusChange(state);
    expect(log.to_status).toBe('shipped');
    expect(log.changed_by).toBe(VENDOR);
    expect(log.metadata).toEqual({
      trackingNumber: 'TRACK123456',
      logisticsProviderId: 'provider-1',
    });
    // The tracking number must land on the order, not in the DID field.
    expect(state.orders[0].tracking_number).toBe('TRACK123456');
    expect(state.orders[0].logistics_provider_id).toBe('provider-1');
  });

  it('records the vendor when the vendor confirms the order', async () => {
    // confirmOrder already took the vendor's DID; it is now also the actor.
    const state = makeState('paid');
    const service = new OrderService(createStubClient(state));

    await service.confirmOrder(ORDER, VENDOR);

    expect(lastStatusChange(state).changed_by).toBe(VENDOR);
  });

  it('records the buyer when the buyer pays', async () => {
    const state = makeState('payment_pending');
    const service = new OrderService(createStubClient(state));

    await service.markAsPaid(ORDER, 'payment-1', BUYER);

    const log = lastStatusChange(state);
    expect(log.to_status).toBe('paid');
    expect(log.changed_by).toBe(BUYER);
  });

  it('records who cancelled the order', async () => {
    const state = makeState('payment_pending');
    const service = new OrderService(createStubClient(state));

    await service.cancelOrder(ORDER, VENDOR, 'Out of stock');

    const log = lastStatusChange(state);
    expect(log.to_status).toBe('cancelled');
    expect(log.changed_by).toBe(VENDOR);
    expect(log.metadata).toEqual({ cancelledBy: VENDOR });
  });

  it('records a different actor per change on the same order', async () => {
    const state = makeState('paid');
    const service = new OrderService(createStubClient(state));

    await service.confirmOrder(ORDER, VENDOR);
    await service.markAsShipped(ORDER, 'TRACK123456', 'provider-1', VENDOR);
    await service.markAsDelivered(ORDER, BUYER);

    expect(state.order_status_log.map(row => row.changed_by)).toEqual([
      VENDOR,
      VENDOR,
      BUYER,
    ]);
  });

  it('stores a system actor exactly as given, so the history names the automation (D69)', async () => {
    // The payment webhooks and the scheduler have no person to name, so since
    // D69 they pass a prefixed actor: system:stripe, system:btcpay and
    // system:bitcoin-monitor (this item), system:bitcoin-route (B52),
    // system:tracking (D68), system:dispute (D70). The service must record it
    // verbatim: not shorten it to 'system', and not try to read it as a DID.
    //
    // What this pins is the service, not the callers. It does not prove each
    // caller sends the right prefix: those are one-line literals read, not
    // executed. Driving them needs the Stripe and BTCPay signature adapters
    // mocked, and the scheduler's path needs a stub for
    // `bitcoin_payment_addresses` whose columns have not been read back.
    const state = makeState('payment_pending');
    const service = new OrderService(createStubClient(state));

    await service.markAsPaid(ORDER, 'stripe-pi-1', 'system:stripe');

    expect(lastStatusChange(state).changed_by).toBe('system:stripe');
  });
});
