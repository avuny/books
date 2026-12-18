import {
  canAccess,
  parsePermissionKey,
  type EffectivePermissions,
  type PermissionKey,
  type PermissionStatement,
} from "@avuny/contracts"
import type {
  Cache,
  PermissionChecker,
  PermissionResolver,
  PermissionResolverDeps,
} from "./role.types.js"
import { DummyCache } from "./testing.js"

export { DummyCache }
export type { Cache, PermissionChecker, PermissionResolver, PermissionResolverDeps }

/* ---------- resolver: "what may this user do in this org?" ---------- */

const STATEMENTS_TTL_SECONDS = 60
const statementsKey = (orgUserId: string) => `rbac:statements:${orgUserId}`

/** What the statements cache holds for one member (#735 added the system-role flag). */
interface CachedMemberStatements {
  statements: PermissionStatement[]
  onlySystemRoles: boolean
}

/**
 * Membership is ALWAYS read fresh (one indexed query), so deactivating a member or an
 * ownership change takes effect immediately. Only the role statements are cached, and the
 * role module invalidates them when roles or assignments change; the TTL bounds anything
 * else (e.g. system roles re-seeded).
 */
export function createPermissionResolver(deps: PermissionResolverDeps) {
  const repo = deps.repository
  const cache = deps.cache ?? new DummyCache()
  const ttl = deps.ttlSeconds ?? STATEMENTS_TTL_SECONDS

  return {
    async resolve(orgId: string, userId: string): Promise<EffectivePermissions> {
      const member = await repo.findMembership(orgId, userId)
      if (!member || !member.isActive) return { kind: "none" }
      if (member.type === "owner") return { kind: "owner" }
      if (member.type !== "managed") return { kind: "none" } // portal users hold no roles

      const key = statementsKey(member.id)
      // One cached record per member: the statements and whether every role behind them is a
      // global system role (#735). Both come from the same assignment rows, so caching them apart
      // would let the two disagree after a role change.
      const cached = await cache.get<CachedMemberStatements>(key)
      let record: CachedMemberStatements
      if (cached && Array.isArray(cached)) {
        // A record written by the previous shape (a bare statement array). Its system-role flag
        // is unknown, and unknown must not open anything, so it is read as "holds a custom role"
        // until the TTL replaces it.
        record = { statements: cached, onlySystemRoles: false }
      } else if (cached) {
        record = cached
      } else {
        const [memberStatements, roles] = await Promise.all([
          repo.listStatementsForMember(member.id),
          repo.listMemberRoles(member.id),
        ])
        record = {
          statements: memberStatements,
          // `roles.org_id IS NULL` is what makes a role global (see the roles table comment), so a
          // member with at least one organization role holds statements their organization chose.
          onlySystemRoles: roles.length > 0 && roles.every((r) => r.orgId === null),
        }
        await cache.set(key, record, ttl)
      }
      return {
        kind: "member",
        orgUserId: member.id,
        statements: record.statements,
        onlySystemRoles: record.onlySystemRoles,
      }
    },

    /** Call after a member's role assignments change. */
    invalidateMember(orgUserId: string): Promise<void> {
      return cache.del(statementsKey(orgUserId))
    },

    /** Call after a role's statements change: drops the cache of everyone holding it. */
    async invalidateRole(roleId: string): Promise<void> {
      const ids = await repo.listAssignedOrgUserIds(roleId)
      await Promise.all(ids.map((id) => cache.del(statementsKey(id))))
    },
  }
}

/* ---------- checker: the PermissionChecker the rest of the server injects ---------- */

type CheckCtx = { orgId?: string; resourceId?: string }

function resolveOrgId(key: PermissionKey, ctx?: CheckCtx): string | undefined {
  const { resource } = parsePermissionKey(key)
  return ctx?.orgId ?? (resource === "organization" ? ctx?.resourceId : undefined)
}

export function createRbacPermissionChecker({
  resolver,
}: {
  resolver: PermissionResolver
}): PermissionChecker {
  async function checkOne(
    subject: { userId: string },
    key: PermissionKey,
    effective: EffectivePermissions,
    ctx?: CheckCtx
  ): Promise<boolean> {
    const { action, resource } = parsePermissionKey(key)
    return canAccess(effective, {
      action,
      resource,
      resourceId: ctx?.orgId ? ctx.resourceId : undefined,
    })
  }

  return {
    async check(
      subject: { userId: string },
      keyOrKeys: PermissionKey | readonly [PermissionKey, ...PermissionKey[]],
      ctx?: CheckCtx
    ): Promise<boolean> {
      const keys: readonly PermissionKey[] = Array.isArray(keyOrKeys)
        ? (keyOrKeys as readonly PermissionKey[])
        : [keyOrKeys as PermissionKey]

      // Resolve orgId from the first key that can derive one (all keys share the same ctx)
      const orgId = keys.map((k) => resolveOrgId(k, ctx)).find(Boolean)
      if (!orgId) return false

      const effective = await resolver.resolve(orgId, subject.userId)

      // any-of: short-circuit on first granted key
      for (const key of keys) {
        if (await checkOne(subject, key, effective, ctx)) return true
      }
      return false
    },

    /** One resolution for a caller that needs many decisions (#1594). Same inputs `check` uses. */
    resolveEffective(orgId: string, userId: string): Promise<EffectivePermissions> {
      return resolver.resolve(orgId, userId)
    },
  }
}
