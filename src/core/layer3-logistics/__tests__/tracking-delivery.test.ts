/**
 * D68: a delivery scan moves the order through the state machine.
 *
 * `ShipmentService.handleDelivery` used to write `orders.status = 'delivered'`
 * directly: no state-machine check, no `order_status_log` row, errors only
 * logged. A shipment can reach `delivered` while the order is still `paid`,
 * `confirmed` or `processing`, so the write could also jump the order past
 * steps it never recorded.
 *
 * D68 made the scan go through `OrderService.updateStatus` with the actor
 * `system:tracking`: `confirmed` and `processing` step through `shipped` to
 * `delivered` (both logged), and `shipped` logs one change.
 *
 * D74: logistics is the only party that can prove delivery, and a buyer can
 * only open a dispute once the order is `delivered`, so a `paid` order - the
 * buyer paid, the vendor never confirmed or shipped - is walked through
 * `confirmed`, `shipped` and `delivered`, all three rows logged as
 * `system:tracking`. Orders that were never paid (`draft`, `payment_pending`,
 * `payment_failed`) and orders outside the path (`cancelled`, `refunded`,
 * `disputed`, `completed`) keep their status with a warning, and the
 * shipment's own delivery record stays as written. The walk does not touch
 * the money state: `payment_status` and `escrow_status` keep their values.
 *
 * What this proves: which order transitions are attempted, what is logged, and
 * that the order is untouched when the state machine refuses. What it does not
 * prove: the real tables (`orders`, `order_status_log`, `shipments`,
 * `tracking_events` and `logistics_providers` columns were read back from the
 * live database in S45 and are mirrored in
 * `../__fixtures__/fake-supabase.ts`), the real Supabase driver, the routes
 * that call this service, and concurrency between a scan and a vendor's own
 * status change.
 *
 * B56 changed the call: `updateStatus` now takes the caller. The scan here is
 * the shipment provider's own KYC identity, which is the only caller the route
 * lets through.
 */

import { ShipmentService } from '../tracking.service';
import {
  createStubClient,
  makeShipment,
  makeState,
  STUB_ORDER as ORDER,
  STUB_SHIPMENT as SHIPMENT,
  STUB_PROVIDER_DID,
  type Row,
} from '../../layer2-transaction/__fixtures__/fake-supabase';
import type { OrderStatus } from '../../layer2-transaction/types';

const ACTOR = 'system:tracking';

/** The scan a carrier's webhook delivers: shipment goes to `delivered`. */
function scanDelivered(state: ReturnType<typeof makeState>) {
  const service = new ShipmentService(createStubClient(state));
  return service.updateStatus(
    {
      shipment_id: SHIPMENT,
      status: 'delivered',
      location: 'Kuala Lumpur',
      notes: 'POD scan',
    },
    { did: STUB_PROVIDER_DID, identityType: 'kyc' }
  );
}

function transitions(state: ReturnType<typeof makeState>): string[][] {
  return state.order_status_log.map((row: Row) => [
    row.from_status,
    row.to_status,
  ]);
}

