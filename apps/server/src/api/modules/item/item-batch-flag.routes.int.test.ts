import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { items, units } from "@avuny/db"
import type { ItemDto } from "@avuny/contracts/item"
import { ItemErrorCode } from "@avuny/contracts/item"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"
import { setModuleOverride } from "../../test-support/factories.js"

/**
 * #824: a request may not ask for a batch flag the tracking rule overrides.
 *
 * With Advanced Inventory on, batches are always on for a stocked item, so `isBatchTracked: false`
 * used to be accepted and silently stored as `true`. The caller only found out downstream, through
 * a refusal that named a different field. The rule refuses the request itself, and this file drives
 * that refusal through the real routes so the 422 and its code are proven where a caller sees them.
 *
 * With Advanced Inventory off there is no batch master to keep, so the requested flag stands and the
 * item is created exactly as asked (owner decision 2026-12-09).
 */
describe("item batch flag (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let unitId: string

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    const [unit] = await db.select().from(units).where(isNull(units.orgId)).limit(1)
    unitId = unit!.id
  })

  async function arrange(options: { advancedInventory?: boolean } = {}) {
    const { owner, org } = await createUserWithOrganization(t.app)
    await setModuleOverride(
      org.id,
      "module.inventory_advanced",
      options.advancedInventory ?? true,
      "item batch flag integration"
    )
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const base = `/item/organizations/${org.id}/items`
    const create = (extra: Record<string, unknown>) =>
      owner.api.post<ItemDto>(base, {
        json: { name: "Item", categoryId: category.id, baseUnitId: unitId, ...extra },
      })
    const stored = async (name: string) =>
      db
        .select()
        .from(items)
        .where(and(eq(items.orgId, org.id), eq(items.name, name)))
    return { owner, org, base, create, stored }
  }

  it("refuses isBatchTracked false on a stocked item at create, and writes nothing", async () => {
    const { create, stored } = await arrange()
    const failure = expectFailure(
      await create({
        name: "Stocked refusal",
        isInventoryTracked: true,
        isBatchTracked: false,
        inventoryValuationMethod: "fifo",
        allowNegativeStock: false,
      }),
      422,
      ItemErrorCode.ITEM_BATCH_TRACKING_FOLLOWS_INVENTORY
    )
    expect(failure.message).toBeTruthy()
    expect(await stored("Stocked refusal")).toHaveLength(0)
  })

  it("accepts isBatchTracked false when the item is not inventory tracked", async () => {
    const { create } = await arrange()
    const item = expectOk(
      await create({
        name: "Untracked item",
        isInventoryTracked: false,
        isBatchTracked: false,
      }),
      201
    )
    expect(item.isInventoryTracked).toBe(false)
    expect(item.isBatchTracked).toBe(false)
  })

  it("stores batches on for a stocked item that asks for them", async () => {
    const { create } = await arrange()
    const item = expectOk(
      await create({
        name: "Stocked tracked",
        isInventoryTracked: true,
        isBatchTracked: true,
        inventoryValuationMethod: "fifo",
        allowNegativeStock: false,
      }),
      201
    )
    expect(item.isInventoryTracked).toBe(true)
    expect(item.isBatchTracked).toBe(true)
  })

  it("refuses isBatchTracked false on update, and leaves the stored flag on", async () => {
    const { create, owner, stored } = await arrange()
    const item = expectOk(
      await create({
        name: "Stocked update",
        isInventoryTracked: true,
        isBatchTracked: true,
        inventoryValuationMethod: "fifo",
        allowNegativeStock: false,
      }),
      201
    )
    expectFailure(
      await owner.api.patch<ItemDto>(`/item/organizations/${item.orgId}/items/${item.id}`, {
        json: { isBatchTracked: false },
      }),
      422,
      ItemErrorCode.ITEM_BATCH_TRACKING_FOLLOWS_INVENTORY
    )
    const [row] = await stored("Stocked update")
    expect(row?.isBatchTracked).toBe(true)
  })

  it("accepts a batch flag that agrees with the tracking rule on update", async () => {
    const { create, owner } = await arrange()
    const item = expectOk(
      await create({
        name: "Stocked patch ok",
        isInventoryTracked: true,
        isBatchTracked: true,
        inventoryValuationMethod: "fifo",
        allowNegativeStock: false,
      }),
      201
    )
    const updated = expectOk(
      await owner.api.patch<ItemDto>(`/item/organizations/${item.orgId}/items/${item.id}`, {
        json: { isBatchTracked: true, isReturnable: false },
      }),
      200
    )
    expect(updated.isBatchTracked).toBe(true)
    expect(updated.isReturnable).toBe(false)
  })

  it("with Advanced Inventory off, a stocked item keeps the flag the request asks for", async () => {
    const { create, stored } = await arrange({ advancedInventory: false })
    const item = expectOk(
      await create({
        name: "Stocked without the module",
        isInventoryTracked: true,
        isBatchTracked: false,
        inventoryValuationMethod: "fifo",
        allowNegativeStock: false,
      }),
      201
    )
    expect(item.isInventoryTracked).toBe(true)
    expect(item.isBatchTracked).toBe(false)
    const [row] = await stored("Stocked without the module")
    expect(row?.isBatchTracked).toBe(false)
  })

  it("with Advanced Inventory off, asking for batches on a stocked item is honoured", async () => {
    const { create } = await arrange({ advancedInventory: false })
    const item = expectOk(
      await create({
        name: "Stocked with batches, no module",
        isInventoryTracked: true,
        isBatchTracked: true,
        inventoryValuationMethod: "fifo",
        allowNegativeStock: false,
      }),
      201
    )
    expect(item.isBatchTracked).toBe(true)
  })

  it("with Advanced Inventory off, batches without inventory tracking are still refused", async () => {
    const { create } = await arrange({ advancedInventory: false })
    expectFailure(
      await create({ name: "Batches on loose item", isInventoryTracked: false, isBatchTracked: true }),
      422,
      ItemErrorCode.ITEM_BATCH_REQUIRES_TRACKING
    )
  })
})
