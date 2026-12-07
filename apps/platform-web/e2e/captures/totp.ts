import { createHmac } from "node:crypto"

/**
 * A 6-digit TOTP code for the current step, so the capture can pass the admin's second factor.
 *
 * Same algorithm as `apps/platform-server/src/api/modules/platform-auth/platform-auth.crypto.ts`
 * (HMAC-SHA1, 30-second step, 6 digits, base32 secret): that file is the source of truth, and the
 * server accepts the current step plus one either side.
 */
const PERIOD_SECONDS = 30
const DIGITS = 6
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

const base32Decode = (encoded: string): Buffer => {
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const char of encoded.replace(/=+$/, "").toUpperCase()) {
    const index = ALPHABET.indexOf(char)
    if (index === -1) throw new Error(`invalid base32 character: ${char}`)
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

export const totpCode = (
  secretBase32: string,
  forTime: number = Date.now()
): string => {
  const counter = Math.floor(forTime / 1000 / PERIOD_SECONDS)
  const counterBytes = Buffer.alloc(8)
  counterBytes.writeBigUInt64BE(BigInt(counter))
  const digest = createHmac("sha1", base32Decode(secretBase32))
    .update(counterBytes)
    .digest()
  const offset = digest[digest.length - 1]! & 0x0f
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    (digest[offset + 1]! << 16) |
    (digest[offset + 2]! << 8) |
    digest[offset + 3]!
  return (binary % 10 ** DIGITS).toString().padStart(DIGITS, "0")
}
