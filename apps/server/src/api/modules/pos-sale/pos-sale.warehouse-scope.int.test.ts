import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import {
  customerPayments,
  organizationUserRoles,
  organizationUsers,
  posSales,
  rolePermissions,
  roles,
  salesDeliveries,
  salesInvoices,
  salesOrders,
} from "@avuny/db"
import { parsePermissionKey, type PermissionKey } from "@avuny/contracts"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"
import { POS_SALE_REQUIRED_PERMISSIONS } from "./pos-sale.preflight.js"

/**
 * #624 criterion 5 — the proof harness, prepared before the enforcement exists.
 *
 * WHAT THIS PROVES (once unskipped): a cashier holding every grant the selling path needs still cannot
 * create a quick sale whose lines sit in a warehouse outside that cashier's scope, and a refused sale
 * leaves nothing behind — no sale row, no order, no delivery, no invoice, no payment.
 *
 * WHY EVERY TEST HERE IS SKIPPED, AND WHY THAT IS THE POINT: warehouse scope does not exist on this
 * tree yet. `create()` reads every stock location by `orgId` alone
 * (`pos-sale.service.ts:507-540`: `eq(warehouseLocations.orgId, orgId)` + `inArray(id, locationIds)`),
 * and the only refusal before the sale row is written is the grant preflight (`:514`, #1858), which
 * asks `missingPosSalePermissions` and nothing about records. Enforcement arrives with #658 (B1) behind
 * #1307. A green here today would be a green that proves nothing, so this file is skipped rather than
 * allowed to pass. Unskip order when #1307/#658 land: FIRST the two controls alone, because a control
 * that does not pass makes every refusal below meaningless; THEN the enforcement tests.
 *
 * THE FIVE FALSE-PASS MODES, each with the control that catches it:
 *  1. The refusal is really the grant preflight (#1858) — the sale never reached a warehouse check.
 *     Control: the same cashier, same grants, sells successfully from an in-scope warehouse, and the
 *     refusal code is asserted NOT to be ROLE_PERMISSION_DENIED.
 *  2. The refusal is really SALES_ORDER_LOCATION_NOT_FOUND — the location was not resolvable in the
 *     org at all, which is the check that already exists.
 *     Control: the owner lists the location and sells from it, so it resolves for the org; and the
 *     refusal code is asserted NOT to be SALES_ORDER_LOCATION_NOT_FOUND.
 *  3. Visibility mistaken for enforcement — a list endpoint hides the foreign warehouse while POST
 *     still writes the sale. Control: assert the sale row count is zero, never merely that a read hid
 *     something.
 *  4. A partial write — the sale row lands, then a later step refuses or compensates, leaving a row or
 *     a draft document behind. Control: count all five tables, not just `posSales`.
 *  5. The assertion softened to "any 4xx" — an unrelated validation failure passes as the proof.
 *     Control: the identical body succeeds for the owner (mode 2's control) and the refusal code must
 *     name a scope reason.
 *
 * PRE-REGISTERED ASSERTION LIST (fixed now, before the enforcement exists, so it cannot be softened to
 * fit whatever #658 turns out to do): refusal status 403; refusal code matching /SCOPE|BRANCH|WAREHOUSE/
 * and not equal to either pre-existing code; zero rows in pos_sales, sales_orders, sales_deliveries,
 * sales_invoices, customer_payments for the org after the refusal; and the same body returning 201 for
 * the owner against the same location.
 *
 * NOT VERIFIED BY RUNNING: this file has been typechecked only. No Postgres is reachable in the
 * environment where it was written, so nothing here has executed. That is another reason the whole file
 * is skipped rather than partly live.
 */
