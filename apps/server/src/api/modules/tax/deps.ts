import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { permissionChecker } from "../role/index.js"
import { createTaxRepository } from "./tax.repository.js"
import { createTaxService, type TaxService } from "./tax.service.js"
import type { TaxRepository } from "./tax.types.js"

let _repo: TaxRepository | undefined
let _service: TaxService | undefined

export function getTaxRepository(): TaxRepository {
  return (_repo ??= createTaxRepository({ db }))
}

export function getTaxService(): TaxService {
  return (_service ??= createTaxService({
    repository: getTaxRepository(),
    transaction: (fn) => db.transaction(fn),
    authorize: (actorId, orgId, action) => permissionChecker.check({ userId: actorId }, action, { resourceId: orgId, orgId }),
    activityLog: { record: (entry) => activityLogService.log(entry as any) },
  }))
}

/** Lazy singleton: safe to import at module load before the db is configured. */
export const taxService = new Proxy({} as TaxService, {
  get(_target, prop) {
    return (getTaxService() as any)[prop]
  },
})
