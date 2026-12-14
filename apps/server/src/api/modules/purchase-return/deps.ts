import { db } from "../../db.js"
import { accountingService } from "../accounting/index.js"
import { activityLogService } from "../activity-log/index.js"
import { inventoryCostingService } from "../inventory-costing/index.js"
import { permissionChecker } from "../role/index.js"
import { stockMovementService } from "../stock-movement/index.js"
import { createPurchaseReturnRepository } from "./purchase-return.repository.js"
import { createPurchaseReturnService, type PurchaseReturnService } from "./purchase-return.service.js"
import type { PurchaseReturnRepository } from "./purchase-return.types.js"

let _repo: PurchaseReturnRepository | undefined
let _service: PurchaseReturnService | undefined

export function getPurchaseReturnRepository(): PurchaseReturnRepository {
  return (_repo ??= createPurchaseReturnRepository({ db }))
}

export function getPurchaseReturnService(): PurchaseReturnService {
  return (_service ??= createPurchaseReturnService({
    repository: getPurchaseReturnRepository(),
    stockMovement: stockMovementService as any,
    costing: inventoryCostingService as any,
    accounting: accountingService as any,
    permissions: permissionChecker,
    activityLog: { record: (entry) => activityLogService.log(entry as any) },
  }))
}

export const purchaseReturnService = new Proxy({} as PurchaseReturnService, {
  get(_target, prop) {
    return (getPurchaseReturnService() as any)[prop]
  },
})
