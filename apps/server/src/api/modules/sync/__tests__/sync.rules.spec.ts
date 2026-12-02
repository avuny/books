import { describe, expect, it } from "vitest"
import { syncRules } from "../sync.rules.js"

describe("sync rules", () => {
  it("keeps reference data read-only offline", () => {
    expect(syncRules.isWritableEntity("item")).toBe(false)
    expect(syncRules.isWritableEntity("party")).toBe(false)
    expect(syncRules.isWritableEntity("sales_order")).toBe(true)
    expect(syncRules.isWritableEntity("sales_invoice")).toBe(true)
    expect(syncRules.isWritableEntity("customer_payment")).toBe(true)
    expect(syncRules.isWritableEntity("stock_movement")).toBe(true)
  })

  it("accepts only the Phase 1 protocol version", () => {
    expect(syncRules.isSupportedSchemaVersion(1)).toBe(true)
    expect(syncRules.isSupportedSchemaVersion(2)).toBe(false)
  })

  it("requires baseVersion for updates/deletes and forbids it for creates", () => {
    expect(syncRules.baseVersionIsValid("create", undefined)).toBe(true)
    expect(syncRules.baseVersionIsValid("create", 0)).toBe(true)
    expect(syncRules.baseVersionIsValid("create", 1)).toBe(false)
    expect(syncRules.baseVersionIsValid("update", 1)).toBe(true)
    expect(syncRules.baseVersionIsValid("update", undefined)).toBe(false)
    expect(syncRules.baseVersionIsValid("delete", 0)).toBe(true)
  })

  it("versions from the change feed: first change is 1, then +1", () => {
    expect(syncRules.nextServerVersion(null)).toBe(1)
    expect(syncRules.nextServerVersion(3)).toBe(4)
  })

  it("matches baseVersion only against the latest server version", () => {
    expect(syncRules.baseVersionMatches(1, 1)).toBe(true)
    expect(syncRules.baseVersionMatches(1, 2)).toBe(false)
    expect(syncRules.baseVersionMatches(undefined, null)).toBe(true)
    expect(syncRules.baseVersionMatches(0, null)).toBe(true)
    expect(syncRules.baseVersionMatches(1, null)).toBe(false)
  })

  it("hashes payloads independent of key order", () => {
    const a = syncRules.payloadHash({ b: 1, a: { d: 4, c: 3 } })
    const b = syncRules.payloadHash({ a: { c: 3, d: 4 }, b: 1 })
    expect(a).toBe(b)
    expect(syncRules.payloadHash({ a: 1 })).not.toBe(syncRules.payloadHash({ a: 2 }))
  })

  it("hashes payloads with SHA-256 over the canonical JSON", () => {
    // SHA-256 of '{"a":1}' — a fixed vector, so a future change of the
    // hash function (or the canonicalisation) fails loudly here.
    expect(syncRules.payloadHash({ a: 1 })).toBe(
      "015abd7f5cc57a2dd94b7590f04ad8084273905ee33ec5cebeae62276a97f862"
    )
    const hash = syncRules.payloadHash({ a: 1 })
    expect(hash).toHaveLength(64)
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it("expires a pending payment 72h after capture", () => {
    const captured = new Date("2026-11-30T10:00:00Z")
    const expiresAt = syncRules.computePaymentExpiry(captured)
    expect(expiresAt.toISOString()).toBe("2026-12-03T10:00:00.000Z")
    expect(syncRules.isPaymentExpired(expiresAt, new Date("2026-12-03T09:59:59Z"))).toBe(false)
    expect(syncRules.isPaymentExpired(expiresAt, new Date("2026-12-03T10:00:00Z"))).toBe(true)
  })

  it("parses checkpoints as decimal change_ids and rejects anything else", () => {
    expect(syncRules.parseCheckpoint(null)).toEqual({ ok: true, changeId: null })
    expect(syncRules.parseCheckpoint("")).toEqual({ ok: true, changeId: null })
    expect(syncRules.parseCheckpoint("42")).toEqual({ ok: true, changeId: 42 })
    expect(syncRules.parseCheckpoint("change:42")).toEqual({ ok: false })
    expect(syncRules.parseCheckpoint("-1")).toEqual({ ok: false })
    expect(syncRules.formatCheckpoint(42)).toBe("42")
  })

  it("multiplies and compares decimal strings exactly (no JS floats)", () => {
    expect(syncRules.mulDecimal("2", "1")).toBe("2")
    expect(syncRules.mulDecimal("2.5", "0.5")).toBe("1.25")
    expect(syncRules.mulDecimal("0.1", "0.2")).toBe("0.02")
    expect(syncRules.cmpDecimal("2", "2.000000")).toBe(0)
    expect(syncRules.cmpDecimal("1.5", "2")).toBe(-1)
    expect(syncRules.cmpDecimal("2.000001", "2")).toBe(1)
    expect(syncRules.cmpMinor("012500", "12500")).toBe(0)
    expect(syncRules.cmpMinor("12501", "12500")).toBe(1)
  })
})
