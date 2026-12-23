/**
 * D39: a refused quote request must reach the client as a 4xx with the right
 * code, and a database failure must stay a 500.
 *
 * Before this change every throw in `quote.service.ts` was a plain `Error`,
 * so `toApiError` gave 500 INTERNAL_ERROR for client errors too: submitting a
 * quote for a missing provider, accepting an expired quote, a duplicate
 * pending quote, a product that already has an accepted estimate. The service
 * now throws `QuoteError` with RK400/RK404/RK409, `toQuoteApiError` in
 * `src/api/core/errors.ts` maps them to 400 VALIDATION_ERROR / 404 NOT_FOUND /
 * 409 CONFLICT, and the seven logistics routes that call `QuoteService` pass
 * their catch through it. Database failures stay plain `Error` (500), and a
 * PGRST116 "no row" on a lookup is told apart from any other query error so a
 * broken query is never reported as 404. Postgres 23505 on the partial unique
 * index `one_accepted_standing_quote_per_product` is a 409 with a fixed
 * message (never the database's message).
 *
 * This suite mounts the real logistics router on a throwaway Express app
 * with the shared in-memory Supabase stub and real signed tokens. The stub's
 * `shipping_quotes`, `products` and `quote_requests` tables are the columns
 * and indexes Pam read back on 23 December 2026 (S49). Every status below is
 * read from the HTTP response, through the route, as the API answers it.
 *
 * `requestQuotes` has no route caller (nothing in `src/`, `scripts/`,
 * `packages/` or either app calls it), so its four codes are pinned on the
 * service directly at the end.
 *
 * What this does not prove: the live database, the real Supabase driver, or
 * concurrency between two requests (the 23505 tests reach the index through
 * state the stub can hold, not through two interleaved callers).
 */

import express from 'express';
import request from 'supertest';
import logisticsRoutes from '../routes/logistics.routes';
import { errorHandler } from '../middleware/error.middleware';
import { TokenManager } from '../core/auth';
import { QuoteError, QuoteService } from '../../core/layer3-logistics/quote.service';
import type { Request, Response, NextFunction } from 'express';
import {
  createStubClient,
  makeProvider,
  makeState,
  STUB_BUYER,
  STUB_VENDOR,
  type Row,
  type StubOptions,
  type StubState,
} from '../../core/layer2-transaction/__fixtures__/fake-supabase';

// Valid uuids: the route schemas check the uuid shape.
const ORDER_ID = '11111111-1111-4111-8111-111111111111';
const PROVIDER_ID = '22222222-2222-4222-8222-222222222222';
const PRODUCT_ID = '33333333-3333-4333-8333-333333333333';
const QUOTE_ID = '44444444-4444-4444-8444-444444444444';
const OTHER_QUOTE_ID = '55555555-5555-4555-8555-555555555555';
const THIRD_QUOTE_ID = '66666666-6666-4666-8666-666666666666';
const RFQ_ID = '77777777-7777-4777-8777-777777777777';

const FUTURE = '2099-01-01T00:00:00.000Z';
const PAST = '2020-01-01T00:00:00.000Z';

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

/** All 16 real `shipping_quotes` columns (Pam's read-back, 23 Dec 2026). */
function makeQuote(overrides: Row = {}): Row {
  return {
    id: QUOTE_ID,
    order_id: null,
    provider_id: PROVIDER_ID,
    method: 'standard',
    estimated_days: 3,
    insurance_included: false,
    price_sats: 8000,
    price_fiat: null,
    currency: 'USD',
    status: 'pending',
    valid_until: FUTURE,
    created_at: '2026-11-20T00:00:00.000Z',
    product_id: null,
    quote_type: 'order',
    context: 'seller_standing',
    is_seller_estimate: false,
    ...overrides,
  };
}

