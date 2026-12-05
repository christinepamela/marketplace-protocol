/**
 * D70, the API half: a dispute function's SQLSTATE must reach the client as
 * the right 4xx, not as a 500.
 *
 * The service raises `DisputeError` with RK400/403/404/409; `toDisputeApiError`
 * maps them to 400/403/404/409. Two routes can reach a function:
 * `POST /disputes` (open) and `POST /disputes/:id/vendor-response` (store the
 * response, then automatic resolution). Both are driven here through the real
 * router on a throwaway Express app with the in-memory stub.
 *
 * A note on the tokens. `identity.routes.ts` signs `sub`, `type`, `clientId`,
 * `tokenType` and `permissions` - and no `did` claim. `getUserDid` in
 * `api/core/utils.ts` reads `req.user.did`, so a token exactly as the login
 * route issues it is refused with 401 on this route (and on the other routes
 * that use `getUserDid`). That is a pre-existing bug, reported with this patch
 * and not fixed here; the last test in this file pins it. The other tests sign
 * a `did` claim too, the way `scripts/test-trust-routes.ts` does, so the
 * function's own errors can be exercised.
 *
 * What this does not prove: the live database, the SQL (Pam ran both functions
 * on it), or that a real login token reaches the handler at all - it does not,
 * today.
 */

import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import disputeRoutes from '../routes/dispute.routes';
import { errorHandler } from '../middleware/error.middleware';
import { TokenManager } from '../core/auth';
import { config } from '../core/config';
import { ApiError, ErrorCode, toDisputeApiError } from '../core/errors';
import { DisputeError } from '../../core/layer4-trust/dispute.service';
import type { Request, Response, NextFunction } from 'express';
import {
  createStubClient,
  makeDispute,
  makeEscrow,
  makeState,
  STUB_BUYER,
  STUB_DISPUTE_ID,
  STUB_VENDOR,
  type StubState,
} from '../../core/layer2-transaction/__fixtures__/fake-supabase';

/** `createDisputeSchema` requires a uuid. */
const ORDER_ID = '11111111-1111-4111-8111-111111111111';

/**
 * The claims the login route signs, plus the `did` claim these routes require
 * (`scripts/test-trust-routes.ts` signs it the same way).
 */
function tokenFor(did: string): string {
  return TokenManager.generateToken({
    sub: did,
    did,
    type: 'kyc',
    clientId: 'rangkai-client',
    tokenType: 'access',
    permissions: [],
  });
}

/** Exactly the claims `identity.routes.ts` signs: no `did`. */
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

function appWith(state: StubState) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    req.supabase = createStubClient(state);
    next();
  });
  app.use('/disputes', disputeRoutes);
  app.use(errorHandler);
  return app;
}

function fileDispute(state: StubState, token: string) {
  return request(appWith(state))
    .post('/disputes')
    .set('Authorization', `Bearer ${token}`)
    .send({
      order_id: ORDER_ID,
      dispute_type: 'quality',
      description: 'Two of the five units arrived cracked',
    });
}

describe('D70 toDisputeApiError', () => {
  it('maps each SQLSTATE to its status and code', () => {
    const cases: Array<[DisputeError, number, ErrorCode]> = [
      [new DisputeError('RK400', 'bad input'), 400, ErrorCode.VALIDATION_ERROR],
      [new DisputeError('RK403', 'not the buyer'), 403, ErrorCode.FORBIDDEN],
      [new DisputeError('RK404', 'no such order'), 404, ErrorCode.NOT_FOUND],
      [new DisputeError('RK409', 'wrong state'), 409, ErrorCode.CONFLICT],
    ];

    for (const [error, status, code] of cases) {
      const mapped = toDisputeApiError(error) as ApiError;
      expect(mapped).toBeInstanceOf(ApiError);
      expect(mapped.statusCode).toBe(status);
      expect(mapped.code).toBe(code);
      expect(mapped.message).toBe(error.message);
    }
  });

  it('passes any other error through untouched', () => {
    const plain = new Error('something else');
    expect(toDisputeApiError(plain)).toBe(plain);
  });
});

