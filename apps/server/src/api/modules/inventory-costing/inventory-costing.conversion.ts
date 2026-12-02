import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm"
import {
  InventoryCostingErrorCode as ErrCode,
  averageUnitCost,
  fromMicro,
  inventoryCostingTranslationsEn,
  toMicro,
} from "@avuny/contracts"
import {
  inventoryCostAllocations,
  inventoryCostEntries,
  inventoryCostLayers,
  inventoryCostPools,
  inventoryItems,
  items,
  organizations,
  type DB,
  type Tx,
} from "@avuny/db"

/**
 * Valuation method conversion and readiness (inventory-costing SPEC 4.7 R36, 5.4, AC13, AC17).
 *
 * FIFO to WAC: in one transaction with the item row and its cost rows locked, the stock quantity must equal
 * the quantity left in the FIFO layers. The layers are then closed through allocations of kind CONVERSION
 * (never deleted), the pool is created with their quantity and value, a CONVERSION entry is written and the
 * item method is flipped. The total value does not change, so there is no journal.
 */
type Err = (typeof ErrCode)[keyof typeof ErrCode]
const msg = (e: Err) => (inventoryCostingTranslationsEn.errors as Record<string, string>)[e] ?? e

export interface DriftRow {
  inventoryItemId: string
  locationId: string
  onHandQty: string
  layerQty: string
  differenceQty: string
}
export type ConversionResult =
  | { ok: true; converted: boolean; method: "weighted_average"; qty: string; valueMinor: string; poolId: string | null }
  | { ok: false; error: Err; msg: string; drift?: DriftRow[] }

export interface ReadinessItem {
  itemId: string
  name: string
  onHandQty: string
  poolQty: string
  layerQty: string
  /** Why the item cannot be used yet. */
  problem: "NO_POOL" | "POOL_DIFFERS_FROM_STOCK"
}
export interface ReadinessReport {
  /** Items marked weighted average that hold stock but whose pool does not match it yet (SPEC 5.4, W8). */
  notReady: ReadinessItem[]
  /** Legacy layers with received value 0 that were flagged for review by this call. Values are not changed. */
  flaggedLayers: number
}

