import { db } from "../../db.js"
import { createEmployeeRepository } from "../employee/employee.repository.js"
import { getPermissionResolver } from "../role/deps.js"
import { createHrScopeResolver } from "./hr-scope-resolver.js"
import type { HrScopeResolver } from "./hr-scope.types.js"

/**
 * Production wiring for the shared HR scope resolver (D-SEC-7, #464),
 * lazy singleton in the role/deps.ts pattern.
 *
 * Cycle note: the employee port comes from
 * `employee/employee.repository.js` directly, never `employee/deps.js`
 * — employee/deps imports this module's resolver, so importing it back
 * here would close an ESM cycle. Role deps imports activity-log only.
 */
let _resolverInstance: HrScopeResolver | undefined

export function getHrScopeResolver(): HrScopeResolver {
  if (!_resolverInstance) {
    _resolverInstance = createHrScopeResolver({
      permissions: getPermissionResolver(),
      employees: createEmployeeRepository({ db }),
    })
  }
  return _resolverInstance
}

export const hrScopeResolver = new Proxy({} as HrScopeResolver, {
  get(_target, prop) {
    return (getHrScopeResolver() as any)[prop]
  },
})
