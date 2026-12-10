import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import {
  inventoryCostEntries,
  inventoryCostPools,
  items,
  stockMovementLines,
  units,
  warehouseLocations,
} from "@avuny/db"
import type { Result } from "@avuny/utils"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * Unwraps a service `Result` (`Ok<T> | Fail<E>` from `@avuny/utils`). `expectOk` is for HTTP
 * responses and does not accept a service result.
 */
function must<T, E extends string>(res: Result<T, E>): T {
  if (!res.success) throw new Error(`service call failed: ${res.error}: ${res.msg}`)
  return res.data
}

/**
 * Transfer costing on a real database — B0-07 (#657).
 *
 * What this file pins, per the owner's B0 sign-off list:
 *  1. AC7: a transfer leaves the weighted-average pool untouched.
 *  2. The value a dispatch carries into TRANSIT, and the layers it leaves at the destination.
 *  3. R34: what an uncosted FIFO dispatch does today.
 *
 * Two of these are expected to fail against `dev` and are written as `it.fails`, so the suite stays
 * green while the gap stays visible. `inventory-transfer/deps.ts:62-105` keeps only `taken` from
 * `consumeFifo` and drops `uncoveredQty`, so an item valued by the pool carries no value through a
 * transfer unless it also has FIFO layers. When that is fixed, the two `it.fails` become `it` and the
 * assertions stay as they are.
 *
 * These tests need a real transaction (the layer row locks and the posting rollback), so they run only
 * when LOCAL_NEON_WS_PORT points at the wsproxy service. CI sets it; see docs/TESTING.md.
 */
const realTx = Boolean(process.env.LOCAL_NEON_WS_PORT)

