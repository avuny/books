import bcrypt from "bcryptjs"
import { describe, expect, it } from "vitest"
import { dummyHashFor, needsRehash, verifyDummyPassword, verifyPassword } from "../../shell/users.crypto.js"
import { config } from "../../../../config.js"

describe("needsRehash", () => {
  it("flags hashes with more rounds than configured", () => {
    expect(needsRehash("$2a$12$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz01234", 10)).toBe(true)
  })
  it("does not flag equal or lower rounds", () => {
    expect(needsRehash("$2a$10$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz01234", 10)).toBe(false)
    expect(needsRehash("$2b$04$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz01234", 10)).toBe(false)
  })
  it("ignores values that are not bcrypt hashes", () => {
    expect(needsRehash("not-a-hash", 10)).toBe(false)
  })
  it("old higher-cost hashes still verify", async () => {
    const old = await bcrypt.hash("pw-12345678", 6)
    expect(await verifyPassword("pw-12345678", old)).toBe(true)
  })
})

/** The cost a bcrypt hash states in its own prefix. */
const costOf = (hash: string) => Number(/^\$2[abxy]\$(\d{2})\$/.exec(hash)?.[1])

describe("dummy hash cost (#1641)", () => {
  it("matches the configured cost, so a missing account is not the expensive answer", () => {
    // The compare has to take the same time as a real one. It used to be a cost-12 constant while
    // the default configuration is 10: four times the work on the path an unknown identifier takes.
    expect(costOf(dummyHashFor())).toBe(config.BCRYPT_ROUNDS)
  })

  it("every cost in the table is a bcrypt hash of that cost", () => {
    for (const rounds of [10, 11, 12]) expect(costOf(dummyHashFor(rounds))).toBe(rounds)
  })

  it("keeps the legacy cost-12 constant for a configuration outside the table", () => {
    expect(costOf(dummyHashFor(9))).toBe(12)
    expect(costOf(dummyHashFor(13))).toBe(12)
  })

  it("still answers false for any password, so it never signs anyone in", async () => {
    expect(await verifyDummyPassword("not-the-dummy-plaintext")).toBe(false)
    expect(await verifyDummyPassword("")).toBe(false)
  })
})
