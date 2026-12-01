import { accountingService } from "../accounting/index.js"
import { itemCategoryService } from "../item-category/index.js"
import { paymentTermService } from "../payment-term/index.js"
import { unitService } from "../unit/index.js"
import { warehouseService } from "../warehouse/index.js"
import { getDescriptor } from "./descriptors/index.js"
import { createFindExistingId, createMatchIds } from "./existing-keys.js"
import { db } from "../../db.js"
import { hasOpeningStock, prepareItem } from "./descriptors/items.js"
import { itemService } from "../item/index.js"
import { partyService } from "../party/index.js"
import { pickMatch } from "./match-keys.js"
import { createDocumentWriters } from "./document-writers.js"
import { createExternalIdRecorder } from "./external-ids.js"
import { createReferenceIndexes } from "./reference-index.js"
import type { EntityWriter, WriteOutcome } from "./data-exchange.types.js"

type R = { success: true; data: { id: string } } | { success: false; error: string; msg: string }

const outcome = (r: R): WriteOutcome => (r.success ? { ok: true, id: r.data.id } : { ok: false, code: r.error, message: r.msg })

const notFound: WriteOutcome = {
  ok: false,
  code: "IMPORT_UPDATE_TARGET_NOT_FOUND",
  message: "The record to update was not found (system records cannot be changed by import)",
}

const prepared = (entity: string, input: unknown) => (getDescriptor(entity)!.prepare!(input as Record<string, unknown>) as never)

const duplicateExternalId: WriteOutcome = {
  ok: false,
  code: "IMPORT_DUPLICATE_EXTERNAL_ID",
  message: "This external id already belongs to another record (an earlier row of the file or an earlier import)",
}

/** Fields an import may change on an existing record. Immutable fields (type, normal balance) are left out. */
const UPDATABLE: Record<string, readonly string[]> = {
  unit: ["name", "symbol"],
  customer: ["displayName", "legalName", "taxNumber", "website", "notes"],
  vendor: ["displayName", "legalName", "taxNumber", "website", "notes"],
  item: ["name", "sku", "barcode", "description", "categoryId", "sellingPrice", "reorderPoint", "isReturnable", "isActive"],
  item_category: ["name", "description", "parentId"],
  payment_term: ["name", "method", "days"],
  accounting: ["code", "name", "description", "parentId", "allowPosting"],
  warehouse: ["code", "name", "description", "addressLine", "city", "region", "postalCode", "countryCode"],
}

const pick = (entity: string, input: Record<string, unknown>) => {
  const out: Record<string, unknown> = {}
  for (const k of UPDATABLE[entity] ?? []) if (input[k] !== undefined) out[k] = input[k]
  return out
}

/**
 * Writers go through the owning module service as the user, so the service applies its own
 * permission checks, rules and audit log. UPDATE rows find the record by natural key first.
 */
export function createEntityWriters(): Record<string, EntityWriter> {
  const findId = createFindExistingId(db)
  const matchIds = createMatchIds(db)
  const referenceIndex = createReferenceIndexes(db)
  const recordExternalId = createExternalIdRecorder(db)
  const make =
    (
      entity: string,
      create: (actorId: string, orgId: string, input: never) => Promise<unknown>,
      update: (actorId: string, orgId: string, id: string, input: never) => Promise<unknown>
    ): EntityWriter =>
    async ({ actorId, orgId, jobId, sourceSystem }, action, raw) => {
      const { externalId: rawExt, ...input } = raw
      const extId = typeof rawExt === "string" ? rawExt.trim() : ""
      const owned = extId ? (await referenceIndex(entity, orgId))?.external.get(extId) ?? [] : []
      let result: WriteOutcome
      if (action === "CREATE") {
        if (owned.length > 0) return duplicateExternalId
        result = outcome((await create(actorId, orgId, input as never)) as R)
      } else {
        const key = getDescriptor(entity)?.keyOf(input) ?? ""
        const mk = getDescriptor(entity)?.matchKeys?.(input)
        const picked = mk && owned.length === 0 ? pickMatch(mk, (await matchIds(entity, orgId)) ?? new Map()) : null
        const id = owned.length === 1 ? owned[0]! : picked ? (picked.kind === "one" ? picked.id : null) : await findId(entity, orgId, key)
        if (!id) return notFound
        result = outcome((await update(actorId, orgId, id, pick(entity, input) as never)) as R)
      }
      if (result.ok && extId) {
        await recordExternalId({ orgId, entity, sourceSystem: sourceSystem ?? "generic", externalId: extId, internalId: result.id, jobId })
      }
      return result
    }
  const itemWriter = make(
    "item",
    (a, o, i) => itemService.create(a, o, prepareItem(i as Record<string, unknown>) as never),
    (a, o, id, i) => itemService.update(a, o, id, i)
  )
  return {
    ...createDocumentWriters(db),
    unit: make("unit", (a, o, i) => unitService.createUnit(a, o, i), (a, o, id, i) => unitService.updateUnit(a, o, id, i)),
    item_category: make("item_category", (a, o, i) => itemCategoryService.create(a, o, i), (a, o, id, i) => itemCategoryService.update(a, o, id, i)),
    payment_term: make("payment_term", (a, o, i) => paymentTermService.create(a, o, i), (a, o, id, i) => paymentTermService.update(a, o, id, i)),
    accounting: make("accounting", (a, o, i) => accountingService.createAccount(a, o, i), (a, o, id, i) => accountingService.updateAccount(a, o, id, i)),
    customer: make("customer", (a, o, i) => partyService.create(a, o, prepared("customer", i)), (a, o, id, i) => partyService.update(a, o, id, "CUSTOMER", i)),
    vendor: make("vendor", (a, o, i) => partyService.create(a, o, prepared("vendor", i)), (a, o, id, i) => partyService.update(a, o, id, "VENDOR", i)),
    item: async (ctx, action, raw) =>
      // Opening stock of an existing item has its own import ("Opening stock for existing items"). Say so instead of dropping it.
      action !== "CREATE" && hasOpeningStock(raw as Record<string, unknown>)
        ? { ok: false, code: "ITEM_OPENING_STOCK_NEW_ONLY", message: "Opening stock can only be set when an item is created. To add it to an existing item, use the import \"Opening stock for existing items\"." }
        : itemWriter(ctx, action, raw),
    item_opening_stock: async ({ actorId, orgId, jobId }, _action, raw): Promise<WriteOutcome> => {
      if (!jobId) return { ok: false, code: "IMPORT_JOB_MISSING", message: "Opening stock can only be imported through an import job" }
      const text = (v: unknown) => (v === undefined || v === null || String(v).trim() === "" ? null : String(v).trim())
      const result = await itemService.postExistingOpeningStock(actorId, orgId, {
        itemId: String(raw.itemId ?? ""),
        locationId: String(raw.locationId ?? ""),
        quantity: String(raw.quantity ?? "").trim(),
        unitId: text(raw.unitId),
        cost: text(raw.unitCost),
        batchNumber: text(raw.batchNumber),
        manufacturedOn: text(raw.manufacturedOn),
        expiresOn: text(raw.expiresOn),
        asOf: text(raw.asOf),
        importJobId: jobId,
      })
      if (!result.success) return { ok: false, code: result.error, message: result.msg }
      return { ok: true, id: result.data.sourceId, warnings: result.data.alreadyPosted ? [{ code: "OPENING_STOCK_ALREADY_POSTED" }] : undefined }
    },
    warehouse: make("warehouse", (a, o, i) => warehouseService.create(a, o, i), (a, o, id, i) => warehouseService.update(a, o, id, i)),
  }
}
