import { and, asc, eq, inArray, sql } from "drizzle-orm"
import { importRows, items, warehouseLocations, warehouses, type DB } from "@avuny/db"
import { purchaseOrderService } from "../purchase-order/index.js"
import { salesOrderService } from "../sales-order/index.js"
import { accountingService } from "../accounting/index.js"
import { inventoryAdjustmentService } from "../inventory-adjustment/index.js"
import { assembleAdjustment, assembleDocument, assembleJournal, totalMismatch, type DocumentDefaults, type DocumentRow } from "./document-assemble.js"
import { createExternalIdRecorder } from "./external-ids.js"
import type { EntityWriter, WriteOutcome } from "./data-exchange.types.js"

type Created = { success: true; data: { id: string; number: string; totalAmount: string } } | { success: false; error: string; msg: string }

/**
 * Writers for document entities. The lead row of a document carries the work: it loads every row of
 * the same document key from the job, builds one create input and calls the module service once,
 * so a document is created whole or not at all. Only DRAFT orders are created. The server numbers
 * them; the source number is kept as the external id.
 */
export function createDocumentWriters(db: DB): Record<string, EntityWriter> {
  const recordExternalId = createExternalIdRecorder(db)

  const load = async (orgId: string, jobId: string, key: string) => {
    const rows = await db
      .select({ rowNo: importRows.rowNo, action: importRows.action, input: importRows.input })
      .from(importRows)
      .where(and(eq(importRows.orgId, orgId), eq(importRows.jobId, jobId), sql`${importRows.match}->>'key' = ${key}`))
      .orderBy(asc(importRows.rowNo))
    const docRows: DocumentRow[] = rows.map((r) => ({ rowNo: r.rowNo, action: r.action, input: (r.input ?? {}) as Record<string, unknown> }))
    const itemIds = [...new Set(docRows.map((r) => String(r.input.itemId ?? "")).filter(Boolean))]
    const unitRows = itemIds.length
      ? await db.select({ id: items.id, unitId: items.baseUnitId }).from(items).where(and(eq(items.orgId, orgId), inArray(items.id, itemIds)))
      : []
    const [def] = await db.select({ id: warehouses.id }).from(warehouses).where(and(eq(warehouses.orgId, orgId), eq(warehouses.isDefault, true)))
    const whIds = [...new Set([...docRows.map((r) => r.input.warehouseId as string | undefined).filter((v): v is string => !!v), ...(def ? [def.id] : [])])]
    const locs = whIds.length
      ? await db
          .select({ id: warehouseLocations.id, warehouseId: warehouseLocations.warehouseId })
          .from(warehouseLocations)
          .where(
            and(
              eq(warehouseLocations.orgId, orgId),
              inArray(warehouseLocations.warehouseId, whIds),
              eq(warehouseLocations.isStockable, true),
              eq(warehouseLocations.isActive, true),
              eq(warehouseLocations.isBlocked, false)
            )
          )
      : []
    const singleLocation = new Map<string, string | null>()
    for (const l of locs) singleLocation.set(l.warehouseId, singleLocation.has(l.warehouseId) ? null : l.id)
    const defaults: DocumentDefaults = {
      defaultWarehouseId: def?.id ?? null,
      itemUnits: new Map(unitRows.map((u) => [u.id, u.unitId])),
      singleLocation,
    }
    return { docRows, defaults }
  }

  const make =
    (kind: "sales" | "purchase", entity: string, create: (a: string, o: string, i: never) => Promise<unknown>): EntityWriter =>
    async ({ actorId, orgId, jobId, sourceSystem }, _action, raw): Promise<WriteOutcome> => {
      const documentKey = String(raw.documentKey ?? "").trim()
      if (!jobId || !documentKey) return { ok: false, code: "IMPORT_GROUP_INVALID", message: "The document has no number" }
      const key = documentKey.toLowerCase()
      const { docRows, defaults } = await load(orgId, jobId, key)
      const built = assembleDocument(kind, docRows, defaults)
      if (!built.ok) return { ok: false, code: built.code, message: built.message }
      const result = (await create(actorId, orgId, built.input as never)) as Created
      if (!result.success) return { ok: false, code: result.error, message: result.msg }
      await recordExternalId({ orgId, entity, sourceSystem: sourceSystem ?? "generic", externalId: documentKey, internalId: result.data.id, jobId })
      const mismatch = totalMismatch(built.expectedTotal, result.data.totalAmount, built.lineCount)
      return { ok: true, id: result.data.id, number: result.data.number, warnings: mismatch ? [mismatch] : undefined }
    }

  const journal: EntityWriter = async ({ actorId, orgId, jobId, sourceSystem }, _action, raw): Promise<WriteOutcome> => {
    const documentKey = String(raw.documentKey ?? "").trim()
    if (!jobId || !documentKey) return { ok: false, code: "IMPORT_GROUP_INVALID", message: "The entry has no number" }
    const rows = await db
      .select({ rowNo: importRows.rowNo, action: importRows.action, input: importRows.input })
      .from(importRows)
      .where(and(eq(importRows.orgId, orgId), eq(importRows.jobId, jobId), sql`${importRows.match}->>'key' = ${documentKey.toLowerCase()}`))
      .orderBy(asc(importRows.rowNo))
    const built = assembleJournal(rows.map((r) => ({ rowNo: r.rowNo, action: r.action, input: (r.input ?? {}) as Record<string, unknown> })))
    if (!built.ok) return { ok: false, code: built.code, message: built.message }
    const result = (await accountingService.createJournalEntry(actorId, orgId, built.input as never)) as
      | { success: true; data: { id: string; entryNumber?: string } }
      | { success: false; error: string; msg: string }
    if (!result.success) return { ok: false, code: result.error, message: result.msg }
    await recordExternalId({ orgId, entity: "journal_entry", sourceSystem: sourceSystem ?? "generic", externalId: documentKey, internalId: result.data.id, jobId })
    return { ok: true, id: result.data.id, number: result.data.entryNumber }
  }

  const adjustment: EntityWriter = async ({ actorId, orgId, jobId, sourceSystem }, _action, raw): Promise<WriteOutcome> => {
    const documentKey = String(raw.documentKey ?? "").trim()
    if (!jobId || !documentKey) return { ok: false, code: "IMPORT_GROUP_INVALID", message: "The adjustment has no number" }
    const rows = await db
      .select({ rowNo: importRows.rowNo, action: importRows.action, input: importRows.input })
      .from(importRows)
      .where(and(eq(importRows.orgId, orgId), eq(importRows.jobId, jobId), sql`${importRows.match}->>'key' = ${documentKey.toLowerCase()}`))
      .orderBy(asc(importRows.rowNo))
    const built = assembleAdjustment(rows.map((r) => ({ rowNo: r.rowNo, action: r.action, input: (r.input ?? {}) as Record<string, unknown> })))
    if (!built.ok) return { ok: false, code: built.code, message: built.message }
    // create() makes a DRAFT. confirm() is never called here: confirming posts stock, cost layers and a journal.
    const result = (await inventoryAdjustmentService.create(actorId, orgId, built.input as never)) as
      | { success: true; data: { id: string; number?: string } }
      | { success: false; error: string; msg: string }
    if (!result.success) return { ok: false, code: result.error, message: result.msg }
    await recordExternalId({ orgId, entity: "inventory_adjustment", sourceSystem: sourceSystem ?? "generic", externalId: documentKey, internalId: result.data.id, jobId })
    return { ok: true, id: result.data.id, number: result.data.number }
  }

  return {
    inventory_adjustment: adjustment,
    journal_entry: journal,
    sales_order: make("sales", "sales_order", (a, o, i) => salesOrderService.create(a, o, i)),
    purchase_order: make("purchase", "purchase_order", (a, o, i) => purchaseOrderService.create(a, o, i)),
  }
}
