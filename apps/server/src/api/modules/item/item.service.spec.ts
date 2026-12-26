import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Item, ItemCategory, Tx, Unit, UnitCollection } from "@avuny/db"
import { createItemService } from "./item.service.js"
import type { ItemRepository, ItemRow } from "./item.repository.js"
import type { ItemServiceDeps } from "./item.types.js"

const NOW = new Date("2026-11-08T09:00:00Z")
const item = (o: Partial<Item> = {}): Item => ({
  id: "item-1",
  orgId: "org-1",
  name: "Royal Cement",
  description: null,
  sku: null,
  barcode: null,
  baseUnitId: "u-kg",
  unitCollectionId: "c-1",
  unitMode: "single",
  categoryId: "cat-1",
  taxClassId: null,
  canAssembled: false,
  isReturnable: true,
  isInventoryTracked: true,
  isBatchTracked: false,
  isExpiryTracked: false,
  inventoryValuationMethod: "fifo",
  costPrice: null,
  sellingPrice: null,
  isActive: true,
  createdAt: NOW,
  updatedAt: NOW,
  ...o,
})
const unit = (o: Partial<Unit> = {}): Unit => ({
  id: "u-kg",
  orgId: null,
  name: "Kilogram",
  nameAr: "كيلوغرام",
  nameTranslations: {},
  symbol: "kg",
  type: "weight",
  isActive: true,
  createdAt: NOW,
  updatedAt: NOW,
  ...o,
})
const category = (o: Partial<ItemCategory> = {}): ItemCategory => ({
  id: "cat-1",
  orgId: "org-1",
  parentId: null,
  name: "Cement",
  description: null,
  isActive: true,
  taxClassId: null,
  createdAt: NOW,
  updatedAt: NOW,
  ...o,
})
const collection = (o: Partial<UnitCollection> = {}): UnitCollection => ({
  id: "c-1",
  orgId: "org-1",
  baseUnitId: "u-kg",
  name: "Kilogram (kg)",
  createdAt: NOW,
  updatedAt: NOW,
  ...o,
})
const detail = (o: Partial<Item> = {}): ItemRow => ({
  item: item(o),
  settings: null,
  expirySettings: null,
  categoryName: "Cement",
  unit: unit(),
})

function setup(overrides: { batchModuleEnabled?: (orgId: string) => Promise<boolean> } = {}) {
  const repository = {
    transaction: vi.fn(async (fn: (tx: Tx) => unknown) => fn({} as Tx)),
    lockOrgItems: vi.fn(async () => {}),
    findById: vi.fn(),
    findDetail: vi.fn(async () => detail()),
    list: vi.fn(),
    listOptions: vi.fn(),
    nameTaken: vi.fn(async () => false),
    skuTaken: vi.fn(async () => false),
    barcodeTaken: vi.fn(async () => false),
    collectionBacksSingleItem: vi.fn(async () => false),
    findSaleOptions: vi.fn(async () => []),
    insertItem: vi.fn(async () => ({ ok: true as const, row: item() })),
    updateItem: vi.fn(async () => ({ ok: true as const, row: item() })),
    upsertSettings: vi.fn(async () => {}),
    upsertExpirySettings: vi.fn(async () => {}),
    replaceUnitPrices: vi.fn(async () => {}),
    findStockPolicies: vi.fn(async () => new Map()),
    deleteItem: vi.fn(async () => ({ ok: true as const })),
    deleteCreatedItemOnFailure: vi.fn(async () => {}),
  }
  const unitRepository = {
    findUnitsByIds: vi.fn(async () => [unit()]),
    findCollection: vi.fn(),
    insertCollection: vi.fn(async () => collection()),
    insertCollectionUnits: vi.fn(async () => {}),
    listCollectionUnits: vi.fn(async () => []),
  }
  const categoryRepository = { findById: vi.fn(async () => category()) }
  const taxClassRepository = {
    findClass: vi.fn(async (_orgId: string, id: string) =>
      id === "tax-known" ? { id, orgId: "org-1" } : null
    ),
  }
  const stockHistory = { hasMovements: vi.fn(async () => false), hasAnyTransaction: vi.fn(async () => false) }
  const activityLog = { log: vi.fn(async () => {}) }
  const permissions = { check: vi.fn(async () => true) }
  const openingStock = {
    stockMovements: {
      post: vi.fn(async () => ({ success: true, data: {} as any, msg: "ok" } as any)),
    },
    batches: {
      ensureBatches: vi.fn(async () => ({ success: true, data: [], msg: "ok" } as any)),
    },
    findOrgCurrency: vi.fn(async () => "USD"),
    accounting: {
      postInventoryOpeningBalance: vi.fn(async () => ({ success: true, data: { journalEntryId: "je-1" }, msg: "ok" } as any)),
      initializeChartOfAccounts: vi.fn(async () => ({ success: true })),
    },
  }
  const service = createItemService({
    repository: repository as unknown as ItemRepository,
    unitRepository: unitRepository as unknown as ItemServiceDeps["unitRepository"],
    categoryRepository: categoryRepository as unknown as ItemServiceDeps["categoryRepository"],
    taxClassRepository: taxClassRepository as unknown as ItemServiceDeps["taxClassRepository"],
    stockHistory,
    activityLog,
    permissions,
    openingStock,
    ...(overrides.batchModuleEnabled ? { batchModuleEnabled: overrides.batchModuleEnabled } : {}),
  })
  return { repository, unitRepository, categoryRepository, taxClassRepository, stockHistory, activityLog, permissions, openingStock, service }
}

