import { getEntitlementSnapshot } from "@avuny/entitlements"
import { eq, organizations, type DB } from "@avuny/db"
import type { DashboardRepository } from "./dashboard.service.js"
import type { RoleRepository } from "../role/index.js"

export function createDashboardRepository({
  db,
  roles,
}: {
  db: DB
  roles: Pick<RoleRepository, "findMembership">
}): DashboardRepository {
  return {
    async isOrgMember(orgId, userId) {
      const member = await roles.findMembership(orgId, userId)
      return (
        !!member &&
        member.isActive &&
        (member.type === "owner" || member.type === "managed")
      )
    },
    async getOrgSettings(orgId) {
      const [row] = await db
        .select({
          currency: organizations.defaultCurrency,
          timezone: organizations.timezone,
        })
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .limit(1)
      return row ?? null
    },
    async getModuleStates(orgId) {
      const snapshot = await getEntitlementSnapshot(db, orgId)
      return Object.fromEntries(
        Object.entries(snapshot.modules).map(([key, value]) => [
          key,
          value.state,
        ])
      )
    },
  }
}
