import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { permissionChecker } from "../role/index.js"
import { createUnitConversionRepository } from "./unit-conversion.repository.js"
import { createUnitConversionService } from "./unit-conversion.service.js"
import type { UnitConversionRepository, UnitConversionService } from "./unit-conversion.types.js"

let repoInstance: UnitConversionRepository | undefined
let serviceInstance: UnitConversionService | undefined

export const getUnitConversionRepository = (): UnitConversionRepository =>
  (repoInstance ??= createUnitConversionRepository({ db }))

export const getUnitConversionService = (): UnitConversionService =>
  (serviceInstance ??= createUnitConversionService({
    repository: getUnitConversionRepository(),
    activityLog: activityLogService,
    permissions: permissionChecker,
  }))

export const unitConversionRepository = new Proxy({} as UnitConversionRepository, {
  get: (_t, prop) => (getUnitConversionRepository() as any)[prop],
})

export const unitConversionService = new Proxy({} as UnitConversionService, {
  get: (_t, prop) => (getUnitConversionService() as any)[prop],
})
