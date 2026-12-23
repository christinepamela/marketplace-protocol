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
 * - `disputes`, `dispute_events` and `escrow_log`, added for D70 and checked
 *   column for column against Pam's `information_schema.columns` read-back of
 *   5 December 2026 (S45): `disputes` (18 columns), `dispute_events` (7) and
 *   `escrow_log` (5), in the ordinal order she pasted. The same read-back
 *   confirmed the keys the stub enforces: `disputes_dispute_number_key`
 *   (unique on `dispute_number`), `dispute_events_dispute_id_fkey`
 *   (`dispute_id` -> `disputes.id`) and `escrow_log_escrow_id_fkey`
 *   (`escrow_id` -> `escrows.id`), plus `escrows_order_id_key` on `escrows`.
 *   Two nullable columns worth knowing: `disputes.order_id` and
 *   `dispute_events.dispute_id` are both nullable (`resolve_dispute_with_escrow`
 *   refuses a dispute with no order, RK404), and `disputes.status` defaults to
 *   `'open'` although the function always writes `'awaiting_vendor'`.
 *   D79 (18 December 2026, S48) re-ran both selects plus `pg_indexes` for
 *   both tables: the column lists are unchanged, and the only unique
 *   indexes are the two primary keys and `disputes_dispute_number_key`,
 *   all enforced here.
 * - `escrows`: Pam's read-only list of the real columns, recorded in B52
 *   (`tech_debt.md`): id, order_id, amount, status, rules, held_at,
 *   release_scheduled_at, released_at, refunded_at, dispute_id. The INSERT and
 *   the unique index `escrows_order_id_key` are taken from
 *   `supabase/migrations/0001_mark_order_paid_with_escrow.sql`, the function
 *   Pam ran and tested on the real database (S45).
 *
 * - `shipping_quotes` (16), `products` (17) and `quote_requests` (14),
 *   added for D39 from Pam's `information_schema.columns` read-back of
 *   23 December 2026 (S49), in the ordinal order she pasted. The same
 *   read-back gave `pg_indexes` for `shipping_quotes` and `quote_requests`:
 *   the two pkeys and `one_accepted_standing_quote_per_product` on
 *   `shipping_quotes` (product_id) WHERE status = 'accepted' AND
 *   context = 'seller_standing' are the unique indexes, and they are
 *   enforced on insert and update (see `checkUnique`).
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
  // D70. Checked against Pam's information_schema read-back of 5 December 2026
  // (S45); see the file header for the keys and the nullable columns.
  disputes: [
    'id',
    'dispute_number',
    'order_id',
    'buyer_did',
    'vendor_did',
    'dispute_type',
    'description',
    'evidence',
    'vendor_response',
    'status',
    'resolution',
    'resolution_reason',
    'requires_arbitration',
    'arbitrator_id',
    'arbitrator_decision',
    'opened_at',
    'vendor_response_due_at',
    'resolved_at',
  ],
  dispute_events: [
    'id',
    'dispute_id',
    'event_type',
    'actor_did',
    'description',
    'metadata',
    'occurred_at',
  ],
  escrow_log: ['id', 'escrow_id', 'action', 'reason', 'timestamp'],
  // D39. Ordinal order from Pam's information_schema read-back of 23 December
  // 2026 (S49). shipping_quotes has 16 columns; the defaults the stub applies
  // on insert are in `defaultsFor`. The partial unique index is in
  // `checkUnique`.
  shipping_quotes: [
    'id',
    'order_id',
    'provider_id',
    'method',
    'estimated_days',
    'insurance_included',
    'price_sats',
    'price_fiat',
    'currency',
    'status',
    'valid_until',
    'created_at',
    'product_id',
    'quote_type',
    'context',
    'is_seller_estimate',
  ],
  products: [
    'id',
    'vendor_did',
    'client_id',
    'category',
    'basic',
    'advanced',
    'pricing',
    'logistics',
    'status',
    'visibility',
    'stats',
    'created_at',
    'updated_at',
    'last_synced_at',
    'incoterm',
    'require_logistics_quote',
    'hs_code',
  ],
  quote_requests: [
    'id',
    'requester_did',
    'product_id',
    'origin_country',
    'destination_country',
    'weight_kg',
    'dimensions_cm',
    'incoterm',
    'hs_code',
    'insurance_required',
    'status',
    'created_at',
    'expires_at',
    'target_provider_id',
  ],
};

