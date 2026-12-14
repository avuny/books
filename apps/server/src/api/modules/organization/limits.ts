import { and, eq, isNull } from "drizzle-orm"
import { organizations, organizationUsers } from "@avuny/db"
import {
  createEntitlementPort,
  type EntitlementPort,
} from "@avuny/entitlements"

import { db } from "../../db.js"
import type { OrganizationLimits } from "./organization.types.js"

/** Used when the user owns no organization yet, so no plan can speak for them. */
export const DEFAULT_MAX_OWNED_PER_USER = 100

/**
 * Real organizations-per-user limit (F0 step 3). The cap belongs to the user, but plans belong to
 * organizations, so the most generous `limit.orgs_per_user` among the organizations the user owns
 * applies. A user with no organization yet gets the default. An unlimited plan value means no cap.
 */
export function createEntitlementOrganizationLimits(
  port: EntitlementPort = createEntitlementPort(db)
): OrganizationLimits {
  return {
    async maxOwnedPerUser(userId) {
      const owned = await db
        .select({ id: organizations.id })
        .from(organizations)
        .innerJoin(
          organizationUsers,
          eq(organizationUsers.orgId, organizations.id)
        )
        .where(
          and(
            eq(organizationUsers.userId, userId),
            eq(organizationUsers.type, "owner"),
            isNull(organizations.deletedAt)
          )
        )
      if (owned.length === 0) return DEFAULT_MAX_OWNED_PER_USER
      let best = 0
      for (const { id } of owned) {
        const max = await port.limitOf(id, "limit.orgs_per_user")
        if (max === null) return Number.MAX_SAFE_INTEGER
        best = Math.max(best, max)
      }
      return best
    },
  }
}
