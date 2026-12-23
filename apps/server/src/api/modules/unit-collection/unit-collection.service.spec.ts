import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Tx, Unit, UnitCollection } from "@avuny/db"
import { createUnitCollectionService, DummyItemTransactions } from "./unit-collection.service.js"
import type { UnitCollectionRepository } from "./unit-collection.repository.js"

const NOW = new Date("2026-11-08T09:00:00Z")
const unit = (o: Partial<Unit> = {}): Unit => ({
  id: "u-m",
  orgId: null,
  name: "Meter",
  nameAr: "متر",
  nameTranslations: {},
  symbol: "m",
  type: "length",
  isActive: true,
  createdAt: NOW,
  updatedAt: NOW,
  ...o,
})
const collection = (o: Partial<UnitCollection> = {}): UnitCollection => ({
  id: "c-1",
  orgId: "org-1",
  baseUnitId: "u-m",
  name: "Meter (m)",
  createdAt: NOW,
  updatedAt: NOW,
  ...o,
})
const link = (unitId: string, conversionFactor: string) =>
  ({ link: { unitId, conversionFactor }, unit: unit({ id: unitId, name: unitId, symbol: unitId }) }) as never

function setup(options: { itemsWithTransactions?: readonly string[] } = {}) {
  const repository = {
    transaction: vi.fn(async (fn: (tx: Tx) => unknown) => fn({} as Tx)),
    lockOrgUnits: vi.fn(async () => {}),
    findUnitsByIds: vi.fn(),
    listCollections: vi.fn(),
    findCollection: vi.fn(),
    listCollectionUnits: vi.fn(async () => [] as never[]),
    countItems: vi.fn(async () => 0),
    listItemIdsUsingCollection: vi.fn(async () => [] as string[]),
    insertCollection: vi.fn(),
    insertCollectionUnits: vi.fn(async () => {}),
    updateCollectionUnitFactor: vi.fn(async () => {}),
    deleteCollectionUnits: vi.fn(async () => {}),
    touchCollection: vi.fn(),
    deleteCollection: vi.fn(),
  }
  const features = { has: vi.fn(async () => true) }
  const activityLog = { log: vi.fn(async () => {}) }
  const permissions = { check: vi.fn(async () => true) }
  const dummy = new DummyItemTransactions(options.itemsWithTransactions ?? [])
  const items = {
    hasAnyTransaction: vi.fn((orgId: string, itemId: string) => dummy.hasAnyTransaction(orgId, itemId)),
    hasAnyTransactionForItems: vi.fn(async (_orgId: string, itemIds: readonly string[]) =>
      itemIds.some((id) => (options.itemsWithTransactions ?? []).includes(id))
    ),
  }
  const service = createUnitCollectionService({
    repository: repository as unknown as UnitCollectionRepository,
    features,
    activityLog,
    permissions,
    items,
  })
  return { repository, features, activityLog, permissions, items, service }
}

