import { secureStore } from '../auth/secure-store';

/**
 * The per-device database encryption key.
 *
 * One key, stored once, used by BOTH SQLite files: the
 * expo-sqlite file (via `PRAGMA key`, see client.ts) and the
 * PowerSync file (via `sqliteOptions.encryptionKey`, see
 * powersync.ts). Same key, same data, no re-encryption on the
 * single-DB migration — the copy in migrate-to-powersync.ts
 * moves rows between two handles already opened with this key.
 *
 * The key is a 256-bit random value, hex-encoded (64 chars),
 * generated once on first run and kept in expo-secure-store
 * (iOS Keychain / Android Keystore). It is per-device, not
 * per-user: signing out deletes the database file, not the key.
 * Never hard-coded, never in the bundle, never logged — the
 * PRAGMA statements below embed it as a SQL blob literal, so
 * never pass them through a SQL logger either.
 *
 * Key rotation is a deliberate future decision, not part of
 * this wiring: rotating means `PRAGMA rekey` on BOTH files
 * plus a SecureStore update, and there is no rotation trigger
 * or UI yet. The Phase 5 device spike must confirm on a real
 * device (i) `crypto.getRandomValues` is available in the
 * shipped Hermes build (guarded here — a missing implementation
 * fails closed instead of generating a weak key), (ii)
 * `PRAGMA key` / `PRAGMA rekey` behave as assumed against the
 * SQLCipher build enabled in app.json.
 */

/** SecureStore item holding the database key. */
export const DB_KEY_SECURESTORE_KEY = 'avuny.db.key';

function secureRandom32(): Uint8Array {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error(
      'DB_KEY_NO_SECURE_RANDOM: crypto.getRandomValues is not available in this runtime — cannot generate a database key without a secure random source',
    );
  }
  return cryptoObj.getRandomValues(new Uint8Array(32));
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** True for a 64-char lowercase hex string (32 raw bytes). */
export function isValidDbKeyHex(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

export interface DbKeyStore {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
}

/**
 * Read the key from SecureStore, generating and storing one on
 * first run. A stored value that is not a valid 64-hex key is a
 * programmer/data error and throws — silently replacing it
 * would orphan every encrypted row.
 */
export async function getOrCreateDbKey(
  store: DbKeyStore = secureStore,
): Promise<string> {
  const existing = await store.get(DB_KEY_SECURESTORE_KEY);
  if (existing !== null) {
    if (!isValidDbKeyHex(existing)) {
      throw new Error(
        'DB_KEY_INVALID: stored database key is not a 64-char hex value — refusing to replace it (replacing would orphan encrypted data)',
      );
    }
    return existing;
  }
  const key = bytesToHex(secureRandom32());
  await store.set(DB_KEY_SECURESTORE_KEY, key);
  return key;
}

/** Memoized per-process: SecureStore is read at most once. */
let cachedKeyPromise: Promise<string> | null = null;

/** The database key for this process (generates on first run). */
export function getDbKey(): Promise<string> {
  if (!cachedKeyPromise) {
    cachedKeyPromise = getOrCreateDbKey();
    cachedKeyPromise.catch(() => {
      // Allow a later retry after a transient SecureStore failure.
      cachedKeyPromise = null;
    });
  }
  return cachedKeyPromise;
}

/**
 * `PRAGMA key` for a raw 256-bit key: the hex blob literal form
 * performs no KDF — the 32 bytes ARE the key. The blob literal
 * also avoids SQL string quoting entirely (the key never contains
 * a quote). Must be the FIRST operation on a newly opened handle.
 */
export function dbKeyPragma(keyHex: string): string {
  if (!isValidDbKeyHex(keyHex)) {
    throw new Error('DB_KEY_INVALID: expected a 64-char hex key');
  }
  return `PRAGMA key = "x'${keyHex}'"`;
}

/** `PRAGMA rekey`: encrypt a plaintext file in place with the key. */
export function dbRekeyPragma(keyHex: string): string {
  if (!isValidDbKeyHex(keyHex)) {
    throw new Error('DB_KEY_INVALID: expected a 64-char hex key');
  }
  return `PRAGMA rekey = "x'${keyHex}'"`;
}
