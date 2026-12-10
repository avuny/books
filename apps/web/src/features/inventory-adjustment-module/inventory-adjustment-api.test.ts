import { beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  getInventoryAdjustmentSnapshot: vi.fn(),
}))
vi.mock("@/api", () => api)

import {
  fetchStockSnapshot,
  normalizeInventoryAdjustment,
  normalizeStatement,
} from "./inventory-adjustment-api"

beforeEach(() => {
  vi.clearAllMocks()
})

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

  // #1198: the detail names its posting by source document, type and date. The normalizer is the
  // one place the API payload becomes what the screen reads, so it must not drop those parts — the
  // same mistake that made the screen fall back to printing a uuid in #1135.
  const postedPayload = {
    id: "adj-1",
    number: "ADJ-000001",
    date: "2026-11-20T00:00:00.000Z",
    warehouseId: "wh-1",
    reasonId: "rs-1",
    status: "CONFIRMED",
    stockMovementId: "a0000000-0000-4000-a000-000000000009",
    stockMovement: {
      type: "purchase",
      postedAt: "2026-11-21T09:30:00.000Z",
      sourceRef: "GRN-000042",
    },
    createdAt: "2026-11-20T00:00:00.000Z",
    updatedAt: "2026-11-20T00:00:00.000Z",
    lines: [],
  }

  it("keeps the movement's type, posted date and source document (#1198)", () => {
    const normalized = normalizeInventoryAdjustment(postedPayload)
    expect(normalized.stockMovement).toEqual({
      type: "purchase",
      postedAt: "2026-11-21T09:30:00.000Z",
      sourceRef: "GRN-000042",
    })
  })

  it("keeps a movement that has no source document (#1198)", () => {
    const normalized = normalizeInventoryAdjustment({
      ...postedPayload,
      stockMovement: {
        type: "adjustment",
        postedAt: "2026-11-21T09:30:00.000Z",
        sourceRef: null,
      },
    })
    expect(normalized.stockMovement).toEqual({
      type: "adjustment",
      postedAt: "2026-11-21T09:30:00.000Z",
      sourceRef: null,
    })
  })

  it("reports no movement when the payload has none (#1198)", () => {
    const normalized = normalizeInventoryAdjustment({
      ...postedPayload,
      stockMovementId: null,
      stockMovement: null,
    })
    expect(normalized.stockMovement).toBeNull()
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

describe("fetchStockSnapshot (#994)", () => {
  it("returns the snapshot with batchRequired when the server flags it", async () => {
    api.getInventoryAdjustmentSnapshot.mockResolvedValue({
      data: {
        itemId: "item-1",
        locationId: "loc-1",
        batchId: null,
        batchRequired: true,
        systemQuantityBase: "100.0000",
        systemQuantitySelectedUnit: "100.0000",
        snapshotToken: "token-1",
      },
    })

    const snap = await fetchStockSnapshot("org-1", {
      warehouseId: "wh-1",
      itemId: "item-1",
      locationId: "loc-1",
      unitId: "unit-1",
    })

    expect(snap?.batchRequired).toBe(true)
    expect(snap?.systemQuantitySelectedUnit).toBe("100.0000")
    expect(snap?.batchId).toBeNull()
    expect(api.getInventoryAdjustmentSnapshot).toHaveBeenCalledWith("org-1", {
      warehouseId: "wh-1",
      itemId: "item-1",
      locationId: "loc-1",
      unitId: "unit-1",
      batchId: undefined,
    })
  })

  it("returns null when the request fails", async () => {
    api.getInventoryAdjustmentSnapshot.mockRejectedValue(new Error("boom"))

    await expect(
      fetchStockSnapshot("org-1", {
        warehouseId: "wh-1",
        itemId: "item-1",
        locationId: "loc-1",
        unitId: "unit-1",
      })
    ).resolves.toBeNull()
  })
})