describe("unitCollectionService", () => {
  let t: ReturnType<typeof setup>
  beforeEach(() => {
    t = setup()
  })

  it("rejects caller without permission", async () => {
    t.permissions.check.mockResolvedValueOnce(false)
    const res = await t.service.createCollection("actor-1", "org-1", {
      baseUnitId: "u-m",
      units: [],
    })
    expect(res).toMatchObject({
      success: false,
      error: "UNIT_COLLECTION_FORBIDDEN",
    })
  })

  it("createCollection: validates the draft, inserts the collection + units, and logs an audit event", async () => {
    t.repository.findUnitsByIds.mockResolvedValue([
      unit({ id: "u-m", symbol: "m" }),
      unit({ id: "u-cm", symbol: "cm" }),
    ])
    t.repository.insertCollection.mockResolvedValue(collection())
    t.repository.listCollectionUnits.mockResolvedValue([link("u-m", "1"), link("u-cm", "0.01")])

    const res = await t.service.createCollection("actor-1", "org-1", {
      baseUnitId: "u-m",
      units: [{ unitId: "u-cm", conversionFactor: "0.01" }],
    })

    expect(res.success).toBe(true)
    expect(t.repository.insertCollection).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: "org-1", baseUnitId: "u-m", name: "Meter (m)" }),
      expect.anything()
    )
    expect(t.repository.insertCollectionUnits).toHaveBeenCalledWith(
      "c-1",
      [
        { unitId: "u-m", conversionFactor: "1" },
        { unitId: "u-cm", conversionFactor: "0.01" },
      ],
      expect.anything()
    )
    expect(t.activityLog.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: "unit_collection.created" })
    )
  })

  it("createCollection: fails with UNIT_FEATURE_NOT_AVAILABLE when extra units are not allowed", async () => {
    t.features.has.mockResolvedValue(false)
    const res = await t.service.createCollection("actor-1", "org-1", {
      baseUnitId: "u-m",
      units: [{ unitId: "u-cm", conversionFactor: "0.01" }],
    })
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("UNIT_FEATURE_NOT_AVAILABLE")
  })

  it("updateCollection: locks the org, computes the diff, and writes only changes", async () => {
    t.repository.findCollection.mockResolvedValue(collection())
    t.repository.findUnitsByIds.mockResolvedValue([
      unit({ id: "u-m" }),
      unit({ id: "u-cm" }),
      unit({ id: "u-km" }),
    ])
    t.repository.listCollectionUnits
      .mockResolvedValueOnce([link("u-m", "1"), link("u-cm", "0.01"), link("u-mm", "0.001")])
      .mockResolvedValue([link("u-m", "1"), link("u-cm", "0.02"), link("u-km", "1000")])
    t.repository.touchCollection.mockResolvedValue(collection({ name: "Custom Name" }))

    const res = await t.service.updateCollection("actor-1", "org-1", "c-1", {
      name: "Custom Name",
      units: [
        { unitId: "u-cm", conversionFactor: "0.02" },
        { unitId: "u-km", conversionFactor: "1000" },
      ],
    })

    expect(res.success).toBe(true)
    expect(t.repository.lockOrgUnits).toHaveBeenCalledWith("org-1", expect.anything())
    expect(t.repository.deleteCollectionUnits).toHaveBeenCalledWith("c-1", ["u-mm"], expect.anything())
    expect(t.repository.updateCollectionUnitFactor).toHaveBeenCalledWith(
      "c-1",
      "u-cm",
      "0.02",
      expect.anything()
    )
    expect(t.repository.insertCollectionUnits).toHaveBeenCalledWith(
      "c-1",
      [{ unitId: "u-km", conversionFactor: "1000" }],
      expect.anything()
    )
    expect(t.activityLog.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: "unit_collection.updated" })
    )
  })

  it("deleteCollection: refuses deletion when items use the collection", async () => {
    t.repository.findCollection.mockResolvedValue(collection())
    t.repository.countItems.mockResolvedValue(2)

    const res = await t.service.deleteCollection("actor-1", "org-1", "c-1")
    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("UNIT_COLLECTION_IN_USE")
    expect(t.repository.deleteCollection).not.toHaveBeenCalled()
  })

  it("deleteCollection: succeeds and logs audit when unused", async () => {
    t.repository.findCollection.mockResolvedValue(collection())
    t.repository.countItems.mockResolvedValue(0)
    t.repository.deleteCollection.mockResolvedValue({ ok: true })

    const res = await t.service.deleteCollection("actor-1", "org-1", "c-1")
    expect(res.success).toBe(true)
    expect(t.activityLog.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: "unit_collection.deleted" })
    )
  })

  it("updateCollection: refuses a factor change when an item on the collection has a transaction", async () => {
    // Rule R-C of the item units series: once an item on the collection has a transaction, a
    // factor edit would change what that item means for every future document.
    t = setup({ itemsWithTransactions: ["item-1"] })
    t.repository.findCollection.mockResolvedValue(collection())
    t.repository.findUnitsByIds.mockResolvedValue([unit({ id: "u-m" }), unit({ id: "u-cm" })])
    t.repository.listItemIdsUsingCollection.mockResolvedValue(["item-1"])
    t.repository.listCollectionUnits.mockResolvedValue([link("u-m", "1"), link("u-cm", "0.01")])

    const res = await t.service.updateCollection("actor-1", "org-1", "c-1", {
      units: [{ unitId: "u-cm", conversionFactor: "0.02" }],
    })

    expect(res.success).toBe(false)
    if (!res.success) expect(res.error).toBe("UNIT_COLLECTION_LOCKED")
    expect(t.repository.updateCollectionUnitFactor).not.toHaveBeenCalled()
    expect(t.repository.touchCollection).not.toHaveBeenCalled()
  })

  it("updateCollection: still allows adding a unit to a locked collection", async () => {
    t = setup({ itemsWithTransactions: ["item-1"] })
    t.repository.findCollection.mockResolvedValue(collection())
    t.repository.findUnitsByIds.mockResolvedValue([
      unit({ id: "u-m" }),
      unit({ id: "u-cm" }),
      unit({ id: "u-km" }),
    ])
    t.repository.listItemIdsUsingCollection.mockResolvedValue(["item-1"])
    t.repository.listCollectionUnits
      .mockResolvedValueOnce([link("u-m", "1"), link("u-cm", "0.01")])
      .mockResolvedValue([link("u-m", "1"), link("u-cm", "0.01"), link("u-km", "1000")])
    t.repository.touchCollection.mockResolvedValue(collection())

    const res = await t.service.updateCollection("actor-1", "org-1", "c-1", {
      units: [
        { unitId: "u-cm", conversionFactor: "0.01" },
        { unitId: "u-km", conversionFactor: "1000" },
      ],
    })

    expect(res.success).toBe(true)
    expect(t.repository.updateCollectionUnitFactor).not.toHaveBeenCalled()
    expect(t.repository.insertCollectionUnits).toHaveBeenCalledWith(
      "c-1",
      [{ unitId: "u-km", conversionFactor: "1000" }],
      expect.anything()
    )
  })

  it("updateCollection: a collection used only by items with no transactions is not locked", async () => {
    t = setup({ itemsWithTransactions: [] })
    t.repository.findCollection.mockResolvedValue(collection())
    t.repository.findUnitsByIds.mockResolvedValue([unit({ id: "u-m" }), unit({ id: "u-cm" })])
    t.repository.listItemIdsUsingCollection.mockResolvedValue(["item-1"])
    t.repository.listCollectionUnits
      .mockResolvedValueOnce([link("u-m", "1"), link("u-cm", "0.01")])
      .mockResolvedValue([link("u-m", "1"), link("u-cm", "0.02")])
    t.repository.touchCollection.mockResolvedValue(collection())

    const res = await t.service.updateCollection("actor-1", "org-1", "c-1", {
      units: [{ unitId: "u-cm", conversionFactor: "0.02" }],
    })

    expect(res.success).toBe(true)
    expect(t.repository.updateCollectionUnitFactor).toHaveBeenCalledWith(
      "c-1",
      "u-cm",
      "0.02",
      expect.anything()
    )
  })

  it("getCollection: reports isLocked from the items' transactions", async () => {
    t = setup({ itemsWithTransactions: ["item-1"] })
    t.repository.findCollection.mockResolvedValue(collection())
    t.repository.listItemIdsUsingCollection.mockResolvedValue(["item-1"])
    t.repository.listCollectionUnits.mockResolvedValue([link("u-m", "1")])
    t.repository.countItems.mockResolvedValue(1)

    const res = await t.service.getCollection("org-1", "c-1")
    expect(res.success).toBe(true)
    if (res.success) expect(res.data.isLocked).toBe(true)
  })

  it("getCollection: asks the item port once for all items, not once per item (#1294)", async () => {
    t = setup({ itemsWithTransactions: ["item-3"] })
    t.repository.findCollection.mockResolvedValue(collection())
    t.repository.listItemIdsUsingCollection.mockResolvedValue(["item-1", "item-2", "item-3"])
    t.repository.listCollectionUnits.mockResolvedValue([link("u-m", "1")])
    t.repository.countItems.mockResolvedValue(3)

    const res = await t.service.getCollection("org-1", "c-1")
    expect(res.success).toBe(true)
    if (res.success) expect(res.data.isLocked).toBe(true)
    expect(t.items.hasAnyTransactionForItems).toHaveBeenCalledTimes(1)
    expect(t.items.hasAnyTransactionForItems).toHaveBeenCalledWith(
      "org-1",
      ["item-1", "item-2", "item-3"],
      undefined
    )
    expect(t.items.hasAnyTransaction).not.toHaveBeenCalled()
  })
})
