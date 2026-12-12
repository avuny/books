// ASSUMPTION: role/index.ts re-exports `permissionChecker` and `PermissionChecker`
// (they live in role.permissions.ts). If not, export them from the role module's index.
import { canAccess, parsePermissionKey, type EffectivePermissions } from "@avuny/contracts"
import {
  permissionChecker,
  permissionResolver,
  type PermissionChecker,
  type PermissionResolver,
} from "../role/index.js"
import type { PermissionKey } from "../role/role.types.js"

export interface SidebarPermissionSubject {
  userId: string
  orgId: string
}

/** Port: "does this user hold at least one of these permission keys in this org?" */
export interface SidebarPermissionGate {
  hasAny(subject: SidebarPermissionSubject, keys: readonly string[]): Promise<boolean>
  /**
   * One resolution for the whole request (#1442): the caller's effective permissions are read
   * once, and every option's keys are then evaluated in memory against that answer. The sidebar
   * asks this for all candidate options together, so a request costs one membership read rather
   * than one per option.
   */
  filterAllowed(
    subject: SidebarPermissionSubject,
    keysByOption: readonly (readonly string[])[]
  ): Promise<boolean[]>
}

/** Out-of-the-box fallback (AGENTS.md convention). NEVER wire this in production. */
export class DummyPermissionGate implements SidebarPermissionGate {
  async hasAny(): Promise<boolean> {
    return true
  }
  async filterAllowed(
    _subject: SidebarPermissionSubject,
    keysByOption: readonly (readonly string[])[]
  ): Promise<boolean[]> {
    return keysByOption.map(() => true)
  }
}

/**
 * Adapter over the role module's PermissionChecker and PermissionResolver. Owners, managed
 * members and deny rules are all decided by the role module's own rules; this only decides
 * which questions to ask and how often.
 *
 * `hasAny` asks the checker, which resolves the caller once per call: right for one option,
 * wrong for fifty-four. `filterAllowed` resolves once and evaluates every option against that
 * answer, which is the shape the sidebar service uses.
 */
export function createPermissionCheckerGate(
  checker: PermissionChecker = permissionChecker,
  resolver: PermissionResolver = permissionResolver
): SidebarPermissionGate {
  /** The checker's own rule, applied to an answer already in hand. */
  const holds = (effective: EffectivePermissions, keys: readonly string[]): boolean =>
    keys.some((key) => {
      try {
        const { action, resource } = parsePermissionKey(key as PermissionKey)
        // A sidebar check is collection-level: `check` is called with `{ orgId }` and no
        // resourceId, so a statement scoped to a specific id does not satisfy it.
        return canAccess(effective, { action, resource, resourceId: undefined })
      } catch {
        // A key the catalog cannot parse is not a grant. The checker refuses it the same way.
        return false
      }
    })

  return {
    async hasAny({ userId, orgId }, keys) {
      for (const key of keys) {
        if (await checker.check({ userId }, key as PermissionKey, { orgId })) return true
      }
      return false
    },
    async filterAllowed({ userId, orgId }, keysByOption) {
      const effective = await resolver.resolve(orgId, userId)
      return keysByOption.map((keys) => holds(effective, keys))
    },
  }
}
