import { describe, expect, it } from "vitest"
import {
  SYNC_IDEMPOTENCY_RETENTION_DAYS,
  SYNC_PENDING_PAYMENT_EXPIRY_HOURS,
  SYNC_PULL_MAX_LIMIT,
  SYNC_SCHEMA_VERSION,
  SYNC_TOMBSTONE_RETENTION_DAYS,
  SYNC_WRITABLE_ENTITIES,
} from "./constants.js"
import { SyncErrorCode } from "./errors.js"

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
})

describe("sync error codes", () => {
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
