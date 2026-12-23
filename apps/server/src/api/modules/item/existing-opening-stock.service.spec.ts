import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Tx } from "@avuny/db"
import { createItemService } from "./item.service.js"
import type { ItemRepository } from "./item.repository.js"
import type { ItemServiceDeps } from "./item.types.js"
import { checkExistingOpeningRow, existingOpeningSourceId, type ExistingOpeningRow } from "./existing-opening-stock.rules.js"

const NOW = new Date("2026-12-01T09:00:00Z")
const itemRow = (o: Record<string, unknown> = {}) => ({
  id: "item-1", orgId: "org-1", name: "Royal Cement", baseUnitId: "u-kg", unitCollectionId: "c-1",
  isInventoryTracked: true, isBatchTracked: true, isExpiryTracked: false, createdAt: NOW, updatedAt: NOW, ...o,
})
const row = (o: Partial<ExistingOpeningRow> = {}): ExistingOpeningRow => ({
  itemId: "item-1", locationId: "loc-1", quantity: "10", cost: "5", batchNumber: "L1", asOf: "2026-11-30", importJobId: "job-1", ...o,
})

function setup() {
  const repository = {
    transaction: vi.fn(async (fn: (tx: Tx) => unknown) => fn({} as Tx)),
    lockOrgItems: vi.fn(async () => {}),
    findById: vi.fn(async () => itemRow()),
  }
  const unitRepository = {
    listCollectionUnits: vi.fn(async () => [
      { link: { unitId: "u-kg", conversionFactor: "1" } },
      { link: { unitId: "u-ton", conversionFactor: "1000" } },
    ]),
  }
  const openingStock = {
    stockMovements: { post: vi.fn(async () => ({ success: true, data: {}, msg: "ok" }) as never) },
    batches: { ensureBatches: vi.fn(async () => ({ success: true, data: [{ id: "b1", batchNumber: "L1" }], msg: "ok" }) as never) },
    findOrgCurrency: vi.fn(async () => "USD"),
    accounting: {
      postInventoryOpeningBalance: vi.fn(async () => ({ success: true, data: { journalEntryId: "je-1" }, msg: "ok" }) as never),
    },
  }
  const existingStock = { openingPosted: vi.fn(async () => false), hasMovementsAt: vi.fn(async () => false) }
  const activityLog = { log: vi.fn(async () => {}) }
  const permissions = { check: vi.fn(async () => true) }
  const service = createItemService({
    repository: repository as unknown as ItemRepository,
    unitRepository: unitRepository as unknown as ItemServiceDeps["unitRepository"],
    categoryRepository: {} as never,
    activityLog,
    permissions,
    openingStock: openingStock as unknown as ItemServiceDeps["openingStock"],
    existingStock,
  })
  return { repository, openingStock, existingStock, activityLog, permissions, service }
}

describe("existing item opening stock rules", () => {
  const item = { isInventoryTracked: true, isExpiryTracked: false }
  it("needs batch number, cost, as-of date and an import job", () => {
    expect(checkExistingOpeningRow(row(), item)).toBeNull()
    expect(checkExistingOpeningRow(row({ batchNumber: " " }), item)?.error).toBe("ITEM_OPENING_STOCK_BATCH_REQUIRED")
    expect(checkExistingOpeningRow(row({ cost: "" }), item)?.msg).toMatch(/cost/)
    expect(checkExistingOpeningRow(row({ cost: "0" }), item)).toBeNull()
    expect(checkExistingOpeningRow(row({ asOf: "30/11/2026" }), item)?.msg).toMatch(/as-of/)
    expect(checkExistingOpeningRow(row({ importJobId: "" }), item)).not.toBeNull()
  })
  it("refuses an item that is not inventory tracked, and an expiry item without dates", () => {
    expect(checkExistingOpeningRow(row(), { isInventoryTracked: false, isExpiryTracked: false })?.error).toBe("ITEM_OPENING_STOCK_NOT_TRACKED")
    expect(checkExistingOpeningRow(row(), { isInventoryTracked: true, isExpiryTracked: true })?.error).toBe("ITEM_EXPIRY_DATE_REQUIRED")
    expect(checkExistingOpeningRow(row({ expiresOn: "2027-01-01" }), { isInventoryTracked: true, isExpiryTracked: true })).toBeNull()
  })
  it("derives a stable source id from the job and the row", () => {
    const id = existingOpeningSourceId(row())
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(existingOpeningSourceId(row())).toBe(id)
    expect(existingOpeningSourceId(row({ batchNumber: " l1 " }))).toBe(id)
    expect(existingOpeningSourceId(row({ importJobId: "job-2" }))).not.toBe(id)
    expect(existingOpeningSourceId(row({ locationId: "loc-2" }))).not.toBe(id)
    expect(existingOpeningSourceId(row({ quantity: "11" }))).not.toBe(id)
  })
})

