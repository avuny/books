import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';

const mockGetToken = vi.hoisted(() => vi.fn());

vi.mock('@powersync/react-native', () => {
  class FakePowerSyncDatabase {
    connect = vi.fn().mockResolvedValue(undefined);
    disconnect = vi.fn().mockResolvedValue(undefined);
    init = vi.fn().mockResolvedValue(undefined);
    getAll = vi.fn().mockResolvedValue([]);
    getOptional = vi.fn().mockResolvedValue(null);
    execute = vi.fn().mockResolvedValue({ rowsAffected: 0, rows: [] });
    constructor(public options: unknown) {}
  }
  return { PowerSyncDatabase: FakePowerSyncDatabase };
});

vi.mock('@powersync/drizzle-driver', () => ({
  DrizzleAppSchema: class {
    constructor(public schema: unknown) {}
  },
}));

vi.mock('../db/client', () => ({
  EXPO_DB_FILENAME: 'avuny-books.db',
  POWER_SYNC_DB_FILENAME: 'avuny-books-powersync.db',
  getPowerSyncDrizzleDb: vi.fn(() => ({ __fakePowerSyncDrizzle: true })),
  registerPowerSyncDrizzleDb: vi.fn(),
}));

vi.mock('../../api/sync', () => ({
  syncApi: { getPowerSyncToken: mockGetToken },
}));

vi.mock('../../api/client', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(
      method: string,
      path: string,
      status: number,
    ) {
      super(`${method} ${path} failed with ${status}`);
      this.name = 'ApiError';
      this.status = status;
    }
  },
}));

import { ApiError } from '../../api/client';
import {
  connectPowerSyncWithServer,
  createPowerSyncDatabase,
  powerSyncDb,
} from './powersync';

const ORG = 'org-1';

function tokenResponse(token: string, endpoint: string | null = 'https://ps.example') {
  return {
    token,
    endpoint,
    expiresAt: new Date(Date.now() + 900_000).toISOString(),
    streams: ['sync_reference'],
  };
}

function fetchCredentialsOfLastConnect() {
  const connect = powerSyncDb.connect as unknown as Mock;
  expect(connect).toHaveBeenCalledTimes(1);
  return connect.mock.calls[0][0].fetchCredentials as () => Promise<{
    endpoint: string;
    token: string;
  }>;
}

describe('connectPowerSyncWithServer — token refresh (Phase 1c)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('mints a fresh token on every fetchCredentials call (token-1 then token-2)', async () => {
    mockGetToken
      .mockResolvedValueOnce(tokenResponse('token-1'))
      .mockResolvedValueOnce(tokenResponse('token-2'))
      .mockResolvedValueOnce(tokenResponse('token-3'));

    const result = await connectPowerSyncWithServer(ORG);
    expect(result).toEqual({ connected: true, streams: ['sync_reference'] });
    expect(mockGetToken).toHaveBeenCalledTimes(1);

    const fetchCredentials = fetchCredentialsOfLastConnect();
    // First SDK refresh: must re-mint, not replay the connect-time token.
    await expect(fetchCredentials()).resolves.toEqual({
      endpoint: 'https://ps.example',
      token: 'token-2',
    });
    // Second SDK refresh: mints again.
    await expect(fetchCredentials()).resolves.toEqual({
      endpoint: 'https://ps.example',
      token: 'token-3',
    });
    expect(mockGetToken).toHaveBeenCalledTimes(3);
    expect(mockGetToken).toHaveBeenCalledWith(ORG);
  });

  it('a fresh mint follows expiry without an app restart (mocked clock)', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    mockGetToken
      .mockResolvedValueOnce(tokenResponse('token-1'))
      // Token-1 expires at 10:15; the SDK asks again after expiry.
      .mockResolvedValueOnce(tokenResponse('token-2'));

    await connectPowerSyncWithServer(ORG);
    const fetchCredentials = fetchCredentialsOfLastConnect();

    // Advance past the 15-minute token TTL, then let the SDK refresh.
    vi.setSystemTime(new Date('2026-12-01T10:16:00Z'));
    await expect(fetchCredentials()).resolves.toEqual({
      endpoint: 'https://ps.example',
      token: 'token-2',
    });
    expect(mockGetToken).toHaveBeenCalledTimes(2);
  });

  it('returns not-configured when the token endpoint 503s at connect time', async () => {
    mockGetToken.mockRejectedValueOnce(
      new ApiError('GET', '/sync/powersync/token', 503),
    );
    await expect(connectPowerSyncWithServer(ORG)).resolves.toEqual({
      connected: false,
      reason: 'not-configured',
    });
    expect(powerSyncDb.connect).not.toHaveBeenCalled();
  });

  it('throws on 401/403 from the token endpoint mid-session (SDK retries; never a stale token)', async () => {
    mockGetToken
      .mockResolvedValueOnce(tokenResponse('token-1'))
      .mockRejectedValueOnce(
        new ApiError('GET', '/sync/powersync/token', 401),
      );
    await connectPowerSyncWithServer(ORG);
    const fetchCredentials = fetchCredentialsOfLastConnect();
    await expect(fetchCredentials()).rejects.toBeInstanceOf(ApiError);
  });

  it('throws (no silent downgrade) when the token endpoint 503s mid-session', async () => {
    mockGetToken
      .mockResolvedValueOnce(tokenResponse('token-1'))
      .mockRejectedValueOnce(
        new ApiError('GET', '/sync/powersync/token', 503),
      );
    await connectPowerSyncWithServer(ORG);
    const fetchCredentials = fetchCredentialsOfLastConnect();
    await expect(fetchCredentials()).rejects.toThrow(
      'POWERSYNC_NOT_CONFIGURED',
    );
  });

  it('returns no-endpoint when the token carries no endpoint and no env fallback exists', async () => {
    mockGetToken.mockResolvedValueOnce(tokenResponse('token-1', null));
    delete process.env.EXPO_PUBLIC_POWERSYNC_URL;
    await expect(connectPowerSyncWithServer(ORG)).resolves.toEqual({
      connected: false,
      reason: 'no-endpoint',
    });
  });

  it('createPowerSyncDatabase passes the encryption key through to sqliteOptions', () => {
    const keyed = createPowerSyncDatabase('secret-key');
    const options = (
      keyed as unknown as {
        options: { database: { sqliteOptions?: { encryptionKey?: string } } };
      }
    ).options;
    expect(options.database.sqliteOptions?.encryptionKey).toBe('secret-key');

    const unkeyed = createPowerSyncDatabase();
    const unkeyedOptions = (
      unkeyed as unknown as {
        options: { database: { sqliteOptions?: { encryptionKey?: string } } };
      }
    ).options;
    expect(unkeyedOptions.database.sqliteOptions).toBeUndefined();
  });
});
