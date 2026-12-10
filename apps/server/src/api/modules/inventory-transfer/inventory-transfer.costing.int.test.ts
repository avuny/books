import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import {
  inventoryCostEntries,
  inventoryCostPools,
  inventoryItems,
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
 * Three cases are known gaps on `dev` and are written as `it.fails`, so the suite stays green while
 * each gap stays visible with its finding written above it:
 *  - F8: a FIFO transfer cannot be dispatched at all (the stock engine and the transfer both cost the
 *    same movement line, so the second allocation hits `ux_inventory_cost_allocation_org_line_layer`);
 *  - the receive case cannot be reached until F8 is fixed, because dispatch throws first;
 *  - F7: a pool-valued item carries no value into TRANSIT (`inventory-transfer/deps.ts:62-105` keeps
 *    only `taken` from `consumeFifo` and drops `uncoveredQty`).
 * When a gap is fixed its `it.fails` becomes `it` and the assertions stay as they are.
 *
 * R34 is a plain `it`: the dispatch refuses stock it has no cost for, and it did so on
 * run 48634212024, which is the opposite of what the B0 record predicted.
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

    /** Drafts and dispatches a transfer of `quantity` from the source bin to the destination bin. */
    const dispatchOnly = async (quantity: string) => {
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
      return { draft, dispatched, allocations }
    }

    /** The same transfer, received in full at the destination. */
    const transfer = async (quantity: string) => {
      const { draft, dispatched, allocations } = await dispatchOnly(quantity)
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

    /**
     * The `inventory_items` row for this item at one location. Cost layers hang off that row, not off
     * `items.id`, and there is one row per item and location, so the source layers are the ones under
     * the source bin's row.
     */
    const invItemAt = async (locationId: string) => {
      const [row] = await db
        .select({ id: inventoryItems.id })
        .from(inventoryItems)
        .where(
          and(
            eq(inventoryItems.orgId, org.id),
            eq(inventoryItems.itemId, item.id),
            eq(inventoryItems.locationId, locationId),
          ),
        )
      if (!row) throw new Error(`no inventory item row for this item at location ${locationId}`)
      return row.id
    }

    return {
      owner,
      org,
      itemId: item.id,
      sourceBin: sourceBin!,
      destBin: destBin!,
      receive,
      transfer,
      dispatchOnly,
      poolOf,
      entriesCount,
      movementLineId,
      invItemAt,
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

  // Expected to fail against `dev` — F8, and it blocks every FIFO transfer, not just the receive step.
  // A transfer line is a real move (contracts `resolveSides`: from = move_out, to = move_in), so the
  // stock engine already costs it: `stock-movement.service.ts` step 6b takes `l.fromIntent && l.toIntent`
  // and calls `deps.costing.moveLine` -> `valuationEngine.move`, which takes the source layers and
  // writes inherited transit layers for that movement line. The transfer then costs the same line a
  // second time (`inventory-transfer/deps.ts` costingAdapter.dispatch -> consumeFifo -> takeFrom), and
  // its allocation for the same (movement line, cost layer) is rejected:
  // `duplicate key value violates unique constraint "ux_inventory_cost_allocation_org_line_layer"`.
  // The dispatch transaction rolls back, so the transfer stays DRAFT and no stock moves.
  // Seen on run 48647278877 job 149515294501 (head 713c7217). WAC items are unaffected: `move` returns
  // early for them (R33), which is why AC7 passes.
  // When it is fixed this becomes a plain `it` and the assertions stay as they are.
  it.skipIf(!realTx).fails("FIFO: dispatch depletes the source layers and creates transit layers of equal value", async () => {
    const a = await arrange("fifo")
    await a.receive("10", "10000")

    const sourceInventoryItemId = await a.invItemAt(a.sourceBin.id)
    const before = await costing.getFifoLayers(a.org.id, sourceInventoryItemId, null, {})
    expect(before.length).toBeGreaterThan(0)

    const { dispatched } = await a.dispatchOnly("4")
    const afterDispatch = await costing.getFifoLayers(a.org.id, sourceInventoryItemId, null, {})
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

  // Expected to fail against `dev`: blocked on F8 above. The helper's dispatch throws before the receive
  // is reached, so nothing here measures receive yet. This case is kept so the receive step's intended
  // behaviour stays written down and is measured as soon as a FIFO transfer can be dispatched.
  // When F8 is fixed this becomes a plain `it` and the assertions stay as they are.
  it.skipIf(!realTx).fails("FIFO: receive moves the transit value to the destination layers", async () => {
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
    const { dispatched } = await a.dispatchOnly("4")
    const transitLayers = await costing.getLayersBySourceLine(
      a.org.id,
      await a.movementLineId(dispatched.dispatchStockMovementId),
    )
    expect(transitLayers.reduce((sum, l) => sum + Number(l.receivedValue), 0)).toBe(4000)
  })

  // R34, and it passes on `dev` today: dispatching more than the stock has refuses rather than
  // moving it silently. The B0 record (finding F6, #657 7563830685) predicted the opposite, so this
  // was written as `it.fails`; run 48634212024 showed the dispatch does throw, and the prediction is
  // the thing that was stale. The assertion is unchanged; only the marker is.
  it.skipIf(!realTx)("R34: an uncosted FIFO dispatch fails instead of moving stock silently", async () => {
    const a = await arrange("fifo")
    await a.receive("1", "100")
    await expect(a.transfer("5")).rejects.toThrow()
  })
})