/** All 17 real `products` columns. */
function makeProduct(overrides: Row = {}): Row {
  return {
    id: PRODUCT_ID,
    vendor_did: STUB_VENDOR,
    client_id: 'rangkai-client',
    category: {},
    basic: {},
    advanced: {},
    pricing: {},
    logistics: {},
    status: 'active',
    visibility: 'public',
    stats: { views: 0, orders: 0, inquiries: 0 },
    created_at: '2026-11-20T00:00:00.000Z',
    updated_at: '2026-11-20T00:00:00.000Z',
    last_synced_at: null,
    incoterm: 'DAP',
    require_logistics_quote: false,
    hs_code: null,
    ...overrides,
  };
}

/** All 14 real `quote_requests` columns. */
function makeQuoteRequest(overrides: Row = {}): Row {
  return {
    id: RFQ_ID,
    requester_did: STUB_BUYER,
    product_id: PRODUCT_ID,
    origin_country: 'MY',
    destination_country: 'SG',
    weight_kg: 2,
    dimensions_cm: { length: 30, width: 20, height: 15 },
    incoterm: 'DAP',
    hs_code: null,
    insurance_required: false,
    status: 'open',
    created_at: '2026-11-20T00:00:00.000Z',
    expires_at: null,
    target_provider_id: null,
    ...overrides,
  };
}

function stateWithOrder(status: 'confirmed' | 'paid' = 'confirmed'): StubState {
  const state = makeState(status, { id: ORDER_ID });
  state.logistics_providers = [makeProvider({ id: PROVIDER_ID })];
  state.products.push(makeProduct());
  return state;
}

function appWith(state: StubState, options: StubOptions = {}) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    req.supabase = createStubClient(state, options);
    next();
  });
  app.use('/logistics', logisticsRoutes);
  app.use(errorHandler);
  return app;
}

function orderQuoteBody(overrides: Row = {}) {
  return {
    provider_id: PROVIDER_ID,
    order_id: ORDER_ID,
    method: 'standard',
    price_sats: 8000,
    estimated_days: 3,
    insurance_included: false,
    ...overrides,
  };
}

function productQuoteBody(overrides: Row = {}) {
  return {
    provider_id: PROVIDER_ID,
    product_id: PRODUCT_ID,
    method: 'standard',
    price_sats: 8000,
    estimated_days: 3,
    insurance_included: false,
    ...overrides,
  };
}

function submitQuote(
  state: StubState,
  body: Row,
  token = tokenFor(STUB_BUYER),
  options: StubOptions = {}
) {
  return request(appWith(state, options))
    .post('/logistics/quotes')
    .set('Authorization', `Bearer ${token}`)
    .send(body);
}

function submitEstimate(state: StubState, body: Row, token: string, options: StubOptions = {}) {
  return request(appWith(state, options))
    .post('/logistics/quotes/seller-estimate')
    .set('Authorization', `Bearer ${token}`)
    .send(body);
}

function acceptQuote(state: StubState, quoteId: string, token: string, options: StubOptions = {}) {
  return request(appWith(state, options))
    .post(`/logistics/quotes/${quoteId}/accept`)
    .set('Authorization', `Bearer ${token}`);
}

function rejectQuote(state: StubState, quoteId: string, token: string, options: StubOptions = {}) {
  return request(appWith(state, options))
    .post(`/logistics/quotes/${quoteId}/reject`)
    .set('Authorization', `Bearer ${token}`);
}