describe("itemService.postExistingOpeningStock", () => {
  let t: ReturnType<typeof setup>
  beforeEach(() => {
    t = setup()
  })

  it("posts an opening movement and the opening-balance journal with the job as source", async () => {
    const res = await t.service.postExistingOpeningStock("u1", "org-1", row())
    expect(res).toMatchObject({ success: true, data: { itemId: "item-1", alreadyPosted: false } })
    const sourceId = existingOpeningSourceId(row())
    const [, , payload] = t.openingStock.stockMovements.post.mock.calls[0] as unknown as [string, string, any]
    expect(payload).toMatchObject({ type: "opening", sourceType: "item_opening", sourceId, sourceRef: "import job-1" })
    expect(payload.lines[0]).toMatchObject({ itemId: "item-1", batchId: "b1", toLocationId: "loc-1", quantity: "10" })
    expect(payload.lines[0].cost.totalValueMinor).toBe("5000")
    const [, , journal] = t.openingStock.accounting.postInventoryOpeningBalance.mock.calls[0] as unknown as [string, string, any]
    expect(journal).toMatchObject({ sourceType: "item_opening", sourceId, amountMinor: "5000" })
  })

  it("converts a larger unit to the base unit", async () => {
    await t.service.postExistingOpeningStock("u1", "org-1", row({ unitId: "u-ton", quantity: "2", cost: "900" }))
    const [, , payload] = t.openingStock.stockMovements.post.mock.calls[0] as unknown as [string, string, any]
    expect(payload.lines[0].quantity).toBe("2000")
    expect(payload.lines[0].cost.totalValueMinor).toBe("180000")
  })

  it("a retried row posts nothing and is reported as already posted", async () => {
    t.existingStock.openingPosted.mockResolvedValue(true)
    t.existingStock.hasMovementsAt.mockResolvedValue(true)
    const res = await t.service.postExistingOpeningStock("u1", "org-1", row())
    expect(res).toMatchObject({ success: true, data: { alreadyPosted: true } })
    expect(t.openingStock.stockMovements.post).not.toHaveBeenCalled()
    expect(t.openingStock.accounting.postInventoryOpeningBalance).not.toHaveBeenCalled()
    expect(t.activityLog.log).not.toHaveBeenCalled()
  })

  it("rejects a new row when the item already has movements at that location", async () => {
    t.existingStock.hasMovementsAt.mockResolvedValue(true)
    const res = await t.service.postExistingOpeningStock("u1", "org-1", row())
    expect(res).toMatchObject({ success: false, error: "ITEM_OPENING_STOCK_LOCATION_HAS_MOVEMENTS" })
    expect(t.openingStock.batches.ensureBatches).not.toHaveBeenCalled()
    expect(t.openingStock.stockMovements.post).not.toHaveBeenCalled()
  })

  it("refuses a unit outside the item's collection and a missing item", async () => {
    expect(await t.service.postExistingOpeningStock("u1", "org-1", row({ unitId: "u-other" }))).toMatchObject({ success: false, error: "ITEM_OPENING_STOCK_UNIT_INVALID" })
    t.repository.findById.mockResolvedValue(null as never)
    expect(await t.service.postExistingOpeningStock("u1", "org-1", row())).toMatchObject({ success: false, error: "ITEM_NOT_FOUND" })
  })

  it("needs update permission", async () => {
    t.permissions.check.mockResolvedValueOnce(false)
    expect(await t.service.postExistingOpeningStock("u1", "org-1", row())).toMatchObject({ success: false, error: "ITEM_FORBIDDEN" })
    expect(t.repository.transaction).not.toHaveBeenCalled()
  })

  it("stops and returns the engine's error when the posting fails", async () => {
    t.openingStock.stockMovements.post.mockResolvedValueOnce({ success: false, error: "STOCK_MOVEMENT_SYSTEM_LOCATION_MISSING", msg: "x" } as never)
    const res = await t.service.postExistingOpeningStock("u1", "org-1", row())
    expect(res).toMatchObject({ success: false })
    expect(t.openingStock.accounting.postInventoryOpeningBalance).not.toHaveBeenCalled()
  })
})