describe.skip("pos-sale warehouse scope — #624 criterion 5 proof harness", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  /**
   * Two warehouses in one org, each with a stockable location and opening stock, so "in scope" and
   * "out of scope" differ by the warehouse and nothing else. Everything else — unit, category, item,
   * prices — is identical between the two, so a refusal cannot be blamed on the catalog.
   */
  async function twoWarehouseFixture() {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/organizations/${org.id}`
    const tag = uniqueId()

    const unit = expectOk(
      await owner.api.post<{ id: string }>(`/unit${base}/units`, {
        json: { name: `Piece ${tag}`, symbol: `pc${tag}`.slice(0, 8), type: "count" },
      }),
      201
    )
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory${base}/item-categories`, { json: { name: `Cat ${tag}` } }),
      201
    )

    const warehouse = async (label: string) =>
      expectOk(
        await owner.api.post<{ id: string }>(`/warehouse${base}/warehouses`, {
          json: { code: `${label}${tag}`.slice(0, 12).toUpperCase(), name: `${label} ${tag}`, createDefaultLocation: true },
        }),
        201
      )

    const inScopeWarehouse = await warehouse("A")
    const outOfScopeWarehouse = await warehouse("B")

    const listed = expectOk(
      await owner.api.get<
        { items?: { id: string; warehouseId?: string; isStockable?: boolean }[] } | { id: string; warehouseId?: string; isStockable?: boolean }[]
      >(`/warehouseLocation${base}/locations`),
      200
    )
    const all = Array.isArray(listed) ? listed : (listed.items ?? [])
    const stockableIn = (warehouseId: string) => {
      const mine = all.filter((l) => l.warehouseId === warehouseId)
      const found = mine.find((l) => l.isStockable) ?? mine[0]
      if (!found) throw new Error(`no location for warehouse ${warehouseId}`)
      return found
    }
    const inScopeLocation = stockableIn(inScopeWarehouse.id)
    const outOfScopeLocation = stockableIn(outOfScopeWarehouse.id)

    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item${base}/items`, {
        json: {
          name: `Widget ${tag}`,
          categoryId: category.id,
          baseUnitId: unit.id,
          costPrice: "10",
          sellingPrice: "20",
          // Stock in BOTH warehouses: the out-of-scope sale must be refused for scope, not for stock.
          openingStock: {
            lines: [
              { locationId: inScopeLocation.id, quantity: "50", cost: "1000" },
              { locationId: outOfScopeLocation.id, quantity: "50", cost: "1000" },
            ],
          },
        },
      }),
      201
    )

    const url = `/posSale${base}/pos-sales`
    const sale = (locationId: string) => ({
      idempotencyKey: randomUUID(),
      paymentMethod: "CASH",
      lines: [{ itemId: item.id, quantity: "2", unitId: unit.id, locationId, unitPrice: "2000", taxRateBps: 0 }],
    })

    return { owner, org, url, sale, inScopeLocation, outOfScopeLocation, inScopeWarehouse, outOfScopeWarehouse, item, unit }
  }

  /** A signed-in cashier holding exactly the selling-path grants, so the #1858 preflight passes. */
  async function cashierWithSellingPath(orgId: string, keys: readonly PermissionKey[] = POS_SALE_REQUIRED_PERMISSIONS) {
    const db = (await import("../../db.js")).db
    const user = await createUser(t.app)
    const [member] = await db
      .insert(organizationUsers)
      .values({ orgId, userId: user.id, type: "managed", username: `m${uniqueId()}` })
      .returning()
    const [role] = await db.insert(roles).values({ orgId, name: `Cashier ${uniqueId()}` }).returning()
    if (keys.length) {
      await db.insert(rolePermissions).values(
        keys.map((key) => ({ roleId: role!.id, effect: "allow" as const, ...parsePermissionKey(key) })) as never
      )
    }
    await db.insert(organizationUserRoles).values({ orgId, orgUserId: member!.id, roleId: role!.id })
    // TODO(#658, behind #1307): scope this member to the in-scope warehouse. There is no surface for
    // that today — `EffectivePermissions` carries statements only, with no resource scope — so this
    // helper returns a cashier that is currently unscoped, which is exactly the state the enforcement
    // test below must stop being able to sell in.
    return { user, roleId: role!.id, memberId: member!.id }
  }

  /** Every document a sale can leave behind, counted per org. Mode 4's control. */
  async function documentCounts(orgId: string) {
    const db = (await import("../../db.js")).db
    return {
      sales: (await db.select().from(posSales).where(eq(posSales.orgId, orgId))).length,
      orders: (await db.select().from(salesOrders).where(eq(salesOrders.orgId, orgId))).length,
      deliveries: (await db.select().from(salesDeliveries).where(eq(salesDeliveries.orgId, orgId))).length,
      invoices: (await db.select().from(salesInvoices).where(eq(salesInvoices.orgId, orgId))).length,
      payments: (await db.select().from(customerPayments).where(eq(customerPayments.orgId, orgId))).length,
    }
  }

  /* ---------- controls first: a control that fails makes every refusal below meaningless ---------- */

  it("control (mode 1): the cashier sells successfully from the warehouse in its scope", async () => {
    const f = await twoWarehouseFixture()
    const cashier = await cashierWithSellingPath(f.org.id)
    const res = await cashier.user.api.post(f.url, { json: f.sale(f.inScopeLocation.id) })
    // 201 is the only acceptable answer here. A 403 means the grant preflight is refusing a cashier who
    // holds every selling-path grant, and then the enforcement test proves nothing about scope.
    expectOk(res, 201)
  })

  it("control (mode 2 and 5): the owner sells from the same out-of-scope location, so it is valid", async () => {
    const f = await twoWarehouseFixture()
    const made = expectOk(await f.owner.api.post<{ id: string }>(f.url, { json: f.sale(f.outOfScopeLocation.id) }), 201)
    expect(made.id).toBeTruthy()
  })

  /* ---------- the proof itself ---------- */

  it("refuses a cashier's sale from a warehouse outside its scope, with a scope reason", async () => {
    const f = await twoWarehouseFixture()
    const cashier = await cashierWithSellingPath(f.org.id)
    const res = await cashier.user.api.post(f.url, { json: f.sale(f.outOfScopeLocation.id) })
    const code = (res.body as { code?: string } | undefined)?.code ?? ""
    expect(res.status).toBe(403)
    expect(res.body?.success).toBe(false)
    // Mode 1: this is not the grant preflight.
    expect(code).not.toBe("ROLE_PERMISSION_DENIED")
    // Mode 2: this is not the location-not-found check that already exists.
    expect(code).not.toBe("SALES_ORDER_LOCATION_NOT_FOUND")
    // Mode 5: the code names a scope reason rather than any 4xx doing the job. Pinned to the exact
    // constant when #658 names it.
    expect(code).toMatch(/SCOPE|BRANCH|WAREHOUSE/)
  })

  it("leaves no sale row and no document behind the refusal (modes 3 and 4)", async () => {
    const f = await twoWarehouseFixture()
    const cashier = await cashierWithSellingPath(f.org.id)
    await cashier.user.api.post(f.url, { json: f.sale(f.outOfScopeLocation.id) })
    // Mode 3: zero rows read from the database, not "the list endpoint hid it".
    expect(await documentCounts(f.org.id)).toEqual({
      sales: 0,
      orders: 0,
      deliveries: 0,
      invoices: 0,
      payments: 0,
    })
  })

  it("still lets the same cashier sell from its own warehouse after a refused out-of-scope attempt", async () => {
    const f = await twoWarehouseFixture()
    const cashier = await cashierWithSellingPath(f.org.id)
    await cashier.user.api.post(f.url, { json: f.sale(f.outOfScopeLocation.id) })
    // A refusal must not be a sticky state: the same cashier, same session, must still sell in scope.
    expectOk(await cashier.user.api.post(f.url, { json: f.sale(f.inScopeLocation.id) }), 201)
  })
})