/**
 * Check constraints the stub models. They matter here because the calling code
 * drops an insert error: `logEvent` ignores the result, which is how the
 * `partial_refund_pending` event (`valid_event_type` refuses it) went
 * unrecorded for so long.
 *
 * Source: Pam's `pg_get_constraintdef` output of 5 December 2026 (S45), which
 * gives each allowed list verbatim - `valid_event_type`, `valid_dispute_type`,
 * `valid_resolution`, `valid_status` on `disputes`, and `escrows_status_check`
 * on `escrows`. The same output shows the delete rules: `disputes.order_id`
 * references `orders` ON DELETE RESTRICT, while `dispute_events`,
 * `escrow_log` and `escrows` all cascade.
 *
 * A NULL value passes, as it does in SQL: every one of these checks is written
 * as `x = ANY (...)`, which is unknown rather than false for a NULL.
 */
const CHECKS: Record<string, Record<string, string[]>> = {
  dispute_events: {
    event_type: [
      'opened',
      'vendor_responded',
      'evidence_added',
      'escalated',
      'arbitrator_assigned',
      'decision_made',
      'resolved',
      'closed',
    ],
  },
  disputes: {
    dispute_type: ['quality', 'non_receipt', 'logistics', 'change_of_mind', 'other'],
    status: [
      'open',
      'awaiting_vendor',
      'awaiting_evidence',
      'under_review',
      'arbitration',
      'resolved',
      'closed',
    ],
    resolution: ['full_refund', 'partial_refund', 'no_refund', 'vendor_wins'],
  },
  escrows: {
    status: ['none', 'held', 'released', 'refunded', 'disputed'],
  },
};

function checkConstraintViolation(
  table: string,
  row: Row
): { code: string; message: string } | null {
  const checks = CHECKS[table];
  if (!checks) return null;
  for (const column of Object.keys(checks)) {
    const value = row[column];
    if (value === undefined || value === null) continue;
    if (!checks[column].includes(String(value))) {
      return {
        code: '23514',
        message:
          `new row for relation "${table}" violates check constraint on ` +
          `${column}: "${value}"`,
      };
    }
  }
  return null;
}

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

/**
 * D39. Column defaults from Pam's information_schema read-back (23 December
 * 2026, S49) that the quote inserts rely on: a shipping_quotes insert that
 * omits status or context gets the table's default, as it does in Postgres.
 */
function defaultsFor(table: string): Row {
  if (table === 'shipping_quotes') {
    return {
      insurance_included: false,
      currency: 'USD',
      status: 'pending',
      created_at: new Date().toISOString(),
      quote_type: 'order',
      context: 'seller_standing',
      is_seller_estimate: false,
    };
  }
  return {};
}

/**
 * D39. The unique indexes Pam read back from pg_indexes on 23 December 2026
 * (S49): `shipping_quotes_pkey` (id), `one_accepted_standing_quote_per_product`
 * (product_id WHERE status = 'accepted' AND context = 'seller_standing') and
 * `quote_requests_pkey` (id). The partial index skips a null product_id, since
 * a SQL unique index treats NULLs as distinct. A hit returns Postgres's 23505
 * with the constraint name, the way the real index does. No other table in
 * this fixture has a unique index modelled here.
 */
function checkUnique(
  table: string,
  rows: Row[]
): { code: string; message: string } | null {
  if (table !== 'shipping_quotes' && table !== 'quote_requests') return null;

  const ids = new Set<unknown>();
  for (const row of rows) {
    if (row.id === null || row.id === undefined) continue;
    if (ids.has(row.id)) {
      return {
        code: '23505',
        message: `duplicate key value violates unique constraint "${table}_pkey"`,
      };
    }
    ids.add(row.id);
  }

  if (table === 'shipping_quotes') {
    const accepted = new Set<unknown>();
    for (const row of rows) {
      if (
        row.status === 'accepted' &&
        row.context === 'seller_standing' &&
        row.product_id !== null &&
        row.product_id !== undefined
      ) {
        if (accepted.has(row.product_id)) {
          return {
            code: '23505',
            message:
              'duplicate key value violates unique constraint ' +
              '"one_accepted_standing_quote_per_product"',
          };
        }
        accepted.add(row.product_id);
      }
    }
  }

  return null;
}

