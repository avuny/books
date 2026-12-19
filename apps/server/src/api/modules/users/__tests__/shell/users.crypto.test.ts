import bcrypt from "bcryptjs"
import { describe, expect, it, vi } from "vitest"
import {
  dummyHashFor,
  hashPassword,
  needsRehash,
  PBKDF2_ITERATIONS,
  verifyDummyPassword,
  verifyPassword,
} from "../../shell/users.crypto.js"

describe("PBKDF2 password hashing (#1641)", () => {
  it("hashes to the stored pbkdf2-sha256 format at the platform iteration cap", async () => {
    const hash = await hashPassword("pw-12345678")
    const [prefix, iterations, salt, derivedKey] = hash.split("$")
    expect(prefix).toBe("pbkdf2-sha256")
    expect(Number(iterations)).toBe(PBKDF2_ITERATIONS)
    expect(PBKDF2_ITERATIONS).toBe(100_000)
    expect(atob(salt!).length).toBe(16)
    expect(atob(derivedKey!).length).toBe(32)
  })

  it("verifies the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("pw-12345678")
    expect(await verifyPassword("pw-12345678", hash)).toBe(true)
    expect(await verifyPassword("pw-12345679", hash)).toBe(false)
    expect(await verifyPassword("", hash)).toBe(false)
  })

  it("uses a fresh salt, so the same password hashes differently each time", async () => {
    const [a, b] = await Promise.all([
      hashPassword("pw-12345678"),
      hashPassword("pw-12345678"),
    ])
    expect(a).not.toBe(b)
    expect(await verifyPassword("pw-12345678", a)).toBe(true)
    expect(await verifyPassword("pw-12345678", b)).toBe(true)
  })

  it("verifies a hash written at a lower iteration count (format carries the count)", async () => {
    // A stored value from a hypothetical earlier, cheaper setting: deriveBits
    // must run at the count the row states, not the current constant.
    const salt = new Uint8Array(16).fill(7)
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode("pw-12345678"),
      "PBKDF2",
      false,
      ["deriveBits"]
    )
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: 1_000 },
      keyMaterial,
      256
    )
    const b64 = (bytes: Uint8Array) =>
      btoa(String.fromCharCode(...bytes))
    const stored = `pbkdf2-sha256$1000$${b64(salt)}$${b64(new Uint8Array(bits))}`
    expect(await verifyPassword("pw-12345678", stored)).toBe(true)
    expect(await verifyPassword("wrong-password", stored)).toBe(false)
    expect(needsRehash(stored)).toBe(true)
  })

  it("fails closed on malformed or tampered stored values instead of throwing", async () => {
    const hash = await hashPassword("pw-12345678")
    const [, , salt, derivedKey] = hash.split("$")
    const tamperedKey = `${derivedKey!.slice(0, -2)}AA`
    for (const stored of [
      "not-a-hash",
      "",
      "pbkdf2-sha256",
      `pbkdf2-sha256$abc$${salt}$${derivedKey}`,
      // Above the Workers deriveBits cap: could never verify on the platform,
      // and an unbounded count would be a CPU lever in a tampered row.
      `pbkdf2-sha256$600000$${salt}$${derivedKey}`,
      `pbkdf2-sha256$0$${salt}$${derivedKey}`,
      `pbkdf2-sha256$100000$!!!not-base64!!!$${derivedKey}`,
      `pbkdf2-sha256$100000$${salt}$${tamperedKey}`,
      `pbkdf2-sha256$100000$${salt}$AAAA`,
    ]) {
      expect(await verifyPassword("pw-12345678", stored)).toBe(false)
    }
  })
})

describe("legacy bcrypt hashes (#1641 migration)", () => {
  it("still verify, at any cost, so existing accounts keep signing in", async () => {
    const old = await bcrypt.hash("pw-12345678", 6)
    expect(await verifyPassword("pw-12345678", old)).toBe(true)
    expect(await verifyPassword("pw-12345679", old)).toBe(false)
  })

  it("are all flagged for rehash, whatever the cost, so sign-in migrates them", () => {
    for (const cost of ["04", "10", "12"]) {
      expect(
        needsRehash(
          `$2b$${cost}$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz01234`
        )
      ).toBe(true)
    }
  })
})

describe("needsRehash", () => {
  it("does not flag a current PBKDF2 hash", async () => {
    expect(needsRehash(await hashPassword("pw-12345678"))).toBe(false)
  })

  it("ignores values that are not a recognised hash", () => {
    expect(needsRehash("not-a-hash")).toBe(false)
    expect(needsRehash("")).toBe(false)
  })
})

describe("dummy hash (#1641)", () => {
  it("is a PBKDF2 hash at the current iteration count, so a missing account costs the same as a real verify", () => {
    const [prefix, iterations] = dummyHashFor().split("$")
    expect(prefix).toBe("pbkdf2-sha256")
    expect(Number(iterations)).toBe(PBKDF2_ITERATIONS)
    expect(needsRehash(dummyHashFor())).toBe(false)
  })

  it("parses with a 16-byte salt and 32-byte key and performs a real derive (#1845)", async () => {
    // Pin the constant itself: if a future edit broke its salt or key,
    // parsePbkdf2Hash would return null, verifyDummyPassword would return
    // false instantly, and the unknown-identifier timing equaliser would
    // disappear with every other test still green (needsRehash is false for
    // unparseable values too, so it cannot catch this).
    const [prefix, iterations, salt, derivedKey] = dummyHashFor().split("$")
    expect(prefix).toBe("pbkdf2-sha256")
    expect(Number(iterations)).toBe(PBKDF2_ITERATIONS)
    expect(atob(salt!).length).toBe(16)
    expect(atob(derivedKey!).length).toBe(32)
    const deriveBits = vi.spyOn(crypto.subtle, "deriveBits")
    try {
      expect(await verifyDummyPassword("not-the-dummy-plaintext")).toBe(false)
      expect(deriveBits).toHaveBeenCalledTimes(1)
      expect(deriveBits.mock.calls[0]![0]).toMatchObject({
        name: "PBKDF2",
        hash: "SHA-256",
        iterations: PBKDF2_ITERATIONS,
      })
    } finally {
      deriveBits.mockRestore()
    }
  })

  it("still answers false for any password, so it never signs anyone in", async () => {
    expect(await verifyDummyPassword("not-the-dummy-plaintext")).toBe(false)
    expect(await verifyDummyPassword("")).toBe(false)
  })
})
