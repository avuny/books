import { EntitlementErrorCode } from "@avuny/contracts/entitlement"
import { fail } from "@avuny/utils"
import { entitySuite } from "./data-exchange.permissions.js"
import type { DataExchangeServiceDeps } from "./data-exchange.types.js"

/**
 * Is the suite that owns this entity effective for the organization? An entity with no suite, or a
 * service built without the port, is allowed: the permission check still applies.
 */
export function createSuiteCheck(moduleEnabled: DataExchangeServiceDeps["moduleEnabled"]) {
  return async (orgId: string, entity: string): Promise<boolean> => {
    const suite = entitySuite(entity)
    if (!moduleEnabled || !suite) return true
    return moduleEnabled(orgId, suite)
  }
}

/** The same code and wording the route group gate returns, so a client handles one code (issue #725). */
export const moduleNotEnabledFailure = () =>
  fail({ error: EntitlementErrorCode.MODULE_NOT_ENABLED, msg: "This module is not enabled for this organization." })