describe('D70 the dispute routes map the functions errors', () => {
  let log: jest.SpyInstance;
  let error: jest.SpyInstance;

  beforeEach(() => {
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
    error = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    log.mockRestore();
    error.mockRestore();
  });

  it('201s for the buyer of a delivered order with a held escrow, and writes every row', async () => {
    const state = makeState('delivered', {
      id: ORDER_ID,
      delivered_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    });
    state.escrows.push(makeEscrow({ order_id: ORDER_ID }));

    const res = await fileDispute(state, tokenFor(STUB_BUYER));

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('awaiting_vendor');
    expect(state.disputes).toHaveLength(1);
    expect(state.orders[0].status).toBe('disputed');
    expect(state.escrows[0].status).toBe('disputed');
  });

  it('409s when the function refuses the order state, instead of a 500', async () => {
    // The route's own pre-check only asks whether the caller is the buyer;
    // the order's status is the function's call (RK409 here).
    const state = makeState('paid', { id: ORDER_ID });

    const res = await fileDispute(state, tokenFor(STUB_BUYER));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(res.body.error.message).toMatch(/only a delivered order can be disputed/);
    expect(state.disputes).toHaveLength(0);
    expect(state.orders[0].status).toBe('paid');
  });

  it('409s when automatic resolution refuses the order state, and keeps the vendor response', async () => {
    const state = makeState('delivered', { id: ORDER_ID });
    state.escrows.push(makeEscrow({ order_id: ORDER_ID, status: 'disputed' }));
    // change_of_mind resolves automatically; the order is not `disputed`, so
    // the resolve function refuses it (RK409).
    state.disputes.push(
      makeDispute({
        id: STUB_DISPUTE_ID,
        order_id: ORDER_ID,
        dispute_type: 'change_of_mind',
        status: 'awaiting_vendor',
      })
    );

    const res = await request(appWith(state))
      .post(`/disputes/${STUB_DISPUTE_ID}/vendor-response`)
      .set('Authorization', `Bearer ${tokenFor(STUB_VENDOR)}`)
      .send({ response_text: 'The buyer changed their mind after delivery' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
    // The response was stored before resolution ran; the refusal is about the
    // order, not the response.
    expect(state.disputes[0].vendor_response).toBeDefined();
    expect(state.disputes[0].status).toBe('under_review');
    expect(state.orders[0].status).toBe('delivered');
    expect(state.dispute_events.map(e => e.event_type)).toEqual([
      'vendor_responded',
    ]);
  });

  it('404s for an order the route cannot find, and writes nothing', async () => {
    const state = makeState('delivered', { id: ORDER_ID });

    const res = await request(appWith(state))
      .post('/disputes')
      .set('Authorization', `Bearer ${tokenFor(STUB_BUYER)}`)
      .send({
        order_id: '22222222-2222-4222-8222-222222222222',
        dispute_type: 'quality',
        description: 'Two of the five units arrived cracked',
      });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('ORDER_NOT_FOUND');
    expect(state.disputes).toHaveLength(0);
  });

  it('REFUSES a token shaped exactly as the login route issues it, because getUserDid wants a did claim', async () => {
    // Reported with this patch, not fixed here: identity.routes.ts signs no
    // `did`, and getUserDid reads req.user.did. If this test starts failing
    // with 201/409, the claim has been added or getUserDid now falls back to
    // `sub` - update this test and the note in the file header.
    const state = makeState('delivered', {
      id: ORDER_ID,
      delivered_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    });
    state.escrows.push(makeEscrow({ order_id: ORDER_ID }));

    const res = await fileDispute(state, tokenAsIssued(STUB_BUYER));

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(res.body.error.message).toMatch(/User DID not found/);
    expect(state.disputes).toHaveLength(0);
  });
});
