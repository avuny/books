/**
 * ApiError parsing: the client reads the server's error body (domain
 * code + localised reason, or the 422 validation issue list) instead
 * of throwing the status alone, and a malformed success body is an
 * ApiError — never a transport failure.
 *
 * `client.ts` throws at import when EXPO_PUBLIC_API_URL is unset, so
 * the env var is set before the dynamic import below.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.EXPO_PUBLIC_API_URL = 'http://localhost:3000/api';

const { ApiError, apiClient } = await import('../client');

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function brokenJsonResponse(status: number) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      throw new SyntaxError('Unexpected token');
    },
  } as unknown as Response;
}

describe('apiClient / ApiError', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the parsed body on success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(200, { success: true, data: { id: '1' } }),
      ),
    );
    await expect(apiClient.get('/organizations/x/items')).resolves.toEqual({
      success: true,
      data: { id: '1' },
    });
  });

  it('carries the server domain error code and reason', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(409, {
          success: false,
          code: 'CUSTOMER_PAYMENT_EXCEEDS_OUTSTANDING',
          message: 'The payment is more than the invoice balance.',
          type: 'domain',
        }),
      ),
    );
    const error = await apiClient
      .post('/organizations/x/customer-payments', {})
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) return;
    expect(error.status).toBe(409);
    expect(error.code).toBe('CUSTOMER_PAYMENT_EXCEEDS_OUTSTANDING');
    expect(error.serverMessage).toBe(
      'The payment is more than the invoice balance.',
    );
    expect(error.message).toBe('The payment is more than the invoice balance.');
  });

  it('carries the per-field issues of a 422 validation error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(422, {
          success: false,
          type: 'validation',
          code: 'VALIDATION_ERROR',
          message: 'Invalid request data',
          errors: [
            { path: ['lines', 0, 'orderedQty'], code: 'invalid_string', message: 'Invalid quantity' },
            { path: ['orderDate'], code: 'invalid_string', message: 'Use YYYY-MM-DD' },
          ],
        }),
      ),
    );
    const error = await apiClient
      .post('/organizations/x/sales-orders', {})
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) return;
    expect(error.status).toBe(422);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.validationErrors).toEqual([
      { path: ['lines', 0, 'orderedQty'], code: 'invalid_string', message: 'Invalid quantity' },
      { path: ['orderDate'], code: 'invalid_string', message: 'Use YYYY-MM-DD' },
    ]);
  });

  it('falls back to the technical message on a non-JSON error body', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => brokenJsonResponse(500)));
    const error = await apiClient
      .get('/organizations/x/items')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) return;
    expect(error.status).toBe(500);
    expect(error.code).toBeNull();
    expect(error.serverMessage).toBeNull();
    expect(error.message).toBe('GET /organizations/x/items failed with 500');
  });

  it('does not wrap a network failure in ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Network request failed');
      }),
    );
    const error = await apiClient
      .get('/organizations/x/items')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TypeError);
    expect(error).not.toBeInstanceOf(ApiError);
  });

  it('treats a malformed success body as a server answer, not a transport failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => brokenJsonResponse(201)));
    const error = await apiClient
      .post('/organizations/x/customer-payments', {})
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) return;
    expect(error.status).toBe(201);
    expect(error.code).toBe('INVALID_RESPONSE');
  });
});
