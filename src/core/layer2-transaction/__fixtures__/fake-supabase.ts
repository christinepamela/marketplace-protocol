/**
 * In-memory stand-in for the Supabase client used by the order-service tests.
 *
 * It lives outside `__tests__` because jest treats every file under
 * `__tests__` as a suite. Three suites share it (order status history,
 * mark-as-paid, and the Layer 3 delivery scan); a second copy would drift.
 *
 * Where the column lists come from. The 4 December 2026 (S45) read-back: Pam
 * ran two `information_schema.columns` selects on the real database and pasted
 * the output into the channel. Every table below is checked column for column
 * against that output, so the stub rejects a column PostgREST would reject and
 * accepts the ones it would accept.
 * - `orders` (33 columns) and `order_status_log` (8). D71's version of this
 *   header said they had not been read back; that is no longer true. The real
 *   `orders` has no `total_amount` or `total_currency`, which is B52's root
 *   cause seen from the schema side.
 * - `shipments` (11) and `tracking_events` (6), added for D68. Two facts the
 *   code does not know: `shipments.order_id` is nullable although Layer 3's
 *   `Shipment` interface declares it `string`, and the unique index
 *   `shipments_order_id_key` allows one shipment per order.
 * - `logistics_providers` (16), added for B56 from Pam's `information_schema`
 *   read-back of 4 December 2026 (S45). `identity_did` is text (a DID), while
 *   `shipments.provider_id` is a uuid pointing at this table's `id`; the two
 *   are different kinds of value, which is what makes B56's check possible and
 *   what makes `POST /orders/:id/deliver`'s provider branch suspect.
 * - `escrows`: Pam's read-only list of the real columns, recorded in B52
 *   (`tech_debt.md`): id, order_id, amount, status, rules, held_at,
 *   release_scheduled_at, released_at, refunded_at, dispute_id. The INSERT and
 *   the unique index `escrows_order_id_key` are taken from
 *   `supabase/migrations/0001_mark_order_paid_with_escrow.sql`, the function
 *   Pam ran and tested on the real database (S45).
 *
 * Anything not listed is rejected, so a renamed or invented column fails a
 * test instead of passing quietly.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { OrderStatus } from '../types';

export type Row = Record<string, any>;

const NOT_FOUND = { data: null, error: { code: 'PGRST116', message: 'no rows' } };

export const SCHEMA: Record<string, string[]> = {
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
  escrows: [
    'id',
    'order_id',
    'amount',
    'status',
    'rules',
    'held_at',
    'release_scheduled_at',
    'released_at',
    'refunded_at',
    'dispute_id',
  ],
  // `status` defaults to 'pending_pickup'; `order_id`, `quote_id`,
  // `provider_id`, `current_location`, `estimated_delivery` and
  // `proof_of_delivery_hash` are nullable. The only unique constraints are the
  // primary key on `id`, `shipments_order_id_key` on `order_id` and
  // `shipments_tracking_number_key` on `tracking_number`.
  shipments: [
    'id',
    'order_id',
    'quote_id',
    'provider_id',
    'tracking_number',
    'status',
    'current_location',
    'estimated_delivery',
    'proof_of_delivery_hash',
    'created_at',
    'updated_at',
  ],
  tracking_events: [
    'id',
    'shipment_id',
    'status',
    'location',
    'notes',
    'timestamp',
  ],
  // Ordinal order from the 4 December 2026 read-back. `id` is a uuid,
  // `identity_did` is the DID that owns the provider, and the rest are the
  // capability fields the search and quote paths use.
  logistics_providers: [
    'id',
    'business_name',
    'identity_did',
    'service_regions',
    'shipping_methods',
    'insurance_available',
    'average_rating',
    'total_deliveries',
    'created_at',
    'routes',
    'modes',
    'incoterms_supported',
    'door_pickup',
    'door_delivery',
    'weight_min_kg',
    'weight_max_kg',
  ],
};

function assertColumns(table: string, row: Row): void {
  const columns = SCHEMA[table];
  for (const key of Object.keys(row)) {
    if (!columns.includes(key)) {
      throw new Error(
        `stub: ${table} has no column "${key}"; PostgREST would reject this write`
      );
    }
  }
}

/** Minimal in-memory stand-in for the Supabase query builder. */
export class FakeQuery implements PromiseLike<{ data: any; error: any }> {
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
    assertColumns(this.table, payload);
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

export interface StubState {
  orders: Row[];
  order_status_log: Row[];
  escrows: Row[];
  shipments: Row[];
  tracking_events: Row[];
  logistics_providers: Row[];
}

export interface StubOptions {
  /**
   * Make `rpc` fail and change nothing, the way a database error aborts the
   * function's whole transaction. Used to prove the service does not swallow
   * an error it does not recognise.
   */
  rpcError?: { code: string; message: string };
}

/**
 * The function's body, transcribed from
 * `supabase/migrations/0001_mark_order_paid_with_escrow.sql`: refuse a
 * non-payment_pending order, return "already done" for a paid order that has
 * its escrow, read the amount from the order's own total (B52), enforce the
 * unique index on `escrows.order_id`, and write the order, its history row and
 * its escrow as one unit.
 *
 * The real function locks the order row. This stub is synchronous, so the lock
 * is the body itself; it can model one caller at a time, not real concurrency.
 */
function markOrderPaidWithEscrow(
  state: StubState,
  args: Row,
  nextId: () => string
): { data: any; error: any } {
  const orderId = args.p_order_id;
  const paymentId = args.p_payment_id;
  const changedBy = args.p_changed_by;

  if (changedBy === null || changedBy === undefined || String(changedBy).trim() === '') {
    return { data: null, error: { code: 'RK400', message: 'changed_by is required' } };
  }
  if (args.p_escrow_rules === null || args.p_escrow_rules === undefined) {
    return { data: null, error: { code: 'RK400', message: 'escrow rules are required' } };
  }

  const order = state.orders.find(row => row.id === orderId);
  if (!order) {
    return {
      data: null,
      error: { code: 'RK404', message: `order ${orderId} not found` }
    };
  }

  const existingEscrow = state.escrows.find(row => row.order_id === orderId);

  if (order.status === 'paid' && existingEscrow) {
    return {
      data: { result: 'already_done', order_id: orderId, escrow_id: existingEscrow.id },
      error: null
    };
  }

  if (order.status !== 'payment_pending') {
    return {
      data: null,
      error: {
        code: 'RK409',
        message: `order ${orderId} cannot be marked paid from status ${order.status}`
      }
    };
  }

  const total = order.total;
  if (
    !total ||
    typeof total.amount !== 'number' ||
    !total.currency
  ) {
    return {
      data: null,
      error: { code: 'RK400', message: `order ${orderId} has no valid total` }
    };
  }

  // The unique index `escrows_order_id_key` makes a second row impossible. For
  // a payment_pending order with an escrow already, the function raises and
  // the whole transaction rolls back.
  if (existingEscrow) {
    return {
      data: null,
      error: {
        code: 'RK409',
        message: `order ${orderId} is payment_pending but already has an escrow`
      }
    };
  }

  // From here the writes happen together, as they do in one transaction.
  const orderUpdate = {
    status: 'paid',
    payment_status: 'completed',
    escrow_status: 'held',
    paid_at: new Date().toISOString()
  };
  assertColumns('orders', orderUpdate);
  Object.assign(order, orderUpdate);

  const historyRow = {
    id: nextId(),
    order_id: orderId,
    from_status: 'payment_pending',
    to_status: 'paid',
    changed_by: changedBy,
    reason: 'Payment confirmed',
    timestamp: new Date().toISOString(),
    metadata: { paymentId }
  };
  assertColumns('order_status_log', historyRow);
  state.order_status_log.push(historyRow);

  const escrowRow = {
    id: nextId(),
    order_id: orderId,
    amount: total,
    status: 'held',
    rules: args.p_escrow_rules,
    held_at: new Date().toISOString(),
    release_scheduled_at: args.p_release_at
  };
  assertColumns('escrows', escrowRow);
  state.escrows.push(escrowRow);

  return { data: { result: 'paid', order_id: orderId, escrow_id: escrowRow.id }, error: null };
}

export function createStubClient(
  state: StubState,
  options: StubOptions = {}
): SupabaseClient {
  let counter = 0;
  const client = {
    from(table: string) {
      const store = (state as unknown as Record<string, Row[]>)[table];
      if (!store) throw new Error(`stub: unknown table "${table}"`);
      return new FakeQuery(table, store, () => `${table}-${++counter}`);
    },
    async rpc(name: string, args: Row) {
      if (name !== 'mark_order_paid_with_escrow') {
        throw new Error(`stub: unknown rpc "${name}"`);
      }
      if (options.rpcError) {
        return { data: null, error: options.rpcError };
      }
      return markOrderPaidWithEscrow(state, args, () => `escrow-${++counter}`);
    },
  };
  return client as unknown as SupabaseClient;
}

export const STUB_BUYER = 'did:rangkai:buyer-1';
export const STUB_VENDOR = 'did:rangkai:vendor-1';
export const STUB_ORDER = 'order-1';

export function makeState(status: OrderStatus, overrides: Row = {}): StubState {
  return {
    orders: [
      {
        id: STUB_ORDER,
        order_number: 'ORD-0001',
        buyer_did: STUB_BUYER,
        vendor_did: STUB_VENDOR,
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
        ...overrides,
      },
    ],
    order_status_log: [],
    escrows: [],
    shipments: [],
    tracking_events: [],
    logistics_providers: [makeProvider()],
  };
}

export const STUB_PROVIDER_ID = 'provider-1';
export const STUB_PROVIDER_DID = 'did:rangkai:logistics-1';

/**
 * The provider behind `makeShipment()`'s `provider_id`, with all 16 real
 * columns. `identity_did` is the DID, not the id: B56 compares it with the
 * caller's DID.
 */
export function makeProvider(overrides: Row = {}): Row {
  return {
    id: STUB_PROVIDER_ID,
    business_name: 'SatsFleet Logistics',
    identity_did: STUB_PROVIDER_DID,
    service_regions: ['MY', 'SG'],
    shipping_methods: ['standard', 'express'],
    insurance_available: true,
    average_rating: 4.5,
    total_deliveries: 120,
    created_at: '2026-11-20T00:00:00.000Z',
    routes: [{ origin_country: 'MY', destination_country: 'SG' }],
    modes: ['standard', 'express'],
    incoterms_supported: ['EXW', 'DAP'],
    door_pickup: true,
    door_delivery: true,
    weight_min_kg: 0.1,
    weight_max_kg: 500,
    ...overrides,
  };
}

export const STUB_SHIPMENT = 'shipment-1';

/**
 * One shipment row for the order above, in transit. The columns are the real
 * `shipments` ones; `order_id` can be set to null because the column is
 * nullable, even though `Shipment` in Layer 3 declares a string.
 */
export function makeShipment(overrides: Row = {}): Row {
  return {
    id: STUB_SHIPMENT,
    order_id: STUB_ORDER,
    quote_id: 'quote-1',
    provider_id: STUB_PROVIDER_ID,
    tracking_number: 'TRK-0001',
    status: 'in_transit',
    current_location: 'Kuala Lumpur',
    estimated_delivery: '2026-11-25T00:00:00.000Z',
    proof_of_delivery_hash: null,
    created_at: '2026-11-20T00:00:00.000Z',
    updated_at: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}
