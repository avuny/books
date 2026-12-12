import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { items, units, warehouseLocations } from "@avuny/db"
import type { Result } from "@avuny/utils"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #1444: the inventory transfer detail returned 500 for a RECEIVED transfer on dev 8d870d0
 * (the #1339 aliasing merge plus a CI-only commit), while the list of the same record rendered.
 * The covered paths read a DRAFT detail (repository test) and a PARTIALLY_RECEIVED detail
 * (costing test, service level); neither reads a RECEIVED detail through the HTTP route, which
 * is the request that failed. This test drives the full journey — stock in, draft, dispatch,
 * receive in full — and then issues that exact GET, so the thrown error, if any, is on record
 * in CI before any fix is attempted.
 *
 * Needs a real transaction (dispatch/receive posting), so it runs only when LOCAL_NEON_WS_PORT
 * points at the wsproxy service. CI sets it; see docs/TESTING.md.
 */
const realTx = Boolean(process.env.LOCAL_NEON_WS_PORT)

function must<T, E extends string>(res: Result<T, E>): T {
  if (!res.success) throw new Error(`service call failed: ${res.error}: ${res.msg}`)
  return res.data
}

describe("inventory transfer detail, RECEIVED state (integration, #1444)", { timeout: 180_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let stock: typeof import("../stock-movement/index.js").stockMovementService
  let transfers: typeof import("../inventory-transfer/index.js").inventoryTransferService
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    stock = (await import("../stock-movement/index.js")).stockMovementService
    transfers = (await import("../inventory-transfer/index.js")).inventoryTransferService
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  it.skipIf(!realTx)("GET detail renders a RECEIVED transfer with names, not ids", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db.transaction((tx) => seedDefaults(tx, org.id))

    const binsOf = async () =>
      db
        .select({ id: warehouseLocations.id, warehouseId: warehouseLocations.warehouseId })
        .from(warehouseLocations)
        .where(
          and(
            eq(warehouseLocations.orgId, org.id),
            eq(warehouseLocations.isStockable, true),
            isNull(warehouseLocations.systemRole)
          )
        )
    const [sourceBin] = await binsOf()
    const second = expectOk(
      await owner.api.post<{ id: string }>(`/warehouse/organizations/${org.id}/warehouses`, {
        json: { code: "WH2", name: "Second warehouse", createDefaultLocation: true },
      }),
      201
    )
    const [destBin] = (await binsOf()).filter((b) => b.warehouseId === second.id)

    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Royal Cement",
          categoryId: category.id,
          baseUnitId: unit!.id,
          canAssembled: false,
          isReturnable: true,
          isInventoryTracked: true,
          isExpiryTracked: false,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
        },
      }),
      201
    )
    // Batch tracking stays ON, as the item API forces it and as a UI-created QA item would be.
    // The first version of this repro disabled it (like the costing test) and passed in CI, so
    // the batch allocation path — the allocations select whose batch_number alias #1427 added —
    // is the next difference to probe.
    await db
      .update(items)
      .set({ inventoryValuationMethod: "fifo" })
      .where(eq(items.id, item.id))

    const batch = expectOk(
      await owner.api.post<{ id: string; batchNumber: string }>(
        `/batch/organizations/${org.id}/batches`,
        { json: { itemId: item.id, number: "BATCH-QA-1" } }
      ),
      201
    )
    const stocked = await stock.post(owner.id, org.id, {
      type: "purchase",
      lines: [
        {
          itemId: item.id,
          batchId: batch.id,
          toLocationId: sourceBin!.id,
          quantity: "10",
          cost: { source: "DOCUMENT", totalValueMinor: "10000" },
        },
      ],
    })
    if (!stocked.success) throw new Error(`stock-in failed: ${stocked.error}`)

    const draft = must(
      await transfers.create(owner.id, org.id, {
        date: new Date().toISOString().slice(0, 10),
        referenceNumber: "QA-REF-1",
        description: "QA walk transfer",
        sourceWarehouseId: sourceBin!.warehouseId,
        destinationWarehouseId: second.id,
        lines: [
          {
            itemId: item.id,
            sourceLocationId: sourceBin!.id,
            destinationLocationId: destBin!.id,
            unitId: unit!.id,
            quantity: "4",
          },
        ],
      })
    )
    const dispatched = must(await transfers.dispatch(owner.id, org.id, draft.id))
    const allocations = dispatched.lines.flatMap((l) => l.allocations)
    expect(allocations.length).toBeGreaterThan(0)
    const received = must(
      await transfers.receive(owner.id, org.id, draft.id, {
        lines: allocations.map((a) => ({ allocationId: a.id, baseQuantity: a.pendingBaseQty })),
      })
    )
    expect(received.status).toBe("RECEIVED")

    const base = `/inventoryTransfer/organizations/${org.id}/inventory-transfers`
    const list = expectOk(
      await owner.api.get<{ items: Array<{ id: string; status: string }> }>(base),
      200
    )
    expect(list.items.find((i) => i.id === draft.id)?.status).toBe("RECEIVED")

    const detail = expectOk(
      await owner.api.get<{
        id: string
        status: string
        sourceWarehouseName: string | null
        destinationWarehouseName: string | null
        lines: Array<{
          itemName: string | null
          sourceLocationCode: string | null
          destinationLocationCode: string | null
          unitSymbol: string | null
          baseUnitSymbol: string | null
          allocations: Array<{ pendingBaseQty: string; batchId: string | null; batchNumber: string | null }>
        }>
        events: Array<{ kind: string }>
      }>(`${base}/${draft.id}`),
      200
    )
    expect(detail.id).toBe(draft.id)
    expect(detail.status).toBe("RECEIVED")
    expect(detail.destinationWarehouseName).toBe("Second warehouse")
    expect(detail.sourceWarehouseName).toBeTruthy()
    expect(detail.sourceWarehouseName).not.toBe(detail.destinationWarehouseName)
    expect(detail.lines).toHaveLength(1)
    expect(detail.lines[0]!.itemName).toBe("Royal Cement")
    expect(detail.lines[0]!.sourceLocationCode).toBeTruthy()
    expect(detail.lines[0]!.destinationLocationCode).toBeTruthy()
    expect(detail.lines[0]!.allocations[0]!.pendingBaseQty).toBe("0")
    expect(detail.lines[0]!.allocations[0]!.batchId).toBe(batch.id)
    expect(detail.lines[0]!.allocations[0]!.batchNumber).toBe("BATCH-QA-1")
    expect(detail.events.some((e) => e.kind === "RECEIPT")).toBe(true)
  })
})
