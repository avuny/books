import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { permissionChecker } from "../role/index.js"
import { createSalesReturnRepository } from "./sales-return.repository.js"
import { createSalesReturnService, type SalesReturnService } from "./sales-return.service.js"
import type { SalesReturnRepository } from "./sales-return.types.js"

let _repo: SalesReturnRepository | undefined
let _service: SalesReturnService | undefined

export function getSalesReturnRepository(): SalesReturnRepository {
  return (_repo ??= createSalesReturnRepository({ db }))
}

export function getSalesReturnService(): SalesReturnService {
  return (_service ??= createSalesReturnService({
    repository: getSalesReturnRepository(),
    permissions: permissionChecker,
    activityLog: { record: (entry) => activityLogService.log(entry as any) },
  }))
}

export const salesReturnService = new Proxy({} as SalesReturnService, {
  get(_target, prop) {
    return (getSalesReturnService() as any)[prop]
  },
})
