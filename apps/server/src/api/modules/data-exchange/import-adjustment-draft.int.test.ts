import { createHash } from "node:crypto"
import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import type { AdvanceImportResponse, ImportJobActionResponse, ImportJobDto } from "@avuny/contracts"
import {
  inventoryAdjustmentReasons,
  inventoryAdjustments,
  inventoryCostEntries,
  items,
  journalEntryLines,
  stockMovements,
  units,
  warehouseLocations,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

// Phase 9 (#142), draft-only guarantee on the real database: an inventory_adjustment import makes
// a DRAFT adjustment and never confirms it, so no stock movement, cost layer or journal line exists.
describe("stock adjustment import makes drafts only (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  it("creates a DRAFT adjustment and posts no movement, cost layer or journal line", async () => {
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
    const [reason] = await db
      .select({ id: inventoryAdjustmentReasons.id })
      .from(inventoryAdjustmentReasons)
      .where(eq(inventoryAdjustmentReasons.code, "COUNT_SHORTAGE"))
      .limit(1)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Import Draft Cement" },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Import Draft Cement Bag",
          categoryId: category.id,
          baseUnitId: unit!.id,
          canAssembled: false,
          isReturnable: true,
          isInventoryTracked: true,
          isBatchTracked: false,
          isExpiryTracked: false,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
        },
      }),
      201
    )
    // The item API makes every inventory tracked item batch tracked; a batch id is out of scope here.
    await db.update(items).set({ isBatchTracked: false }).where(eq(items.id, item.id))

    const headers = ["documentKey", "date", "warehouseId", "reasonId", "itemId", "locationId", "unitId", "countedQuantity", "unitCost"]
    const rows = [["ADJ-1", "2026-01-05", bin!.warehouseId, reason!.id, item.id, bin!.id, unit!.id, "5", "100"]]
    const csv = [headers, ...rows].map((r) => r.join(",")).join("\n")

    const base = `/dataExchange/organizations/${org.id}/data-exchange/imports`
    const job = expectOk(
      await owner.api.post<ImportJobDto>(base, {
        json: {
          entity: "inventory_adjustment",
          fileName: "adjustments.csv",
          fileSize: csv.length,
          fileSha256: createHash("sha256").update(csv).digest("hex"),
          parseSettings: { format: "csv" },
          mode: "CREATE_ONLY",
        },
      }),
      201
    )
    expectOk(
      await owner.api.post(`${base}/${job.id}/rows`, { json: { headers, rows, startRowNo: 1, done: true } }),
      200
    )
    const saved = expectOk(
      await owner.api.put<{ saved: boolean; issues: unknown[] }>(`${base}/${job.id}/mapping`, {
        json: {
          version: 1,
          entity: "inventory_adjustment",
          source: { system: "generic" },
          format: { moneyUnit: "minor" },
          rules: headers.map((h) => ({ target: h, from: { column: h }, steps: [], onEmpty: "ignore" })),
        },
      }),
      200
    )
    expect(saved.issues).toEqual([])
    expect(saved.saved).toBe(true)
    let validation
    do {
      validation = expectOk(await owner.api.post(`${base}/${job.id}/validate`, { json: {} }), 200)
    } while ((validation as { done?: boolean }).done === false)

    expectOk(await owner.api.post<ImportJobActionResponse>(`${base}/${job.id}/start`, { json: {} }), 200)
    let step: AdvanceImportResponse
    do {
      step = expectOk(await owner.api.post<AdvanceImportResponse>(`${base}/${job.id}/advance`, { json: {} }), 200)
    } while (step.remaining > 0)
    expect(step.job.createdCount).toBe(1)
    expect(step.job.failedCount).toBe(0)

    const made = await db.select().from(inventoryAdjustments).where(eq(inventoryAdjustments.orgId, org.id))
    expect(made).toHaveLength(1)
    expect(made[0]!.status).toBe("DRAFT")
    // Import never confirms: nothing was posted to stock, cost or the ledger.
    expect(await db.select({ id: stockMovements.id }).from(stockMovements).where(eq(stockMovements.orgId, org.id))).toHaveLength(0)
    expect(await db.select({ id: inventoryCostEntries.id }).from(inventoryCostEntries).where(eq(inventoryCostEntries.orgId, org.id))).toHaveLength(0)
    expect(await db.select({ id: journalEntryLines.id }).from(journalEntryLines).where(eq(journalEntryLines.orgId, org.id))).toHaveLength(0)
  })
})
