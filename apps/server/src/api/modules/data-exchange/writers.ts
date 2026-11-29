import { accountingService } from "../accounting/index.js"
import { itemCategoryService } from "../item-category/index.js"
import { paymentTermService } from "../payment-term/index.js"
import { unitService } from "../unit/index.js"
import { warehouseService } from "../warehouse/index.js"
import type { EntityWriter, WriteOutcome } from "./data-exchange.types.js"

type R = { success: true; data: { id: string } } | { success: false; error: string; msg: string }

const outcome = (r: R): WriteOutcome => (r.success ? { ok: true, id: r.data.id } : { ok: false, code: r.error, message: r.msg })

const unsupportedUpdate: WriteOutcome = {
  ok: false,
  code: "IMPORT_UPDATE_UNSUPPORTED",
  message: "Updating existing records by import is not available for this entity yet",
}

/**
 * Create-only writers: every row goes through the owning module service as the user, so the
 * service applies its own permission checks, rules and audit log. Updates come with phase 6.
 * Services are looked up lazily on each call (they are lazy singletons).
 */
export function createEntityWriters(): Record<string, EntityWriter> {
  const create =
    (fn: (actorId: string, orgId: string, input: never) => Promise<unknown>): EntityWriter =>
    async ({ actorId, orgId }, action, input) =>
      action === "UPDATE" ? unsupportedUpdate : outcome((await fn(actorId, orgId, input as never)) as R)
  return {
    unit: create((a, o, i) => unitService.createUnit(a, o, i)),
    item_category: create((a, o, i) => itemCategoryService.create(a, o, i)),
    payment_term: create((a, o, i) => paymentTermService.create(a, o, i)),
    accounting: create((a, o, i) => accountingService.createAccount(a, o, i)),
    warehouse: create((a, o, i) => warehouseService.create(a, o, i)),
  }
}
