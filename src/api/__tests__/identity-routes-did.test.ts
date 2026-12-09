/**
 * B58, the route half: `POST /identity/login` and `POST /identity/refresh`
 * issue tokens that carry the identity's DID in `did`.
 *
 * Before B58 the five `jwt.sign` calls in `identity.routes.ts` signed `sub`,
 * `type`, `clientId`, `tokenType` and `permissions` and no `did`, while
 * `getUserDid` in `api/core/utils.ts` read only `req.user.did`. A token taken
 * straight from a real login was therefore refused with 401 on every route
 * that used the shared helper. `dispute-errors.test.ts` already proves the
 * helper's fallback and the dispute route end to end; this file drives the two
 * routes that issue the tokens, so both sides of the contract are checked: the
 * issuer puts `did` in, and a refresh re-signs it.
 *
 * How the routes are reached. `identity.routes.ts` builds its services from a
 * module-level `createClient(...)`, not `req.supabase`, so `@supabase/supabase-js`
 * is mocked for this file and every client it hands out is a wrapper over the
 * in-memory `identities` table in `__fixtures__/fake-identities.ts`. Test only:
 * no production change, no network, no key, no writes.
 *
 * What this does not prove: the live database, or the register route's two sign
 * sites (they are pinned statically in `identity-token-did.test.ts`; driving
 * them would need the `reputations` table, which has no read-back). The
 * password hashes here are bcrypt cost 4 for speed; `loginByEmail` runs the
 * real `bcrypt.compare` against them.
 */

import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { config } from '../core/config';
import { errorHandler } from '../middleware/error.middleware';
import {
  createIdentitiesClient,
  makeIdentitiesState,
  makeIdentity,
  STUB_IDENTITY_DID,
  STUB_IDENTITY_EMAIL,
  type IdentitiesState,
} from '../__fixtures__/fake-identities';

/**
 * The mocked `createClient()` returns a wrapper that forwards at call time,
 * so the router (which builds its client at import) still sees the state each
 * test sets up. The name starts with `mock` because the factory closure is
 * evaluated before this module's own body.
 */
const mockHolder: { client: any } = { client: null };

jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => mockHolder.client.from(table),
    rpc: (name: string) => mockHolder.client.rpc(name),
  }),
}));

// eslint-disable-next-line import/first
import identityRoutes from '../routes/identity.routes';

const PASSWORD = 'correct horse battery staple';

/** bcrypt cost 4: a real hash the service's own `bcrypt.compare` accepts. */
function hash(password: string): string {
  return bcrypt.hashSync(password, 4);
}

function appWith(state: IdentitiesState) {
  mockHolder.client = createIdentitiesClient(state);
  const app = express();
  app.use(express.json());
  app.use('/identity', identityRoutes);
  app.use(errorHandler);
  return app;
}

function login(state: IdentitiesState, email: string, password: string) {
  return request(appWith(state))
    .post('/identity/login')
    .send({ email, password });
}

function refresh(state: IdentitiesState, refreshToken: string) {
  return request(appWith(state)).post('/identity/refresh').send({ refreshToken });
}

function decode(token: string, secret = config.jwtSecret): any {
  return jwt.verify(token, secret);
}

let logSpy: jest.SpyInstance;
let errorSpy: jest.SpyInstance;