export function createInventoryCostingConversion({ db }: { db: DB }) {
  const fail = (error: Err, drift?: DriftRow[]): ConversionResult => ({ ok: false, error, msg: msg(error), drift })

  /** Sums in millionths so decimals are exact. */
  const sumMicro = (values: string[]) => values.reduce((n, v) => n + toMicro(v), 0n)
  /** A signed difference in millionths as a quantity string (fromMicro refuses negatives). */
  const signed = (micro: bigint) => (micro < 0n ? `-${fromMicro(-micro)}` : fromMicro(micro))

  async function convertInTx(actorId: string | null, orgId: string, itemId: string, tx: Tx): Promise<ConversionResult> {
    const [item] = await tx
      .select({ method: items.inventoryValuationMethod })
      .from(items)
      .where(and(eq(items.orgId, orgId), eq(items.id, itemId)))
      .for("update")
      .limit(1)
    if (!item) return fail(ErrCode.COST_SOURCE_NOT_FOUND)

    if (item.method === "weighted_average") {
      // Idempotent: a second call returns the current state.
      const [pool] = await tx
        .select()
        .from(inventoryCostPools)
        .where(
          and(
            eq(inventoryCostPools.orgId, orgId),
            eq(inventoryCostPools.itemId, itemId),
            isNull(inventoryCostPools.scopeWarehouseId)
          )
        )
        .limit(1)
      return {
        ok: true,
        converted: false,
        method: "weighted_average",
        qty: pool?.onHandQty ?? "0",
        valueMinor: String(pool?.totalValue ?? 0),
        poolId: pool?.id ?? null,
      }
    }

    // All stock rows of the item first, then its open layers, in a fixed order (R41).
    const stock = await tx
      .select({ id: inventoryItems.id, locationId: inventoryItems.locationId, onHand: inventoryItems.onHandQty })
      .from(inventoryItems)
      .where(and(eq(inventoryItems.orgId, orgId), eq(inventoryItems.itemId, itemId)))
      .orderBy(inventoryItems.id)
      .for("update")
    const layers = await tx
      .select()
      .from(inventoryCostLayers)
      .where(
        and(
          eq(inventoryCostLayers.orgId, orgId),
          eq(inventoryCostLayers.itemId, itemId),
          gt(inventoryCostLayers.remainingQty, "0")
        )
      )
      .orderBy(inventoryCostLayers.id)
      .for("update")

    // 1. Reconcile. The totals must match; the per location difference is returned to help fix it.
    const onHandTotal = sumMicro(stock.map((s) => s.onHand))
    const layerTotal = sumMicro(layers.map((l) => l.remainingQty))
    if (onHandTotal !== layerTotal) {
      const rows = new Map<string, DriftRow>()
      for (const s of stock) {
        rows.set(s.id, {
          inventoryItemId: s.id,
          locationId: s.locationId,
          onHandQty: s.onHand,
          layerQty: "0",
          differenceQty: s.onHand,
        })
      }
      for (const l of layers) {
        const row = rows.get(l.inventoryItemId)
        const layerQty = fromMicro(toMicro(row?.layerQty ?? "0") + toMicro(l.remainingQty))
        rows.set(l.inventoryItemId, {
          inventoryItemId: l.inventoryItemId,
          locationId: row?.locationId ?? "",
          onHandQty: row?.onHandQty ?? "0",
          layerQty,
          differenceQty: signed(toMicro(row?.onHandQty ?? "0") - toMicro(layerQty)),
        })
      }
      return fail(
        ErrCode.COST_CONVERSION_DRIFT,
        [...rows.values()].filter((r) => toMicro(r.differenceQty) !== 0n)
      )
    }

    // One currency per pool.
    const currencies = [...new Set(layers.map((l) => l.currency))]
    if (currencies.length > 1) return fail(ErrCode.COST_CURRENCY_MISMATCH)
    let currency = currencies[0]
    if (!currency) {
      const [org] = await tx
        .select({ currency: organizations.defaultCurrency })
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .limit(1)
      currency = org?.currency ?? "USD"
    }

    const qtyMicro = layerTotal
    const valueMinor = layers.reduce((n, l) => n + BigInt(l.remainingValue), 0n)

    // 2. The pool. A pool that already holds stock means something else wrote to it: stop.
    await tx.insert(inventoryCostPools).values({ orgId, itemId, currency }).onConflictDoNothing()
    const [pool] = await tx
      .select()
      .from(inventoryCostPools)
      .where(
        and(
          eq(inventoryCostPools.orgId, orgId),
          eq(inventoryCostPools.itemId, itemId),
          isNull(inventoryCostPools.scopeWarehouseId)
        )
      )
      .for("update")
      .limit(1)
    if (!pool) return fail(ErrCode.COST_POOL_INCONSISTENT)
    if (toMicro(pool.onHandQty) !== 0n || BigInt(pool.totalValue) !== 0n) return fail(ErrCode.COST_POOL_INCONSISTENT)
    if (pool.currency !== currency) return fail(ErrCode.COST_CURRENCY_MISMATCH)

    // 3. The CONVERSION entry, then the layers are closed through CONVERSION allocations.
    const now = new Date()
    const seq = pool.seq + 1
    const unit = qtyMicro > 0n ? averageUnitCost({ qtyMicro, valueMinor }) : "0"
    const [entry] = await tx
      .insert(inventoryCostEntries)
      .values({
        orgId,
        poolId: pool.id,
        itemId,
        movementLineId: null,
        kind: "CONVERSION",
        qtyDelta: fromMicro(qtyMicro),
        valueDelta: Number(valueMinor),
        qtyAfter: fromMicro(qtyMicro),
        valueAfter: Number(valueMinor),
        unitCost: unit,
        seq,
        costSource: "CONVERSION",
        isZeroCost: false,
        currency,
        effectiveAt: now,
        createdBy: actorId,
      })
      .returning()
    if (!entry) throw new Error("Failed to insert the conversion entry")
    if (layers.length > 0) {
      await tx.insert(inventoryCostAllocations).values(
        layers.map((l) => ({
          orgId,
          outgoingMovementLineId: null,
          costLayerId: l.id,
          kind: "CONVERSION" as const,
          conversionEntryId: entry.id,
          allocatedQty: l.remainingQty,
          allocatedValue: l.remainingValue,
        }))
      )
      await tx
        .update(inventoryCostLayers)
        .set({ remainingQty: "0", remainingValue: 0, updatedAt: sql`now()` })
        .where(
          and(
            eq(inventoryCostLayers.orgId, orgId),
            inArray(
              inventoryCostLayers.id,
              layers.map((l) => l.id)
            )
          )
        )
    }
    await tx
      .update(inventoryCostPools)
      .set({
        onHandQty: fromMicro(qtyMicro),
        totalValue: Number(valueMinor),
        avgUnitCost: unit,
        seq,
        updatedAt: sql`now()`,
      })
      .where(and(eq(inventoryCostPools.orgId, orgId), eq(inventoryCostPools.id, pool.id)))

    // 4. Flip the method. No journal: the total value did not change.
    await tx
      .update(items)
      .set({ inventoryValuationMethod: "weighted_average" })
      .where(and(eq(items.orgId, orgId), eq(items.id, itemId)))

    return {
      ok: true,
      converted: true,
      method: "weighted_average",
      qty: fromMicro(qtyMicro),
      valueMinor: valueMinor.toString(),
      poolId: pool.id,
    }
  }

  return {
    /** FIFO to WAC for one item (R36). Pass `tx` to run inside a caller's transaction. */
    async convertToWeightedAverage(
      actorId: string | null,
      orgId: string,
      itemId: string,
      tx?: Tx
    ): Promise<ConversionResult> {
      if (tx) return convertInTx(actorId, orgId, itemId, tx)
      class Rollback extends Error {
        constructor(readonly result: ConversionResult) {
          super("rollback")
        }
      }
      try {
        return await db.transaction(async (t) => {
          const res = await convertInTx(actorId, orgId, itemId, t)
          // A failure value would commit what was written before it, so throw to roll back.
          if (!res.ok) throw new Rollback(res)
          return res
        })
      } catch (err) {
        if (err instanceof Rollback) return err.result
        throw err
      }
    },

    /**
     * Readiness report (SPEC 5.4, AC17): weighted average items with stock whose pool is missing or
     * does not match the stock, plus the backfill that flags legacy layers with received value 0 for review.
     * The flagging is idempotent and changes no value.
     */
    async readinessReport(orgId: string, tx?: Tx): Promise<ReadinessReport> {
      const exec = tx ?? db
      const flagged = await exec
        .update(inventoryCostLayers)
        .set({ needsReview: true })
        .where(
          and(
            eq(inventoryCostLayers.orgId, orgId),
            eq(inventoryCostLayers.receivedValue, 0),
            isNull(inventoryCostLayers.costSource),
            eq(inventoryCostLayers.needsReview, false)
          )
        )
        .returning({ id: inventoryCostLayers.id })

      const wacItems = await exec
        .select({ itemId: items.id, name: items.name })
        .from(items)
        .where(and(eq(items.orgId, orgId), eq(items.inventoryValuationMethod, "weighted_average")))
        .orderBy(items.name)
      const ids = wacItems.map((i) => i.itemId)
      const stockRows = ids.length
        ? await exec
            .select({ itemId: inventoryItems.itemId, onHand: inventoryItems.onHandQty })
            .from(inventoryItems)
            .where(and(eq(inventoryItems.orgId, orgId), inArray(inventoryItems.itemId, ids)))
        : []
      const poolRows = ids.length
        ? await exec
            .select({ itemId: inventoryCostPools.itemId, qty: inventoryCostPools.onHandQty })
            .from(inventoryCostPools)
            .where(
              and(
                eq(inventoryCostPools.orgId, orgId),
                inArray(inventoryCostPools.itemId, ids),
                isNull(inventoryCostPools.scopeWarehouseId)
              )
            )
        : []
      const layerRows = ids.length
        ? await exec
            .select({ itemId: inventoryCostLayers.itemId, qty: inventoryCostLayers.remainingQty })
            .from(inventoryCostLayers)
            .where(and(eq(inventoryCostLayers.orgId, orgId), inArray(inventoryCostLayers.itemId, ids)))
        : []
      const totalOf = (list: { itemId: string; qty: string }[], id: string) =>
        sumMicro(list.filter((r) => r.itemId === id).map((r) => r.qty))
      const rows = wacItems.map((i) => {
        const pool = poolRows.find((p) => p.itemId === i.itemId)
        return {
          itemId: i.itemId,
          name: i.name,
          onHand: fromMicro(sumMicro(stockRows.filter((r) => r.itemId === i.itemId).map((r) => r.onHand))),
          poolQty: pool ? pool.qty : null,
          layerQty: fromMicro(totalOf(layerRows, i.itemId)),
        }
      })

      const notReady: ReadinessItem[] = []
      for (const r of rows) {
        const onHand = toMicro(r.onHand)
        if (onHand === 0n) continue
        if (r.poolQty === null) {
          notReady.push({ itemId: r.itemId, name: r.name, onHandQty: r.onHand, poolQty: "0", layerQty: r.layerQty, problem: "NO_POOL" })
        } else if (toMicro(r.poolQty) !== onHand) {
          notReady.push({ itemId: r.itemId, name: r.name, onHandQty: r.onHand, poolQty: r.poolQty, layerQty: r.layerQty, problem: "POOL_DIFFERS_FROM_STOCK" })
        }
      }
      return { notReady, flaggedLayers: flagged.length }
    },
  }
}

export type InventoryCostingConversion = ReturnType<typeof createInventoryCostingConversion>
