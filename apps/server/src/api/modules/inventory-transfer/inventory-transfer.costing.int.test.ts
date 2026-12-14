import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import {
  inventoryCostAllocations,
  inventoryCostEntries,
  inventoryCostLayers,
  inventoryCostPools,
  inventoryItems,
  items,
  stockMovementLines,
  stockMovements,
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
 * F7 is a plain `it`: R33 and AC7 say a transfer on the global WAC pool is an internal move - the
 * valuation engine's `move` returns early for a weighted-average item, so a dispatch writes no transit
 * layer and the pool's value is unchanged. The case asserts that, and it is the assertion the engine has
 * to move with: whoever changes `valuation-engine.move` for WAC converts this case in the same change.
 * It was `it.fails` until #1471, which is the trap - `it.fails` passes by failing, so an engine change
 * that wrote the transit layer would have turned the suite green while double-counting the pool.
 *
 * F8, the double cost that blocked every FIFO transfer, is fixed in this change: the transfer no longer
 * costs the movement lines the stock engine already costs, so the dispatch and receive cases below are
 * plain `it` again. They were `it.fails` while the defect stood.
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

  // A transfer line is a real move (contracts `resolveSides`: from = move_out, to = move_in), so the
  // stock engine costs it: `stock-movement.service.ts` step 6b takes `l.fromIntent && l.toIntent` and
  // calls `deps.costing.moveLine` -> `valuationEngine.move`, which takes the source layers and writes
  // the inherited transit layers for that movement line. This case was `it.fails` while the transfer
  // cost the same line a second time (F8, run 48647278877 job 149515294501: a second allocation for the
  // same (movement line, cost layer), rejected by `ux_inventory_cost_allocation_org_line_layer`). The
  // transfer no longer does that, so the engine's layers are the only ones written and it is a plain
  // `it` again.
  it.skipIf(!realTx)("FIFO: dispatch depletes the source layers and creates transit layers of equal value", async () => {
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

  // The receive step has the same shape as the dispatch: transit -> destination bin is a real move, so
  // the engine derives the destination layers from the transit layers it just created. Plain `it` since
  // F8 was fixed; it was `it.fails` only because the dispatch threw before this case could run.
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

  // R33 (`docs/modules/inventory-costing/SPEC.md:154`) and AC7 (`SPEC.md:380`): a transfer on the global
  // WAC pool is an internal move - the pool is unchanged and nothing is carried into TRANSIT.
  // `valuation-engine.move` returns before touching anything when the method is WAC, so the dispatch
  // writes no layer at all.
  //
  // This assertion and that early return move together. An engine change that starts writing a transit
  // layer for WAC makes the pool's value count twice - once in the pool, once in transit - and this case
  // is what fails when it does. It was `it.fails` until #1471: `it.fails` passes by failing, so the same
  // change would have turned the suite green. Finding F7 in #657 comment 7563830685.
  it.skipIf(!realTx)("F7: a WAC transfer carries no value into TRANSIT and leaves the pool's value alone", async () => {
    const a = await arrange("weighted_average")
    await a.receive("10", "10000")
    const before = await a.poolOf()
    expect(before).not.toBeNull()
    const entriesBefore = await a.entriesCount()

    const { dispatched } = await a.transfer("4")

    const transitLayers = await costing.getLayersBySourceLine(
      a.org.id,
      await a.movementLineId(dispatched.dispatchStockMovementId),
    )
    expect(transitLayers).toHaveLength(0)

    const after = await a.poolOf()
    expect(after!.totalValue).toBe(before!.totalValue)
    // A WAC transfer is not a value movement for the pool, so neither leg writes an entry.
    expect(await a.entriesCount()).toBe(entriesBefore)
  })

  it.skipIf(!realTx)("FIFO: closing a transfer short writes the lost value off the transit layer", async () => {
    const a = await arrange("fifo")
    await a.receive("10", "10000")
    const { draft, dispatched, allocations } = await a.dispatchOnly("4")
    await transfers.receive(a.owner.id, a.org.id, draft.id, {
      lines: [{ allocationId: allocations[0]!.id, baseQuantity: "2" }],
    })

    // Two of the four are in transit: the dispatch line's layers hold 2 and 2000 of the 4000.
    const dispatchLineId = await a.movementLineId(dispatched.dispatchStockMovementId)
    const beforeLoss = await costing.getLayersBySourceLine(a.org.id, dispatchLineId)
    const openQty = (rows: typeof beforeLoss) => rows.reduce((sum, l) => sum + Number(l.remainingQty), 0)
    const openValue = (rows: typeof beforeLoss) => rows.reduce((sum, l) => sum + Number(l.remainingValue), 0)
    expect(openQty(beforeLoss)).toBe(2)
    expect(openValue(beforeLoss)).toBe(2000)

    const closed = must(await transfers.closeShort(a.owner.id, a.org.id, draft.id))
    const lossMovementId = closed.events.find((event) => event.kind === "LOSS")?.stockMovementId ?? null
    const lossLineId = await a.movementLineId(lossMovementId)

    // The write-off empties the transit layers rather than leaving the value behind on them.
    const afterLoss = await costing.getLayersBySourceLine(a.org.id, dispatchLineId)
    expect(openQty(afterLoss)).toBe(0)
    expect(openValue(afterLoss)).toBe(0)

    // And the value is recorded against the loss movement line, which is the whole point of a write-off.
    const written = await db
      .select({
        qty: inventoryCostAllocations.allocatedQty,
        value: inventoryCostAllocations.allocatedValue,
      })
      .from(inventoryCostAllocations)
      .where(
        and(
          eq(inventoryCostAllocations.orgId, a.org.id),
          eq(inventoryCostAllocations.outgoingMovementLineId, lossLineId)
        )
      )
    expect(written).toHaveLength(1)
    expect(Number(written[0]!.qty)).toBe(2)
    expect(Number(written[0]!.value)).toBe(2000)
  })

  // The counterpart to the FIFO case above, and the reason the write-off is safe to call for every item:
  // step 6b costs a from-only line for a weighted-average item, so the engine already writes that loss
  // off the pool and the transfer's write-off must find no layers and create no allocation. If it did
  // create one, both would cost the same line and `ux_inventory_cost_allocation_org_line_layer` would
  // reject the posting. This case fails if the write-off ever starts costing a pool-valued loss twice.
  it.skipIf(!realTx)("WAC: closing a transfer short lets the engine cost the loss and writes nothing off itself", async () => {
    const a = await arrange("weighted_average")
    await a.receive("10", "10000")
    const poolBefore = await a.poolOf()
    expect(poolBefore).not.toBeNull()

    const { draft, allocations } = await a.dispatchOnly("4")
    await transfers.receive(a.owner.id, a.org.id, draft.id, {
      lines: [{ allocationId: allocations[0]!.id, baseQuantity: "2" }],
    })

    const closed = must(await transfers.closeShort(a.owner.id, a.org.id, draft.id))
    const lossMovementId = closed.events.find((event) => event.kind === "LOSS")?.stockMovementId ?? null
    const lossLineId = await a.movementLineId(lossMovementId)

    // No allocation on the loss line: the pool carried the value, and only the engine costed it.
    const written = await db
      .select({ id: inventoryCostAllocations.id })
      .from(inventoryCostAllocations)
      .where(
        and(
          eq(inventoryCostAllocations.orgId, a.org.id),
          eq(inventoryCostAllocations.outgoingMovementLineId, lossLineId)
        )
      )
    expect(written).toHaveLength(0)

    // The two lost units left the pool at its average of 1000 each. The two received ones did not: a
    // transfer is not a value movement for the pool (AC7).
    const after = await a.poolOf()
    expect(Number(after!.onHandQty)).toBe(Number(poolBefore!.onHandQty) - 2)
    expect(Number(after!.totalValue)).toBe(Number(poolBefore!.totalValue) - 2000)
  })

  // 001's ask on #1303, and 002's: the service-level abort case runs on a fake port, so it shows the
  // service stops, not that the writes it already made are rolled back. This case forces the state the
  // abort exists for - a transit layer set that cannot cover the loss - inside a real transaction, fails
  // the close-short, and then reads the database back to prove nothing from the failed attempt survived.
  // Forcing the layers means reaching for the row: no application path produces this state, which is the
  // whole reason the abort is an assertion rather than a branch.
  it.skipIf(!realTx)("FIFO: a loss the transit layers cannot cover aborts the close-short and rolls every write back", async () => {
    const a = await arrange("fifo")
    await a.receive("10", "10000")
    const { draft, dispatched, allocations } = await a.dispatchOnly("4")
    await transfers.receive(a.owner.id, a.org.id, draft.id, {
      lines: [{ allocationId: allocations[0]!.id, baseQuantity: "2" }],
    })

    const dispatchLineId = await a.movementLineId(dispatched.dispatchStockMovementId)
    const [dispatchLine] = await db
      .select({ toLocationId: stockMovementLines.toLocationId })
      .from(stockMovementLines)
      .where(eq(stockMovementLines.id, dispatchLineId))
    const transitInventoryItemId = await a.invItemAt(dispatchLine!.toLocationId!)

    // Two units are still in transit and their layers hold 2000. Leave one unit on the layer, so the loss
    // of two cannot be covered and one unit's value would have nowhere to go.
    const open = await costing.getLayersBySourceLine(a.org.id, dispatchLineId)
    expect(open.reduce((sum, l) => sum + Number(l.remainingQty), 0)).toBe(2)
    await db
      .update(inventoryCostLayers)
      // quantity() is numeric and reads back as a decimal string; money() is a bigint in number mode.
      .set({ remainingQty: "1", remainingValue: 1000 })
      .where(eq(inventoryCostLayers.id, open[0]!.id))

    const snapshot = async () => {
      const [transit] = await db
        .select({ onHandQty: inventoryItems.onHandQty })
        .from(inventoryItems)
        .where(eq(inventoryItems.id, transitInventoryItemId))
      const allocationsCount = (
        await db
          .select({ id: inventoryCostAllocations.id })
          .from(inventoryCostAllocations)
          .where(eq(inventoryCostAllocations.orgId, a.org.id))
      ).length
      const layersCount = (
        await db
          .select({ id: inventoryCostLayers.id })
          .from(inventoryCostLayers)
          .where(eq(inventoryCostLayers.orgId, a.org.id))
      ).length
      const movementsCount = (
        await db
          .select({ id: stockMovements.id })
          .from(stockMovements)
          .where(eq(stockMovements.orgId, a.org.id))
      ).length
      const detail = must(await transfers.get(a.owner.id, a.org.id, draft.id))
      return {
        onHandAtTransit: transit!.onHandQty,
        allocations: allocationsCount,
        layers: layersCount,
        movements: movementsCount,
        status: detail.status,
        events: detail.events.length,
        lostQty: detail.lines.flatMap((l) => l.allocations).find((x) => x.id === allocations[0]!.id)?.lostBaseQty,
      }
    }

    const before = await snapshot()
    // numeric reads back at the column's scale, so compare the value rather than its formatting.
    expect(Number(before.onHandAtTransit)).toBe(2)

    const res = await transfers.closeShort(a.owner.id, a.org.id, draft.id)
    expect(res.success).toBe(false)
    if (res.success) return
    expect(res.error).toBe("INVENTORY_TRANSFER_POSTING_FAILED")

    // Everything the failed attempt wrote inside the transaction is gone: the movement the loss posted, the
    // on-hand it took from transit, the allocations and the layers it touched, the event, and the counters.
    const after = await snapshot()
    expect(after).toEqual(before)
    // And the transfer is still open, so the operator can retry once the layer set is right.
    expect(after.status).toBe("PARTIALLY_RECEIVED")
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