describe("transfer costing (integration, B0-07)", { timeout: 180_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let stock: typeof import("../stock-movement/index.js").stockMovementService
  let transfers: typeof import("../inventory-transfer/index.js").inventoryTransferService
  let costing: typeof import("../inventory-costing/index.js").inventoryCostingService
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    stock = (await import("../stock-movement/index.js")).stockMovementService
    transfers = (await import("../inventory-transfer/index.js")).inventoryTransferService
    costing = (await import("../inventory-costing/index.js")).inventoryCostingService
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  /** A fresh organization with two physical warehouses, each holding one stockable bin. */
  async function arrange(valuation: "fifo" | "weighted_average") {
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
            isNull(warehouseLocations.systemRole),
          ),
        )
    const [sourceBin] = await binsOf()
    const second = expectOk(
      await owner.api.post<{ id: string }>(`/warehouse/organizations/${org.id}/warehouses`, {
        json: { code: "WH2", name: "Second warehouse", createDefaultLocation: true },
      }),
      201,
    )
    const [destBin] = (await binsOf()).filter((b) => b.warehouseId === second.id)

    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201,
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
      201,
    )
    // The item API forces batch tracking and FIFO; set the method under test before any receipt, so
    // the receipt itself is what creates the pool entries (or the layers).
    await db
      .update(items)
      .set({ inventoryValuationMethod: valuation, isBatchTracked: false })
      .where(eq(items.id, item.id))

    const receive = async (quantity: string, valueMinor: string) => {
      const res = await stock.post(owner.id, org.id, {
        type: "purchase",
        lines: [
          {
            itemId: item.id,
            toLocationId: sourceBin!.id,
            quantity,
            cost: { source: "DOCUMENT", totalValueMinor: valueMinor },
          },
        ],
      })
      if (!res.success) throw new Error(`receive failed: ${res.error}`)
      return res.data
    }

    const poolOf = async () => {
      const [pool] = await db
        .select()
        .from(inventoryCostPools)
        .where(and(eq(inventoryCostPools.orgId, org.id), eq(inventoryCostPools.itemId, item.id)))
      return pool ?? null
    }
    const entriesCount = async () => {
      const rows = await db
        .select({ id: inventoryCostEntries.id })
        .from(inventoryCostEntries)
        .where(and(eq(inventoryCostEntries.orgId, org.id), eq(inventoryCostEntries.itemId, item.id)))
      return rows.length
    }

    /** Drafts, dispatches and receives a transfer of `quantity` from the source bin to the destination bin. */
    const transfer = async (quantity: string) => {
      const draft = must(
        await transfers.create(owner.id, org.id, {
          date: new Date().toISOString().slice(0, 10),
          sourceWarehouseId: sourceBin!.warehouseId,
          destinationWarehouseId: second.id,
          lines: [
            {
              itemId: item.id,
              sourceLocationId: sourceBin!.id,
              destinationLocationId: destBin!.id,
              unitId: unit!.id,
              quantity,
            },
          ],
        }),
      )
      const dispatched = must(await transfers.dispatch(owner.id, org.id, draft.id))
      const allocations = dispatched.lines.flatMap((l) => l.allocations)
      expect(allocations.length).toBeGreaterThan(0)
      const received = must(
        await transfers.receive(owner.id, org.id, draft.id, {
          lines: allocations.map((a) => ({ allocationId: a.id, baseQuantity: a.pendingBaseQty })),
        }),
      )
      return { draft, dispatched, received, allocations }
    }

    /**
     * The stock movement line a transfer posted for this item. The transfer DTO names the movement,
     * not the line, and a costing layer hangs off the line, so the line is read back from the db.
     */
    const movementLineId = async (movementId: string | null) => {
      if (!movementId) throw new Error("the transfer carries no stock movement id")
      const [line] = await db
        .select({ id: stockMovementLines.id })
        .from(stockMovementLines)
        .where(
          and(
            eq(stockMovementLines.movementId, movementId),
            eq(stockMovementLines.itemId, item.id),
          ),
        )
      if (!line) throw new Error(`no stock movement line for movement ${movementId}`)
      return line.id
    }

    return {
      owner,
      org,
      itemId: item.id,
      sourceBin: sourceBin!,
      destBin: destBin!,
      receive,
      transfer,
      poolOf,
      entriesCount,
      movementLineId,
    }
  }

  it.skipIf(!realTx)("AC7: a transfer leaves the weighted-average pool untouched", async () => {
    const a = await arrange("weighted_average")
    await a.receive("10", "10000")
    const before = await a.poolOf()
    expect(before).not.toBeNull()
    const entriesBefore = await a.entriesCount()

    await a.transfer("4")

    const after = await a.poolOf()
    expect(after!.onHandQty).toBe(before!.onHandQty)
    expect(after!.totalValue).toBe(before!.totalValue)
    // A transfer is not a value movement for the pool: no entry may be written by dispatch or receive.
    expect(await a.entriesCount()).toBe(entriesBefore)
  })

  it.skipIf(!realTx)("FIFO: dispatch depletes the source layers and creates transit layers of equal value", async () => {
    const a = await arrange("fifo")
    await a.receive("10", "10000")

    const before = await costing.getFifoLayers(a.org.id, a.itemId, null, {})
    expect(before.length).toBeGreaterThan(0)

    const { dispatched } = await a.transfer("4")
    const afterDispatch = await costing.getFifoLayers(a.org.id, a.itemId, null, {})
    const remaining = afterDispatch.reduce((sum, l) => sum + Number(l.remainingQty), 0)
    const remainingValue = afterDispatch.reduce((sum, l) => sum + Number(l.remainingValue), 0)
    expect(remaining).toBe(6)
    expect(remainingValue).toBe(6000)

    const transitLayers = await costing.getLayersBySourceLine(
      a.org.id,
      await a.movementLineId(dispatched.dispatchStockMovementId),
    )
    expect(transitLayers.length).toBeGreaterThan(0)
    expect(transitLayers.reduce((sum, l) => sum + Number(l.receivedQty), 0)).toBe(4)
    expect(transitLayers.reduce((sum, l) => sum + Number(l.receivedValue), 0)).toBe(4000)
  })

  it.skipIf(!realTx)("FIFO: receive moves the transit value to the destination layers", async () => {
    const a = await arrange("fifo")
    await a.receive("10", "10000")
    const { received } = await a.transfer("4")

    const receiptMovementId =
      received.events.find((event) => event.kind === "RECEIPT")?.stockMovementId ?? null
    const destLayers = await costing.getLayersBySourceLine(
      a.org.id,
      await a.movementLineId(receiptMovementId),
    )
    expect(destLayers.length).toBeGreaterThan(0)
    expect(destLayers.reduce((sum, l) => sum + Number(l.receivedQty), 0)).toBe(4)
    expect(destLayers.reduce((sum, l) => sum + Number(l.receivedValue), 0)).toBe(4000)
  })

  // Expected to fail against `dev`: the transfer path never calls the weighted-average strategy, so a
  // pool-valued item carries no value into TRANSIT. This is finding F7 in #657 comment 7563830685.
  it.skipIf(!realTx).fails("F7: a pool-valued item carries value into TRANSIT", async () => {
    const a = await arrange("weighted_average")
    await a.receive("10", "10000")
    const { dispatched } = await a.transfer("4")
    const transitLayers = await costing.getLayersBySourceLine(
      a.org.id,
      await a.movementLineId(dispatched.dispatchStockMovementId),
    )
    expect(transitLayers.reduce((sum, l) => sum + Number(l.receivedValue), 0)).toBe(4000)
  })

  // Expected to fail against `dev`, and it pins R34: an uncosted dispatch should fail rather than
  // move stock with no value. Today `uncoveredQty` is dropped and dispatch succeeds (finding F6).
  it.skipIf(!realTx).fails("R34: an uncosted FIFO dispatch fails instead of moving stock silently", async () => {
    const a = await arrange("fifo")
    await a.receive("1", "100")
    await expect(a.transfer("5")).rejects.toThrow()
  })
})
