import {
  createEntitlementPort,
  type EntitlementPort,
} from "@avuny/entitlements"

import { db } from "../../db.js"
import type { Limits, MemberLimitResource } from "./organization-user.types.js"

/** Catalog key per member resource. Resources with no key yet have no cap. */
export const MEMBER_LIMIT_KEYS: Partial<Record<MemberLimitResource, string>> = {
  managedUsers: "limit.users",
}

/**
 * Real member limits (F0 step 3): reads the organization's entitlement snapshot through the shared
 * port. `null` means unlimited. Invitation channels are not limited by any catalog key yet.
 */
export function createEntitlementLimits(
  port: EntitlementPort = createEntitlementPort(db)
): Limits {
  return {
    async getMax(orgId, resource) {
      const key = MEMBER_LIMIT_KEYS[resource]
      return key ? port.limitOf(orgId, key) : null
    },
    async isChannelAllowed() {
      return true
    },
  }
}
