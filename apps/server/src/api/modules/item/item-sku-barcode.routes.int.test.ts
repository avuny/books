import { beforeAll, describe, expect, it } from "vitest"
import { isNull } from "drizzle-orm"
import { units } from "@avuny/db"
import type { ItemDto, ItemOffsetListResponse } from "@avuny/contracts/item"
import { ItemErrorCode } from "@avuny/contracts/item"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/** Item SKU and barcode (import-export phase 0): uniqueness per organization, search, clearing. */
describe("item sku and barcode (integration)", () => {
  let t: TestApp
  let unitId: string

  beforeAll(async () => {
    t = await createTestApp()
    const db = (await import("../../db.js")).db
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    unitId = unit!.id
  })

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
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
    return { owner, org, category, base, create }
  }

  it("stores sku and barcode trimmed, keeps leading zeros, and returns them", async () => {
    const { create } = await arrange()
    const item = expectOk(await create({ name: "Royal Cement", sku: "  CEM-50 ", barcode: " 0012345 " }), 201)
    expect(item).toMatchObject({ sku: "CEM-50", barcode: "0012345" })
  })

  it("items without sku or barcode never collide with each other", async () => {
    const { create } = await arrange()
    expectOk(await create({ name: "A" }), 201)
    const b = expectOk(await create({ name: "B" }), 201)
    expect(b).toMatchObject({ sku: null, barcode: null })
  })

  it("refuses a case-insensitive duplicate SKU with 409 ITEM_SKU_EXISTS", async () => {
    const { create } = await arrange()
    expectOk(await create({ name: "A", sku: "CEM-50" }), 201)
    expectFailure(await create({ name: "B", sku: "cem-50" }), 409, ItemErrorCode.ITEM_SKU_EXISTS)
  })

  it("refuses a duplicate barcode with 409 ITEM_BARCODE_EXISTS (exact match)", async () => {
    const { create } = await arrange()
    expectOk(await create({ name: "A", barcode: "0012345" }), 201)
    expectFailure(await create({ name: "B", barcode: "0012345" }), 409, ItemErrorCode.ITEM_BARCODE_EXISTS)
    expectOk(await create({ name: "C", barcode: "12345" }), 201)
  })

  it("allows the same SKU and barcode in two organizations", async () => {
    const a = await arrange()
    const b = await arrange()
    expectOk(await a.create({ name: "A", sku: "SAME", barcode: "999" }), 201)
    expectOk(await b.create({ name: "A", sku: "SAME", barcode: "999" }), 201)
  })

  it("update: changes, clears and refuses a clash with another item", async () => {
    const { owner, base, create } = await arrange()
    const first = expectOk(await create({ name: "A", sku: "A-1", barcode: "111" }), 201)
    const second = expectOk(await create({ name: "B", sku: "B-1", barcode: "222" }), 201)

    expectFailure(
      await owner.api.patch(`${base}/${second.id}`, { json: { sku: "a-1" } }),
      409,
      ItemErrorCode.ITEM_SKU_EXISTS
    )
    expectFailure(
      await owner.api.patch(`${base}/${second.id}`, { json: { barcode: "111" } }),
      409,
      ItemErrorCode.ITEM_BARCODE_EXISTS
    )
    // Re-sending its own values is fine.
    expectOk(await owner.api.patch<ItemDto>(`${base}/${first.id}`, { json: { sku: "a-1", barcode: "111" } }), 200)

    const cleared = expectOk(
      await owner.api.patch<ItemDto>(`${base}/${first.id}`, { json: { sku: null, barcode: null } }),
      200
    )
    expect(cleared).toMatchObject({ sku: null, barcode: null })
    // The cleared values are free again.
    expectOk(await owner.api.patch<ItemDto>(`${base}/${second.id}`, { json: { sku: "A-1", barcode: "111" } }), 200)
  })

  it("list search matches name, SKU and barcode", async () => {
    const { owner, base, create } = await arrange()
    const item = expectOk(await create({ name: "Plain Name", sku: "ZX-900", barcode: "5901234123457" }), 201)
    expectOk(await create({ name: "Other" }), 201)
    for (const search of ["ZX-9", "zx-900", "5901234", "plain"]) {
      const res = expectOk(
        await owner.api.get<ItemOffsetListResponse>(`${base}?search=${encodeURIComponent(search)}`),
        200
      )
      expect(res.items.map((i) => i.id)).toEqual([item.id])
      expect(res.items[0]).toMatchObject({ sku: "ZX-900", barcode: "5901234123457" })
    }
  })
})