describe('D39 quote errors through the logistics routes', () => {
  let log: jest.SpyInstance;
  let error: jest.SpyInstance;

  beforeEach(() => {
    // The error handler logs every failure by design.
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
    error = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    log.mockRestore();
    error.mockRestore();
  });

  describe('POST /logistics/quotes (submitQuote)', () => {
    it('prices missing: 400 VALIDATION_ERROR from the service', async () => {
      const state = stateWithOrder();
      const res = await submitQuote(
        state,
        orderQuoteBody({ price_sats: undefined, price_fiat: undefined })
      );

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.message).toBe('Must provide either price_sats or price_fiat');
      expect(state.shipping_quotes).toHaveLength(0);
    });

    it('provider missing (PGRST116): 404 NOT_FOUND', async () => {
      const state = stateWithOrder();
      state.logistics_providers = [];

      const res = await submitQuote(state, orderQuoteBody());

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
      expect(res.body.error.message).toBe('Provider not found');
    });

    it('provider lookup fails with a database error: 500, not 404', async () => {
      const state = stateWithOrder();

      const res = await submitQuote(state, orderQuoteBody(), tokenFor(STUB_BUYER), {
        queryError: {
          table: 'logistics_providers',
          mode: 'select',
          error: { code: '57014', message: 'canceling statement due to statement timeout' },
        },
      });

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.body.error.message).toMatch(/Failed to get provider/);
    });

    it('order missing (PGRST116): 404 NOT_FOUND', async () => {
      const state = stateWithOrder();
      state.orders = [];

      const res = await submitQuote(state, orderQuoteBody());

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
      expect(res.body.error.message).toBe('Order not found');
    });

    it('order lookup fails with a database error: 500, not 404', async () => {
      const state = stateWithOrder();

      const res = await submitQuote(state, orderQuoteBody(), tokenFor(STUB_BUYER), {
        queryError: {
          table: 'orders',
          mode: 'select',
          error: { code: '08006', message: 'connection failure' },
        },
      });

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
    });

    it('order not confirmed: 409 CONFLICT', async () => {
      const state = stateWithOrder('paid');

      const res = await submitQuote(state, orderQuoteBody());

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toBe('Can only quote for confirmed orders');
    });

    it('duplicate pending quote for the order: 409 CONFLICT', async () => {
      const state = stateWithOrder();
      state.shipping_quotes.push(
        makeQuote({ id: OTHER_QUOTE_ID, order_id: ORDER_ID, status: 'pending' })
      );

      const res = await submitQuote(state, orderQuoteBody());

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toBe('Provider already has a pending quote for this order');
    });

    it('product missing (PGRST116): 404 NOT_FOUND', async () => {
      const state = stateWithOrder();
      state.products = [];

      const res = await submitQuote(state, productQuoteBody());

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
      expect(res.body.error.message).toBe('Product not found');
    });

    it('duplicate pending quote for the product: 409 CONFLICT', async () => {
      const state = stateWithOrder();
      state.shipping_quotes.push(
        makeQuote({
          id: OTHER_QUOTE_ID,
          product_id: PRODUCT_ID,
          quote_type: 'product',
          status: 'pending',
        })
      );

      const res = await submitQuote(state, productQuoteBody());

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toBe('Provider already has a pending quote for this product');
    });

    it('insert fails with a database error: 500 INTERNAL_ERROR', async () => {
      const state = stateWithOrder();

      const res = await submitQuote(state, orderQuoteBody(), tokenFor(STUB_BUYER), {
        queryError: {
          table: 'shipping_quotes',
          mode: 'insert',
          error: { code: '08006', message: 'connection lost' },
        },
      });

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.body.error.message).toMatch(/Failed to submit quote/);
      expect(state.shipping_quotes).toHaveLength(0);
    });

    it('happy path: 201 and the quote is stored pending', async () => {
      const state = stateWithOrder();

      const res = await submitQuote(state, orderQuoteBody());

      expect(res.status).toBe(201);
      expect(res.body.data.status).toBe('pending');
      expect(res.body.data.order_id).toBe(ORDER_ID);
      expect(state.shipping_quotes).toHaveLength(1);
    });
  });

  describe('POST /logistics/quotes/seller-estimate (submitSellerEstimate)', () => {
    const body = { product_id: PRODUCT_ID, price_fiat: 500 };

    it('product already has a seller estimate: 409 CONFLICT', async () => {
      const state = stateWithOrder();
      state.shipping_quotes.push(
        makeQuote({
          id: OTHER_QUOTE_ID,
          product_id: PRODUCT_ID,
          quote_type: 'product',
          provider_id: null,
          status: 'accepted',
          is_seller_estimate: true,
        })
      );

      const res = await submitEstimate(state, body, tokenFor(STUB_VENDOR));

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toBe('This product already has a seller estimate');
    });

    it('product already has an accepted provider quote: 409 CONFLICT', async () => {
      const state = stateWithOrder();
      state.shipping_quotes.push(
        makeQuote({
          id: OTHER_QUOTE_ID,
          product_id: PRODUCT_ID,
          quote_type: 'product',
          status: 'accepted',
          is_seller_estimate: false,
        })
      );

      const res = await submitEstimate(state, body, tokenFor(STUB_VENDOR));

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toBe('This product already has an accepted provider quote');
    });

    it('the partial unique index fires (23505): 409 with a fixed message', async () => {
      const state = stateWithOrder();
      // Two accepted standing quotes on one product (possible from raw SQL
      // inserts, the state D29 was written for). The pre-check's maybeSingle
      // errors on two rows (PGRST116) and its ignored error leaves data null,
      // so the insert is reached and the real index refuses it.
      state.shipping_quotes.push(
        makeQuote({
          id: OTHER_QUOTE_ID,
          product_id: PRODUCT_ID,
          quote_type: 'product',
          status: 'accepted',
          is_seller_estimate: true,
        }),
        makeQuote({
          id: THIRD_QUOTE_ID,
          product_id: PRODUCT_ID,
          quote_type: 'product',
          status: 'accepted',
          is_seller_estimate: false,
        })
      );

      const res = await submitEstimate(state, body, tokenFor(STUB_VENDOR));

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toBe('This product already has an accepted standing quote');
      expect(res.body.error.message).not.toMatch(/duplicate key|one_accepted/);
      expect(state.shipping_quotes).toHaveLength(2);
    });

    it('insert fails with a database error: 500 INTERNAL_ERROR', async () => {
      const state = stateWithOrder();

      const res = await submitEstimate(state, body, tokenFor(STUB_VENDOR), {
        queryError: {
          table: 'shipping_quotes',
          mode: 'insert',
          error: { code: '08006', message: 'connection lost' },
        },
      });

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.body.error.message).toMatch(/Failed to submit seller estimate/);
      expect(state.shipping_quotes).toHaveLength(0);
    });

    it('happy path: 201 and the estimate is stored accepted', async () => {
      const state = stateWithOrder();

      const res = await submitEstimate(state, body, tokenFor(STUB_VENDOR));

      expect(res.status).toBe(201);
      expect(res.body.data.status).toBe('accepted');
      expect(res.body.data.is_seller_estimate).toBe(true);
      expect(state.shipping_quotes).toHaveLength(1);
    });
  });

  describe('GET quote routes: a database failure stays 500', () => {
    const dbError: StubOptions = {
      queryError: {
        table: 'shipping_quotes',
        mode: 'select',
        error: { code: '08006', message: 'connection failure' },
      },
    };

    it('GET /logistics/quotes/order/:orderId', async () => {
      const state = stateWithOrder();

      const res = await request(appWith(state, dbError))
        .get(`/logistics/quotes/order/${ORDER_ID}`)
        .set('Authorization', `Bearer ${tokenFor(STUB_BUYER)}`);

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.body.error.message).toMatch(/Failed to get quotes with providers/);
    });

    it('GET /logistics/quotes/product/:productId', async () => {
      const state = stateWithOrder();

      const res = await request(appWith(state, dbError))
        .get(`/logistics/quotes/product/${PRODUCT_ID}`)
        .set('Authorization', `Bearer ${tokenFor(STUB_VENDOR)}`);

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
    });

    it('GET /logistics/quotes/product/:productId/accepted', async () => {
      const state = stateWithOrder();

      const res = await request(appWith(state, dbError))
        .get(`/logistics/quotes/product/${PRODUCT_ID}/accepted`);

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.body.error.message).toMatch(/Failed to get accepted quote/);
    });
  });

  describe('POST /logistics/quotes/:id/accept (getQuote + acceptQuote)', () => {
    function stateWithOrderQuote(quoteOverrides: Row = {}): StubState {
      const state = stateWithOrder();
      state.shipping_quotes.push(
        makeQuote({ id: QUOTE_ID, order_id: ORDER_ID, ...quoteOverrides })
      );
      return state;
    }

    function stateWithProductQuote(quoteOverrides: Row = {}): StubState {
      const state = stateWithOrder();
      state.shipping_quotes.push(
        makeQuote({
          id: QUOTE_ID,
          product_id: PRODUCT_ID,
          quote_type: 'product',
          order_id: null,
          ...quoteOverrides,
        })
      );
      return state;
    }

    it('unknown quote (getQuote PGRST116): 404 NOT_FOUND', async () => {
      const state = stateWithOrder();

      const res = await acceptQuote(state, QUOTE_ID, tokenFor(STUB_BUYER));

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
      expect(res.body.error.message).toBe('Quote not found');
    });

    it('getQuote fails with a database error: 500, not 404', async () => {
      const state = stateWithOrderQuote();

      const res = await acceptQuote(state, QUOTE_ID, tokenFor(STUB_BUYER), {
        queryError: {
          table: 'shipping_quotes',
          mode: 'select',
          error: { code: '08006', message: 'connection failure' },
        },
      });

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.body.error.message).toMatch(/Failed to get quote/);
    });

    it('quote not pending: 409 CONFLICT', async () => {
      const state = stateWithOrderQuote({ status: 'accepted' });

      const res = await acceptQuote(state, QUOTE_ID, tokenFor(STUB_BUYER));

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toBe('Cannot accept quote with status: accepted');
    });

    it('quote expired: 409 CONFLICT', async () => {
      const state = stateWithOrderQuote({ valid_until: PAST });

      const res = await acceptQuote(state, QUOTE_ID, tokenFor(STUB_BUYER));

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toBe('Quote has expired');
    });

    it('order already has an accepted quote: 409 CONFLICT', async () => {
      const state = stateWithOrderQuote();
      state.shipping_quotes.push(
        makeQuote({ id: OTHER_QUOTE_ID, order_id: ORDER_ID, status: 'accepted' })
      );

      const res = await acceptQuote(state, QUOTE_ID, tokenFor(STUB_BUYER));

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toBe('This order already has an accepted quote');
    });

    it('product already has an accepted provider quote: 409 CONFLICT', async () => {
      const state = stateWithProductQuote();
      state.shipping_quotes.push(
        makeQuote({
          id: OTHER_QUOTE_ID,
          product_id: PRODUCT_ID,
          quote_type: 'product',
          order_id: null,
          status: 'accepted',
        })
      );

      const res = await acceptQuote(state, QUOTE_ID, tokenFor(STUB_VENDOR));

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toBe('This product already has an accepted quote');
    });

    it('the partial unique index fires on the accept update (23505): 409 with a fixed message', async () => {
      const state = stateWithProductQuote();
      // Two accepted standing quotes on the product. The pre-update guard's
      // maybeSingle errors (PGRST116) and its ignored error leaves data null,
      // so the accept reaches the update and the real index refuses it.
      state.shipping_quotes.push(
        makeQuote({
          id: OTHER_QUOTE_ID,
          product_id: PRODUCT_ID,
          quote_type: 'product',
          order_id: null,
          status: 'accepted',
        }),
        makeQuote({
          id: THIRD_QUOTE_ID,
          product_id: PRODUCT_ID,
          quote_type: 'product',
          order_id: null,
          status: 'accepted',
        })
      );

      const res = await acceptQuote(state, QUOTE_ID, tokenFor(STUB_VENDOR));

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toBe('This product already has an accepted standing quote');
      expect(res.body.error.message).not.toMatch(/duplicate key|one_accepted/);
      const pending = state.shipping_quotes.find(row => row.id === QUOTE_ID);
      expect(pending!.status).toBe('pending');
    });

    it('accept update fails with a database error: 500 INTERNAL_ERROR', async () => {
      const state = stateWithOrderQuote();

      const res = await acceptQuote(state, QUOTE_ID, tokenFor(STUB_BUYER), {
        queryError: {
          table: 'shipping_quotes',
          mode: 'update',
          error: { code: '08006', message: 'connection lost' },
        },
      });

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.body.error.message).toMatch(/Failed to accept quote/);
      const quote = state.shipping_quotes.find(row => row.id === QUOTE_ID);
      expect(quote!.status).toBe('pending');
    });

    it('happy path: 200 and the quote becomes accepted', async () => {
      const state = stateWithOrderQuote();

      const res = await acceptQuote(state, QUOTE_ID, tokenFor(STUB_BUYER));

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Quote accepted');
      expect(res.body.data.status).toBe('accepted');
      expect(state.shipping_quotes.find(row => row.id === QUOTE_ID)!.status).toBe('accepted');
    });
  });

  describe('POST /logistics/quotes/:id/reject (rejectQuote)', () => {
    it('update fails with a database error: 500 INTERNAL_ERROR', async () => {
      const state = stateWithOrder();
      state.shipping_quotes.push(makeQuote({ id: QUOTE_ID, order_id: ORDER_ID }));

      const res = await rejectQuote(state, QUOTE_ID, tokenFor(STUB_BUYER), {
        queryError: {
          table: 'shipping_quotes',
          mode: 'update',
          error: { code: '08006', message: 'connection lost' },
        },
      });

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.body.error.message).toMatch(/Failed to reject quote/);
    });

    it('happy path: 200 and the quote becomes rejected', async () => {
      const state = stateWithOrder();
      state.shipping_quotes.push(makeQuote({ id: QUOTE_ID, order_id: ORDER_ID }));

      const res = await rejectQuote(state, QUOTE_ID, tokenFor(STUB_BUYER));

      expect(res.status).toBe(200);
      expect(state.shipping_quotes.find(row => row.id === QUOTE_ID)!.status).toBe('rejected');
    });
  });

  describe('service-level: requestQuotes has no route caller', () => {
    it('missing order (PGRST116) is QuoteError RK404', async () => {
      const state = stateWithOrder();
      state.orders = [];
      const service = new QuoteService(createStubClient(state));

      await expect(
        service.requestQuotes({
          order_id: ORDER_ID!,
          weight_kg: 2,
          dimensions_cm: { length: 30, width: 20, height: 15 },
        } as any)
      ).rejects.toMatchObject({ name: 'QuoteError', code: 'RK404', message: 'Order not found' });
    });

    it('order not paid is QuoteError RK409', async () => {
      const state = stateWithOrder('confirmed');
      const service = new QuoteService(createStubClient(state));

      await expect(
        service.requestQuotes({
          order_id: ORDER_ID!,
          weight_kg: 2,
          dimensions_cm: { length: 30, width: 20, height: 15 },
        } as any)
      ).rejects.toMatchObject({ name: 'QuoteError', code: 'RK409' });
    });

    it('bad weight and dimensions are QuoteError RK400', async () => {
      const state = stateWithOrder('paid');
      const service = new QuoteService(createStubClient(state));

      await expect(
        service.requestQuotes({
          order_id: ORDER_ID,
          weight_kg: 0,
          dimensions_cm: { length: 30, width: 20, height: 15 },
        } as any)
      ).rejects.toMatchObject({ name: 'QuoteError', code: 'RK400' });

      await expect(
        service.requestQuotes({
          order_id: ORDER_ID,
          weight_kg: 2,
          dimensions_cm: { length: 0, width: 20, height: 15 },
        } as any)
      ).rejects.toMatchObject({ name: 'QuoteError', code: 'RK400' });
    });

    it('a database failure is a plain Error, not a QuoteError', async () => {
      const state = stateWithOrder();
      const service = new QuoteService(
        createStubClient(state, {
          queryError: {
            table: 'orders',
            mode: 'select',
            error: { code: '08006', message: 'connection failure' },
          },
        })
      );

      let caught: unknown;
      try {
        await service.requestQuotes({
          order_id: ORDER_ID,
          weight_kg: 2,
          dimensions_cm: { length: 30, width: 20, height: 15 },
        } as any);
      } catch (e) {
        caught = e;
      }

      expect(caught).toBeInstanceOf(Error);
      expect(caught).not.toBeInstanceOf(QuoteError);
      expect((caught as Error).message).toMatch(/Failed to get order/);
    });
  });
});