describe('D68/D74 a delivery scan moves the order through updateStatus', () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('walks a confirmed order through shipped and delivered, logging both with system:tracking', async () => {
    const state = makeState('confirmed');
    state.shipments.push(makeShipment());

    await scanDelivered(state);

    expect(transitions(state)).toEqual([
      ['confirmed', 'shipped'],
      ['shipped', 'delivered'],
    ]);
    expect(state.order_status_log.map((row: Row) => row.changed_by)).toEqual([
      ACTOR,
      ACTOR,
    ]);
    expect(state.orders[0].status).toBe('delivered');
    expect(state.orders[0].shipped_at).toBeTruthy();
    expect(state.orders[0].delivered_at).toBeTruthy();
    expect(warn).not.toHaveBeenCalled();

    // The shipment's own delivery record is still written.
    expect(state.shipments[0].status).toBe('delivered');
    expect(
      state.tracking_events.filter((row: Row) => row.status === 'delivered')
    ).toHaveLength(1);
  });

  it('does the same for a processing order', async () => {
    const state = makeState('processing');
    state.shipments.push(makeShipment());

    await scanDelivered(state);

    expect(transitions(state)).toEqual([
      ['processing', 'shipped'],
      ['shipped', 'delivered'],
    ]);
    expect(state.orders[0].status).toBe('delivered');
  });

  it('logs one change for an order already shipped', async () => {
    const state = makeState('shipped');
    state.shipments.push(makeShipment());

    await scanDelivered(state);

    expect(transitions(state)).toEqual([['shipped', 'delivered']]);
    expect(state.order_status_log[0].changed_by).toBe(ACTOR);
    expect(state.orders[0].status).toBe('delivered');
  });

  it('walks a paid order through confirmed, shipped and delivered, all three logged (D74)', async () => {
    const paidAt = '2026-11-21T00:00:00.000Z';
    const state = makeState('paid', {
      payment_status: 'completed',
      escrow_status: 'held',
      paid_at: paidAt,
    });
    state.shipments.push(makeShipment());

    await scanDelivered(state);

    expect(transitions(state)).toEqual([
      ['paid', 'confirmed'],
      ['confirmed', 'shipped'],
      ['shipped', 'delivered'],
    ]);
    expect(state.order_status_log.map((row: Row) => row.changed_by)).toEqual([
      ACTOR,
      ACTOR,
      ACTOR,
    ]);
    expect(state.order_status_log.map((row: Row) => row.reason)).toEqual([
      'Delivery scan: order confirmed by logistics',
      'Delivery scan: shipment in transit',
      'Delivery scan: shipment delivered',
    ]);
    expect(state.orders[0].status).toBe('delivered');
    expect(state.orders[0].shipped_at).toBeTruthy();
    expect(state.orders[0].delivered_at).toBeTruthy();
    expect(warn).not.toHaveBeenCalled();

    // The walk changes the status, not the money state.
    expect(state.orders[0].payment_status).toBe('completed');
    expect(state.orders[0].escrow_status).toBe('held');
    // `updateStatus` reads `paid_at` as a Date and writes it back: it must be
    // the same instant, not the time of the scan.
    expect(new Date(state.orders[0].paid_at).toISOString()).toBe(paidAt);

    // The shipment's own delivery record is still written.
    expect(state.shipments[0].status).toBe('delivered');
    expect(
      state.tracking_events.filter((row: Row) => row.status === 'delivered')
    ).toHaveLength(1);
  });

  it('walks a paid order the same way from addProofOfDelivery', async () => {
    const state = makeState('paid', {
      payment_status: 'completed',
      escrow_status: 'held',
      paid_at: '2026-11-21T00:00:00.000Z',
    });
    state.shipments.push(makeShipment());
    const service = new ShipmentService(createStubClient(state));

    await service.addProofOfDelivery(SHIPMENT, Buffer.from('signed pod'), {
      did: STUB_PROVIDER_DID,
      identityType: 'kyc',
    });

    expect(transitions(state)).toEqual([
      ['paid', 'confirmed'],
      ['confirmed', 'shipped'],
      ['shipped', 'delivered'],
    ]);
    expect(state.order_status_log.map((row: Row) => row.changed_by)).toEqual([
      ACTOR,
      ACTOR,
      ACTOR,
    ]);
    expect(state.orders[0].status).toBe('delivered');
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    'draft',
    'payment_pending',
    'payment_failed',
    'cancelled',
    'refunded',
    'disputed',
  ] as OrderStatus[])(
    'leaves a %s order alone: D74 only walks an order that was paid',
    async status => {
      const state = makeState(status);
      state.shipments.push(makeShipment());

      await scanDelivered(state);

      expect(state.order_status_log).toHaveLength(0);
      expect(state.orders[0].status).toBe(status);
      expect(state.orders[0].shipped_at).toBeNull();
      expect(state.orders[0].delivered_at).toBeNull();

      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toContain(status);

      expect(state.shipments[0].status).toBe('delivered');
      expect(state.tracking_events).toHaveLength(1);
    }
  );

  it('leaves a completed order alone and does not move it back to delivered', async () => {
    const state = makeState('completed');
    state.shipments.push(makeShipment());
    const completedAt = state.orders[0].completed_at;

    await scanDelivered(state);

    expect(state.order_status_log).toHaveLength(0);
    expect(state.orders[0].status).toBe('completed');
    expect(state.orders[0].completed_at).toBe(completedAt);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('is a no-op for an order already delivered, without rewriting its delivery time', async () => {
    const deliveredAt = '2026-11-21T00:00:00.000Z';
    const state = makeState('delivered', { delivered_at: deliveredAt });
    state.shipments.push(makeShipment());

    await scanDelivered(state);

    expect(state.order_status_log).toHaveLength(0);
    expect(state.orders[0].status).toBe('delivered');
    expect(state.orders[0].delivered_at).toBe(deliveredAt);
    expect(warn).not.toHaveBeenCalled();
  });

  it('warns instead of writing an order row when there is no order to move', async () => {
    // A shipment with no order is possible: `shipments.order_id` is nullable
    // in the real table, even though Layer 3's `Shipment` declares a string.
    const state = makeState('shipped');
    state.orders.length = 0;
    state.shipments.push(makeShipment({ order_id: null }));

    await scanDelivered(state);

    expect(state.order_status_log).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(state.shipments[0].status).toBe('delivered');
  });

  it('warns instead of throwing when the stored status is not one the table knows', async () => {
    // `orders.status` is text with no CHECK constraint, so the row can hold a
    // value that is not in the union. It must not become a TypeError after the
    // shipment has already been marked delivered.
    const state = makeState('shipped');
    state.orders[0].status = 'awaiting_pickup_confirmation';
    state.shipments.push(makeShipment());

    await scanDelivered(state);

    expect(state.orders[0].status).toBe('awaiting_pickup_confirmation');
    expect(state.order_status_log).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(state.shipments[0].status).toBe('delivered');
  });

  it('takes the same path from addProofOfDelivery', async () => {
    const state = makeState('shipped');
    state.shipments.push(makeShipment());
    const service = new ShipmentService(createStubClient(state));

    await service.addProofOfDelivery(SHIPMENT, Buffer.from('signed pod'), {
      did: STUB_PROVIDER_DID,
      identityType: 'kyc',
    });

    expect(transitions(state)).toEqual([['shipped', 'delivered']]);
    expect(state.order_status_log[0].changed_by).toBe(ACTOR);
    expect(state.orders[0].status).toBe('delivered');
    expect(state.shipments[0].proof_of_delivery_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('models the shipments and tracking_events tables: a column they do not have is rejected', () => {
    // The orders table has `delivered_at` and tracking_events has `timestamp`;
    // `shipments` has neither, and tracking_events has no `created_at`. Both
    // were read back from the live database in S45.
    const client = createStubClient(makeState('shipped')) as any;

    expect(() =>
      client.from('shipments').select('*').eq('delivered_at', '2026-11-21')
    ).toThrow(/shipments has no column "delivered_at"/);

    expect(() =>
      client.from('tracking_events').select('*').eq('created_at', '2026-11-21')
    ).toThrow(/tracking_events has no column "created_at"/);
  });
});
