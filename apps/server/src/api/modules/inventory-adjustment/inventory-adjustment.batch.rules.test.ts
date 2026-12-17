import { describe, expect, it } from "vitest"
import { InventoryAdjustmentErrorCode as Err } from "@avuny/contracts"
import { batchRequirement } from "./inventory-adjustment.batch.rules.js"

/**
 * #1618: the adjustment's batch requirement follows the module that makes batches exist, not only the
 * item's stored flag. Three call sites share this rule (create, update, the stock preview), so it is
 * tested once here and once through the service in `inventory-adjustment.service.spec.ts`.
 */
describe("batchRequirement", () => {
  it("requires a batch for a batch-tracked item when the module is on", () => {
    expect(batchRequirement(true, null, true)).toEqual({
      ok: true,
      supplied: false,
      required: true,
    })
  })

  it("is satisfied by a supplied batch when the module is on", () => {
    expect(batchRequirement(true, "batch-1", true)).toEqual({
      ok: true,
      supplied: true,
      required: false,
    })
  })

  it("never requires a batch for an item that is not batch-tracked", () => {
    expect(batchRequirement(false, null, true)).toEqual({
      ok: true,
      supplied: false,
      required: false,
    })
  })

  it("refuses a batch on an item that is not batch-tracked", () => {
    expect(batchRequirement(false, "batch-1", true)).toEqual({
      ok: false,
      error: Err.INVENTORY_ADJUSTMENT_BATCH_NOT_TRACKED,
    })
  })

  it("does not require a batch when the module is off, even for a stored batch-tracked item", () => {
    // The dead end #1618 names: the batch cannot exist and the API that would supply it is gated.
    expect(batchRequirement(true, null, false)).toEqual({
      ok: true,
      supplied: false,
      required: false,
    })
  })

  it("refuses a supplied batch when the module is off, rather than accepting one it cannot validate", () => {
    expect(batchRequirement(true, "batch-1", false)).toEqual({
      ok: false,
      error: Err.INVENTORY_ADJUSTMENT_BATCH_NOT_TRACKED,
    })
  })

  it("treats an empty string as no batch supplied", () => {
    expect(batchRequirement(true, "", true)).toEqual({
      ok: true,
      supplied: false,
      required: true,
    })
  })
})
