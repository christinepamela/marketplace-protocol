/**
 * B58: a login token carries the identity's DID in `did`.
 *
 * Before this item the five sign sites in `identity.routes.ts` signed `sub`,
 * `type`, `clientId`, `tokenType` and `permissions` and no `did`, while
 * `getUserDid` read only `req.user.did`. A real login token was therefore
 * refused with 401 on every route that uses the shared helper (disputes,
 * governance, ratings); orders, logistics and bitcoin had private copies that
 * read `did || sub` and worked. The fix puts the DID in `did` at every sign
 * site and makes `getUserDid` fall back to `sub` for tokens issued before the
 * change (access tokens are short-lived).
 *
 * What this file proves: the helper's four cases, and that each of the five
 * `jwt.sign` calls carries the claim (a static check - the claims are built
 * inline in the route, so there is no unit to call). The behaviour of a real
 * token is driven end to end in `dispute-errors.test.ts`, whose D70 test that
 * pinned the 401 now pins the fallback, and in `identity-routes-did.test.ts`
 * for login and refresh.
 */

import type { Request } from 'express';
import { readFileSync } from 'fs';
import path from 'path';
import { getUserDid } from '../core/utils';
import { UnauthorizedError } from '../core/errors';

const IDENTITY = 'did:rangkai:8f14e45f-ceea-467f-a1d1-3a4b1c7f0e11';

/** A request with only the decoded token attached, which is all the helper reads. */
function reqWith(user: unknown): Request {
  return { user } as unknown as Request;
}

const ROUTES_DIR = path.join(__dirname, '..', 'routes');
const CORE_DIR = path.join(__dirname, '..', 'core');

function source(file: string, dir = ROUTES_DIR): string {
  return readFileSync(path.join(dir, file), 'utf8');
}

describe('getUserDid (B58)', () => {
  it('returns the did claim', () => {
    expect(getUserDid(reqWith({ sub: IDENTITY, did: IDENTITY }))).toBe(IDENTITY);
  });

  it('falls back to sub on a token issued before did was signed', () => {
    // This is the transition case: `identity.routes.ts` used to sign only
    // `sub`, and an access token lives for hours after a deploy.
    expect(getUserDid(reqWith({ sub: IDENTITY }))).toBe(IDENTITY);
  });

  it('refuses a token that carries neither claim', () => {
    expect(() => getUserDid(reqWith({ type: 'kyc' }))).toThrow(UnauthorizedError);
    expect(() => getUserDid(reqWith({ type: 'kyc' }))).toThrow(/User DID not found/);
  });

  it('refuses a request with no authenticated user at all', () => {
    expect(() => getUserDid(reqWith(undefined))).toThrow(/User DID not found/);
  });
});

describe('identity.routes.ts signs the did claim (B58)', () => {
  it('puts did in all five tokens it signs', () => {
    const parts = source('identity.routes.ts').split('jwt.sign(');

    // split returns one leading chunk plus one chunk per call.
    expect(parts).toHaveLength(6);

    for (const part of parts.slice(1)) {
      const end = part.indexOf('config.jwt');
      expect(end).toBeGreaterThan(0);
      const claims = part.slice(0, end);
      expect(claims).toMatch(/\bdid:\s/);
      expect(claims).toMatch(/sub:/);
    }
  });

  it('re-signs did on refresh, from the old token or from sub', () => {
    // A refresh token issued before B58 has no `did`, so the new access token
    // must fall back to `sub` when it signs - otherwise the fix would stop
    // working at the first refresh.
    expect(source('identity.routes.ts')).toMatch(
      /did: payload\.did \?\? payload\.sub/
    );
  });
});

describe('the private getUserDid copies are gone (B58)', () => {
  for (const file of [
    'order.routes.ts',
    'logistics.routes.ts',
    'bitcoin.routes.ts',
  ]) {
    it(`${file} uses the shared helper`, () => {
      const text = source(file);
      expect(text).not.toMatch(/function getUserDid/);
      expect(text).toMatch(/import \{ getUserDid \} from '\.\.\/core\/utils';/);
    });
  }

  it('keeps the shared helper in one place', () => {
    const utils = source('utils.ts', CORE_DIR);
    const definitions = utils.match(/export function getUserDid\(/g) || [];
    expect(definitions).toHaveLength(1);
  });
});
