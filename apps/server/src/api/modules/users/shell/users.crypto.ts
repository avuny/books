import bcrypt from "bcryptjs"

/**
 * Password hashing (#1641).
 *
 * New hashes use WebCrypto PBKDF2-HMAC-SHA256. The previous implementation was
 * bcryptjs, a pure-JavaScript bcrypt: one compare cost roughly 75 ms of JS CPU
 * at cost 10 (measured on #1641), which is what pushed sign-in over the
 * Workers per-request CPU budget and produced the intermittent 503/1102s.
 * `crypto.subtle.deriveBits` is native, so the same work no longer runs as a
 * JS loop inside the request.
 *
 * Iteration count: Cloudflare Workers caps PBKDF2 at 100,000 iterations —
 * deriveBits above that throws NotSupportedError — so 100,000 is the platform
 * maximum, not a chosen weakening. The stored format carries the iteration
 * count, so it can be raised later (with rehash on sign-in) if the cap moves.
 *
 * Stored format: `pbkdf2-sha256$<iterations>$<base64 salt>$<base64 derived key>`
 * with a random 16-byte salt and a 32-byte derived key.
 *
 * Legacy bcrypt hashes still verify (see verifyPassword) and are flagged by
 * needsRehash, so the existing best-effort rehash on sign-in migrates each
 * account to PBKDF2 on its first successful sign-in. No password reset and no
 * schema change: the column already stores an opaque hash string.
 *
 * Rollback is a forward fix, not a revert (#1845): once an account has
 * migrated, reverting to bcrypt-only verification locks it out — bcryptjs
 * returns false for a `pbkdf2-sha256$...` string rather than throwing, so it
 * is a silent sign-in failure, not an error page. Any rollback after this
 * ships must keep PBKDF2 verification; see docs/ops/release-readiness.md.
 */
export const PBKDF2_ITERATIONS = 100_000

const PBKDF2_PREFIX = "pbkdf2-sha256"
const SALT_BYTES = 16
const KEY_BYTES = 32

/**
 * Dummy hash for the compare on an unknown identifier (#1641).
 *
 * It has to cost the same as a real verify, so it is a PBKDF2 hash at the
 * current iteration count. It is a constant rather than a hash generated at
 * boot on purpose: generating one costs a whole hash inside the first request
 * of every isolate, which is the budget this is trying to protect. The
 * plaintext is a throwaway string; nothing ever compares equal to it.
 */
const DUMMY_HASH =
  "pbkdf2-sha256$100000$AAECAwQFBgcICQoLDA0ODw==$NFnIw275zEeCqMVHF/vvImWibJUXR8QyVx5Kiz95k94="

/** The dummy hash the unknown-identifier compare runs against. */
export function dummyHashFor(): string {
  return DUMMY_HASH
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const binary = atob(value)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

async function deriveKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  )
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    keyMaterial,
    KEY_BYTES * 8
  )
  return new Uint8Array(bits)
}

/** Constant-time equality for equal-length byte arrays. */
function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!
  return diff === 0
}

interface ParsedPbkdf2Hash {
  iterations: number
  salt: Uint8Array<ArrayBuffer>
  derivedKey: Uint8Array
}

/**
 * Parse a stored PBKDF2 hash, or null when the value is not one this module
 * could have written. The iteration count is bounded to the platform cap: a
 * stored value claiming more could never verify on Workers (deriveBits
 * throws), and an unbounded count would let a tampered row turn one sign-in
 * into unbounded CPU. Malformed values fail closed in verifyPassword.
 */
function parsePbkdf2Hash(hash: string): ParsedPbkdf2Hash | null {
  const parts = hash.split("$")
  if (parts.length !== 4 || parts[0] !== PBKDF2_PREFIX) return null
  const iterations = Number(parts[1])
  if (
    !Number.isInteger(iterations) ||
    iterations < 1 ||
    iterations > PBKDF2_ITERATIONS
  ) {
    return null
  }
  const salt = base64ToBytes(parts[2]!)
  const derivedKey = base64ToBytes(parts[3]!)
  if (!salt || salt.length === 0) return null
  if (!derivedKey || derivedKey.length !== KEY_BYTES) return null
  return { iterations, salt, derivedKey }
}

function isBcryptHash(hash: string): boolean {
  return /^\$2[abxy]\$\d{2}\$/.test(hash)
}

/**
 * Hash a password for storage: PBKDF2-HMAC-SHA256 at the platform-maximum
 * iteration count, with a fresh random salt (#1641).
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const derivedKey = await deriveKey(password, salt, PBKDF2_ITERATIONS)
  return [
    PBKDF2_PREFIX,
    String(PBKDF2_ITERATIONS),
    bytesToBase64(salt),
    bytesToBase64(derivedKey),
  ].join("$")
}

/**
 * Compare a password against a stored hash. PBKDF2 hashes verify natively;
 * legacy bcrypt hashes verify through bcryptjs so existing accounts keep
 * signing in until the sign-in rehash migrates them. Anything else — a
 * malformed or tampered stored value — fails closed instead of throwing.
 */
export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  if (hash.startsWith(`${PBKDF2_PREFIX}$`)) {
    const parsed = parsePbkdf2Hash(hash)
    if (!parsed) return false
    const derivedKey = await deriveKey(password, parsed.salt, parsed.iterations)
    return timingSafeEqual(derivedKey, parsed.derivedKey)
  }
  if (isBcryptHash(hash)) return bcrypt.compare(password, hash)
  return false
}

/**
 * Dummy password compare to maintain constant response timing when an
 * identifier does not exist. Runs the same PBKDF2 work as a real verify, so
 * the missing-account answer is neither cheaper nor more expensive (#1641).
 */
export async function verifyDummyPassword(password: string): Promise<boolean> {
  return verifyPassword(password, DUMMY_HASH)
}

/**
 * True when a stored hash should be replaced on the next successful sign-in:
 * any legacy bcrypt hash (the migration path off pure-JS bcrypt, whatever its
 * cost), or a PBKDF2 hash below the current iteration count. A current
 * PBKDF2 hash and unrecognised values are not flagged — the latter cannot
 * verify anyway, so there is no sign-in to rehash on.
 */
export function needsRehash(hash: string): boolean {
  if (isBcryptHash(hash)) return true
  const parsed = parsePbkdf2Hash(hash)
  return parsed ? parsed.iterations < PBKDF2_ITERATIONS : false
}
