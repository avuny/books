import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import {
  inventoryItems,
  itemUnitMigrations,
  itemUnitPrices,
  items,
  organizationUserRoles,
  organizationUsers,
  rolePermissions,
  roles,
  warehouseLocations,
} from "@avuny/db"
import { ItemErrorCode, parsePermissionKey, RoleErrorCode, type PermissionKey } from "@avuny/contracts"
import type { ItemDto } from "@avuny/contracts/item"
import type { UnitMigrationPreview, UnitMigrationResult } from "@avuny/contracts/item"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * Item units U1b (rule R-B): the unit migration preview and apply on a real database.
 * The preview writes nothing; the apply is one transaction with an audit row; the base price converts
 * so the value of the same physical quantity does not change; a base unit cannot move once the item
 * has any transaction, but the mode can.
 */
describe("item unit migration (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  interface Tenant {
    owner: Awaited<ReturnType<typeof createUserWithOrganization>>["owner"]
    orgId: string
    gram: string
    kilo: string
    /** Base gram, carrying kilo at 1000 g per kg. */
    gramCollection: string
    /** Base kilo, carrying gram at 0.001 kg per g. */
    kiloCollection: string
    itemId: string
  }

  async function arrange(options: { sellingPrice?: string; costPrice?: string; unitPrices?: unknown[] } = {}): Promise<Tenant> {
    const { owner, org } = await createUserWithOrganization(t.app)
    const unit = async (body: { name: string; symbol: string; type: string }) =>
      expectOk(await owner.api.post<{ id: string }>(`/unit/organizations/${org.id}/units`, { json: body }), 201)
    // Unit names are unique per organization and the seeded units are global, so these carry a suffix.
    const suffix = uniqueId()
    const gram = await unit({ name: `Gram ${suffix}`, symbol: `g${suffix}`, type: "weight" })
    const kilo = await unit({ name: `Kilo ${suffix}`, symbol: `kg${suffix}`, type: "weight" })

    const collection = async (body: Record<string, unknown>) =>
      expectOk(
        await owner.api.post<{ id: string }>(`/unitCollection/organizations/${org.id}/unit-collections`, {
          json: body,
        }),
        201
      )
    const gramCollection = await collection({
      baseUnitId: gram.id,
      name: "Grams",
      units: [{ unitId: kilo.id, conversionFactor: "1000" }],
    })
    const kiloCollection = await collection({
      baseUnitId: kilo.id,
      name: "Kilos",
      units: [{ unitId: gram.id, conversionFactor: "0.001" }],
    })

    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Spice" },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<ItemDto>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Saffron",
          categoryId: category.id,
          unitCollectionId: gramCollection.id,
          sellingPrice: options.sellingPrice,
          costPrice: options.costPrice,
          unitPrices: options.unitPrices,
        },
      }),
      201
    )
    return {
      owner,
      orgId: org.id,
      gram: gram.id,
      kilo: kilo.id,
      gramCollection: gramCollection.id,
      kiloCollection: kiloCollection.id,
      itemId: item.id,
    }
  }

  const previewUrl = (orgId: string, itemId: string) =>
    `/item/organizations/${orgId}/items/${itemId}/unit-migration/preview`
  const applyUrl = (orgId: string, itemId: string) =>
    `/item/organizations/${orgId}/items/${itemId}/unit-migration/apply`

  /** A member whose only permission is the keys given: no endpoint produces one of these. */
  async function memberWithPermissions(orgId: string, keys: PermissionKey[]) {
    const user = await createUser(t.app)
    const [member] = await db
      .insert(organizationUsers)
      .values({ orgId, userId: user.id, type: "managed", username: `m${uniqueId()}` })
      .returning()
    const [role] = await db.insert(roles).values({ orgId, name: `Test ${uniqueId()}` }).returning()
    if (keys.length) {
      await db.insert(rolePermissions).values(
        keys.map((key) => ({ roleId: role!.id, effect: "allow" as const, ...parsePermissionKey(key) })) as never
      )
    }
    await db.insert(organizationUserRoles).values({ orgId, orgUserId: member!.id, roleId: role!.id })
    return user
  }

  const itemRow = async (itemId: string) => {
    const [row] = await db.select().from(items).where(eq(items.id, itemId)).limit(1)
    return row!
  }

  it("needs migrate_units:item, and grants it through a role that has only that key", async () => {
    const tn = await arrange()
    const denied = await memberWithPermissions(tn.orgId, [])
    expectFailure(
      await denied.api.post(previewUrl(tn.orgId, tn.itemId), {
        json: { unitMode: "collection", unitCollectionId: tn.kiloCollection },
      }),
      403,
      RoleErrorCode.ROLE_PERMISSION_DENIED
    )

    const allowed = await memberWithPermissions(tn.orgId, ["migrate_units:item"])
    expectOk(
      await allowed.api.post<UnitMigrationPreview>(previewUrl(tn.orgId, tn.itemId), {
        json: { unitMode: "collection", unitCollectionId: tn.kiloCollection },
      }),
      200
    )
  })

  it("previews without writing anything", async () => {
    const tn = await arrange({ sellingPrice: "0.12", costPrice: "0.09" })
    const before = await itemRow(tn.itemId)
    const res = expectOk(
      await tn.owner.api.post<UnitMigrationPreview>(previewUrl(tn.orgId, tn.itemId), {
        json: { unitMode: "collection", unitCollectionId: tn.kiloCollection },
      }),
      200
    )
    // 1 g is 0.001 kg, so the price per kg is 0.12 / 0.001 and the value of 1000 g does not change.
    expect(res.factor).toBe("0.001")
    expect(res.basePrices).toEqual({ costPrice: "90", sellingPrice: "120" })
    expect(res.blockers).toEqual([])
    const after = await itemRow(tn.itemId)
    expect(after.updatedAt).toEqual(before.updatedAt)
    expect(after.baseUnitId).toBe(tn.gram)
    const [count] = await db.select({ n: itemUnitMigrations.id }).from(itemUnitMigrations).where(eq(itemUnitMigrations.itemId, tn.itemId))
    expect(count).toBeUndefined()
  })

  it("refuses a preview the item has moved past", async () => {
    const tn = await arrange({ sellingPrice: "0.12" })
    const preview = expectOk(
      await tn.owner.api.post<UnitMigrationPreview>(previewUrl(tn.orgId, tn.itemId), {
        json: { unitMode: "collection", unitCollectionId: tn.kiloCollection },
      }),
      200
    )
    // A price change is part of what the preview reported, so the token no longer matches.
    expectOk(
      await tn.owner.api.patch<ItemDto>(`/item/organizations/${tn.orgId}/items/${tn.itemId}`, {
        json: { sellingPrice: "0.2" },
      }),
      200
    )
    expectFailure(
      await tn.owner.api.post(applyUrl(tn.orgId, tn.itemId), {
        json: { unitMode: "collection", unitCollectionId: tn.kiloCollection, previewToken: preview.previewToken, confirm: true },
      }),
      409,
      ItemErrorCode.ITEM_UNIT_MIGRATION_PREVIEW_STALE
    )
    expect((await itemRow(tn.itemId)).baseUnitId).toBe(tn.gram)
  })

  it("refuses a factor the request supplies for a unit the target collection already carries", async () => {
    const tn = await arrange({ sellingPrice: "0.12" })
    // The kilo collection already states the gram's factor. A body that restates it is refused, so the
    // ratio that reaches the price arithmetic can only come from the stored collection.
    expectFailure(
      await tn.owner.api.post(previewUrl(tn.orgId, tn.itemId), {
        json: {
          unitMode: "collection",
          unitCollectionId: tn.kiloCollection,
          factors: [{ unitId: tn.gram, conversionFactor: "1" }],
        },
      }),
      422,
      ItemErrorCode.ITEM_UNIT_MIGRATION_FACTOR_LOCKED
    )
    // Nothing was written, and the honest preview still reports the stored ratio.
    const honest = expectOk(
      await tn.owner.api.post<UnitMigrationPreview>(previewUrl(tn.orgId, tn.itemId), {
        json: { unitMode: "collection", unitCollectionId: tn.kiloCollection },
      }),
      200
    )
    expect(honest.factor).toBe("0.001")
    expect(honest.basePrices.sellingPrice).toBe("120")
    expect((await itemRow(tn.itemId)).baseUnitId).toBe(tn.gram)
  })

  it("applies in one transaction: the item, its prices and the audit row", async () => {
    const tn = await arrange({ sellingPrice: "0.12", costPrice: "0.09" })
    // The per-unit price is set after create: it names the kilo, which is not the base unit.
    expectOk(
      await tn.owner.api.patch<ItemDto>(`/item/organizations/${tn.orgId}/items/${tn.itemId}`, {
        json: { unitPrices: [{ unitId: tn.kilo, sellingPrice: "120", costPrice: "90" }] },
      }),
      200
    )
    const preview = expectOk(
      await tn.owner.api.post<UnitMigrationPreview>(previewUrl(tn.orgId, tn.itemId), {
        json: { unitMode: "collection", unitCollectionId: tn.kiloCollection },
      }),
      200
    )
    // The kilo row becomes the base unit, and a per-unit price may never name the base.
    expect(preview.unitPrices).toEqual({ kept: [], cleared: [tn.kilo] })

    const applied = expectOk(
      await tn.owner.api.post<UnitMigrationResult>(applyUrl(tn.orgId, tn.itemId), {
        json: { unitMode: "collection", unitCollectionId: tn.kiloCollection, previewToken: preview.previewToken, confirm: true },
      }),
      200
    )
    expect(applied.basePrices).toEqual({ costPrice: "90", sellingPrice: "120" })

    const row = await itemRow(tn.itemId)
    expect(row.baseUnitId).toBe(tn.kilo)
    expect(row.unitCollectionId).toBe(tn.kiloCollection)
    expect(Number(row.sellingPrice)).toBe(120)
    // 1 kg at 120 is the same money as 1000 g at 0.12: the invariant, on the stored row.
    expect(Number(row.sellingPrice) * 1).toBeCloseTo(0.12 * 1000, 6)

    const prices = await db.select().from(itemUnitPrices).where(eq(itemUnitPrices.itemId, tn.itemId))
    expect(prices).toEqual([])

    const [audit] = await db.select().from(itemUnitMigrations).where(eq(itemUnitMigrations.itemId, tn.itemId))
    expect(audit).toMatchObject({
      orgId: tn.orgId,
      itemId: tn.itemId,
      fromMode: "collection",
      toMode: "collection",
      fromBaseUnitId: tn.gram,
      toBaseUnitId: tn.kilo,
      fromCollectionId: tn.gramCollection,
      toCollectionId: tn.kiloCollection,
    })
    expect(audit!.previewSummary).toMatchObject({ factor: "0.001" })
  })

  it("blocks a base unit change once the item has a transaction, and allows the mode switch", async () => {
    const tn = await arrange()
    const { seedInventoryDefaults } = await import("../warehouse/warehouse.defaults.js")
    await db.transaction((tx) => seedInventoryDefaults(tx, tn.orgId))
    const [bin] = await db
      .select({ id: warehouseLocations.id })
      .from(warehouseLocations)
      .where(
        and(
          eq(warehouseLocations.orgId, tn.orgId),
          eq(warehouseLocations.isStockable, true),
          isNull(warehouseLocations.systemRole)
        )
      )
      .limit(1)
    await db.update(items).set({ isInventoryTracked: true, isBatchTracked: false }).where(eq(items.id, tn.itemId))
    const { stockMovementService } = await import("../stock-movement/index.js")
    const posted = await stockMovementService.post(tn.owner.id, tn.orgId, {
      type: "purchase",
      lines: [{ itemId: tn.itemId, toLocationId: bin!.id, quantity: "500", cost: { source: "DOCUMENT", totalValueMinor: "500" } }],
    })
    expect(posted.success, JSON.stringify(posted)).toBe(true)

    const blocked = expectOk(
      await tn.owner.api.post<UnitMigrationPreview>(previewUrl(tn.orgId, tn.itemId), {
        json: { unitMode: "collection", unitCollectionId: tn.kiloCollection },
      }),
      200
    )
    expect(blocked.blockers).toEqual([{ code: "BASE_UNIT_LOCKED", count: 1 }])
    expectFailure(
      await tn.owner.api.post(applyUrl(tn.orgId, tn.itemId), {
        json: {
          unitMode: "collection",
          unitCollectionId: tn.kiloCollection,
          previewToken: blocked.previewToken,
          confirm: true,
        },
      }),
      409,
      ItemErrorCode.ITEM_UNIT_MIGRATION_BLOCKED
    )

    // The same base unit in a single-unit item: allowed, and the quantity on hand does not move.
    const [before] = await db
      .select({ qty: inventoryItems.onHandQty })
      .from(inventoryItems)
      .where(and(eq(inventoryItems.orgId, tn.orgId), eq(inventoryItems.itemId, tn.itemId)))
    const same = expectOk(
      await tn.owner.api.post<UnitMigrationPreview>(previewUrl(tn.orgId, tn.itemId), {
        json: { unitMode: "single", baseUnitId: tn.gram },
      }),
      200
    )
    expect(same.blockers).toEqual([])
    expect(same.factor).toBe("1")
    const switched = expectOk(
      await tn.owner.api.post<UnitMigrationResult>(applyUrl(tn.orgId, tn.itemId), {
        json: { unitMode: "single", baseUnitId: tn.gram, previewToken: same.previewToken, confirm: true },
      }),
      200
    )
    expect(switched.to.unitCollectionId).not.toBe(tn.gramCollection)
    const row = await itemRow(tn.itemId)
    expect(row.unitMode).toBe("single")
    expect(row.baseUnitId).toBe(tn.gram)
    const [after] = await db
      .select({ qty: inventoryItems.onHandQty })
      .from(inventoryItems)
      .where(and(eq(inventoryItems.orgId, tn.orgId), eq(inventoryItems.itemId, tn.itemId)))
    expect(after!.qty).toBe(before!.qty)
  })
})
