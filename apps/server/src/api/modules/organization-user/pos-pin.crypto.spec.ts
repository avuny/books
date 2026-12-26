import { describe, expect, it } from "vitest"
import { POS_PIN_HASH_BYTES, POS_PIN_SALT_BYTES } from "@avuny/contracts"
import { createWebCryptoPosPinHasher } from "./pos-pin.crypto.js"

const TEST_PEPPER = "0123456789abcdef0123456789abcdef" // 32 bytes
const OTHER_PEPPER = "fedcba9876543210fedcba9876543210"

describe("createWebCryptoPosPinHasher", () => {
  it("rejects peppers shorter than 32 bytes", () => {
    expect(() => createWebCryptoPosPinHasher("too-short")).toThrow()
  })

  it("hashes with PBKDF2-SHA256 (100k iterations, the Workers cap, 16-byte random salt) and verifies in constant time", async () => {
    const hasher = createWebCryptoPosPinHasher(TEST_PEPPER)
    const first = await hasher.hash("1234")
    const second = await hasher.hash("1234")

    expect(first.salt).toHaveLength(POS_PIN_SALT_BYTES * 2)
    expect(first.hash).toHaveLength(POS_PIN_HASH_BYTES * 2)
    expect(first.iterations).toBe(100_000)
    expect(first.salt).not.toBe(second.salt)
    expect(first.hash).not.toBe(second.hash)

    expect(
      await hasher.verify("1234", first.hash, first.salt, first.iterations)
    ).toBe(true)
    expect(
      await hasher.verify("1235", first.hash, first.salt, first.iterations)
    ).toBe(false)
    expect(
      await hasher.verify("1234", "invalid-hex", first.salt, first.iterations)
    ).toBe(false)
    expect(await hasher.verify("1234", first.hash, first.salt, 0)).toBe(false)

    // Different server pepper must fail verification
    const wrongPepperHasher = createWebCryptoPosPinHasher(OTHER_PEPPER)
    expect(
      await wrongPepperHasher.verify(
        "1234",
        first.hash,
        first.salt,
        first.iterations
      )
    ).toBe(false)
  })

  it("verifies using the stored iteration count even when default iterations change", async () => {
    const legacyHasher = createWebCryptoPosPinHasher(TEST_PEPPER, 50_000)
    const legacyCred = await legacyHasher.hash("5678")
    expect(legacyCred.iterations).toBe(50_000)

    const currentHasher = createWebCryptoPosPinHasher(TEST_PEPPER)
    expect(
      await currentHasher.verify(
        "5678",
        legacyCred.hash,
        legacyCred.salt,
        legacyCred.iterations
      )
    ).toBe(true)
    expect(
      await currentHasher.verify("5678", legacyCred.hash, legacyCred.salt, 100_000)
    ).toBe(false)
  })

  it("rejects iteration counts above the Workers cap instead of throwing (#2143)", async () => {
    // Enrolling above the cap is a programming error, caught at construction.
    expect(() => createWebCryptoPosPinHasher(TEST_PEPPER, 600_000)).toThrow()

    // A credential stored above the cap (enrolled before the cap was known)
    // can never verify on the Worker: verify returns false, it does not throw
    // the runtime's NotSupportedError into the request path.
    const hasher = createWebCryptoPosPinHasher(TEST_PEPPER)
    const cred = await hasher.hash("1234")
    expect(await hasher.verify("1234", cred.hash, cred.salt, 600_000)).toBe(false)
  })
})
