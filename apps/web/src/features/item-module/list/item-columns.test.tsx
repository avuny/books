import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { ItemListItemDto } from "../types"
import { ItemAvailableStockCell } from "./item-available-stock-cell"


function item(overrides: Partial<ItemListItemDto> = {}): ItemListItemDto {
  return {
    id: "i1",
    name: "Cement bag 50kg",
    sku: null,
    barcode: null,
    categoryId: "c1",
    categoryName: "Cement",
    baseUnit: {
      id: "u1",
      orgId: null,
      name: "Piece",
      nameAr: null,
      symbol: "pc",
      type: "count",
      isActive: true,
      isSystem: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    isInventoryTracked: true,
    isBatchTracked: false,
    isExpiryTracked: false,
    isActive: true,
    availableQuantity: "0",
    reorderPoint: "50.000000",
    isBelowReorderPoint: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  }
}

/** The available-stock cell exactly as the table renders it, as HTML. */
function stockCell(row: ItemListItemDto): string {
  return renderToString(
    <ItemAvailableStockCell
      item={row}
      belowReorderPointLabel="Below reorder point"
      belowReorderPointTitle={(reorderPoint) =>
        `Below reorder point ${reorderPoint}`
      }
    />
  )
}

describe("the available stock cell", () => {
  // #992: the row says whether it is below the item's own reorder point, and the cell shows it.
  it("marks a row below its reorder point and names the threshold", () => {
    const html = stockCell(item({ isBelowReorderPoint: true }))
    expect(html).toContain("Below reorder point")
    expect(html).toContain("Below reorder point 50")
  })

  it("shows only the quantity when the row is at or above its reorder point", () => {
    const html = stockCell(
      item({ isBelowReorderPoint: false, availableQuantity: "120" })
    )
    expect(html).toContain("120")
    expect(html).not.toContain("Below reorder point")
  })

  it("keeps the dash for an item that is not inventory tracked", () => {
    const html = stockCell(
      item({
        isInventoryTracked: false,
        availableQuantity: null,
        reorderPoint: null,
        isBelowReorderPoint: false,
      })
    )
    expect(html).toContain("—")
    expect(html).not.toContain("Below reorder point")
  })
})
