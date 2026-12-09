/**
 * B58: an in-memory `identities` table for the login and refresh routes.
 *
 * `identity.routes.ts` builds its services from a module-level Supabase client
 * (`createClient(config.supabaseUrl, config.supabaseServiceKey)`), not from
 * `req.supabase`, so the route tests cannot inject a client the way the order
 * and dispute routes do. The test mocks `@supabase/supabase-js` and hands every
 * `createClient()` call a small wrapper over the state below. Test only: no
 * production code changes, no network, no key, no writes.
 *
 * The table is modelled from Pam's `information_schema` read-back in the
 * channel on 9 December 2026 (S46):
 *
 *   columns (14, in ordinal order): id, did, type, client_id,
 *     verification_status, public_profile, contact_info, metadata, created_at,
 *     updated_at, password_hash, email, public_key, signing_strategy
 *   NOT NULL: id, did, type, client_id, verification_status, public_profile,
 *     metadata, created_at, updated_at
 *   defaults: id uuid_generate_v4(), metadata '{}', created_at/updated_at now(),
 *     signing_strategy 'single_key'
 *   keys: identities_pkey PRIMARY KEY (id), identities_did_key UNIQUE (did)
 *   errors: did_format CHECK (did ~ '^did:rangkai:[a-f0-9-]{36}$'),
 *     identities_type_check (kyc, nostr, anonymous),
 *     identities_verification_status_check (pending, verified, rejected,
 *     suspended, banned, inactive)
 *   foreign keys: none on this table
 *
 * Two facts the model keeps on purpose, because the service depends on them:
 *
 * - there is no unique index on `email`, so two KYC rows with the same address
 *   are legal; `loginByEmail` asks for `.single()` and PostgREST refuses a
 *   result of more than one row, so such a login fails closed (401) rather
 *   than picking one. `.single()` here returns PGRST116 for zero or many rows,
 *   which is what `getIdentityByDID` keys on.
 * - `password_hash` is nullable: an identity registered without a password
 *   logs in with nothing.
 *
 * Postgres error codes are reproduced: 23502 NOT NULL, 23514 CHECK, 23505
 * unique. A query on a column or table this stub does not model throws, which
 * is louder than PostgREST's 42703 and is meant to fail the test, not the row.
 *
 * Path: src/api/__fixtures__/fake-identities.ts
 */

import { randomUUID } from 'crypto';

export type Row = Record<string, any>;

const NOT_FOUND = { data: null, error: { code: 'PGRST116', message: 'no rows' } };

/** Pam's read-back, column for column, in ordinal order. */
export const IDENTITIES_COLUMNS: readonly string[] = [
  'id',
  'did',
  'type',
  'client_id',
  'verification_status',
  'public_profile',
  'contact_info',
  'metadata',
  'created_at',
  'updated_at',
  'password_hash',
  'email',
  'public_key',
  'signing_strategy',
];

/** NOT NULL columns that also have a database default; an insert may omit them. */
const DEFAULTS: Row = {
  metadata: {},
  signing_strategy: 'single_key',
};

const NOT_NULL = [
  'id',
  'did',
  'type',
  'client_id',
  'verification_status',
  'public_profile',
  'metadata',
  'created_at',
  'updated_at',
];

/** The DID format CHECK is a regex, so it is enforced separately. */
const DID_FORMAT = /^did:rangkai:[a-f0-9-]{36}$/;

const CHECKS: Record<string, string[]> = {
  type: ['kyc', 'nostr', 'anonymous'],
  verification_status: [
    'pending',
    'verified',
    'rejected',
    'suspended',
    'banned',
    'inactive',
  ],
};

const UNIQUE = ['did'];

export interface IdentitiesState {
  identities: Row[];
}

export function makeIdentitiesState(rows: Row[] = []): IdentitiesState {
  return { identities: rows };
}

/** A real DID: the read-back's CHECK wants `did:rangkai:` + 36 hex/hyphen chars. */
export const STUB_IDENTITY_DID = 'did:rangkai:8f14e45f-ceea-467f-a1d1-3a4b1c7f0e11';
export const STUB_IDENTITY_EMAIL = 'vendor@example.test';

/** A row with all 14 real columns, and a password hash only when given one. */
export function makeIdentity(overrides: Row = {}): Row {
  return {
    id: randomUUID(),
    did: STUB_IDENTITY_DID,
    type: 'kyc',
    client_id: 'rangkai-client',
    verification_status: 'verified',
    public_profile: {
      displayName: 'SatsFleet Trading',
      country: 'MY',
      businessType: 'trader',
      verified: true,
    },
    contact_info: { email: STUB_IDENTITY_EMAIL },
    metadata: {},
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
    password_hash: null,
    email: STUB_IDENTITY_EMAIL,
    public_key: null,
    signing_strategy: 'single_key',
    ...overrides,
  };
}

