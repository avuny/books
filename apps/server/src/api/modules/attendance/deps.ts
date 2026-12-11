import { getEntitlementSnapshot } from "@avuny/entitlements"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import {
  asEmployeeScopeResolver,
  hrScopeResolver,
} from "../hr-security/index.js"
import { getPermissionChecker } from "../role/deps.js"
import { createAttendanceRepository } from "./attendance.repository.js"
import { createAttendanceService } from "./attendance.service.js"
import type {
  AttendanceRepository,
  AttendanceService,
  ModuleGate,
} from "./attendance.types.js"

let _repoInstance: AttendanceRepository | undefined
let _serviceInstance: AttendanceService | undefined

export function getAttendanceRepository(): AttendanceRepository {
  if (!_repoInstance) {
    _repoInstance = createAttendanceRepository({ db })
  }
  return _repoInstance
}

/** Dashboard-pattern module gate: entitlement snapshot module states. */
const moduleGate: ModuleGate = {
  async getModuleStates(orgId) {
    const snapshot = await getEntitlementSnapshot(db, orgId)
    return Object.fromEntries(
      Object.entries(snapshot.modules).map(([key, value]) => [key, value.state])
    ) as Partial<Record<ProductModuleKey, ModuleState>>
  },
}

export function getAttendanceService(): AttendanceService {
  if (!_serviceInstance) {
    _serviceInstance = createAttendanceService({
      repository: getAttendanceRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      modules: moduleGate,
      scope: asEmployeeScopeResolver(hrScopeResolver),
    })
  }
  return _serviceInstance
}

export const attendanceRepository = new Proxy({} as AttendanceRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getAttendanceRepository() as any)[prop]
  },
})

export const attendanceService = new Proxy({} as AttendanceService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getAttendanceService() as any)[prop]
  },
})
