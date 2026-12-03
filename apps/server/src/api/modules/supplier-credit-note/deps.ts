import { db } from "../../db.js"
import { accountingService } from "../accounting/index.js"
import { activityLogService } from "../activity-log/index.js"
import { permissionChecker } from "../role/index.js"
import { taxLineReversalAdapter } from "../tax/deps.js"
import { createSupplierCreditNoteRepository } from "./supplier-credit-note.repository.js"
import { createSupplierCreditNoteService, type SupplierCreditNoteService } from "./supplier-credit-note.service.js"
import type { SupplierCreditNoteRepository } from "./supplier-credit-note.types.js"

let _repo: SupplierCreditNoteRepository | undefined
let _service: SupplierCreditNoteService | undefined

export function getSupplierCreditNoteRepository(): SupplierCreditNoteRepository {
  return (_repo ??= createSupplierCreditNoteRepository({ db }))
}

export function getSupplierCreditNoteService(): SupplierCreditNoteService {
  return (_service ??= createSupplierCreditNoteService({
    repository: getSupplierCreditNoteRepository(),
    accounting: accountingService as any,
    taxReversal: taxLineReversalAdapter("VENDOR_BILL", "SUPPLIER_CREDIT_NOTE"),
    permissions: permissionChecker,
    activityLog: { record: (entry) => activityLogService.log(entry as any) },
  }))
}

export const supplierCreditNoteService = new Proxy({} as SupplierCreditNoteService, {
  get(_target, prop) {
    return (getSupplierCreditNoteService() as any)[prop]
  },
})
