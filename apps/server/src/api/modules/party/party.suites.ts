import type { ProductModuleKey } from "@avuny/contracts/modules"
import type { PartyRole } from "@avuny/contracts/party"

/**
 * The product suite that owns each party role (issue #689, finding F-D1).
 *
 * `party` is a shared route group in `apps/server/src/api/module-gate.ts` (`SHARED_ROUTE_GROUPS`)
 * because customers and vendors share one table and one route prefix, and the role is in the body
 * or the query rather than the path. The group gate therefore opens on any of sales or purchasing.
 * This map is what makes the decision precise: customers are sold to, so `sales` owns them; vendors
 * are bought from, so `purchasing` does.
 */
export const PARTY_ROLE_SUITE: Readonly<Record<PartyRole, ProductModuleKey>> = {
  CUSTOMER: "sales",
  VENDOR: "purchasing",
}

/** Same shape as `isModuleEnabled` in `apps/server/src/api/module-gate.ts`. */
export type ModuleEnabledCheck = (
  orgId: string,
  moduleKey: ProductModuleKey
) => Promise<boolean>

/**
 * The roles whose suite is not effective for the organization, in the order they were asked for.
 * Empty means every role asked for is paid for. A failed entitlement read is the caller's business:
 * `isModuleEnabled` treats it as enabled so this never turns into a different error.
 */
export async function disabledPartyRoles(
  roles: readonly PartyRole[],
  orgId: string,
  isModuleEnabled: ModuleEnabledCheck
): Promise<PartyRole[]> {
  const disabled: PartyRole[] = []
  for (const role of roles) {
    if (!(await isModuleEnabled(orgId, PARTY_ROLE_SUITE[role])))
      disabled.push(role)
  }
  return disabled
}
