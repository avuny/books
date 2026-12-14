import { beforeAll, describe, expect, it } from "vitest"
import { and, asc, eq, isNull } from "drizzle-orm"
import { stockMovementLines, units, warehouseLocations } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  uniqueId,
  type TestApp,
  type TestOrganization,
  type TestUser,
} from "../../test-support/index.js"

/**
 * The outbound allocation a delivery leaves behind (Q8, phase 2 design section 3, conditions 1 and 3).
 *
 * One delivery line split across batches must become one movement line per batch slice, and every one of them
 * must name the delivery line that caused it, so a return can find the allocation it gives back instead of
 * inferring it from line order.
 *
 * Arrangement goes through the real API. The only direct read is the movement line table, which is what the
 * return will read.
 */
describe("sales delivery allocation (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let accounting: ReturnType<typeof import("../accounting/index.js").getAccountingService>

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    accounting = (await import("../accounting/index.js")).getAccountingService()
  })

  const today = () => new Date().toISOString().slice(0, 10)

  interface Tenant {
    owner: TestUser
    org: TestOrganization
    deliveryId: string
    deliveryLineId: string
  }

  /** A tenant with a customer and a posted delivery of 4 units, from two batches of 3 or from one batch of 50. */
  async function arrange(opts: { split?: boolean } = {}): Promise<Tenant> {
    const { owner, org } = await createUserWithOrganization(t.app)
    const chart = await db.transaction((tx) => accounting.initializeChartOfAccounts(org.id, tx))
    if (!chart.success) throw new Error(`chart of accounts failed: ${JSON.stringify(chart)}`)

    const [bin] = await db
      .select({ id: warehouseLocations.id, warehouseId: warehouseLocations.warehouseId })
      .from(warehouseLocations)
      .where(
        and(
          eq(warehouseLocations.orgId, org.id),
          eq(warehouseLocations.isStockable, true),
          isNull(warehouseLocations.systemRole)
        )
      )
      .limit(1)
    if (!bin) throw new Error("the new organization has no stockable location")
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    if (!unit) throw new Error("no seeded unit")

    const tag = uniqueId()
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: `Allocation ${tag}` },
      }),
      201
    )
    // Two batches of three, so a delivery of four has to be issued from both, oldest first.
    const openingStock = opts.split
      ? {
          lines: [
            { locationId: bin.id, quantity: "3", cost: "40", batch: { number: `A1-${tag}` } },
            { locationId: bin.id, quantity: "3", cost: "40", batch: { number: `A2-${tag}` } },
          ],
        }
      : { lines: [{ locationId: bin.id, quantity: "50", cost: "40", batch: { number: `A0-${tag}` } }] }
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: `Allocation widget ${tag}`,
          categoryId: category.id,
          baseUnitId: unit.id,
          sellingPrice: "100",
          costPrice: "40",
          canAssembled: false,
          isReturnable: true,
          isInventoryTracked: true,
          isBatchTracked: true,
          isExpiryTracked: false,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
          openingStock,
        },
      }),
      201
    )
    const customer = expectOk(
      await owner.api.post<{ id: string }>(`/party/organizations/${org.id}/parties`, {
        json: { roles: ["CUSTOMER"], partyType: "ORGANIZATION", displayName: `Customer ${tag}` },
      }),
      201
    )
    const order = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/salesOrder/organizations/${org.id}/sales-orders`,
        {
          json: {
            partyId: customer.id,
            orderDate: today(),
            warehouseId: bin.warehouseId,
            lines: [{ itemId: item.id, locationId: bin.id, unitId: unit.id, orderedQty: "4", unitPrice: "10000" }],
          },
        }
      ),
      201
    )
    expectOk(await owner.api.post(`/salesOrder/organizations/${org.id}/sales-orders/${order.id}/confirm`), 200)
    const delivery = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/salesDelivery/organizations/${org.id}/sales-orders/${order.id}/deliveries`,
        { json: { deliveryDate: today(), lines: [{ salesOrderLineId: order.lines[0]!.id, quantity: "4" }] } }
      ),
      201
    )
    expectOk(
      await owner.api.post(`/salesDelivery/organizations/${org.id}/sales-deliveries/${delivery.id}/post`),
      200
    )
    return { owner, org, deliveryId: delivery.id, deliveryLineId: delivery.lines[0]!.id }
  }

  /** The movement lines the delivery line left behind, in line order. */
  async function movementLines(tn: Tenant) {
    return db
      .select()
      .from(stockMovementLines)
      .where(and(eq(stockMovementLines.orgId, tn.org.id), eq(stockMovementLines.sourceLineId, tn.deliveryLineId)))
      .orderBy(asc(stockMovementLines.lineNo))
  }

  it("writes one movement line per batch slice, each naming the delivery line it came from", async () => {
    const tn = await arrange({ split: true })
    const lines = await movementLines(tn)
    expect(lines).toHaveLength(2)
    // Three from one batch and one from the other, in whichever order the reservation hands them back: the
    // reservation allocations of one transaction share a created_at, so their relative order is not part of
    // the contract. What is: both slices, each still a slice, both naming the delivery line.
    expect(lines.map((l) => l.quantity).sort()).toEqual(["1.000000", "3.000000"])
    // Two different batches, one delivery line: the allocation is preserved, not collapsed.
    expect(new Set(lines.map((l) => l.batchId)).size).toBe(2)
    expect(lines.every((l) => l.sourceLineId === tn.deliveryLineId)).toBe(true)
  })

  it("names the delivery line on a single batch delivery too", async () => {
    const tn = await arrange()
    const lines = await movementLines(tn)
    expect(lines).toHaveLength(1)
    expect(lines[0]!.sourceLineId).toBe(tn.deliveryLineId)
    expect(lines[0]!.quantity).toBe("4.000000")
  })
})
