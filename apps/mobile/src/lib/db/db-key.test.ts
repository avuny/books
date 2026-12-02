import { describe, expect, it, vi } from 'vitest';

// The real secure-store pulls in expo-secure-store → react-native
// (Flow source), which vitest cannot parse. The codebase pattern
// is to mock native modules per test file (see client.test.ts).
const mockSecureStore = vi.hoisted(() => {
  let value: string | null = null;
  return {
    reset: (next: string | null = null) => {
      value = next;
    },
    value: () => value,
    get: async () => value,
    set: async (_key: string, next: string) => {
      value = next;
    },
    remove: async () => {
      value = null;
    },
  };
});

vi.mock('../auth/secure-store', () => ({
  secureStore: mockSecureStore,
}));

import {
  bytesToHex,
  dbKeyPragma,
  dbRekeyPragma,
  DB_KEY_SECURESTORE_KEY,
  getDbKey,
  getOrCreateDbKey,
  isValidDbKeyHex,
} from './db-key';

function fakeStore(initial: string | null = null) {
  let value = initial;
  return {
    value: () => value,
    get: async () => value,
    set: async (_key: string, next: string) => {
      value = next;
    },
  };
}

describe('db-key', () => {
  it('generates a 64-hex key on first run and stores it under the fixed SecureStore key', async () => {
    const store = fakeStore(null);
    const key = await getOrCreateDbKey(store);
    expect(isValidDbKeyHex(key)).toBe(true);
    expect(store.value()).toBe(key);
  });

  it('returns the stored key on later runs without regenerating', async () => {
    const stored = 'a'.repeat(64);
    const store = fakeStore(stored);
    await expect(getOrCreateDbKey(store)).resolves.toBe(stored);
    expect(store.value()).toBe(stored);
  });

  it('refuses a stored value that is not a valid 64-hex key instead of silently replacing it', async () => {
    const store = fakeStore('not-a-key');
    await expect(getOrCreateDbKey(store)).rejects.toThrow('DB_KEY_INVALID');
  });

  it('two generated keys differ', async () => {
    const first = await getOrCreateDbKey(fakeStore(null));
    const second = await getOrCreateDbKey(fakeStore(null));
    expect(first).not.toBe(second);
  });

  it('bytesToHex encodes 32 bytes as 64 lowercase hex chars', () => {
    expect(bytesToHex(new Uint8Array([0, 15, 255]))).toBe('000fff');
    expect(bytesToHex(new Uint8Array(32))).toHaveLength(64);
  });

  it('isValidDbKeyHex accepts only 64 lowercase hex chars', () => {
    expect(isValidDbKeyHex('a'.repeat(64))).toBe(true);
    expect(isValidDbKeyHex('A'.repeat(64))).toBe(false);
    expect(isValidDbKeyHex('a'.repeat(63))).toBe(false);
    expect(isValidDbKeyHex('a'.repeat(65))).toBe(false);
    expect(isValidDbKeyHex('g'.repeat(64))).toBe(false);
    expect(isValidDbKeyHex(null)).toBe(false);
    expect(isValidDbKeyHex(42)).toBe(false);
  });

  it('dbKeyPragma / dbRekeyPragma emit the hex blob literal form (no KDF, no quoting)', () => {
    const key = 'ab'.repeat(32);
    expect(dbKeyPragma(key)).toBe(`PRAGMA key = "x'${key}'"`);
    expect(dbRekeyPragma(key)).toBe(`PRAGMA rekey = "x'${key}'"`);
    expect(() => dbKeyPragma('short')).toThrow('DB_KEY_INVALID');
    expect(() => dbRekeyPragma('short')).toThrow('DB_KEY_INVALID');
  });

  it('the SecureStore key name is stable', () => {
    expect(DB_KEY_SECURESTORE_KEY).toBe('avuny.db.key');
  });

  it('getDbKey uses the default SecureStore and memoizes within a process', async () => {
    mockSecureStore.reset(null);
    const first = await getDbKey();
    expect(isValidDbKeyHex(first)).toBe(true);
    expect(mockSecureStore.value()).toBe(first);
    // Second call does not touch the store again.
    await expect(getDbKey()).resolves.toBe(first);
  });
});
