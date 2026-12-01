import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { permissionChecker } from "../role/index.js"
import { createAssemblyCostTypeRepository } from "./assembly-cost-type.repository.js"
import { createAssemblyCostTypeService, type AssemblyCostTypeService } from "./assembly-cost-type.service.js"
import type { AssemblyCostTypeRepository } from "./assembly-cost-type.types.js"

let _repo: AssemblyCostTypeRepository | undefined
let _service: AssemblyCostTypeService | undefined

export function getAssemblyCostTypeRepository(): AssemblyCostTypeRepository {
  return (_repo ??= createAssemblyCostTypeRepository({ db }))
}

export function getAssemblyCostTypeService(): AssemblyCostTypeService {
  return (_service ??= createAssemblyCostTypeService({
    repository: getAssemblyCostTypeRepository(),
    permissions: permissionChecker,
    activityLog: { record: (entry) => activityLogService.log(entry as any) },
  }))
}

/** Lazy singleton: safe to import at module load before the db is configured. */
export const assemblyCostTypeService = new Proxy({} as AssemblyCostTypeService, {
  get(_target, prop) {
    return (getAssemblyCostTypeService() as any)[prop]
  },
})
