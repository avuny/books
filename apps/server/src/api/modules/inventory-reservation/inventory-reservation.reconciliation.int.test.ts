import { randomUUID } from "node:crypto"
import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull, sql } from "drizzle-orm"
import {
  batches,
  inventoryItemBatches,
  inventoryItems,
  inventoryReservationAllocations,
  inventoryReservations,
  items,
  units,
  warehouseLocations,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * The reservation projections reconcile to their allocation rows (#661 B4).
 *
 * `inventory_items.reserved_qty` and `inventory_item_batches.reserved_qty` are projections the
 * reservation service maintains by hand, and nothing in the schema ties them to the rows they are
 * supposed to summarise. The service states the invariant in its own header: the parent reserved_qty
 * always equals the sum of its batch rows, and an allocation's live quantity is
 * reserved - consumed - released. This file asserts that equality from the database, after a reserve,
 * a partial consume and a release, across two source documents on one item, so a future change to
 * reserve/consume/release that forgets a projection update fails here instead of drifting silently.
 *
 * The reservation service takes row locks (`for update`) on the inventory rows, and the Neon HTTP
 * proxy alone has no sessions, so these tests run only when LOCAL_NEON_WS_PORT points at the wsproxy
 * service (CI sets it; see docs/TESTING.md), the same gate the weighted-average costing tests use.
 */
const realTx = Boolean(process.env.LOCAL_NEON_WS_PORT)

describe("reservation reconciliation (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let stock: typeof import("../stock-movement/index.js").stockMovementService
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults
  let reservation: import("./index.js").InventoryReservationPort

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    stock = (await import("../stock-movement/index.js")).stockMovementService
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
    const { createInventoryReservation } = await import("./index.js")
    reservation = createInventoryReservation({ db })
  })

  /** Organization-local date the reservation service uses to skip expired batches. */
  const TODAY = "2026-12-22"

  /** A fresh organization, one stockable bin and one inventory tracked item. */
  async function arrange({ batchTracked }: { batchTracked: boolean }) {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db.transaction((tx) => seedDefaults(tx, org.id))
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
          // The API refuses expiry tracking at creation (it requires batch tracking, which it applies
          // afterwards), so both flags are set in the database below, where the constraint holds.
          isExpiryTracked: false,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
        },
      }),
      201
    )
    // The item API makes every inventory tracked item batch tracked. The item-level test posts and
    // reserves without batches, so it switches the flag off in the database, as the costing tests do;
    // the batch-level test turns expiry tracking on, which the item constraint allows only with both
    // inventory and batch tracking.
    await db
      .update(items)
      .set({ isBatchTracked: batchTracked, isExpiryTracked: batchTracked })
      .where(eq(items.id, item.id))

    const receive = async (quantity: string, batchId?: string) => {
      const res = await stock.post(owner.id, org.id, {
        type: "purchase",
        lines: [
          {
            itemId: item.id,
            toLocationId: bin!.id,
            quantity,
            batchId: batchId ?? null,
            cost: { source: "DOCUMENT", totalValueMinor: "1000" },
          },
        ],
      })
      if (!res.success) throw new Error(`receive failed: ${res.error}`)
      return res.data
    }

    /** A batch master row with the given expiry; the receipt creates its location balance. */
    const createBatch = async (batchNumber: string, expiresOn: string) => {
      const [row] = await db
        .insert(batches)
        .values({ orgId: org.id, itemId: item.id, batchNumber, expiresOn })
        .returning({ id: batches.id })
      return row!.id
    }

    return {
      owner,
      org,
      itemId: item.id,
      binId: bin!.id,
      warehouseId: bin!.warehouseId,
      receive,
      createBatch,
    }
  }

  const projectionOf = async (orgId: string, itemId: string) => {
    const [row] = await db
      .select({
        inventoryItemId: inventoryItems.id,
        onHand: inventoryItems.onHandQty,
        reserved: inventoryItems.reservedQty,
      })
      .from(inventoryItems)
      .where(and(eq(inventoryItems.orgId, orgId), eq(inventoryItems.itemId, itemId)))
    return row!
  }

  /** Live quantity of every allocation of the item, in the service's own terms. */
  const activeAllocations = (orgId: string, itemId: string) =>
    db
      .select({
        batchRowId: inventoryReservationAllocations.inventoryItemBatchId,
        active: sql<string>`coalesce(sum(${inventoryReservationAllocations.reservedQty} - ${inventoryReservationAllocations.consumedQty} - ${inventoryReservationAllocations.releasedQty}), 0)`,
      })
      .from(inventoryReservationAllocations)
      .where(
        and(
          eq(inventoryReservationAllocations.orgId, orgId),
          eq(inventoryReservationAllocations.itemId, itemId)
        )
      )
      .groupBy(inventoryReservationAllocations.inventoryItemBatchId)

  const allocationRows = (orgId: string, itemId: string) =>
    db
      .select({ id: inventoryReservationAllocations.id })
      .from(inventoryReservationAllocations)
      .where(
        and(
          eq(inventoryReservationAllocations.orgId, orgId),
          eq(inventoryReservationAllocations.itemId, itemId)
        )
      )

  /**
   * The invariant, read from the database: the item projection equals the sum of its active
   * allocations, every batch projection equals the sum of the active allocations that name it, and
   * (for a batch tracked item) the parent projection equals the sum of its batch projections.
   */
  const expectReconciled = async (
    orgId: string,
    itemId: string,
    { batchTracked }: { batchTracked: boolean }
  ) => {
    const projection = await projectionOf(orgId, itemId)
    const byBatch = await activeAllocations(orgId, itemId)
    const itemActive = byBatch.reduce((n, row) => n + Number(row.active), 0)

    expect(Number(projection.reserved)).toBeGreaterThanOrEqual(0)
    expect(Number(projection.reserved)).toBeCloseTo(itemActive, 6)

    const batchRows = await db
      .select({ id: inventoryItemBatches.id, reserved: inventoryItemBatches.reservedQty })
      .from(inventoryItemBatches)
      .where(
        and(eq(inventoryItemBatches.orgId, orgId), eq(inventoryItemBatches.itemId, itemId))
      )
    for (const row of batchRows) {
      const expected = byBatch.find((a) => a.batchRowId === row.id)?.active ?? "0"
      expect(Number(row.reserved)).toBeGreaterThanOrEqual(0)
      expect(Number(row.reserved)).toBeCloseTo(Number(expected), 6)
    }
    if (batchTracked) {
      const batchTotal = batchRows.reduce((n, row) => n + Number(row.reserved), 0)
      expect(Number(projection.reserved)).toBeCloseTo(batchTotal, 6)
    }
  }

  const reservationStatus = async (orgId: string, sourceId: string) => {
    const [row] = await db
      .select({ status: inventoryReservations.status })
      .from(inventoryReservations)
      .where(and(eq(inventoryReservations.orgId, orgId), eq(inventoryReservations.sourceId, sourceId)))
    return row?.status
  }

  it.skipIf(!realTx)(
    "keeps the item projection equal to the sum of active allocations across two sources, a partial consume and a release",
    async () => {
      const a = await arrange({ batchTracked: false })
      await a.receive("10")

      // source_id and source_line_id are uuid columns: the ids are generated, the labels are display only.
      const soA = randomUUID()
      const soB = randomUUID()
      const lineA = randomUUID()
      const lineB = randomUUID()

      const reserve = (sourceId: string, sourceLineId: string, needBaseQty: string) =>
        db.transaction((tx) =>
          reservation.reserve(
            a.org.id,
            {
              sourceType: "SALES_ORDER",
              sourceId,
              policy: "REQUIRE_FULL_RESERVATION",
              today: TODAY,
              lines: [
                {
                  sourceLineId,
                  itemId: a.itemId,
                  warehouseId: a.warehouseId,
                  locationId: a.binId,
                  needBaseQty,
                },
              ],
            },
            tx
          )
        )

      const first = await reserve(soA, lineA, "4")
      expect(first.ok).toBe(true)
      expect(Number((await projectionOf(a.org.id, a.itemId)).reserved)).toBeCloseTo(4, 6)
      await expectReconciled(a.org.id, a.itemId, { batchTracked: false })

      // A second source document on the same item: the projection carries both reservations.
      const second = await reserve(soB, lineB, "3")
      expect(second.ok).toBe(true)
      expect(Number((await projectionOf(a.org.id, a.itemId)).reserved)).toBeCloseTo(7, 6)
      await expectReconciled(a.org.id, a.itemId, { batchTracked: false })

      // The delivery takes part of SO-A: reserved moves to consumed, the projection follows it down.
      const picks = await db.transaction((tx) =>
        reservation.consume(a.org.id, "SALES_ORDER", soA, [{ sourceLineId: lineA, baseQty: "1.5" }], tx)
      )
      expect(picks).toHaveLength(1)
      expect(Number(picks[0]!.baseQty)).toBeCloseTo(1.5, 6)
      expect(Number((await projectionOf(a.org.id, a.itemId)).reserved)).toBeCloseTo(5.5, 6)
      await expectReconciled(a.org.id, a.itemId, { batchTracked: false })

      // SO-B is cancelled: the rest of its allocation is released and its header closes.
      const releasedB = await db.transaction((tx) =>
        reservation.release(a.org.id, "SALES_ORDER", soB, tx)
      )
      expect(Number(releasedB[0]!.releasedBaseQty)).toBeCloseTo(3, 6)
      expect(await reservationStatus(a.org.id, soB)).toBe("CLOSED")
      expect(Number((await projectionOf(a.org.id, a.itemId)).reserved)).toBeCloseTo(2.5, 6)
      await expectReconciled(a.org.id, a.itemId, { batchTracked: false })

      // The allocation rows are never deleted: closing the last reservation zeroes the projections
      // and leaves the history in place.
      const before = await allocationRows(a.org.id, a.itemId)
      await db.transaction((tx) => reservation.release(a.org.id, "SALES_ORDER", soA, tx))
      const after = await allocationRows(a.org.id, a.itemId)
      expect(after).toHaveLength(before.length)
      expect(Number((await projectionOf(a.org.id, a.itemId)).reserved)).toBeCloseTo(0, 6)
      await expectReconciled(a.org.id, a.itemId, { batchTracked: false })
      expect(await reservationStatus(a.org.id, soA)).toBe("CLOSED")

      // A closed source releases nothing a second time.
      const again = await db.transaction((tx) =>
        reservation.release(a.org.id, "SALES_ORDER", soA, tx)
      )
      expect(again).toHaveLength(0)
      await expectReconciled(a.org.id, a.itemId, { batchTracked: false })
    }
  )

  it.skipIf(!realTx)(
    "keeps every batch projection equal to its active allocations, and the parent equal to its batch rows (FEFO)",
    async () => {
      const a = await arrange({ batchTracked: true })
      const soBatch = randomUUID()
      const lineBatch = randomUUID()
      const early = await a.createBatch("LOT-EARLY", "2027-03-31")
      const late = await a.createBatch("LOT-LATE", "2027-09-30")
      await a.receive("4", early)
      await a.receive("6", late)

      // Allocations name the location-level balance row (inventory_item_batches.id), not the batch
      // master, so the per-batch expectations are keyed on those rows.
      const batchRowOf = async (batchId: string) => {
        const [row] = await db
          .select({ id: inventoryItemBatches.id })
          .from(inventoryItemBatches)
          .where(
            and(
              eq(inventoryItemBatches.orgId, a.org.id),
              eq(inventoryItemBatches.itemId, a.itemId),
              eq(inventoryItemBatches.batchId, batchId)
            )
          )
        return row!.id
      }
      const earlyRow = await batchRowOf(early)
      const lateRow = await batchRowOf(late)

      // Five units are needed: FEFO takes the four of the earlier lot and one of the later one.
      const reserved = await db.transaction((tx) =>
        reservation.reserve(
          a.org.id,
          {
            sourceType: "SALES_ORDER",
            sourceId: soBatch,
            policy: "REQUIRE_FULL_RESERVATION",
            today: TODAY,
            lines: [
              {
                sourceLineId: lineBatch,
                itemId: a.itemId,
                warehouseId: a.warehouseId,
                locationId: a.binId,
                needBaseQty: "5",
              },
            ],
          },
          tx
        )
      )
      expect(reserved.ok).toBe(true)
      const byBatch = await activeAllocations(a.org.id, a.itemId)
      expect(Number(byBatch.find((r) => r.batchRowId === earlyRow)?.active ?? 0)).toBeCloseTo(4, 6)
      expect(Number(byBatch.find((r) => r.batchRowId === lateRow)?.active ?? 0)).toBeCloseTo(1, 6)
      await expectReconciled(a.org.id, a.itemId, { batchTracked: true })

      // Two units delivered. The service walks the allocations of this line in its own order
      // (item, then createdAt, then id) and takes what it needs, so which row it reaches first is the
      // service's business, not this test's: the assertion is on the total consumed and on the fact
      // that both projection levels followed it down by exactly what the picks say.
      const picks = await db.transaction((tx) =>
        reservation.consume(
          a.org.id,
          "SALES_ORDER",
          soBatch,
          [{ sourceLineId: lineBatch, baseQty: "2" }],
          tx
        )
      )
      expect(picks.length).toBeGreaterThan(0)
      for (const pick of picks) expect(pick.itemId).toBe(a.itemId)
      const consumedOf = (batchId: string) =>
        picks.filter((p) => p.batchId === batchId).reduce((n, p) => n + Number(p.baseQty), 0)
      const consumedEarly = consumedOf(early)
      const consumedLate = consumedOf(late)
      expect(consumedEarly + consumedLate).toBeCloseTo(2, 6)
      const afterConsume = await activeAllocations(a.org.id, a.itemId)
      expect(Number(afterConsume.find((r) => r.batchRowId === earlyRow)?.active ?? 0)).toBeCloseTo(
        4 - consumedEarly,
        6
      )
      expect(Number(afterConsume.find((r) => r.batchRowId === lateRow)?.active ?? 0)).toBeCloseTo(
        1 - consumedLate,
        6
      )
      await expectReconciled(a.org.id, a.itemId, { batchTracked: true })

      // Cancelling the rest leaves both batch projections at zero and the parent with them.
      await db.transaction((tx) => reservation.release(a.org.id, "SALES_ORDER", soBatch, tx))
      const batchRows = await db
        .select({ reserved: inventoryItemBatches.reservedQty })
        .from(inventoryItemBatches)
        .where(
          and(eq(inventoryItemBatches.orgId, a.org.id), eq(inventoryItemBatches.itemId, a.itemId))
        )
      expect(batchRows).toHaveLength(2)
      for (const row of batchRows) expect(Number(row.reserved)).toBeCloseTo(0, 6)
      expect(Number((await projectionOf(a.org.id, a.itemId)).reserved)).toBeCloseTo(0, 6)
      await expectReconciled(a.org.id, a.itemId, { batchTracked: true })

      // Free stock is the on-hand the reservations gave back: nothing is stranded in the projection.
      const free = await db.transaction((tx) =>
        reservation.freeQty(a.org.id, a.itemId, a.binId, tx)
      )
      expect(Number(free)).toBeCloseTo(10, 6)
    }
  )
})
