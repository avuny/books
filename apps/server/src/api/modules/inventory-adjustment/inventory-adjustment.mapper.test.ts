import { describe, expect, it } from "vitest"
import type { InventoryAdjustment } from "@avuny/db"
import { toInventoryAdjustmentDto } from "./inventory-adjustment.mapper.js"

const ORG = "a0000000-0000-4000-a000-000000000002"
const ADJ = "a0000000-0000-4000-a000-000000000003"
const WAREHOUSE = "a0000000-0000-4000-a000-000000000004"
const REASON = "a0000000-0000-4000-a000-000000000005"
const MOVEMENT = "a0000000-0000-4000-a000-000000000009"
const NOW = new Date("2026-11-20T10:00:00.000Z")

const baseRow = {
  id: ADJ,
  orgId: ORG,
  number: "ADJ-000001",
  referenceNumber: null,
  date: "2026-11-20",
  warehouseId: WAREHOUSE,
  reasonId: REASON,
  description: null,
  status: "CONFIRMED",
  createdBy: null,
  confirmedBy: null,
  confirmedAt: NOW,
  stockMovementId: MOVEMENT,
  journalEntryId: null,
  createdAt: NOW,
  updatedAt: NOW,
} satisfies InventoryAdjustment

/**
 * #1198: the detail names its posting by source document, movement type and posted date, so the
 * mapper must hand the web all three parts, and must hand it null before the adjustment posts.
 * The label itself is composed on the web, in the reader's language.
 */
describe("toInventoryAdjustmentDto stock movement (#1198)", () => {
  it("carries the movement's type, posted date and source document", () => {
    const dto = toInventoryAdjustmentDto(
      {
        ...baseRow,
        stockMovementType: "purchase",
        stockMovementPostedAt: new Date("2026-11-21T09:30:00.000Z"),
        stockMovementSourceRef: "GRN-000042",
      },
      []
    )

    expect(dto.stockMovement).toEqual({
      type: "purchase",
      postedAt: "2026-11-21T09:30:00.000Z",
      sourceRef: "GRN-000042",
    })
    // The id stays for anything that links by id; the label does not depend on it.
    expect(dto.stockMovementId).toBe(MOVEMENT)
  })

  it("keeps the source document null when the movement has none", () => {
    const dto = toInventoryAdjustmentDto(
      {
        ...baseRow,
        stockMovementType: "adjustment",
        stockMovementPostedAt: new Date("2026-11-21T09:30:00.000Z"),
        stockMovementSourceRef: null,
      },
      []
    )

    expect(dto.stockMovement).toEqual({
      type: "adjustment",
      postedAt: "2026-11-21T09:30:00.000Z",
      sourceRef: null,
    })
  })

  it("reports no movement while the adjustment has posted nothing", () => {
    const dto = toInventoryAdjustmentDto(
      { ...baseRow, status: "DRAFT", stockMovementId: null, confirmedAt: null },
      []
    )

    expect(dto.stockMovement).toBeNull()
    expect(dto.stockMovementId).toBeNull()
  })
})