const createInput = {
  name: "Royal Cement",
  categoryId: "cat-1",
  baseUnitId: "u-kg",
  canAssembled: false,
  isReturnable: true,
  isInventoryTracked: true,
  isExpiryTracked: false,
  inventoryValuationMethod: "fifo" as const,
  allowNegativeStock: false,
}

describe("itemService", () => {
  let t: ReturnType<typeof setup>
  beforeEach(() => {
    t = setup()
  })

  describe("create", () => {
    it("accepts weighted average on a new item", async () => {
      const res = await t.service.create("u1", "org-1", { ...createInput, inventoryValuationMethod: "weighted_average" })
      expect(res).not.toMatchObject({ error: "ITEM_VALUATION_METHOD_NOT_READY" })
      expect(t.repository.insertItem).toHaveBeenCalled()
    })

    it("accepts a tax class of this organization and stores it (#1654)", async () => {
      const res = await t.service.create("u1", "org-1", { ...createInput, taxClassId: "tax-known" })
      expect(res).toMatchObject({ success: true })
      expect(t.repository.insertItem).toHaveBeenCalledWith(
        expect.objectContaining({ taxClassId: "tax-known" }),
        expect.anything()
      )
    })

    it("answers a tax class from another organization with a code, not a foreign-key failure (#1654)", async () => {
      const res = await t.service.create("u1", "org-1", { ...createInput, taxClassId: "tax-foreign" })
      expect(res).toMatchObject({ success: false, error: "ITEM_TAX_CLASS_INVALID" })
      expect(t.repository.insertItem).not.toHaveBeenCalled()
    })

    it("rejects caller without permission", async () => {
      t.permissions.check.mockResolvedValueOnce(false)
      const res = await t.service.create("u1", "org-1", createInput)
      expect(res).toMatchObject({ success: false, error: "ITEM_FORBIDDEN" })
    })

    it("with Advanced Inventory off, a stocked item keeps the batch flag the caller asked for", async () => {
      const off = setup({ batchModuleEnabled: async () => false })
      const res = await off.service.create("u1", "org-1", { ...createInput, isBatchTracked: false })
      expect(res).toMatchObject({ success: true })
      expect(off.repository.insertItem).toHaveBeenCalledWith(
        expect.objectContaining({ isInventoryTracked: true, isBatchTracked: false }),
        expect.anything()
      )
    })

    it("with Advanced Inventory on, a contradictory batch flag is refused instead of stored", async () => {
      const on = setup({ batchModuleEnabled: async () => true })
      const res = await on.service.create("u1", "org-1", { ...createInput, isBatchTracked: false })
      expect(res).toMatchObject({ success: false, error: "ITEM_BATCH_TRACKING_FOLLOWS_INVENTORY" })
      expect(on.repository.insertItem).not.toHaveBeenCalled()
    })

    it("batch tracking without inventory tracking fails before any query", async () => {
      const res = await t.service.create("u1", "org-1", { ...createInput, isInventoryTracked: false, isBatchTracked: true })
      expect(res).toMatchObject({ success: false, error: "ITEM_BATCH_REQUIRES_TRACKING" })
      expect(t.repository.transaction).not.toHaveBeenCalled()
    })

    it("needs an active category of the organization", async () => {
      t.categoryRepository.findById.mockResolvedValue(category({ isActive: false }) as never)
      const res = await t.service.create("u1", "org-1", createInput)
      expect(res).toMatchObject({ success: false, error: "ITEM_CATEGORY_INVALID" })
      expect(t.repository.insertItem).not.toHaveBeenCalled()
    })

    it("a name clash fails before the automatic collection is created", async () => {
      t.repository.nameTaken.mockResolvedValue(true)
      const res = await t.service.create("u1", "org-1", createInput)
      expect(res).toMatchObject({ success: false, error: "ITEM_NAME_TAKEN" })
      expect(t.unitRepository.insertCollection).not.toHaveBeenCalled()
    })

    it("an SKU clash fails before the automatic collection is created", async () => {
      t.repository.skuTaken.mockResolvedValue(true)
      const res = await t.service.create("u1", "org-1", { ...createInput, sku: "CEM-50" })
      expect(res).toMatchObject({ success: false, error: "ITEM_SKU_EXISTS" })
      expect(t.repository.skuTaken).toHaveBeenCalledWith("org-1", "CEM-50", undefined, expect.anything())
      expect(t.unitRepository.insertCollection).not.toHaveBeenCalled()
    })

    it("a barcode clash fails before the automatic collection is created", async () => {
      t.repository.barcodeTaken.mockResolvedValue(true)
      const res = await t.service.create("u1", "org-1", { ...createInput, barcode: "0012345" })
      expect(res).toMatchObject({ success: false, error: "ITEM_BARCODE_EXISTS" })
      expect(t.unitRepository.insertCollection).not.toHaveBeenCalled()
    })

    it("without sku or barcode no uniqueness lookup runs and nulls are stored", async () => {
      await t.service.create("u1", "org-1", createInput)
      expect(t.repository.skuTaken).not.toHaveBeenCalled()
      expect(t.repository.barcodeTaken).not.toHaveBeenCalled()
      expect(t.repository.insertItem).toHaveBeenCalledWith(
        expect.objectContaining({ sku: null, barcode: null }),
        expect.anything()
      )
    })

    it("stores sku and barcode as given (barcode keeps leading zeros)", async () => {
      await t.service.create("u1", "org-1", { ...createInput, sku: "CEM-50", barcode: "0012345" })
      expect(t.repository.insertItem).toHaveBeenCalledWith(
        expect.objectContaining({ sku: "CEM-50", barcode: "0012345" }),
        expect.anything()
      )
    })

    it("a lost SKU race at insert maps to ITEM_SKU_EXISTS and a barcode race to ITEM_BARCODE_EXISTS", async () => {
      t.repository.insertItem.mockResolvedValueOnce({ ok: false, reason: "sku_taken" } as never)
      expect(await t.service.create("u1", "org-1", { ...createInput, sku: "A" })).toMatchObject({
        success: false,
        error: "ITEM_SKU_EXISTS",
      })
      t.repository.insertItem.mockResolvedValueOnce({ ok: false, reason: "barcode_taken" } as never)
      expect(await t.service.create("u1", "org-1", { ...createInput, barcode: "B" })).toMatchObject({
        success: false,
        error: "ITEM_BARCODE_EXISTS",
      })
    })

    it("stores default prices on create (null when omitted)", async () => {
      await t.service.create("u1", "org-1", { ...createInput, costPrice: "12.5" })
      expect(t.repository.insertItem).toHaveBeenCalledWith(
        expect.objectContaining({ costPrice: "12.5", sellingPrice: null }),
        expect.anything()
      )
    })

    it("from a base unit: creates the collection (base unit at factor 1), the item and its settings", async () => {
      const res = await t.service.create("u1", "org-1", { ...createInput, reorderPoint: "10" })
      expect(res).toMatchObject({ success: true, data: { id: "item-1", categoryName: "Cement" } })
      expect(t.unitRepository.insertCollection).toHaveBeenCalledWith(
        { orgId: "org-1", baseUnitId: "u-kg", name: "Kilogram (kg)" },
        expect.anything()
      )
      expect(t.unitRepository.insertCollectionUnits).toHaveBeenCalledWith(
        "c-1",
        [{ unitId: "u-kg", conversionFactor: "1" }],
        expect.anything()
      )
      expect(t.repository.insertItem).toHaveBeenCalledWith(
        expect.objectContaining({ baseUnitId: "u-kg", unitCollectionId: "c-1", categoryId: "cat-1", unitMode: "single" }),
        expect.anything()
      )
      expect(t.repository.upsertSettings).toHaveBeenCalledWith(
        "org-1",
        "item-1",
        { allowNegativeStock: false, reorderPoint: "10" },
        expect.anything()
      )
      expect(t.activityLog.log).toHaveBeenCalledWith(expect.objectContaining({ action: "item.created" }))
    })

    it("from an existing collection: reuses it and takes its base unit", async () => {
      t.unitRepository.findCollection.mockResolvedValue(collection({ id: "c-9", baseUnitId: "u-m" }))
      const { baseUnitId: _drop, ...rest } = createInput
      await t.service.create("u1", "org-1", { ...rest, unitCollectionId: "c-9" })
      expect(t.unitRepository.insertCollection).not.toHaveBeenCalled()
      expect(t.repository.insertItem).toHaveBeenCalledWith(
        expect.objectContaining({ baseUnitId: "u-m", unitCollectionId: "c-9", unitMode: "collection" }),
        expect.anything()
      )
    })

    it("the hidden collection of a single-unit item is not a valid collection choice", async () => {
      t.repository.collectionBacksSingleItem.mockResolvedValue(true)
      const { baseUnitId: _drop, ...rest } = createInput
      const res = await t.service.create("u1", "org-1", { ...rest, unitCollectionId: "c-hidden" })
      // #1843: it exists, so the answer says why it is refused rather than claiming it is missing.
      expect(res).toMatchObject({ success: false, error: "ITEM_UNIT_COLLECTION_SINGLE_ITEM" })
      expect(t.repository.insertItem).not.toHaveBeenCalled()
    })

    it("an explicit unitMode must match the unit field that was sent", async () => {
      const res = await t.service.create("u1", "org-1", { ...createInput, unitMode: "collection" })
      expect(res).toMatchObject({ success: false, error: "ITEM_UNIT_INVALID" })
      expect(t.repository.insertItem).not.toHaveBeenCalled()
    })

    it("an unknown collection is refused", async () => {
      t.unitRepository.findCollection.mockResolvedValue(null)
      const { baseUnitId: _drop, ...rest } = createInput
      const res = await t.service.create("u1", "org-1", { ...rest, unitCollectionId: "nope" })
      expect(res).toMatchObject({ success: false, error: "ITEM_UNIT_COLLECTION_INVALID" })
    })

    it("a lost name race after the collection was written rolls the transaction back (abort)", async () => {
      t.repository.insertItem.mockResolvedValue({ ok: false, reason: "name_taken" } as never)
      const res = await t.service.create("u1", "org-1", createInput)
      expect(res).toMatchObject({ success: false, error: "ITEM_NAME_TAKEN" })
      expect(t.repository.upsertSettings).not.toHaveBeenCalled()
    })

    describe("per-unit prices and opening stock units", () => {
      const collectionUnits = [
        { link: { unitId: "u-kg", conversionFactor: "1" } },
        { link: { unitId: "u-ton", conversionFactor: "1000" } },
      ]
      const withCollection = () => {
        t.unitRepository.findCollection.mockResolvedValue(collection({ id: "c-9", baseUnitId: "u-kg" }))
        t.unitRepository.listCollectionUnits.mockResolvedValue(collectionUnits as never)
      }
      const { baseUnitId: _drop, ...noBase } = createInput

      it("saves prices of other units of the collection", async () => {
        withCollection()
        const res = await t.service.create("u1", "org-1", {
          ...noBase,
          unitCollectionId: "c-9",
          unitPrices: [{ unitId: "u-ton", costPrice: "900", sellingPrice: null }],
        })
        expect(res).toMatchObject({ success: true })
        expect(t.repository.replaceUnitPrices).toHaveBeenCalledWith(
          "org-1",
          "item-1",
          [{ unitId: "u-ton", costPrice: "900", sellingPrice: null }],
          expect.anything()
        )
      })

      it("refuses prices for the base unit or a unit outside the collection, before writing", async () => {
        withCollection()
        for (const unitId of ["u-kg", "u-other"]) {
          const res = await t.service.create("u1", "org-1", {
            ...noBase,
            unitCollectionId: "c-9",
            unitPrices: [{ unitId, costPrice: "1" }],
          })
          expect(res).toMatchObject({ success: false, error: "ITEM_UNIT_PRICE_UNIT_INVALID" })
        }
        expect(t.repository.insertItem).not.toHaveBeenCalled()
      })

      it("a new single-unit collection has no other unit to price", async () => {
        const res = await t.service.create("u1", "org-1", {
          ...createInput,
          unitPrices: [{ unitId: "u-ton", costPrice: "1" }],
        })
        expect(res).toMatchObject({ success: false, error: "ITEM_UNIT_PRICE_UNIT_INVALID" })
        expect(t.unitRepository.insertCollection).not.toHaveBeenCalled()
      })

      it("converts an opening stock line entered in another unit to the base unit", async () => {
        withCollection()
        const res = await t.service.create("u1", "org-1", {
          ...noBase,
          unitCollectionId: "c-9",
          openingStock: { lines: [{ locationId: "loc-1", quantity: "2", unitId: "u-ton", cost: "900" }] },
        })
        expect(res).toMatchObject({ success: true })
        expect(t.openingStock.stockMovements.post).toHaveBeenCalledWith(
          "u1",
          "org-1",
          expect.objectContaining({ lines: [expect.objectContaining({ quantity: "2000" })] }),
          expect.anything()
        )
        // value = 2 ton x 900.00 = 1800.00 = 180000 minor (from the entered values, not rounded base values)
        expect(t.openingStock.accounting.postInventoryOpeningBalance).toHaveBeenCalledWith(
          "u1",
          "org-1",
          expect.objectContaining({ amountMinor: "180000" }),
          expect.anything()
        )
      })

      it("refuses an opening stock unit outside the collection", async () => {
        withCollection()
        const res = await t.service.create("u1", "org-1", {
          ...noBase,
          unitCollectionId: "c-9",
          openingStock: { lines: [{ locationId: "loc-1", quantity: "2", unitId: "u-other" }] },
        })
        expect(res).toMatchObject({ success: false, error: "ITEM_OPENING_STOCK_UNIT_INVALID" })
        expect(t.repository.insertItem).not.toHaveBeenCalled()
      })

      it("posts one movement per distinct line date, the item being the source of the first", async () => {
        const res = await t.service.create("u1", "org-1", {
          ...createInput,
          openingStock: {
            lines: [
              { locationId: "loc-1", quantity: "1", cost: "1", postedAt: "2026-01-01T00:00:00.000Z" },
              { locationId: "loc-2", quantity: "2", cost: "1", postedAt: "2026-02-01T00:00:00.000Z" },
              { locationId: "loc-3", quantity: "3", cost: "1", postedAt: "2026-01-01T00:00:00.000Z" },
            ],
          },
        })
        expect(res).toMatchObject({ success: true })
        const calls = t.openingStock.stockMovements.post.mock.calls as unknown as [string, string, any][]
        expect(calls).toHaveLength(2)
        expect(calls[0]![2]).toMatchObject({ postedAt: "2026-01-01T00:00:00.000Z", sourceId: "item-1" })
        expect(calls[0]![2].lines.map((l: any) => l.quantity)).toEqual(["1", "3"])
        expect(calls[1]![2]).toMatchObject({ postedAt: "2026-02-01T00:00:00.000Z" })
        expect(calls[1]![2].sourceId).not.toBe("item-1")
      })

      it("update replaces the per-unit prices when provided", async () => {
        t.repository.findById.mockResolvedValue(item({ unitCollectionId: "c-9" }))
        t.unitRepository.listCollectionUnits.mockResolvedValue(collectionUnits as never)
        const res = await t.service.update("u1", "org-1", "item-1", {
          unitPrices: [{ unitId: "u-ton", sellingPrice: "1100" }],
        })
        expect(res).toMatchObject({ success: true })
        expect(t.repository.replaceUnitPrices).toHaveBeenCalledWith(
          "org-1",
          "item-1",
          [{ unitId: "u-ton", costPrice: null, sellingPrice: "1100" }],
          expect.anything()
        )
      })
    })

    it("posts opening stock when provided", async () => {
      const res = await t.service.create("u1", "org-1", {
        ...createInput,
        openingStock: {
          lines: [{ locationId: "loc-1", quantity: "10", cost: "5" }],
        },
      })
      expect(res).toMatchObject({ success: true })
      expect(t.openingStock.stockMovements.post).toHaveBeenCalledWith(
        "u1",
        "org-1",
        expect.objectContaining({
          type: "opening",
          lines: [expect.objectContaining({ toLocationId: "loc-1", quantity: "10" })],
        }),
        expect.anything()
      )
      expect(t.openingStock.accounting.postInventoryOpeningBalance).toHaveBeenCalledWith(
        "u1",
        "org-1",
        expect.objectContaining({
          sourceType: "item_opening",
          sourceId: "item-1",
          sourceRef: "Royal Cement",
          currency: "USD",
        }),
        expect.anything()
      )
    })

    it("rejects opening stock without a cost and rolls the item back", async () => {
      t.openingStock.stockMovements.post.mockClear()
      const res = await t.service.create("u1", "org-1", {
        ...createInput,
        openingStock: { lines: [{ locationId: "loc-1", quantity: "10" }] },
      })
      expect(res).toMatchObject({ success: false })
      expect(t.openingStock.stockMovements.post).not.toHaveBeenCalled()
      expect(t.repository.deleteCreatedItemOnFailure).toHaveBeenCalledWith("org-1", "item-1", expect.anything())
    })

    it("sends the line cost to the stock movement", async () => {
      await t.service.create("u1", "org-1", {
        ...createInput,
        openingStock: { lines: [{ locationId: "loc-1", quantity: "10", cost: "5" }] },
      })
      expect(t.openingStock.stockMovements.post).toHaveBeenCalledWith(
        "u1",
        "org-1",
        expect.objectContaining({ lines: [expect.objectContaining({ cost: { source: "DOCUMENT", totalValueMinor: "5000" } })] }),
        expect.anything()
      )
    })

    it("posts to accounting with computed minor amount when lines have cost", async () => {
      const res = await t.service.create("u1", "org-1", {
        ...createInput,
        openingStock: {
          lines: [{ locationId: "loc-1", quantity: "10", cost: "25.50" }],
        },
      })
      expect(res).toMatchObject({ success: true })
      expect(t.openingStock.accounting.postInventoryOpeningBalance).toHaveBeenCalledWith(
        "u1",
        "org-1",
        expect.objectContaining({
          sourceType: "item_opening",
          sourceId: "item-1",
          sourceRef: "Royal Cement",
          amountMinor: "25500",
          currency: "USD",
        }),
        expect.anything()
      )
    })

    it("cleans up inserted item and aborts when accounting post fails", async () => {
      t.openingStock.accounting.postInventoryOpeningBalance.mockResolvedValueOnce({
        success: false,
        error: "ACCOUNTING_CURRENCY_MISMATCH" as any,
        msg: "The opening stock is valued in USD but the books are kept in EGP",
      })
      const res = await t.service.create("u1", "org-1", {
        ...createInput,
        openingStock: {
          lines: [{ locationId: "loc-1", quantity: "10", cost: "25.50" }],
        },
      })
      expect(res).toMatchObject({
        success: false,
        msg: "The opening stock is valued in USD but the books are kept in EGP",
      })
      expect(t.repository.deleteCreatedItemOnFailure).toHaveBeenCalledWith("org-1", "item-1", expect.anything())
    })

    it("cleans up inserted item (compensation) and maps error when opening stock fails", async () => {
      t.openingStock.stockMovements.post.mockResolvedValue({
        success: false,
        error: "STOCK_MOVEMENT_EXPIRY_DATE_REQUIRED" as any,
        msg: "Expiry date is required for expiry-tracked items",
      })
      const res = await t.service.create("u1", "org-1", {
        ...createInput,
        openingStock: {
          lines: [{ locationId: "loc-1", quantity: "10", cost: "5" }],
        },
      })
      expect(res).toMatchObject({
        success: false,
        error: "ITEM_EXPIRY_DATE_REQUIRED",
        msg: "Expiry date is required for expiry-tracked items",
      })
      expect(t.repository.deleteCreatedItemOnFailure).toHaveBeenCalledWith("org-1", "item-1", expect.anything())
    })
  })

  describe("update", () => {
    beforeEach(() => {
      t.repository.findById.mockResolvedValue(item())
    })

    it("weighted average can be chosen while the item has no stock movements", async () => {
      const res = await t.service.update("u1", "org-1", "item-1", { inventoryValuationMethod: "weighted_average" })
      expect(res).not.toMatchObject({ error: "ITEM_VALUATION_METHOD_NOT_READY" })
      expect(t.repository.updateItem).toHaveBeenCalled()
    })

    it("weighted average cannot be chosen once the item has stock movements, and nothing is written", async () => {
      t.stockHistory.hasAnyTransaction.mockResolvedValue(true)
      const res = await t.service.update("u1", "org-1", "item-1", { inventoryValuationMethod: "weighted_average" })
      expect(res).toMatchObject({ success: false, error: "ITEM_LOCKED_FIELD" })
      expect(t.repository.updateItem).not.toHaveBeenCalled()
    })

    it("changing the SKU to one another item uses is refused (case-insensitive lookup in the repository)", async () => {
      t.repository.skuTaken.mockResolvedValue(true)
      const res = await t.service.update("u1", "org-1", "item-1", { sku: "CEM-50" })
      expect(res).toMatchObject({ success: false, error: "ITEM_SKU_EXISTS" })
      expect(t.repository.skuTaken).toHaveBeenCalledWith("org-1", "CEM-50", "item-1", expect.anything())
      expect(t.repository.updateItem).not.toHaveBeenCalled()
    })

    it("a barcode clash on update is refused", async () => {
      t.repository.barcodeTaken.mockResolvedValue(true)
      const res = await t.service.update("u1", "org-1", "item-1", { barcode: "0012345" })
      expect(res).toMatchObject({ success: false, error: "ITEM_BARCODE_EXISTS" })
      expect(t.repository.updateItem).not.toHaveBeenCalled()
    })

    it("re-sending the item's own SKU (different case) or barcode skips the uniqueness lookup", async () => {
      t.repository.findById.mockResolvedValue(item({ sku: "CEM-50", barcode: "0012345" }))
      const res = await t.service.update("u1", "org-1", "item-1", { sku: "cem-50", barcode: "0012345" })
      expect(res).toMatchObject({ success: true })
      expect(t.repository.skuTaken).not.toHaveBeenCalled()
      expect(t.repository.barcodeTaken).not.toHaveBeenCalled()
    })

    it("null clears sku and barcode without a lookup", async () => {
      t.repository.findById.mockResolvedValue(item({ sku: "CEM-50", barcode: "0012345" }))
      await t.service.update("u1", "org-1", "item-1", { sku: null, barcode: null })
      expect(t.repository.skuTaken).not.toHaveBeenCalled()
      expect(t.repository.updateItem).toHaveBeenCalledWith(
        "org-1",
        "item-1",
        expect.objectContaining({ sku: null, barcode: null }),
        expect.anything()
      )
    })

    it("an item keeps its FIFO method on a plain edit", async () => {
      const res = await t.service.update("u1", "org-1", "item-1", { inventoryValuationMethod: "fifo" })
      expect(res).toMatchObject({ success: true })
    })

    it("tracking changes are refused once the item has any transaction", async () => {
      t.stockHistory.hasAnyTransaction.mockResolvedValue(true)
      const res = await t.service.update("u1", "org-1", "item-1", { isBatchTracked: true })
      expect(res).toMatchObject({ success: false, error: "ITEM_LOCKED_FIELD" })
      expect(t.repository.updateItem).not.toHaveBeenCalled()
    })

    it("with Advanced Inventory off, clearing the batch flag on a stocked batch-tracked item stores false", async () => {
      const off = setup({ batchModuleEnabled: async () => false })
      off.repository.findById.mockResolvedValue(item({ isInventoryTracked: true, isBatchTracked: true }))
      const res = await off.service.update("u1", "org-1", "item-1", { isBatchTracked: false })
      expect(res).toMatchObject({ success: true })
      expect(off.repository.updateItem).toHaveBeenCalledWith(
        "org-1",
        "item-1",
        { isBatchTracked: false },
        expect.anything()
      )
    })

    it("with Advanced Inventory on, clearing the batch flag on a stocked item is refused and nothing is written", async () => {
      const on = setup({ batchModuleEnabled: async () => true })
      on.repository.findById.mockResolvedValue(item({ isInventoryTracked: true, isBatchTracked: true }))
      const res = await on.service.update("u1", "org-1", "item-1", { isBatchTracked: false })
      expect(res).toMatchObject({ success: false, error: "ITEM_BATCH_TRACKING_FOLLOWS_INVENTORY" })
      expect(on.repository.updateItem).not.toHaveBeenCalled()
    })

    it("an update sending neither tracking flag writes neither flag", async () => {
      t.repository.findById.mockResolvedValue(item({ isInventoryTracked: true, isBatchTracked: true }))
      const res = await t.service.update("u1", "org-1", "item-1", { description: "Grey bag, 50 kg" })
      expect(res).toMatchObject({ success: true })
      expect(t.repository.updateItem).toHaveBeenCalledWith(
        "org-1",
        "item-1",
        { description: "Grey bag, 50 kg" },
        expect.anything()
      )
    })

    it("a harmless edit does not even ask the stock module", async () => {
      await t.service.update("u1", "org-1", "item-1", { description: "Grey bag, 50 kg", isActive: false })
      expect(t.stockHistory.hasMovements).not.toHaveBeenCalled()
      expect(t.repository.updateItem).toHaveBeenCalledWith(
        "org-1",
        "item-1",
        { description: "Grey bag, 50 kg", isActive: false },
        expect.anything()
      )
      expect(t.repository.upsertSettings).not.toHaveBeenCalled()
    })

    it("turning inventory tracking off while expiry is tracked is refused", async () => {
      t.repository.findById.mockResolvedValue(item({ isBatchTracked: true, isExpiryTracked: true }))
      const res = await t.service.update("u1", "org-1", "item-1", { isInventoryTracked: false })
      expect(res).toMatchObject({ success: false, error: "ITEM_EXPIRY_REQUIRES_BATCH_AND_TRACKING" })
    })

    it("a different base unit is refused and nothing is written (the unit never changes on update)", async () => {
      const res = await t.service.update("u1", "org-1", "item-1", { baseUnitId: "u-g" })
      expect(res).toMatchObject({ success: false, error: "ITEM_UNIT_MODE_LOCKED" })
      expect(t.repository.updateItem).not.toHaveBeenCalled()
      expect(t.unitRepository.insertCollection).not.toHaveBeenCalled()
    })

    it("a different base unit on an item with any transaction is ITEM_BASE_UNIT_LOCKED", async () => {
      t.stockHistory.hasAnyTransaction.mockResolvedValue(true)
      const res = await t.service.update("u1", "org-1", "item-1", { baseUnitId: "u-g" })
      expect(res).toMatchObject({ success: false, error: "ITEM_BASE_UNIT_LOCKED" })
      expect(t.repository.updateItem).not.toHaveBeenCalled()
    })

    it("a different unit collection is refused with ITEM_UNIT_MODE_LOCKED", async () => {
      t.stockHistory.hasAnyTransaction.mockResolvedValue(true)
      const res = await t.service.update("u1", "org-1", "item-1", { unitCollectionId: "c-other" })
      expect(res).toMatchObject({ success: false, error: "ITEM_UNIT_MODE_LOCKED" })
      expect(t.repository.updateItem).not.toHaveBeenCalled()
    })

    it("sending the unit the item already has is not a change", async () => {
      const current = item()
      t.repository.findById.mockResolvedValue(current)
      const res = await t.service.update("u1", "org-1", "item-1", { baseUnitId: current.baseUnitId, description: "x" })
      expect(res).not.toMatchObject({ success: false })
      expect(t.repository.updateItem).toHaveBeenCalled()
    })

    it("a draft document (any transaction, no posted movement) locks tracking fields", async () => {
      t.stockHistory.hasMovements.mockResolvedValue(false)
      t.stockHistory.hasAnyTransaction.mockResolvedValue(true)
      const res = await t.service.update("u1", "org-1", "item-1", { inventoryValuationMethod: "weighted_average" })
      expect(res).toMatchObject({ success: false, error: "ITEM_LOCKED_FIELD" })
      expect(t.repository.updateItem).not.toHaveBeenCalled()
    })

    it("default prices go to the item row", async () => {
      await t.service.update("u1", "org-1", "item-1", { costPrice: "12.5", sellingPrice: null })
      expect(t.repository.updateItem).toHaveBeenCalledWith(
        "org-1",
        "item-1",
        { costPrice: "12.5", sellingPrice: null },
        expect.anything()
      )
    })

    it("settings go to the settings row, only the provided fields", async () => {
      await t.service.update("u1", "org-1", "item-1", { reorderPoint: null })
      expect(t.repository.upsertSettings).toHaveBeenCalledWith("org-1", "item-1", { reorderPoint: null }, expect.anything())
    })

    it("unknown item", async () => {
      t.repository.findById.mockResolvedValue(null)
      expect(await t.service.update("u1", "org-1", "x", { isActive: false })).toMatchObject({ error: "ITEM_NOT_FOUND" })
    })
  })

  // #1839: the detail page shows the class, so the read has to carry it — the row cannot be built
  // from the id alone without a second request the page does not make.
  describe("getById tax class (#1839)", () => {
    it("carries the item's class, code and both names", async () => {
      t.repository.findDetail.mockResolvedValue({
        ...detail(),
        taxClass: { id: "tc-1", code: "STD", nameEn: "Standard goods", nameAr: "بضائع قياسية" },
      } as never)
      expect(await t.service.getById("org-1", "i-1")).toMatchObject({
        success: true,
        data: { taxClass: { id: "tc-1", code: "STD", nameEn: "Standard goods", nameAr: "بضائع قياسية" } },
      })
    })

    it("is null when the item carries none, which the page renders as not set", async () => {
      t.repository.findDetail.mockResolvedValue(detail() as never)
      expect(await t.service.getById("org-1", "i-1")).toMatchObject({ success: true, data: { taxClass: null } })
    })

    it("treats the left-join row of nulls as no class, not as a class with empty names", async () => {
      t.repository.findDetail.mockResolvedValue({
        ...detail(),
        taxClass: { id: null, code: null, nameEn: null, nameAr: null },
      } as never)
      expect(await t.service.getById("org-1", "i-1")).toMatchObject({ success: true, data: { taxClass: null } })
    })
  })

  describe("remove", () => {
    it("items with stock history are not deleted", async () => {
      t.repository.findById.mockResolvedValue(item())
      t.stockHistory.hasMovements.mockResolvedValue(true)
      expect(await t.service.remove("u1", "org-1", "item-1")).toMatchObject({ error: "ITEM_HAS_HISTORY" })
      expect(t.repository.deleteItem).not.toHaveBeenCalled()
    })

    it("an item without history is deleted and audited", async () => {
      t.repository.findById.mockResolvedValue(item())
      expect(await t.service.remove("u1", "org-1", "item-1")).toMatchObject({ success: true })
      expect(t.activityLog.log).toHaveBeenCalledWith(expect.objectContaining({ action: "item.deleted" }))
    })
  })

  describe("list", () => {
    it("passes the filters through", async () => {
      t.repository.list.mockResolvedValue({ rows: [], total: 0 })
      await t.service.list("org-1", { page: 2, pageSize: 10, categoryId: "cat-1", includeSubcategories: false, isActive: true })
      expect(t.repository.list).toHaveBeenCalledWith("org-1", {
        search: undefined,
        categoryId: "cat-1",
        includeSubcategories: false,
        isActive: true,
        page: 2,
        pageSize: 10,
      })
    })
  })

  describe("sale lookup and options", () => {
    const saleRow = () => ({
      item: item({ sku: "S1", barcode: "0012", sellingPrice: "5" }),
      unit: unit(),
      stockOnHand: "3",
      units: [{ unit: unit({ id: "u-t", name: "Ton", symbol: "t" }), factor: "1000.000000000000", sellingPrice: "4500.50" }],
      // 1 dozen = 12 base units, so the global entry defaults to 5 x 12 (#570).
      globalConversions: [
        {
          fromUnitId: "u-dz",
          toUnitId: "u-kg",
          factor: "12",
          fromUnit: unit({ id: "u-dz", name: "Dozen", symbol: "dz" }),
          toUnit: unit(),
        },
      ],
    })

    it("lookupByCode asks the repository for one exact match and maps units, base first", async () => {
      t.repository.findSaleOptions.mockResolvedValue([saleRow()] as never)
      const res = await t.service.lookupByCode("org-1", { code: "0012" }, "u1")
      expect(t.repository.findSaleOptions).toHaveBeenCalledWith("org-1", { code: "0012", warehouseId: undefined, limit: 1 })
      expect(res).toMatchObject({ success: true })
      const data = (res as { data: { units: { isBase: boolean; factor: string }[]; stockOnHand: string } }).data
      expect(data.stockOnHand).toBe("3")
      expect(data.units.map((u) => [u.isBase, u.factor])).toEqual([[true, "1"], [false, "1000"], [false, "12"]])
      expect((data.units[1] as unknown as { sellingPrice: string }).sellingPrice).toBe("4500.5")
      expect(data.units.map((u) => (u as unknown as { source: string }).source)).toEqual(["base", "collection", "global"])
      expect((data.units[2] as unknown as { sellingPrice: string }).sellingPrice).toBe("60")
    })

    it("lookupByCode returns null for a miss", async () => {
      const res = await t.service.lookupByCode("org-1", { code: "nope" }, "u1")
      expect(res).toMatchObject({ success: true, data: null })
    })

    it("lookupByCode needs read:item", async () => {
      t.permissions.check.mockResolvedValueOnce(false)
      const res = await t.service.lookupByCode("org-1", { code: "x" }, "u1")
      expect(res).toMatchObject({ success: false, error: "ITEM_FORBIDDEN" })
    })

    it("searchSaleOptions passes search, warehouse and limit through", async () => {
      t.repository.findSaleOptions.mockResolvedValue([saleRow()] as never)
      const res = await t.service.searchSaleOptions("org-1", { search: "ce", warehouseId: "w-1", locationId: "l-1", limit: 20 }, "u1")
      expect(t.repository.findSaleOptions).toHaveBeenCalledWith("org-1", { search: "ce", warehouseId: "w-1", locationId: "l-1", limit: 20 })
      expect((res as { data: { items: unknown[] } }).data.items).toHaveLength(1)
    })
  })
})
