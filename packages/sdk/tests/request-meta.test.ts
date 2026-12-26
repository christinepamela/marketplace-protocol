/**
 * D48: HttpClient.requestWithMeta() keeps the response envelope.
 *
 * fetch is mocked here, so no API server is needed. The other file in this
 * folder (sdk.test.ts) is an integration suite and needs the API running.
 */

import {
  HttpClient,
  RangkaiSDK,
  RangkaiAuthError,
  RangkaiNetworkError,
  RangkaiNotFoundError,
} from '../src';
import type { ResponseEnvelope } from '../src';

interface MockResponse {
  ok: boolean;
  status: number;
  json: () => Promise<any>;
}

function jsonResponse(body: any, status = 200): MockResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

describe('D48 response envelope', () => {
  const fetchMock = jest.fn();
  const realFetch = (global as any).fetch;

  beforeEach(() => {
    fetchMock.mockReset();
    (global as any).fetch = fetchMock;
  });

  afterAll(() => {
    (global as any).fetch = realFetch;
  });

  function newClient(extra: { timeout?: number } = {}): HttpClient {
    return new HttpClient({
      apiUrl: 'api.example.test',
      token: 'test-token',
      ...extra,
    });
  }

  describe('request() behaves exactly as before', () => {
    it('returns only data from an envelope', async () => {
      const row = { id: 'rfq-1', status: 'open' };
      fetchMock.mockResolvedValue(
        jsonResponse({ success: true, data: row, reused: true })
      );

      const result = await newClient().request({
        method: 'POST',
        path: '/logistics/quote-requests',
      });

      expect(result).toEqual(row);
      expect((result as any).reused).toBeUndefined();
    });

    it('returns a body with no data field as it is', async () => {
      const body = { status: 'healthy', version: '1.0.0' };
      fetchMock.mockResolvedValue(jsonResponse(body));

      const result = await newClient().request({ method: 'GET', path: '/health' });

      expect(result).toEqual(body);
    });

    it('returns null when data is null', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ success: true, data: null }));

      const result = await newClient().request({ method: 'GET', path: '/none' });

      expect(result).toBeNull();
    });

    it('still rejects with RangkaiNetworkError for a JSON null body', async () => {
      // The old line read data.data inside the try, so a null body threw there
      // and was mapped. request() keeps that path.
      fetchMock.mockResolvedValue(jsonResponse(null));

      await expect(
        newClient().request({ method: 'GET', path: '/null-body' })
      ).rejects.toThrow(RangkaiNetworkError);
    });

    it('delegates still return data only through the modules', async () => {
      const sdk = new RangkaiSDK({ apiUrl: 'api.example.test' });
      fetchMock.mockResolvedValue(
        jsonResponse({ success: true, data: { id: 'rfq-2' }, reused: false })
      );

      const result = await sdk.logistics.requestQuote({
        product_id: 'product-1',
        origin_country: 'MY',
        weight_kg: 2,
        dimensions_cm: { length: 30, width: 30, height: 15 },
        incoterm: 'DAP',
      });

      expect(result).toEqual({ id: 'rfq-2' });
    });
  });

  describe('requestWithMeta()', () => {
    it('returns the whole envelope, including reused', async () => {
      const row = { id: 'rfq-1', status: 'open' };
      fetchMock.mockResolvedValue(
        jsonResponse({ success: true, data: row, reused: true })
      );

      const envelope: ResponseEnvelope<{ id: string; status: string }> =
        await newClient().requestWithMeta({
          method: 'POST',
          path: '/logistics/quote-requests',
        });

      expect(envelope).toEqual({ success: true, data: row, reused: true });
      expect(envelope.data).toEqual(row);
      expect(envelope.success).toBe(true);
      expect(envelope.reused).toBe(true);
    });

    it('keeps reused: false beside the data (created, not refreshed)', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ success: true, data: { id: 'rfq-9' }, reused: false })
      );

      const envelope = await newClient().requestWithMeta<{ id: string }>({
        method: 'POST',
        path: '/logistics/quote-requests',
      });

      expect(envelope.reused).toBe(false);
      expect(envelope.data).toEqual({ id: 'rfq-9' });
    });

    it('keeps a null data field and the other envelope fields', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ success: true, data: null, reused: false })
      );

      const envelope = await newClient().requestWithMeta({
        method: 'GET',
        path: '/none',
      });

      expect(envelope).toEqual({ success: true, data: null, reused: false });
    });

    it('wraps a body with no data field as { data: body }', async () => {
      const body = { status: 'healthy', version: '1.0.0' };
      fetchMock.mockResolvedValue(jsonResponse(body));

      const envelope = await newClient().requestWithMeta({
        method: 'GET',
        path: '/health',
      });

      expect(envelope).toEqual({ data: body });
    });

    it('wraps a JSON null body as { data: null }', async () => {
      fetchMock.mockResolvedValue(jsonResponse(null));

      const envelope = await newClient().requestWithMeta({
        method: 'GET',
        path: '/null-body',
      });

      expect(envelope).toEqual({ data: null });
    });

    it('envelope.data equals what request() returns for the same body', async () => {
      const bodies = [
        { success: true, data: [{ id: 'a' }, { id: 'b' }] },
        { success: true, data: { id: 'rfq-1' }, reused: true },
        { success: true, data: null },
        { status: 'healthy' },
        { success: true, data: 'plain string' },
      ];

      for (const body of bodies) {
        fetchMock.mockResolvedValue(jsonResponse(body));
        const client = newClient();
        const options = { method: 'GET' as const, path: '/same-body' };

        const viaRequest = await client.request(options);
        const viaMeta = await client.requestWithMeta(options);

        expect(viaMeta.data).toEqual(viaRequest);
      }
    });

    it('sends the same URL, method, headers and body as request()', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ success: true, data: {} }));
      const client = newClient();

      await client.requestWithMeta({
        method: 'POST',
        path: '/logistics/quote-requests',
        body: { product_id: 'product-1' },
        query: { dry: true, unused: undefined },
        headers: { 'X-Extra': 'yes' },
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(
        'api.example.test/api/v1/logistics/quote-requests?dry=true'
      );
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual({
        'Content-Type': 'application/json',
        'X-Extra': 'yes',
        Authorization: 'Bearer test-token',
      });
      expect(init.body).toBe(JSON.stringify({ product_id: 'product-1' }));
      expect(init.signal).toBeDefined();
    });

    it('maps error responses the same way as request()', async () => {
      const notFoundBody = {
        error: { message: 'Quote request not found', details: { resource: 'Quote request' } },
      };

      fetchMock.mockResolvedValue(jsonResponse(notFoundBody, 404));
      await expect(
        newClient().requestWithMeta({ method: 'GET', path: '/logistics/quote-requests/x' })
      ).rejects.toThrow(RangkaiNotFoundError);

      fetchMock.mockResolvedValue(
        jsonResponse({ error: { message: 'Unauthorized' } }, 401)
      );
      await expect(
        newClient().requestWithMeta({ method: 'POST', path: '/logistics/quote-requests' })
      ).rejects.toThrow(RangkaiAuthError);
    });

    it('maps a failed fetch to RangkaiNetworkError', async () => {
      fetchMock.mockRejectedValue(new TypeError('fetch failed'));

      await expect(
        newClient({ timeout: 50 }).requestWithMeta({ method: 'GET', path: '/offline' })
      ).rejects.toThrow(RangkaiNetworkError);
    });

    it('aborts and maps to RangkaiNetworkError on timeout', async () => {
      fetchMock.mockImplementation((_url: string, init: any) => {
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            const error: any = new Error('The operation was aborted');
            error.name = 'AbortError';
            reject(error);
          });
        });
      });

      await expect(
        newClient({ timeout: 20 }).requestWithMeta({ method: 'GET', path: '/slow' })
      ).rejects.toThrow('Request timeout after 20ms');
    });

    it('is callable from RangkaiSDK and returns the envelope', async () => {
      const sdk = new RangkaiSDK({
        apiUrl: 'api.example.test',
        token: 'test-token',
      });
      fetchMock.mockResolvedValue(
        jsonResponse({ success: true, data: { id: 'rfq-3' }, reused: true })
      );

      const envelope = await sdk.requestWithMeta<{ id: string }>({
        method: 'POST',
        path: '/logistics/quote-requests',
        body: { product_id: 'product-1' },
      });

      expect(envelope.data).toEqual({ id: 'rfq-3' });
      expect(envelope.reused).toBe(true);
      expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer test-token');
    });
  });
});
