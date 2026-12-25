import {
  POS_PIN_HASH_BYTES,
  POS_PIN_PBKDF2_ITERATIONS,
  POS_PIN_PEPPER_MIN_BYTES,
  POS_PIN_SALT_BYTES,
} from "@avuny/contracts"

const encoder = new TextEncoder()

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null
  }
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a[i]! ^ b[i]!
  }
  return diff === 0
}

function assertPepper(pepper: string): Uint8Array<ArrayBuffer> {
  const encoded = encoder.encode(pepper)
  if (encoded.byteLength < POS_PIN_PEPPER_MIN_BYTES) {
    throw new Error(
      `POS PIN server pepper must be at least ${POS_PIN_PEPPER_MIN_BYTES} bytes`
    )
  }
  return new Uint8Array(encoded)
}

async function derivePinHashBytes(
  pin: string,
  salt: Uint8Array<ArrayBuffer>,
  pepperBytes: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<Uint8Array<ArrayBuffer>> {
  const subtle = globalThis.crypto.subtle
  // Mix the server pepper via HMAC-SHA256 before PBKDF2 so the pepper is never
  // stored alongside the salt or derived key.
  const hmacKey = await subtle.importKey(
    "raw",
    pepperBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  )
  const pepperedPin = await subtle.sign("HMAC", hmacKey, encoder.encode(pin))
  const keyMaterial = await subtle.importKey(
    "raw",
    pepperedPin,
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  )
  const bits = await subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    POS_PIN_HASH_BYTES * 8
  )
  return new Uint8Array(bits)
}

export interface PosPinHashResult {
  hash: string
  salt: string
  iterations: number
}

export interface PosPinHasher {
  hash(pin: string): Promise<PosPinHashResult>
  verify(
    pin: string,
    storedHash: string,
    storedSalt: string,
    iterations: number
  ): Promise<boolean>
}

/**
 * Worker-compatible native WebCrypto PBKDF2-SHA256 PIN hasher (100,000 iterations
 * by default on enroll/change — the Cloudflare Workers `deriveBits` cap, above
 * which the runtime throws NotSupportedError (#2143); 16-byte random salt,
 * >=32-byte server pepper, constant-time comparison). Verification reads the
 * iteration count from the stored credential row so the count can move within
 * the cap without invalidating existing PINs; a stored count above the cap can
 * never verify on the Worker and is rejected here (the service routes it to an
 * administrator reset, not a failed attempt). See docs/memory/decisions.md.
 */
export function createWebCryptoPosPinHasher(
  pepper: string,
  defaultIterations: number = POS_PIN_PBKDF2_ITERATIONS
): PosPinHasher {
  const pepperBytes = assertPepper(pepper)
  if (
    !Number.isInteger(defaultIterations) ||
    defaultIterations <= 0 ||
    defaultIterations > POS_PIN_PBKDF2_ITERATIONS
  ) {
    throw new Error(
      `POS PIN PBKDF2 iterations must be within the Workers cap of ${POS_PIN_PBKDF2_ITERATIONS}`
    )
  }

  return {
    async hash(pin: string): Promise<PosPinHashResult> {
      const salt = new Uint8Array(POS_PIN_SALT_BYTES)
      globalThis.crypto.getRandomValues(salt)
      const derived = await derivePinHashBytes(
        pin,
        salt,
        pepperBytes,
        defaultIterations
      )
      return {
        hash: toHex(derived),
        salt: toHex(salt),
        iterations: defaultIterations,
      }
    },

    async verify(
      pin: string,
      storedHash: string,
      storedSalt: string,
      iterations: number
    ): Promise<boolean> {
      if (
        !Number.isInteger(iterations) ||
        iterations <= 0 ||
        iterations > POS_PIN_PBKDF2_ITERATIONS
      ) {
        return false
      }
      const saltBytes = fromHex(storedSalt)
      const expectedBytes = fromHex(storedHash)
      if (!saltBytes || !expectedBytes) return false
      const derived = await derivePinHashBytes(
        pin,
        saltBytes,
        pepperBytes,
        iterations
      )
      return constantTimeEqual(derived, expectedBytes)
    },
  }
}