function compareValues(a: any, b: any): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function sortRows(
  rows: Row[],
  orderBy: Array<{ column: string; ascending: boolean; nullsFirst: boolean }>
): Row[] {
  if (orderBy.length === 0) return rows;
  const out = rows.slice();
  out.sort((a, b) => {
    for (const { column, ascending, nullsFirst } of orderBy) {
      const av = a[column] ?? null;
      const bv = b[column] ?? null;
      if (av === null && bv === null) continue;
      if (av === null) return nullsFirst ? -1 : 1;
      if (bv === null) return nullsFirst ? 1 : -1;
      const c = compareValues(av, bv);
      if (c !== 0) return ascending ? c : -c;
    }
    return 0;
  });
  return out;
}

/** Minimal in-memory stand-in for the Supabase query builder. */
export class FakeQuery implements PromiseLike<{ data: any; error: any }> {
  private filters: Array<(row: Row) => boolean> = [];
  private mode: 'select' | 'insert' | 'update' = 'select';
  private payload: Row | null = null;
  private wantSingle = false;
  private wantMaybe = false;
  private orderBy: Array<{ column: string; ascending: boolean; nullsFirst: boolean }> = [];
  private limitN: number | null = null;

  constructor(
    private table: string,
    private store: Row[],
    private nextId: () => string,
    private options: StubOptions = {}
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

  neq(column: string, value: any): this {
    this.checkColumn('neq', column);
    // SQL `<>` is unknown for a NULL column, so those rows do not match.
    this.filters.push(row => row[column] != null && row[column] !== value);
    return this;
  }

  in(column: string, values: any[]): this {
    this.checkColumn('in', column);
    this.filters.push(row => row[column] != null && values.includes(row[column]));
    return this;
  }

  gte(column: string, value: any): this {
    this.checkColumn('gte', column);
    this.filters.push(row => row[column] != null && row[column] >= value);
    return this;
  }

  lt(column: string, value: any): this {
    this.checkColumn('lt', column);
    this.filters.push(row => row[column] != null && row[column] < value);
    return this;
  }

  order(
    column: string,
    options: { ascending?: boolean; nullsFirst?: boolean } = {}
  ): this {
    this.checkColumn('order', column);
    const ascending = options.ascending !== false;
    this.orderBy.push({
      column,
      ascending,
      nullsFirst: options.nullsFirst ?? !ascending,
    });
    return this;
  }

  limit(n: number): this {
    this.limitN = n;
    return this;
  }

  single(): this {
    this.wantSingle = true;
    return this;
  }

  maybeSingle(): this {
    this.wantMaybe = true;
    return this;
  }

  private execute(): { data: any; error: any } {
    // D39. Inject a database error on one table (and optionally one kind of
    // query) and change nothing, the way a failed statement aborts.
    if (this.options.queryError) {
      const q = this.options.queryError;
      if (q.table === this.table && (!q.mode || q.mode === this.mode)) {
        return { data: null, error: q.error };
      }
    }

    if (this.mode === 'insert') {
      const row = { id: this.nextId(), ...defaultsFor(this.table), ...this.payload };
      const violation =
        checkConstraintViolation(this.table, row) ||
        checkUnique(this.table, [...this.store, row]);
      if (violation) {
        return { data: null, error: violation };
      }
      this.store.push(row);
      return { data: this.wantSingle ? row : [row], error: null };
    }

    const rows = this.store.filter(row => this.filters.every(fn => fn(row)));

    if (this.mode === 'update') {
      // D79. A database error aborts the update and changes nothing.
      const injected = this.options.updateError;
      if (
        injected &&
        injected.table === this.table &&
        (!injected.payload ||
          Object.entries(injected.payload).every(
            ([key, value]) => this.payload?.[key] === value
          ))
      ) {
        return { data: null, error: injected.error };
      }
      // The same check constraints as on insert: the new row is what the
      // table would test, so a bad status in an update is refused too.
      for (const row of rows) {
        const violation = checkConstraintViolation(this.table, {
          ...row,
          ...this.payload,
        });
        if (violation) {
          return { data: null, error: violation };
        }
      }
      // D39. Unique indexes are tested on the table after the update.
      const proposed = this.store.map(row =>
        rows.includes(row) ? { ...row, ...this.payload } : row
      );
      const uniqueViolation = checkUnique(this.table, proposed);
      if (uniqueViolation) {
        return { data: null, error: uniqueViolation };
      }
      rows.forEach(row => Object.assign(row, this.payload));
      return { data: this.wantSingle ? rows[0] ?? null : rows, error: null };
    }

    const ordered = sortRows(rows, this.orderBy);
    const limited = this.limitN === null ? ordered : ordered.slice(0, this.limitN);

    if (this.wantSingle) {
      return limited.length === 1 ? { data: limited[0], error: null } : NOT_FOUND;
    }

    if (this.wantMaybe) {
      if (limited.length === 0) return { data: null, error: null };
      if (limited.length === 1) return { data: limited[0], error: null };
      // supabase-js: maybeSingle on more than one row is PGRST116.
      return {
        data: null,
        error: {
          code: 'PGRST116',
          message: 'JSON object requested, multiple (or no) rows returned',
          details: `The result contains ${limited.length} rows`,
        },
      };
    }

    return { data: limited, error: null };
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
  disputes: Row[];
  dispute_events: Row[];
  escrow_log: Row[];
  shipping_quotes: Row[];
  products: Row[];
  quote_requests: Row[];
}

export interface StubOptions {
  /**
   * Make `rpc` fail and change nothing, the way a database error aborts the
   * function's whole transaction. Used to prove the service does not swallow
   * an error it does not recognise.
   */
  rpcError?: { code: string; message: string };
  /**
   * D79. Make an `update` on one table fail and change nothing, the way a
   * database error aborts the write. `payload`, when given, limits the
   * failure to an update whose payload matches every key given: the vendor
   * response's own update must succeed while the escalation's fails.
   */
  updateError?: {
    table: string;
    payload?: Row;
    error: { code: string; message: string };
  };
  /**
   * D39. Make a query on one table fail with a database error and change
   * nothing, the way a failed statement does. `mode` limits the failure to a
   * select, insert or update; without it every mode on the table fails.
   */
  queryError?: {
    table: string;
    mode?: 'select' | 'insert' | 'update';
    error: { code: string; message: string };
  };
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
      return new FakeQuery(table, store, () => `${table}-${++counter}`, options);
    },
    async rpc(name: string, args: Row) {
      if (
        name !== 'mark_order_paid_with_escrow' &&
        name !== 'open_dispute_with_escrow' &&
        name !== 'resolve_dispute_with_escrow'
      ) {
        throw new Error(`stub: unknown rpc "${name}"`);
      }
      if (options.rpcError) {
        return { data: null, error: options.rpcError };
      }
      const nextId = (prefix: string) => () => `${prefix}-${++counter}`;
      if (name === 'open_dispute_with_escrow') {
        return openDisputeWithEscrow(state, args, nextId('dispute'));
      }
      if (name === 'resolve_dispute_with_escrow') {
        return resolveDisputeWithEscrow(state, args, nextId('event'));
      }
      return markOrderPaidWithEscrow(state, args, nextId('escrow'));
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
    disputes: [],
    dispute_events: [],
    escrow_log: [],
    shipping_quotes: [],
    products: [],
    quote_requests: [],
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
export const STUB_DISPUTE_ID = 'dispute-1';
export const STUB_DISPUTE_NUMBER = 'DIS-TEST-001';
export const STUB_ESCROW_ID = 'escrow-1';
export const STUB_ARBITER = 'did:rangkai:arbiter-1';

/**
 * One escrow row for the order above, with the ten real `escrows` columns.
 * `held` is what both dispute functions require; `full_refund` and
 * `vendor_wins` settle it to `refunded` and `released`.
 */
export function makeEscrow(overrides: Row = {}): Row {
  return {
    id: STUB_ESCROW_ID,
    order_id: STUB_ORDER,
    amount: { amount: 100, currency: 'USD' },
    status: 'held',
    rules: { holdDuration: 7 },
    held_at: '2026-11-21T00:00:00.000Z',
    release_scheduled_at: '2026-11-28T00:00:00.000Z',
    released_at: null,
    refunded_at: null,
    dispute_id: null,
    ...overrides,
  };
}

/**
 * One dispute row as `open_dispute_with_escrow` leaves it. Only used for
 * setups where a dispute already exists; the function's own writes are
 * asserted in the D70 suite.
 */
export function makeDispute(overrides: Row = {}): Row {
  return {
    id: STUB_DISPUTE_ID,
    dispute_number: STUB_DISPUTE_NUMBER,
    order_id: STUB_ORDER,
    buyer_did: STUB_BUYER,
    vendor_did: STUB_VENDOR,
    dispute_type: 'quality',
    description: 'The goods arrived damaged',
    evidence: {},
    vendor_response: null,
    status: 'awaiting_vendor',
    resolution: null,
    resolution_reason: null,
    requires_arbitration: false,
    arbitrator_id: null,
    arbitrator_decision: null,
    opened_at: '2026-12-05T00:00:00.000Z',
    vendor_response_due_at: '2026-12-07T00:00:00.000Z',
    resolved_at: null,
    ...overrides,
  };
}

/**
 * `open_dispute_with_escrow`, transcribed from
 * `supabase/migrations/0004_open_dispute_with_escrow.sql`: the same argument
 * checks (RK400), the same order of refusals (RK404 order, RK403 not the
 * buyer, RK409 not delivered, RK409 past the window, RK409 a dispute already
 * exists, RK404 no escrow, RK409 escrow not held), and the same six writes as
 * one unit. The unique index on `disputes.dispute_number` and the foreign keys
 * from `dispute_events` and `escrow_log` are enforced the way the table would.
 *
 * The real function locks the order and escrow rows; this stub is synchronous
 * and can model one caller at a time, not real concurrency.
 */
export function openDisputeWithEscrow(
  state: StubState,
  args: Row,
  nextId: () => string
): { data: any; error: any } {
  const orderId = args.p_order_id;
  const buyerDid = args.p_buyer_did;
  const disputeType = args.p_dispute_type;
  const disputeNumber = args.p_dispute_number;
  const windowHours = args.p_window_hours;

  const validTypes = [
    'quality',
    'non_receipt',
    'logistics',
    'change_of_mind',
    'other',
  ];
  if (
    !orderId ||
    !buyerDid ||
    String(buyerDid).trim() === '' ||
    !validTypes.includes(disputeType) ||
    !args.p_description ||
    String(args.p_description).trim() === '' ||
    !disputeNumber ||
    String(disputeNumber).trim() === '' ||
    typeof windowHours !== 'number' ||
    !Number.isInteger(windowHours) ||
    windowHours <= 0 ||
    !args.p_vendor_due_at
  ) {
    return {
      data: null,
      error: { code: 'RK400', message: 'dispute arguments are incomplete' },
    };
  }

  const order = state.orders.find(row => row.id === orderId);
  if (!order) {
    return { data: null, error: { code: 'RK404', message: `order ${orderId} not found` } };
  }
  if (order.buyer_did !== buyerDid) {
    return {
      data: null,
      error: {
        code: 'RK403',
        message: `only the buyer of order ${orderId} can open a dispute`,
      },
    };
  }
  if (order.status !== 'delivered' || !order.delivered_at) {
    return {
      data: null,
      error: {
        code: 'RK409',
        message: `order ${orderId} is ${order.status}, only a delivered order can be disputed`,
      },
    };
  }
  const deliveredAt = new Date(order.delivered_at).getTime();
  if (Date.now() - deliveredAt > windowHours * 60 * 60 * 1000) {
    return {
      data: null,
      error: {
        code: 'RK409',
        message: `the dispute window (${windowHours} hours after delivery) has expired`,
      },
    };
  }
  if (state.disputes.some(row => row.order_id === orderId)) {
    return {
      data: null,
      error: {
        code: 'RK409',
        message: `a dispute already exists for order ${orderId}`,
      },
    };
  }
  const escrow = state.escrows.find(row => row.order_id === orderId);
  if (!escrow) {
    return {
      data: null,
      error: { code: 'RK404', message: `order ${orderId} has no escrow to freeze` },
    };
  }
  if (escrow.status !== 'held') {
    return {
      data: null,
      error: {
        code: 'RK409',
        message: `escrow for order ${orderId} is ${escrow.status}, not held`,
      },
    };
  }
  // The unique index `disputes_dispute_number_key` (0004's header says the
  // clash is refused by the index, not by the function body).
  if (state.disputes.some(row => row.dispute_number === disputeNumber)) {
    return {
      data: null,
      error: {
        code: '23505',
        message:
          'duplicate key value violates unique constraint "disputes_dispute_number_key"',
      },
    };
  }

  // From here the writes happen together, as they do in one transaction.
  const disputeId = nextId();
  const now = new Date().toISOString();

  const disputeRow = {
    id: disputeId,
    dispute_number: disputeNumber,
    order_id: orderId,
    buyer_did: buyerDid,
    vendor_did: order.vendor_did,
    dispute_type: disputeType,
    description: args.p_description,
    evidence: args.p_evidence ?? {},
    vendor_response: null,
    status: 'awaiting_vendor',
    resolution: null,
    resolution_reason: null,
    requires_arbitration: false,
    opened_at: now,
    vendor_response_due_at: args.p_vendor_due_at,
    resolved_at: null,
  };
  assertColumns('disputes', disputeRow);
  state.disputes.push(disputeRow);

  const orderUpdate = { status: 'disputed', escrow_status: 'disputed' };
  assertColumns('orders', orderUpdate);
  Object.assign(order, orderUpdate);

  const historyRow = {
    id: nextId(),
    order_id: orderId,
    from_status: 'delivered',
    to_status: 'disputed',
    changed_by: buyerDid,
    reason: `Dispute ${disputeNumber} opened by buyer`,
    timestamp: now,
    metadata: { disputeId, disputeType },
  };
  assertColumns('order_status_log', historyRow);
  state.order_status_log.push(historyRow);

  const escrowUpdate = { status: 'disputed', dispute_id: disputeId };
  assertColumns('escrows', escrowUpdate);
  Object.assign(escrow, escrowUpdate);

  const escrowLogRow = {
    id: nextId(),
    escrow_id: escrow.id,
    action: 'disputed',
    reason: `Dispute ${disputeNumber} opened for order ${orderId}`,
    timestamp: now,
  };
  assertColumns('escrow_log', escrowLogRow);
  if (!state.escrows.some(row => row.id === escrowLogRow.escrow_id)) {
    return { data: null, error: { code: '23503', message: 'escrow_log.escrow_id foreign key' } };
  }
  state.escrow_log.push(escrowLogRow);

  const eventRow = {
    id: nextId(),
    dispute_id: disputeId,
    event_type: 'opened',
    actor_did: buyerDid,
    description: 'Dispute opened by buyer',
    metadata: null,
    occurred_at: now,
  };
  assertColumns('dispute_events', eventRow);
  if (!state.disputes.some(row => row.id === eventRow.dispute_id)) {
    return {
      data: null,
      error: { code: '23503', message: 'dispute_events.dispute_id foreign key' },
    };
  }
  state.dispute_events.push(eventRow);

  return {
    data: {
      result: 'opened',
      dispute_id: disputeId,
      dispute_number: disputeNumber,
      order_id: orderId,
    },
    error: null,
  };
}

/**
 * `resolve_dispute_with_escrow`, transcribed from
 * `supabase/migrations/0003_resolve_dispute_with_escrow.sql`: RK400 on bad
 * arguments, RK404 for a missing dispute, order or escrow, RK409 for a closed
 * dispute, a different resolution on a resolved one, an order that is not
 * `disputed` or a settled escrow, and `already_done` (no writes) for a repeat
 * call with the same resolution. The six writes happen together.
 */
export function resolveDisputeWithEscrow(
  state: StubState,
  args: Row,
  nextId: () => string
): { data: any; error: any } {
  const disputeId = args.p_dispute_id;
  const resolution = args.p_resolution;
  const reason = args.p_reason;
  const resolvedBy = args.p_resolved_by;

  if (
    !disputeId ||
    !['full_refund', 'partial_refund', 'no_refund', 'vendor_wins'].includes(
      resolution
    ) ||
    !reason ||
    String(reason).trim() === '' ||
    !resolvedBy ||
    String(resolvedBy).trim() === ''
  ) {
    return {
      data: null,
      error: { code: 'RK400', message: 'dispute id, resolution, reason and resolver are required' },
    };
  }

  const dispute = state.disputes.find(row => row.id === disputeId);
  if (!dispute) {
    return {
      data: null,
      error: { code: 'RK404', message: `dispute ${disputeId} not found` },
    };
  }
  if (dispute.status === 'resolved') {
    if (dispute.resolution === resolution) {
      return {
        data: { result: 'already_done', dispute_id: disputeId },
        error: null,
      };
    }
    return {
      data: null,
      error: {
        code: 'RK409',
        message: `dispute ${disputeId} is already resolved as ${dispute.resolution}`,
      },
    };
  }
  if (dispute.status === 'closed') {
    return {
      data: null,
      error: { code: 'RK409', message: `dispute ${disputeId} is closed` },
    };
  }
  if (!dispute.order_id) {
    return {
      data: null,
      error: { code: 'RK404', message: `dispute ${disputeId} has no order` },
    };
  }

  const order = state.orders.find(row => row.id === dispute.order_id);
  if (!order) {
    return {
      data: null,
      error: { code: 'RK404', message: `order ${dispute.order_id} not found` },
    };
  }
  if (order.status !== 'disputed') {
    return {
      data: null,
      error: {
        code: 'RK409',
        message: `order ${order.id} is ${order.status}, not disputed`,
      },
    };
  }

  const escrow = state.escrows.find(row => row.order_id === order.id);
  if (!escrow) {
    return {
      data: null,
      error: { code: 'RK404', message: `order ${order.id} has no escrow to settle` },
    };
  }
  if (escrow.status === 'released' || escrow.status === 'refunded') {
    return {
      data: null,
      error: {
        code: 'RK409',
        message: `escrow for order ${order.id} is already ${escrow.status}`,
      },
    };
  }

  const refund = resolution === 'full_refund' || resolution === 'partial_refund';
  const newStatus = refund ? 'refunded' : 'completed';
  const newEscrow = refund ? 'refunded' : 'released';
  const now = new Date().toISOString();

  const disputeUpdate = {
    status: 'resolved',
    resolution,
    resolution_reason: reason,
    resolved_at: now,
  };
  assertColumns('disputes', disputeUpdate);
  Object.assign(dispute, disputeUpdate);

  const eventRow = {
    id: nextId(),
    dispute_id: disputeId,
    event_type: 'resolved',
    actor_did: resolvedBy,
    description:
      `Resolved: ${resolution}` +
      (resolution === 'partial_refund'
        ? '. Partial refund flagged: requires manual payout split calculation'
        : ''),
    metadata:
      resolution === 'partial_refund'
        ? { resolution, manual_split_required: true }
        : { resolution },
    occurred_at: now,
  };
  assertColumns('dispute_events', eventRow);
  state.dispute_events.push(eventRow);

  const escrowUpdate = {
    status: newEscrow,
    refunded_at: refund ? now : escrow.refunded_at ?? null,
    released_at: refund ? escrow.released_at ?? null : now,
  };
  assertColumns('escrows', escrowUpdate);
  Object.assign(escrow, escrowUpdate);

  const escrowLogRow = {
    id: nextId(),
    escrow_id: escrow.id,
    action: newEscrow,
    reason: `Dispute ${dispute.dispute_number} resolved: ${resolution}`,
    timestamp: now,
  };
  assertColumns('escrow_log', escrowLogRow);
  state.escrow_log.push(escrowLogRow);

  const orderUpdate = {
    status: newStatus,
    escrow_status: newEscrow,
    completed_at:
      newStatus === 'completed' ? now : order.completed_at ?? null,
  };
  assertColumns('orders', orderUpdate);
  Object.assign(order, orderUpdate);

  const historyRow = {
    id: nextId(),
    order_id: order.id,
    from_status: 'disputed',
    to_status: newStatus,
    changed_by: resolvedBy,
    reason: `Dispute ${dispute.dispute_number} resolved: ${resolution}`,
    timestamp: now,
    metadata: { disputeId, resolution },
  };
  assertColumns('order_status_log', historyRow);
  state.order_status_log.push(historyRow);

  return {
    data: {
      result: 'resolved',
      dispute_id: disputeId,
      order_id: order.id,
      order_status: newStatus,
      escrow_status: newEscrow,
    },
    error: null,
  };
}