function assertColumns(row: Row): void {
  for (const key of Object.keys(row)) {
    if (!IDENTITIES_COLUMNS.includes(key)) {
      throw new Error(
        `stub: identities has no column "${key}"; ` +
          `PostgREST would reject this write (42703)`
      );
    }
  }
}

/** Minimal stand-in for the Supabase query builder, for this one table. */
export class IdentitiesQuery implements PromiseLike<{ data: any; error: any }> {
  private filters: Array<(row: Row) => boolean> = [];
  private mode: 'select' | 'insert' | 'update' = 'select';
  private payload: Row | null = null;
  private wantSingle = false;

  constructor(private store: Row[]) {}

  private checkColumn(method: string, column: string): void {
    if (!IDENTITIES_COLUMNS.includes(column)) {
      throw new Error(
        `stub: identities has no column "${column}" (${method}); ` +
          `PostgREST would reject this query (42703)`
      );
    }
  }

  private checkPayload(payload: Row): void {
    assertColumns(payload);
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

  private insertRow(): { data: any; error: any } {
    const now = new Date().toISOString();
    // Column defaults, applied before NOT NULL, as Postgres does.
    const row: Row = {
      id: randomUUID(),
      metadata: {},
      created_at: now,
      updated_at: now,
      signing_strategy: 'single_key',
      ...(this.payload || {}),
    };

    for (const column of NOT_NULL) {
      if (row[column] === undefined || row[column] === null) {
        return {
          data: null,
          error: {
            code: '23502',
            message: `null value in column "${column}" of relation "identities" ` +
              `violates not-null constraint`,
          },
        };
      }
    }

    if (typeof row.did === 'string' && !DID_FORMAT.test(row.did)) {
      return {
        data: null,
        error: {
          code: '23514',
          message:
            'new row for relation "identities" violates check constraint ' +
            `"did_format": "${row.did}"`,
        },
      };
    }

    for (const column of Object.keys(CHECKS)) {
      const value = row[column];
      if (value !== undefined && value !== null && !CHECKS[column].includes(String(value))) {
        return {
          data: null,
          error: {
            code: '23514',
            message:
              'new row for relation "identities" violates check constraint on ' +
              `${column}: "${value}"`,
          },
        };
      }
    }

    if (this.store.some(existing => existing.id === row.id)) {
      return {
        data: null,
        error: {
          code: '23505',
          message:
            'duplicate key value violates unique constraint "identities_pkey"',
        },
      };
    }

    for (const column of UNIQUE) {
      if (this.store.some(existing => existing[column] === row[column])) {
        return {
          data: null,
          error: {
            code: '23505',
            message:
              `duplicate key value violates unique constraint ` +
              `"identities_${column}_key"`,
          },
        };
      }
    }

    this.store.push(row);
    return { data: this.wantSingle ? row : [row], error: null };
  }

  private execute(): { data: any; error: any } {
    if (this.mode === 'insert') {
      return this.insertRow();
    }

    const rows = this.store.filter(row => this.filters.every(fn => fn(row)));

    if (this.mode === 'update') {
      rows.forEach(row => Object.assign(row, this.payload));
      if (this.wantSingle) {
        return rows.length === 1
          ? { data: rows[0], error: null }
          : NOT_FOUND;
      }
      return { data: rows, error: null };
    }

    if (this.wantSingle) {
      // PostgREST's `.single()` wants exactly one row: 0 or many is PGRST116,
      // which `getIdentityByDID` reads as "not found" and `loginByEmail` as
      // "no usable identity".
      return rows.length === 1 ? { data: rows[0], error: null } : NOT_FOUND;
    }

    return { data: rows, error: null };
  }

  then<TResult1 = { data: any; error: any }, TResult2 = never>(
    onfulfilled?:
      | ((value: { data: any; error: any }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }
}

/**
 * The client handed to `createClient()` in the route module. Only `identities`
 * exists here; any other table is a test bug and throws.
 */
export function createIdentitiesClient(state: IdentitiesState) {
  return {
    from(table: string): IdentitiesQuery {
      if (table !== 'identities') {
        throw new Error(
          `stub: this fixture models only "identities", not "${table}"; ` +
            `add the table (with a read-back) before driving this path`
        );
      }
      return new IdentitiesQuery(state.identities);
    },
    rpc(name: string): never {
      throw new Error(
        `stub: the identity routes call no database function, so "${name}" ` +
          `is not modelled`
      );
    },
  };
}