beforeAll(() => {
  // `identity.routes.ts` initialises ProofService at import and logs a tick
  // later; keep that and any handler logging out of the test output.
  logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterAll(() => {
  logSpy.mockRestore();
  errorSpy.mockRestore();
});

describe('POST /identity/login issues did (B58)', () => {
  it('signs did and sub with the identity DID in both tokens', async () => {
    const state = makeIdentitiesState([
      makeIdentity({ email: STUB_IDENTITY_EMAIL, password_hash: hash(PASSWORD) }),
    ]);

    const res = await login(state, STUB_IDENTITY_EMAIL, PASSWORD);

    expect(res.status).toBe(200);
    expect(res.body.data.did).toBe(STUB_IDENTITY_DID);

    const access = decode(res.body.data.token);
    expect(access.did).toBe(STUB_IDENTITY_DID);
    expect(access.sub).toBe(STUB_IDENTITY_DID);
    expect(access.type).toBe('kyc');
    expect(access.tokenType).toBe('access');
    expect(access.clientId).toBe('rangkai-client');

    const refreshClaims = decode(res.body.data.refreshToken, config.jwtRefreshSecret);
    expect(refreshClaims.did).toBe(STUB_IDENTITY_DID);
    expect(refreshClaims.tokenType).toBe('refresh');
  });

  it('401s for a wrong password and returns no token', async () => {
    const state = makeIdentitiesState([
      makeIdentity({ password_hash: hash(PASSWORD) }),
    ]);

    const res = await login(state, STUB_IDENTITY_EMAIL, 'not the password');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.data).toBeUndefined();
  });

  it('only looks at KYC identities, so a nostr row with the same email cannot log in', async () => {
    // loginByEmail filters type = 'kyc'. The type check in the table allows
    // nostr; this pins that the service narrows by type rather than trusting
    // the email alone.
    const state = makeIdentitiesState([
      makeIdentity({ type: 'nostr', password_hash: hash(PASSWORD) }),
    ]);

    const res = await login(state, STUB_IDENTITY_EMAIL, PASSWORD);

    expect(res.status).toBe(401);
  });

  it('401s when two KYC rows share the email, because .single() refuses both', async () => {
    // There is no unique index on identities.email (read-back, 9 Dec), so two
    // rows with one address are legal. PostgREST .single() then returns
    // PGRST116, and loginByEmail treats an error as "no identity". This is the
    // fail-closed behaviour; a stub that picked rows[0] would hide it.
    const state = makeIdentitiesState([
      makeIdentity({ password_hash: hash(PASSWORD) }),
      makeIdentity({
        did: 'did:rangkai:00000000-0000-4000-8000-000000000001',
        password_hash: hash(PASSWORD),
      }),
    ]);

    const res = await login(state, STUB_IDENTITY_EMAIL, PASSWORD);

    expect(res.status).toBe(401);
  });

  it('401s for a KYC row with no password_hash', async () => {
    const state = makeIdentitiesState([
      makeIdentity({ password_hash: null }),
    ]);

    const res = await login(state, STUB_IDENTITY_EMAIL, PASSWORD);

    expect(res.status).toBe(401);
  });
});

describe('POST /identity/refresh re-signs did (B58)', () => {
  function refreshTokenFor(claims: Record<string, unknown>): string {
    return jwt.sign(
      { tokenType: 'refresh', type: 'kyc', clientId: 'rangkai-client', ...claims },
      config.jwtRefreshSecret,
      { expiresIn: '1h' }
    );
  }

  it('falls back to sub on a refresh token issued before B58', async () => {
    // The transition case: refresh tokens live for days, so one signed by the
    // old code is still out there with no did. Without the fallback the new
    // access token would carry no did at all and every helper route would 401.
    const state = makeIdentitiesState([makeIdentity()]);

    const res = await refresh(
      state,
      refreshTokenFor({ sub: STUB_IDENTITY_DID })
    );

    expect(res.status).toBe(200);
    const access = decode(res.body.data.token);
    expect(access.did).toBe(STUB_IDENTITY_DID);
    expect(access.sub).toBe(STUB_IDENTITY_DID);
    expect(access.tokenType).toBe('access');
    expect(access.permissions).toEqual([
      'catalog:read',
      'catalog:write',
      'orders:read',
      'orders:write',
    ]);
  });

  it('keeps did when the refresh token already carries it', async () => {
    const state = makeIdentitiesState([makeIdentity()]);

    const res = await refresh(
      state,
      refreshTokenFor({ sub: STUB_IDENTITY_DID, did: STUB_IDENTITY_DID })
    );

    expect(res.status).toBe(200);
    expect(decode(res.body.data.token).did).toBe(STUB_IDENTITY_DID);
  });

  it('404s when the identity behind the refresh token is gone', async () => {
    const state = makeIdentitiesState([]);

    const res = await refresh(state, refreshTokenFor({ sub: STUB_IDENTITY_DID }));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('400s for an access token passed as a refresh token', async () => {
    const state = makeIdentitiesState([makeIdentity()]);
    const access = jwt.sign(
      { sub: STUB_IDENTITY_DID, did: STUB_IDENTITY_DID, tokenType: 'access' },
      config.jwtRefreshSecret,
      { expiresIn: '1h' }
    );

    const res = await refresh(state, access);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('400s for a token that is not valid JSON Web Token at all', async () => {
    const res = await refresh(makeIdentitiesState([makeIdentity()]), 'not.a.jwt');

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/Invalid refresh token/);
  });
});

describe('the identities stub matches the real table (B58)', () => {
  // These do not test the routes; they keep the fixture honest against the
  // read-back, so a later change to the model fails here instead of letting a
  // route test pass on a table the database does not have.
  function insert(state: IdentitiesState, row: Record<string, any>) {
    return createIdentitiesClient(state).from('identities').insert(row);
  }

  it('refuses a DID that does not match the did_format CHECK', async () => {
    const state = makeIdentitiesState();
    const { error } = await insert(state, makeIdentity({ did: 'did:rangkai:not-a-uuid' }));
    expect(error.code).toBe('23514');
    expect(state.identities).toHaveLength(0);
  });

  it('refuses an unknown type or verification status', async () => {
    const state = makeIdentitiesState();
    const badType = await insert(state, makeIdentity({ type: 'vendor' }));
    expect(badType.error.code).toBe('23514');

    const badStatus = await insert(
      state,
      makeIdentity({ verification_status: 'approved' })
    );
    expect(badStatus.error.code).toBe('23514');
    expect(state.identities).toHaveLength(0);
  });

  it('refuses a second row with the same DID', async () => {
    const state = makeIdentitiesState();
    const first = await insert(state, makeIdentity());
    expect(first.error).toBeNull();

    const second = await insert(state, makeIdentity());
    expect(second.error.code).toBe('23505');
    expect(second.error.message).toMatch(/identities_did_key/);
    expect(state.identities).toHaveLength(1);
  });

  it('refuses an insert missing a NOT NULL column', async () => {
    const state = makeIdentitiesState();
    const { client_id: _client_id, ...withoutClient } = makeIdentity();
    const { error } = await insert(state, withoutClient);
    expect(error.code).toBe('23502');
    expect(error.message).toMatch(/client_id/);
  });

  it('rejects a write to a column the real table does not have', () => {
    const state = makeIdentitiesState();
    expect(() => insert(state, makeIdentity({ display_name: 'nope' }))).toThrow(
      /no column "display_name"/
    );
  });

  it('rejects a query on another table, which this fixture does not model', () => {
    const state = makeIdentitiesState();
    expect(() => createIdentitiesClient(state).from('reputations')).toThrow(
      /models only "identities"/
    );
  });
});
