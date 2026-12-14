/**
 * B56: who may move a shipment.
 *
 * `PUT /logistics/shipments/:id/status` was documented "provider only" but
 * checked nothing beyond `requireAuth`, so any logged-in account that knew a
 * shipment id could deliver it - and since D68 that moves the order to
 * `delivered`, starting the buyer's dispute window and, later, the escrow
 * release countdown. `POST /logistics/shipments/:id/cancel` had the same gap.
 *
 * Pam's decision (4 Dec 2026): the status route needs the caller to be the
 * provider behind `shipments.provider_id`, using an identity of type `kyc`;
 * the cancel route needs the order's buyer, its vendor or that provider.
 * Anything else is refused before a row is written.
 *
 * What this proves: which callers are let through, that a refusal changes
 * nothing (shipment, tracking events, order and its history), and that the
 * refusal happens before the delivered/cancelled guards. What it does not
 * prove: the real database (`logistics_providers`, `shipments`, `orders` and
 * `order_status_log` columns were read back in S45 and are mirrored in
 * `../../layer2-transaction/__fixtures__/fake-supabase.ts`), the real Express
 * routes (the caller's token type is modelled here, not decoded), the real
 * Supabase driver, or concurrency between two callers.
 */

import { createHash } from 'crypto';
import {
  ShipmentService,
  ShipmentForbiddenError,
} from '../tracking.service';
import {
  createStubClient,
  makeState,
  makeShipment,
  STUB_BUYER,
  STUB_ORDER,
  STUB_PROVIDER_DID,
  STUB_PROVIDER_ID,
  STUB_SHIPMENT,
  STUB_VENDOR,
  type Row,
  type StubState,
} from '../../layer2-transaction/__fixtures__/fake-supabase';
import type { ShipmentActor } from '../types';

const PROVIDER: ShipmentActor = {
  did: STUB_PROVIDER_DID,
  identityType: 'kyc',
};
const OTHER_PROVIDER: ShipmentActor = {
  did: 'did:rangkai:logistics-2',
  identityType: 'kyc',
};
const BUYER: ShipmentActor = { did: STUB_BUYER, identityType: 'kyc' };
const VENDOR: ShipmentActor = { did: STUB_VENDOR, identityType: 'kyc' };
const ANONYMOUS: ShipmentActor = {
  did: 'did:rangkai:anonymous-1',
  identityType: 'anonymous',
};

/** Order at `shipped` with one in-transit shipment the provider owns. */
function stateWithShipment(overrides: Row = {}): StubState {
  const state = makeState('shipped');
  state.shipments.push(makeShipment(overrides));
  return state;
}

function updateWith(state: StubState, actor: ShipmentActor) {
  return new ShipmentService(createStubClient(state)).updateStatus(
    {
      shipment_id: STUB_SHIPMENT,
      status: 'picked_up',
      location: 'Penang',
      notes: 'Collected from sender',
    },
    actor
  );
}

function cancelWith(state: StubState, actor: ShipmentActor) {
  return new ShipmentService(createStubClient(state)).cancelShipment(
    STUB_SHIPMENT,
    actor,
    'Sender changed the plan'
  );
}

/** A refusal must leave the shipment, its events and the order alone. */
function expectNothingWritten(state: StubState): void {
  expect(state.shipments).toHaveLength(1);
  expect(state.shipments[0].status).toBe('in_transit');
  expect(state.shipments[0].current_location).toBe('Kuala Lumpur');
  expect(state.shipments[0].proof_of_delivery_hash).toBeNull();
  expect(state.tracking_events).toHaveLength(0);
  expect(state.orders).toHaveLength(1);
  expect(state.orders[0].id).toBe(STUB_ORDER);
  expect(state.orders[0].status).toBe('shipped');
  expect(state.order_status_log).toHaveLength(0);
}

