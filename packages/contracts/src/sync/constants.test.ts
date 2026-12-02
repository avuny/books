import { describe, expect, it } from "vitest"
import {
  SYNC_CAPTURE_STATUSES,
  SYNC_IDEMPOTENCY_RETENTION_DAYS,
  SYNC_PENDING_PAYMENT_EXPIRY_HOURS,
  SYNC_PROMOTION_LEASE_SECONDS,
  SYNC_PULL_MAX_LIMIT,
  SYNC_SCHEMA_VERSION,
  SYNC_TOMBSTONE_RETENTION_DAYS,
  SYNC_WRITABLE_ENTITIES,
} from "./constants.js"
import { SyncErrorCode } from "./errors.js"
import { syncTranslationsAr, syncTranslationsEn } from "./locales/index.js"

describe("sync constants", () => {
  it("pins the Phase 1 protocol version", () => {
    expect(SYNC_SCHEMA_VERSION).toBe(1)
  })

  it("keeps reference data read-only offline", () => {
    expect(SYNC_WRITABLE_ENTITIES).not.toContain("item")
    expect(SYNC_WRITABLE_ENTITIES).not.toContain("party")
    expect(SYNC_WRITABLE_ENTITIES).toEqual(
      expect.arrayContaining(["sales_order", "sales_invoice", "customer_payment", "stock_movement"])
    )
  })

  it("expires pending offline payments after 72 hours", () => {
    expect(SYNC_PENDING_PAYMENT_EXPIRY_HOURS).toBe(72)
  })

  it("retains idempotency keys and tombstones for 90 days", () => {
    expect(SYNC_IDEMPOTENCY_RETENTION_DAYS).toBe(90)
    expect(SYNC_TOMBSTONE_RETENTION_DAYS).toBe(90)
  })

  it("caps pull pages at 500", () => {
    expect(SYNC_PULL_MAX_LIMIT).toBe(500)
  })

  it("holds a capture PROMOTING under a 15-minute lease (Phase 3)", () => {
    expect(SYNC_CAPTURE_STATUSES).toContain("PROMOTING")
    expect(SYNC_PROMOTION_LEASE_SECONDS).toBe(900)
  })
})

describe("sync error codes", () => {
  it("has a locale message for every code, in both languages (Phase 3: 30 codes)", () => {
    const codes = Object.keys(SyncErrorCode)
    expect(codes).toHaveLength(30)
    for (const code of codes) {
      expect(syncTranslationsEn.errors, code).toHaveProperty(code)
      expect(syncTranslationsAr.errors, code).toHaveProperty(code)
    }
  })

  it("mirrors every code in the locales (en/ar hold the messages)", () => {
    // The locale files are the source of the user-facing message for
    // each code; this test guards the code list against silent drift.
    expect(Object.keys(SyncErrorCode)).toEqual(
      expect.arrayContaining([
        "SYNC_IDEMPOTENCY_CONFLICT",
        "SYNC_VERSION_CONFLICT",
        "SYNC_CHECKPOINT_EXPIRED",
        "SYNC_PAYMENT_EXPIRED",
        "SYNC_ENTITY_NOT_WRITABLE",
      ])
    )
  })
})
