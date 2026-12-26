import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { permissionChecker } from "../role/index.js"
import { operationalBranchBlockerRegistry } from "./operational-branch.blockers.js"
import { createOperationalBranchRepository } from "./operational-branch.repository.js"
import { createOperationalBranchService } from "./operational-branch.service.js"
import type { ActivityLog, OperationalBranchService } from "./operational-branch.types.js"
import { operationalBranchUsageRegistry } from "./operational-branch.usage.js"

let _serviceInstance: OperationalBranchService | undefined

export function getOperationalBranchService(): OperationalBranchService {
  if (!_serviceInstance) {
    const repository = createOperationalBranchRepository({ db })

    // The one place that knows the real activity-log API; adjust here if its method differs.
    const activityLog: ActivityLog = {
      record: (entry) => activityLogService.log(entry),
    }

    _serviceInstance = createOperationalBranchService({
      repository,
      permissions: permissionChecker,
      activityLog,
      usage: operationalBranchUsageRegistry,
      blockers: operationalBranchBlockerRegistry,
    })
  }

  return _serviceInstance
}

export const operationalBranchService = new Proxy({} as OperationalBranchService, {
  get(_target, prop) {
    // Typed lookup rather than `as any`: the proxy forwards to the lazily built service.
    return (getOperationalBranchService() as unknown as Record<PropertyKey, unknown>)[prop]
  },
})
