import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { parties, units, warehouseLocations, warehouses } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../test-support/index.js"
import { createItemRepository } from "./item/item.repository.js"
import { createItemCategoryRepository } from "./item-category/item-category.repository.js"
import { createUnitRepository } from "./unit/unit.repository.js"
import { createAccountingRepository } from "./accounting/accounting.repository.js"
import { createWarehouseRepository } from "./warehouse/warehouse.repository.js"
import { createWarehouseLocationRepository } from "./warehouse-location/warehouse-location.repository.js"
import { createPartyRepository } from "./party/party.repository.js"
import { createPaymentTermRepository } from "./payment-term/payment-term.repository.js"

/**
 * Natural key lookups the import/export platform relies on (phase 0, P0-01). Each one is read only,
 * scoped to one organization and case-insensitive where the matching unique index is.
 */
describe("import natural key lookups (integration)", () => {
  let t: TestApp
  let db: Awaited<typeof import("../db.js")>["db"]

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../db.js")).db
  })

  it("items: by sku (case-insensitive), barcode (exact) and name, never across organizations", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    const category = expectOk(
      await a.owner.api.post<{ id: string }>(`/itemCategory/organizations/${a.org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const created = expectOk(
      await a.owner.api.post<{ id: string }>(`/item/organizations/${a.org.id}/items`, {
        json: { name: "Royal Cement", sku: "CEM-50", barcode: "0012345", categoryId: category.id, baseUnitId: unit!.id },
      }),
      201
    )
    const repo = createItemRepository({ db })
    expect((await repo.findBySku(a.org.id, " cem-50 "))?.id).toBe(created.id)
    expect((await repo.findByBarcode(a.org.id, "0012345"))?.id).toBe(created.id)
    expect(await repo.findByBarcode(a.org.id, "12345")).toBeNull()
    expect((await repo.findByName(a.org.id, "ROYAL cement"))?.id).toBe(created.id)
    expect(await repo.findBySku(b.org.id, "CEM-50")).toBeNull()
    expect(await repo.findByName(b.org.id, "Royal Cement")).toBeNull()

    const categories = createItemCategoryRepository({ db })
    expect((await categories.findByNameUnderParent(a.org.id, "cement", null))?.id).toBe(category.id)
    expect(await categories.findByNameUnderParent(a.org.id, "Cement", category.id)).toBeNull()
    expect(await categories.findByNameUnderParent(b.org.id, "Cement", null)).toBeNull()
  })

  it("units: by symbol (case-sensitive) and name (case-insensitive), system units included", async () => {
    const { org } = await createUserWithOrganization(t.app)
    const [unit] = await db.select().from(units).where(isNull(units.orgId)).limit(1)
    const repo = createUnitRepository({ db })
    expect((await repo.findUnitBySymbol(org.id, unit!.symbol))?.id).toBe(unit!.id)
    expect((await repo.findUnitByName(org.id, unit!.name.toUpperCase()))?.id).toBe(unit!.id)
    expect(await repo.findUnitBySymbol(org.id, `${unit!.symbol}-nope`)).toBeNull()
  })

  it("accounts by code, payment terms by code, warehouses and locations by code", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)

    const account = expectOk(
      await owner.api.post<{ id: string }>(`/accounting/organizations/${org.id}/accounts`, {
        // 1190 is the default chart's withholding-tax-receivable account, and a new organization
        // comes out of creation with the chart (#1552); 1990 is free.
        json: { code: "1990", name: "Petty Cash", type: "ASSET" },
      }),
      201
    )
    expect((await createAccountingRepository({ db }).findAccountByCode(org.id, " 1990 "))?.id).toBe(account.id)
    expect(await createAccountingRepository({ db }).findAccountByCode(org.id, "9999")).toBeNull()

    const term = expectOk(
      await owner.api.post<{ id: string; code: string }>(`/paymentTerm/organizations/${org.id}/payment-terms`, {
        json: { name: "Net 50", method: "NET_DAYS", days: 50 },
      }),
      201
    )
    const terms = createPaymentTermRepository({ db })
    expect((await terms.findByCode(org.id, term.code))?.id).toBe(term.id)
    expect(await terms.findByCode(org.id, "NOPE")).toBeNull()

    // Organization creation seeds a default warehouse and its locations.
    const [wh] = await db.select().from(warehouses).where(eq(warehouses.orgId, org.id)).limit(1)
    expect(wh).toBeDefined()
    const warehouseRepo = createWarehouseRepository({ db })
    expect((await warehouseRepo.findByCode(org.id, wh!.code.toUpperCase()))?.id).toBe(wh!.id)
    expect((await warehouseRepo.findByCode(org.id, ` ${wh!.code.toLowerCase()} `))?.id).toBe(wh!.id)
    expect(await warehouseRepo.findByCode(org.id, "NO-SUCH")).toBeNull()

    const [location] = await db
      .select()
      .from(warehouseLocations)
      .where(and(eq(warehouseLocations.orgId, org.id), eq(warehouseLocations.warehouseId, wh!.id)))
      .limit(1)
    expect(location).toBeDefined()
    const locationRepo = createWarehouseLocationRepository({ db })
    expect(
      (await locationRepo.findLocationByFullCode(org.id, wh!.id, location!.fullCode.toUpperCase()))?.id
    ).toBe(location!.id)
    expect(await locationRepo.findLocationByFullCode(org.id, wh!.id, "NO/SUCH")).toBeNull()
  })

  it("parties by display name: case-insensitive, may return more than one, never across organizations", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    await db.insert(parties).values([
      { orgId: a.org.id, partyType: "ORGANIZATION", displayName: "Acme Trading" },
      { orgId: a.org.id, partyType: "ORGANIZATION", displayName: "ACME trading" },
      { orgId: a.org.id, partyType: "PERSON", displayName: "Solo Person" },
    ])
    const repo = createPartyRepository({ db })
    expect(await repo.findByDisplayName(a.org.id, "acme TRADING")).toHaveLength(2)
    expect(await repo.findByDisplayName(a.org.id, " solo person ")).toHaveLength(1)
    expect(await repo.findByDisplayName(b.org.id, "Solo Person")).toHaveLength(0)
  })
})