describe('B56 PUT /shipments/:id/status', () => {
  it("lets the shipment's own KYC provider change the status", async () => {
    const state = stateWithShipment();

    await updateWith(state, PROVIDER);

    expect(state.shipments[0].status).toBe('picked_up');
    expect(state.shipments[0].current_location).toBe('Penang');
    expect(state.tracking_events).toHaveLength(1);
    expect(state.tracking_events[0].status).toBe('picked_up');
    // A non-delivery status does not move the order.
    expect(state.orders[0].status).toBe('shipped');
    expect(state.order_status_log).toHaveLength(0);
  });

  it('refuses the provider when its token is not a KYC identity', async () => {
    const state = stateWithShipment();

    await expect(
      updateWith(state, { did: STUB_PROVIDER_DID, identityType: 'nostr' })
    ).rejects.toBeInstanceOf(ShipmentForbiddenError);

    expectNothingWritten(state);
  });

  it('refuses an identity with no type at all, as an API-key token has', async () => {
    const state = stateWithShipment();

    await expect(
      updateWith(state, { did: STUB_PROVIDER_DID })
    ).rejects.toBeInstanceOf(ShipmentForbiddenError);

    expectNothingWritten(state);
  });

  it('refuses another provider, even a KYC one', async () => {
    const state = stateWithShipment();

    await expect(updateWith(state, OTHER_PROVIDER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expectNothingWritten(state);
  });

  it('refuses the buyer', async () => {
    const state = stateWithShipment();

    await expect(updateWith(state, BUYER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expectNothingWritten(state);
  });

  it('refuses the vendor', async () => {
    const state = stateWithShipment();

    await expect(updateWith(state, VENDOR)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expectNothingWritten(state);
  });

  it('refuses an anonymous identity', async () => {
    const state = stateWithShipment();

    await expect(updateWith(state, ANONYMOUS)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expectNothingWritten(state);
  });

  it('refuses everyone when the shipment has no provider', async () => {
    const state = stateWithShipment({ provider_id: null });

    await expect(updateWith(state, PROVIDER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    // Nothing points at a provider, so even the provider's DID matches nobody.
    expect(state.shipments[0].status).toBe('in_transit');
    expect(state.tracking_events).toHaveLength(0);
  });

  it('refuses everyone when the provider row is gone', async () => {
    const state = stateWithShipment();
    state.logistics_providers = [];

    await expect(updateWith(state, PROVIDER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expectNothingWritten(state);
  });

  it('authorizes before the already-delivered guard, so a stranger gets 403 not 500', async () => {
    const state = stateWithShipment({ status: 'delivered' });

    await expect(updateWith(state, BUYER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expect(state.shipments[0].status).toBe('delivered');
    expect(state.tracking_events).toHaveLength(0);
  });

  it('identifies the provider by id, not by DID: provider_id is the row id', async () => {
    // The shipment points at `logistics_providers.id` (a uuid in the real
    // database); the caller is matched through that row's `identity_did`.
    const state = stateWithShipment();
    expect(state.shipments[0].provider_id).toBe(STUB_PROVIDER_ID);
    expect(state.logistics_providers[0].id).toBe(STUB_PROVIDER_ID);

    await updateWith(state, PROVIDER);

    expect(state.shipments[0].status).toBe('picked_up');
  });
});

describe('B56 POST /shipments/:id/cancel', () => {
  it("lets the order's buyer cancel", async () => {
    const state = stateWithShipment();

    await cancelWith(state, BUYER);

    expect(state.shipments[0].status).toBe('cancelled');
    expect(state.tracking_events).toHaveLength(1);
    expect(state.tracking_events[0].status).toBe('cancelled');
    // Cancelling a shipment does not move the order.
    expect(state.orders[0].status).toBe('shipped');
    expect(state.order_status_log).toHaveLength(0);
  });

  it("lets the order's vendor cancel", async () => {
    const state = stateWithShipment();

    await cancelWith(state, VENDOR);

    expect(state.shipments[0].status).toBe('cancelled');
  });

  it('lets that shipment provider cancel', async () => {
    const state = stateWithShipment();

    await cancelWith(state, PROVIDER);

    expect(state.shipments[0].status).toBe('cancelled');
  });

  it('lets the provider cancel without a KYC-typed token (only status needs KYC)', async () => {
    const state = stateWithShipment();

    await cancelWith(state, { did: STUB_PROVIDER_DID });

    expect(state.shipments[0].status).toBe('cancelled');
  });

  it('refuses another provider and writes nothing', async () => {
    const state = stateWithShipment();

    await expect(cancelWith(state, OTHER_PROVIDER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expectNothingWritten(state);
  });

  it('refuses an unknown identity and writes nothing', async () => {
    const state = stateWithShipment();

    await expect(
      cancelWith(state, { did: 'did:rangkai:stranger-1', identityType: 'nostr' })
    ).rejects.toBeInstanceOf(ShipmentForbiddenError);

    expectNothingWritten(state);
  });

  it('refuses a stranger when the shipment has no order to speak for', async () => {
    const state = stateWithShipment({ order_id: null });

    await expect(
      cancelWith(state, { did: 'did:rangkai:stranger-1', identityType: 'kyc' })
    ).rejects.toBeInstanceOf(ShipmentForbiddenError);

    expect(state.shipments[0].status).toBe('in_transit');
    expect(state.tracking_events).toHaveLength(0);
  });

  it("does not let another order's buyer or vendor cancel", async () => {
    const state = stateWithShipment();
    state.orders[0].buyer_did = 'did:rangkai:buyer-2';
    state.orders[0].vendor_did = 'did:rangkai:vendor-2';

    await expect(cancelWith(state, BUYER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );
    await expect(cancelWith(state, VENDOR)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expectNothingWritten(state);
  });

  it('authorizes before the already-delivered guard, so a stranger gets 403 not 500', async () => {
    const state = stateWithShipment({ status: 'delivered' });

    await expect(cancelWith(state, OTHER_PROVIDER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expect(state.shipments[0].status).toBe('delivered');
    expect(state.tracking_events).toHaveLength(0);
  });
});

// D76: addProofOfDelivery reached handleDelivery (and after D74 walks a
// `paid` order three steps) with no check of who was calling. It now takes
// the same ShipmentActor as updateStatus and runs assertProviderMayUpdate
// before anything is written.
const PROOF = Buffer.from('signed pod');
const PROOF_HASH = createHash('sha256').update(PROOF).digest('hex');

function podWith(state: StubState, actor: ShipmentActor) {
  return new ShipmentService(createStubClient(state)).addProofOfDelivery(
    STUB_SHIPMENT,
    PROOF,
    actor
  );
}

describe('D76 ShipmentService.addProofOfDelivery', () => {
  it("lets the shipment's own KYC provider record proof of delivery", async () => {
    const state = stateWithShipment();

    const shipment = await podWith(state, PROVIDER);

    expect(shipment.proof_of_delivery_hash).toBe(PROOF_HASH);
    expect(state.shipments[0].proof_of_delivery_hash).toBe(PROOF_HASH);
    expect(state.shipments[0].status).toBe('delivered');
    expect(state.tracking_events).toHaveLength(1);
    expect(state.tracking_events[0].status).toBe('delivered');
    expect(state.tracking_events[0].notes).toBe('Proof of delivery recorded');
    // The order walk is unchanged: a shipped order logs one change.
    expect(state.orders[0].status).toBe('delivered');
    expect(state.order_status_log).toHaveLength(1);
    expect(state.order_status_log[0].changed_by).toBe('system:tracking');
  });

  it('refuses the provider when its token is not a KYC identity', async () => {
    const state = stateWithShipment();

    await expect(
      podWith(state, { did: STUB_PROVIDER_DID, identityType: 'nostr' })
    ).rejects.toBeInstanceOf(ShipmentForbiddenError);

    expectNothingWritten(state);
  });

  it('refuses an identity with no type at all, as an API-key token has', async () => {
    const state = stateWithShipment();

    await expect(
      podWith(state, { did: STUB_PROVIDER_DID })
    ).rejects.toBeInstanceOf(ShipmentForbiddenError);

    expectNothingWritten(state);
  });

  it('refuses another provider, even a KYC one', async () => {
    const state = stateWithShipment();

    await expect(podWith(state, OTHER_PROVIDER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expectNothingWritten(state);
  });

  it('refuses the buyer', async () => {
    const state = stateWithShipment();

    await expect(podWith(state, BUYER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expectNothingWritten(state);
  });

  it('refuses the vendor', async () => {
    const state = stateWithShipment();

    await expect(podWith(state, VENDOR)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expectNothingWritten(state);
  });

  it('refuses an anonymous identity', async () => {
    const state = stateWithShipment();

    await expect(podWith(state, ANONYMOUS)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expectNothingWritten(state);
  });

  it('refuses a stranger on a paid order, leaving the three-step walk undone', async () => {
    // D74: a paid order would go confirmed -> shipped -> delivered. A refused
    // caller must not start that walk.
    const state = makeState('paid', {
      payment_status: 'completed',
      escrow_status: 'held',
    });
    state.shipments.push(makeShipment());

    await expect(podWith(state, BUYER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expect(state.shipments).toHaveLength(1);
    expect(state.shipments[0].status).toBe('in_transit');
    expect(state.shipments[0].proof_of_delivery_hash).toBeNull();
    expect(state.tracking_events).toHaveLength(0);
    expect(state.orders).toHaveLength(1);
    expect(state.orders[0].status).toBe('paid');
    expect(state.order_status_log).toHaveLength(0);
  });

  it('refuses everyone when the shipment has no provider', async () => {
    const state = stateWithShipment({ provider_id: null });

    await expect(podWith(state, PROVIDER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expect(state.shipments[0].status).toBe('in_transit');
    expect(state.shipments[0].proof_of_delivery_hash).toBeNull();
    expect(state.tracking_events).toHaveLength(0);
  });

  it('refuses everyone when the provider row is gone', async () => {
    const state = stateWithShipment();
    state.logistics_providers = [];

    await expect(podWith(state, PROVIDER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expectNothingWritten(state);
  });

  it('authorizes before any write, so a stranger gets 403 not a written proof', async () => {
    const state = stateWithShipment({ status: 'delivered' });

    await expect(podWith(state, BUYER)).rejects.toBeInstanceOf(
      ShipmentForbiddenError
    );

    expect(state.shipments[0].status).toBe('delivered');
    expect(state.shipments[0].proof_of_delivery_hash).toBeNull();
    expect(state.tracking_events).toHaveLength(0);
  });

  it('throws Shipment not found for an unknown shipment id', async () => {
    const state = stateWithShipment();
    const service = new ShipmentService(createStubClient(state));

    await expect(
      service.addProofOfDelivery('no-such-shipment', PROOF, PROVIDER)
    ).rejects.toThrow('Shipment not found');

    expectNothingWritten(state);
  });
});
