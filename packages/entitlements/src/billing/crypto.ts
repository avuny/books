/**
 * Webhook signature helpers shared by the gateway adapters. Web Crypto only, so they run
 * on Workers and in Node. These lived in `fake-gateway.ts`; they are production code and
 * belong in a module no test-only adapter owns.
 */

const hex = (buf: ArrayBuffer) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("")

/** HMAC-SHA-256 over the raw body, hex. */
export async function hmacSha256Hex(
  secret: string,
  data: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  )
  return hex(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data))
  )
}

export const timingSafeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
