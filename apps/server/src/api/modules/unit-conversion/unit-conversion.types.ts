import type { UnitConversionRepository } from "./unit-conversion.repository.js"
import type { UnitConversionRules } from "./unit-conversion.rules.js"
import type { createUnitConversionService } from "./unit-conversion.service.js"
import type { ActivityLog, ActivityLogEntry } from "../activity-log/activity-log.port.js"
import type { PermissionChecker } from "../role/index.js"

export type { UnitConversionRepository, PermissionChecker }
export type UnitConversionService = ReturnType<typeof createUnitConversionService>
export type { ActivityLog, ActivityLogEntry }

export interface UnitConversionServiceDeps {
  repository: UnitConversionRepository
  permissions?: PermissionChecker
  activityLog?: ActivityLog
  /** Pure business rules. */
  rules?: UnitConversionRules
}
