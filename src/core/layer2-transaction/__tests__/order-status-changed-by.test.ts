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
 * - It is an in-memory table, not PostgREST. The column list below is taken
 *   from the queries this service makes, not from `information_schema`; the
 *   real `orders` and `order_status_log` columns have not been confirmed by a
 *   read-only query. `changed_by` itself is not new: the insert at
 *   `order.service.ts` already wrote it before this change.
 * - It does not prove the route passes the right DID. The route code is one
 *   line per call site and was read, not executed: `order.routes.ts` is
 *   `src/`-only, which the root `tsc` covers, but running those routes needs a
 *   database.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { OrderService } from '../order.service';
import type { OrderStatus } from '../types';

type Row = Record<string, any>;

const NOT_FOUND = { data: null, error: { code: 'PGRST116', message: 'no rows' } };

/**
 * The columns of each table this path touches, taken from the queries in
 * `order.service.ts` (`getOrderById`, `updateOrderInDb`, `logStatusChange`).
 * Anything not in this map is rejected, so a renamed column fails a test
 * instead of passing quietly.
 */
const SCHEMA: Record<string, string[]> = {
  orders: [
    'id',
    'order_number',
    'buyer_did',
    'vendor_did',
    'client_id',
    'type',
    'items',
    'subtotal',
    'fees',
    'total',
    'shipping_address',
    'shipping_method',
    'shipping_cost',
    'payment_method',
    'payment_status',
    'escrow_status',
    'status',
    'logistics_provider_id',
    'tracking_number',
    'estimated_delivery_date',
    'actual_delivery_date',
    'created_at',
    'updated_at',
    'paid_at',
    'shipped_at',
    'delivered_at',
    'completed_at',
    'buyer_notes',
    'vendor_notes',
    'internal_notes',
    'logistics_quote_id',
    'logistics_cost',
    'own_logistics',
  ],
  order_status_log: [
    'id',
    'order_id',
    'from_status',
    'to_status',
    'changed_by',
    'reason',
    'timestamp',
    'metadata',
  ],
};

/** Minimal in-memory stand-in for the Supabase query builder. */
class FakeQuery implements PromiseLike<{ data: any; error: any }> {
  private filters: Array<(row: Row) => boolean> = [];
  private mode: 'select' | 'insert' | 'update' = 'select';
  private payload: Row | null = null;
  private wantSingle = false;

  constructor(
    private table: string,
    private store: Row[],
    private nextId: () => string
  ) {}

  private checkColumn(method: string, column: string): void {
    const columns = SCHEMA[this.table];
    if (!columns.includes(column)) {
      throw new Error(
        `stub: ${this.table} has no column "${column}" (${method}); ` +
          `PostgREST would reject this query`
      );
    }
  }

  private checkPayload(payload: Row): void {
    for (const key of Object.keys(payload)) {
      this.checkColumn(this.mode, key);
    }
  }

  select(): this {
    return this;
  }

  insert(payload: Row): this {
    this.mode = 'insert';
    this.checkPayload(payload);
    this.payload = payload;
    return this;
  }

  update(payload: Row): this {
    this.mode = 'update';
    this.checkPayload(payload);
    this.payload = payload;
    return this;
  }

  eq(column: string, value: unknown): this {
    this.checkColumn('eq', column);
    this.filters.push(row => row[column] === value);
    return this;
  }

  single(): this {
    this.wantSingle = true;
    return this;
  }

  private execute(): { data: any; error: any } {
    if (this.mode === 'insert') {
      const row = { id: this.nextId(), ...this.payload };
      this.store.push(row);
      return { data: this.wantSingle ? row : [row], error: null };
    }

    const rows = this.store.filter(row => this.filters.every(fn => fn(row)));

    if (this.mode === 'update') {
      rows.forEach(row => Object.assign(row, this.payload));
      return { data: this.wantSingle ? rows[0] ?? null : rows, error: null };
    }

    if (this.wantSingle) {
      return rows.length === 1 ? { data: rows[0], error: null } : NOT_FOUND;
    }

    return { data: rows, error: null };
  }

  then<TResult1 = { data: any; error: any }, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }
}

interface StubState {
  orders: Row[];
  order_status_log: Row[];
}

function createStubClient(state: StubState): SupabaseClient {
  let counter = 0;
  const client = {
    from(table: string) {
      const store = (state as unknown as Record<string, Row[]>)[table];
      if (!store) throw new Error(`stub: unknown table "${table}"`);
      return new FakeQuery(table, store, () => `${table}-${++counter}`);
    },
  };
  return client as unknown as SupabaseClient;
}

const BUYER = 'did:rangkai:buyer-1';
const VENDOR = 'did:rangkai:vendor-1';
const ORDER = 'order-1';

function makeState(status: OrderStatus): StubState {
  return {
    orders: [
      {
        id: ORDER,
        order_number: 'ORD-0001',
        buyer_did: BUYER,
        vendor_did: VENDOR,
        client_id: 'rangkai-client',
        type: 'wholesale',
        items: [],
        subtotal: { amount: 100, currency: 'USD' },
        fees: {},
        total: { amount: 100, currency: 'USD' },
        shipping_address: { country: 'MY' },
        shipping_method: 'standard',
        shipping_cost: { amount: 0, currency: 'USD' },
        payment_method: 'stripe',
        payment_status: 'pending',
        escrow_status: 'none',
        status,
        logistics_provider_id: null,
        tracking_number: null,
        estimated_delivery_date: null,
        actual_delivery_date: null,
        created_at: '2026-11-20T00:00:00.000Z',
        updated_at: '2026-11-20T00:00:00.000Z',
        paid_at: null,
        shipped_at: null,
        delivered_at: null,
        completed_at: null,
        buyer_notes: null,
        vendor_notes: null,
        internal_notes: null,
        logistics_quote_id: null,
        logistics_cost: null,
        own_logistics: false,
      },
    ],
    order_status_log: [],
  };
}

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

  it('still accepts "system" where no person acted, and only where the caller says so', async () => {
    // The payment webhooks and the scheduler have no user to name, so they pass
    // 'system' explicitly. This test pins that they can, not that they do: it
    // calls the service the way `stripe.routes.ts` and `scheduler.ts` do.
    const state = makeState('payment_pending');
    const service = new OrderService(createStubClient(state));

    await service.markAsPaid(ORDER, 'stripe-pi-1', 'system');

    expect(lastStatusChange(state).changed_by).toBe('system');
  });
});
