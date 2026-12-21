/**
 * D81 part 2: GET /orders/:id reads the caller's DID through `getUserDid`.
 *
 * Before this change the handler kept its own inline lookup:
 *
 *   const userDid = (req.user as any)?.did || req.user!.sub;
 *
 * while the other order routes already called `getUserDid(req)` (B58). The
 * two are not quite the same, so three things change for a caller:
 *
 *  - a token whose `did` is the empty string: `||` fell back to `sub`, while
 *    the helper's `??` keeps `''` and then refuses it (401), instead of
 *    reading the order as `sub`;
 *  - a token that carries neither `did` nor `sub`: the old line gave
 *    `userDid = undefined`, which the ownership check turned into 403 (or
 *    404 if the order was not found); `getUserDid` throws UnauthorizedError,
 *    so it is 401 before the order is looked up;
 *  - an API-key request has no `req.user`; the old line threw a TypeError on
 *    `req.user!.sub` (500). Not exercised here: `authenticateApiKey` calls
 *    Supabase, so that path cannot run in a unit test.
 *
 * This suite mounts the real order router on a throwaway Express app with the
 * in-memory Supabase stub and real signed tokens: the claims
 * `identity.routes.ts` signs after B58 (`did` and `sub`) and the shape it
 * signed before (`sub` only).
 *
 * What it does not prove: the live database, or the API-key path above.
 */

import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import orderRoutes from '../routes/order.routes';
import { errorHandler } from '../middleware/error.middleware';
import { TokenManager } from '../core/auth';
import { config } from '../core/config';
import type { Request, Response, NextFunction } from 'express';
import {
  createStubClient,
  makeState,
  STUB_BUYER,
  STUB_ORDER,
  STUB_VENDOR,
  type StubState,
} from '../../core/layer2-transaction/__fixtures__/fake-supabase';

const STRANGER = 'did:rangkai:stranger-1';

/** The claims identity.routes.ts signs at login since B58: `did` and `sub`. */
function tokenWithDid(did: string): string {
  return TokenManager.generateToken({
    sub: did,
    did,
    type: 'kyc',
    clientId: 'rangkai-client',
    tokenType: 'access',
    permissions: [],
  });
}

/** The claims identity.routes.ts signed before B58: `sub` only, no `did`. */
function tokenAsIssued(did: string): string {
  return jwt.sign(
    {
      sub: did,
      type: 'kyc',
      clientId: 'rangkai-client',
      tokenType: 'access',
      permissions: [],
    },
    config.jwtSecret,
    { expiresIn: '1h' }
  );
}

/** A signed access token that carries neither `did` nor `sub`. */
function tokenWithNeither(): string {
  return jwt.sign(
    {
      type: 'kyc',
      clientId: 'rangkai-client',
      tokenType: 'access',
      permissions: [],
    },
    config.jwtSecret,
    { expiresIn: '1h' }
  );
}

/** A signed access token with `did: ''` and a real DID in `sub`. */
function tokenWithEmptyDid(did: string): string {
  return jwt.sign(
    {
      sub: did,
      did: '',
      type: 'kyc',
      clientId: 'rangkai-client',
      tokenType: 'access',
      permissions: [],
    },
    config.jwtSecret,
    { expiresIn: '1h' }
  );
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

function getOrder(state: StubState, token: string) {
  return request(appWith(state))
    .get(`/orders/${STUB_ORDER}`)
    .set('Authorization', `Bearer ${token}`);
}

describe('D81 GET /orders/:id reads the caller DID through getUserDid', () => {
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

  it('reads the order as the identity named by did', async () => {
    const res = await getOrder(makeState('paid'), tokenWithDid(STUB_BUYER));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.id).toBe(STUB_ORDER);
    expect(res.body.data.buyerDid).toBe(STUB_BUYER);
  });

  it('lets the vendor in as well: did is compared with buyerDid and vendorDid', async () => {
    const res = await getOrder(makeState('paid'), tokenWithDid(STUB_VENDOR));

    expect(res.status).toBe(200);
    expect(res.body.data.vendorDid).toBe(STUB_VENDOR);
  });

  it('still accepts a token with only sub (issued before B58): the fallback stays', async () => {
    const res = await getOrder(makeState('paid'), tokenAsIssued(STUB_BUYER));

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(STUB_ORDER);
  });

  it('refuses a token with neither did nor sub with 401, before looking the order up', async () => {
    const state = makeState('paid');
    // No order in the state either: 401, not the 404 the lookup would give.
    state.orders.length = 0;

    const res = await getOrder(state, tokenWithNeither());

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(res.body.error.message).toMatch(/User DID not found/);
  });

  it('refuses an empty did with 401 instead of falling back to sub', async () => {
    const res = await getOrder(makeState('paid'), tokenWithEmptyDid(STUB_BUYER));

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('reads did, not sub, when the two disagree', async () => {
    const token = jwt.sign(
      {
        sub: STRANGER,
        did: STUB_BUYER,
        type: 'kyc',
        clientId: 'rangkai-client',
        tokenType: 'access',
        permissions: [],
      },
      config.jwtSecret,
      { expiresIn: '1h' }
    );

    const res = await getOrder(makeState('paid'), token);

    expect(res.status).toBe(200);
  });

  it('still answers 403 for a caller who is neither buyer nor vendor', async () => {
    const res = await getOrder(makeState('paid'), tokenWithDid(STRANGER));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});
