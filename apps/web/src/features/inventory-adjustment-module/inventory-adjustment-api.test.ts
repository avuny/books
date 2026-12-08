import { describe, expect, it } from "vitest"
import {
  normalizeInventoryAdjustment,
  normalizeStatement,
} from "./inventory-adjustment-api"

describe("inventory-adjustment-api normalization", () => {
  it("normalizes permissions statement", () => {
    const s = normalizeStatement({
      effect: "allow",
      resource: "inventory-adjustment",
      action: "read",
    })
    expect(s.effect).toBe("allow")
    expect(s.resource).toBe("inventory-adjustment")
    expect(s.action).toBe("read")
    expect(s.resourceId).toBe("*")
  })

  it("keeps the display names the API sends beside the ids (#1135)", () => {
    const norm = normalizeInventoryAdjustment({
      id: "adj-1",
      number: "ADJ-000001",
      date: "2026-12-08T00:00:00.000Z",
      warehouseId: "wh-1",
      warehouseName: "Main warehouse",
      warehouseCode: "WH",
      reasonId: "rs-1",
      reasonName: "Count shortage",
      reasonCode: "COUNT_SHORTAGE",
      status: "CONFIRMED",
      createdBy: "u-1",
      createdByName: "QA Local Runner",
      confirmedBy: "u-1",
      confirmedByName: "QA Local Runner",
      journalEntryNumber: "JE-000002",
      createdAt: "2026-12-08T00:00:00.000Z",
      updatedAt: "2026-12-08T00:00:00.000Z",
      lines: [
        {
          id: "line-1",
          itemId: "item-1",
          itemName: "QA Stock Item",
          locationId: "loc-1",
          locationName: "Main",
          locationCode: "MAIN",
          unitId: "unit-1",
          unitName: "Kilogram",
          unitSymbol: "kg",
          baseUnitId: "unit-1",
          baseUnitName: "Kilogram",
          baseUnitSymbol: "kg",
          batchId: "batch-1",
          batchNumber: "BAT-20261208-IUW7-1",
          countedQuantity: "7",
          systemQuantityBase: "100.000000",
          countedQuantityBase: "7.000000",
          quantityDeltaBase: "-93.000000",
        },
      ],
    })
    // A screen that reads the ids is what #1135 reports; the payload carries both, so the
    // normalization must not be the place the display value disappears.
    expect(norm.warehouseName).toBe("Main warehouse")
    expect(norm.reasonName).toBe("Count shortage")
    expect(norm.createdByName).toBe("QA Local Runner")
    expect(norm.confirmedByName).toBe("QA Local Runner")
    expect(norm.journalEntryNumber).toBe("JE-000002")
    expect(norm.lines[0]).toMatchObject({
      itemName: "QA Stock Item",
      locationName: "Main",
      unitName: "Kilogram",
      unitSymbol: "kg",
      batchNumber: "BAT-20261208-IUW7-1",
    })
  })

  it("normalizes adjustment header and lines", () => {
    const raw = {
      id: "adj-1",
      number: "ADJ-000001",
      date: "2026-11-20",
      warehouseId: "wh-1",
      reasonId: "rs-1",
      status: "DRAFT",
      createdAt: "2026-11-20T00:00:00.000Z",
      updatedAt: "2026-11-20T00:00:00.000Z",
      lines: [
        {
          id: "line-1",
          itemId: "item-1",
          locationId: "loc-1",
          unitId: "unit-1",
          countedQuantity: "10.0000",
          baseUnitId: "unit-1",
          systemQuantityBase: "5.0000",
          countedQuantityBase: "10.0000",
          quantityDeltaBase: "5.0000",
        },
      ],
    }

    const norm = normalizeInventoryAdjustment(raw)
    expect(norm.referenceNumber).toBeNull()
    expect(norm.description).toBeNull()
    expect(norm.lines).toHaveLength(1)
    expect(norm.lines[0]?.lineNo).toBe(1)
    expect(norm.lines[0]?.batchId).toBeNull()
    expect(norm.lines[0]?.snapshotToken).toBeNull()
  })
})
