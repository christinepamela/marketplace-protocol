/**
 * B56 question, asked and answered by driving the real route:
 * does `POST /orders/:id/deliver`'s provider branch ever match?
 *
 * The route (unchanged) authorizes with:
 *
 *   order.buyerDid === userDid ||
 *   (order.logisticsProviderId && order.logisticsProviderId === userDid)
 *
 * `userDid` comes from the signed token, so it is a DID. What sits in
 * `orders.logistics_provider_id` is another matter: the column is free text
 * with no foreign key, the API fills it from `POST /orders/:id/ship`'s body,
 * and neither shipped app sends it - both vendor pages call
 * `shipOrder(orderId, trackingNumber)` (`rangkai-marketplace/app/vendor/orders/
 * page.tsx:105`, `components/orders/OrderActions.tsx:69`). So the column stays
 * null for orders created through the apps. A real provider id is
 * `logistics_providers.id`, a uuid, which can never equal a DID.
 *
 * This suite mounts the real order router on a throwaway Express app with the
 * in-memory Supabase stub and the real TokenManager, so the branch runs as
 * shipped. It changes nothing in the route.
 *
 * What it does not prove: the live database, tokens issued by
 * `identity.routes.ts` (this signs one with the same TokenManager and the same
 * `sub`/`type` claims), or a deployment where something else writes a DID into
 * that column.
 */

import express from 'express';
import request from 'supertest';
import orderRoutes from '../routes/order.routes';
import { errorHandler } from '../middleware/error.middleware';
import { TokenManager } from '../core/auth';
import type { Request, Response, NextFunction } from 'express';
import {
  createStubClient,
  makeState,
  STUB_BUYER,
  STUB_ORDER,
  STUB_VENDOR,
  type StubState,
} from '../../core/layer2-transaction/__fixtures__/fake-supabase';

/** `logistics_providers.id` for the provider whose DID is used below. */
const PROVIDER_ID = 'provider-1';
const PROVIDER_DID = 'did:rangkai:logistics-1';

function tokenFor(did: string): string {
  // The claims identity.routes.ts signs at login: `sub` (the DID) and `type`.
  return TokenManager.generateToken({
    sub: did,
    type: 'kyc',
    clientId: 'rangkai-client',
    tokenType: 'access',
    permissions: [],
  });
}

function appWith(state: StubState) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    req.supabase = createStubClient(state);
    next();
  });
  app.use('/orders', orderRoutes);
  app.use(errorHandler);
  return app;
}

function deliver(state: StubState, did: string) {
  return request(appWith(state))
    .post(`/orders/${STUB_ORDER}/deliver`)
    .set('Authorization', `Bearer ${tokenFor(did)}`);
}

describe('B56 POST /orders/:id/deliver, the provider branch', () => {
  let log: jest.SpyInstance;
  let error: jest.SpyInstance;

  beforeEach(() => {
    // emitOrderEvent and the error handler are noisy by design.
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
    error = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    log.mockRestore();
    error.mockRestore();
  });

  it('refuses the provider when the column holds a provider id, which is what the id is', async () => {
    const state = makeState('shipped');
    state.orders[0].logistics_provider_id = PROVIDER_ID;

    const res = await deliver(state, PROVIDER_DID);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(state.orders[0].status).toBe('shipped');
    expect(state.order_status_log).toHaveLength(0);
  });

  it('refuses the provider when the column was never filled, which is how both apps ship', async () => {
    const state = makeState('shipped');
    // makeState sets logistics_provider_id: null, as /orders/:id/ship does
    // when the vendor UI omits the field.
    expect(state.orders[0].logistics_provider_id).toBeNull();

    const res = await deliver(state, PROVIDER_DID);

    expect(res.status).toBe(403);
    expect(state.orders[0].status).toBe('shipped');
  });

  it('accepts the provider only when the column happens to hold the caller DID', async () => {
    const state = makeState('shipped');
    state.orders[0].logistics_provider_id = PROVIDER_DID;

    const res = await deliver(state, PROVIDER_DID);

    expect(res.status).toBe(200);
    expect(state.orders[0].status).toBe('delivered');
  });

  it('accepts the buyer, the path an own-logistics (anonymous) order uses', async () => {
    const state = makeState('shipped');

    const res = await deliver(state, STUB_BUYER);

    expect(res.status).toBe(200);
    expect(state.orders[0].status).toBe('delivered');
    expect(state.order_status_log[0].changed_by).toBe(STUB_BUYER);
  });

  it('refuses the vendor, who is neither the buyer nor the provider', async () => {
    const state = makeState('shipped');

    const res = await deliver(state, STUB_VENDOR);

    expect(res.status).toBe(403);
    expect(state.orders[0].status).toBe('shipped');
  });
});
