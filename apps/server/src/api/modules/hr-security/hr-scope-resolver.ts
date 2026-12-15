import { appliesTo, evaluate } from "@avuny/contracts"
import type {
  HrScope,
  HrScopeDeps,
  HrScopeResolution,
  HrScopeResolver,
} from "./hr-scope.types.js"

/**
 * Live HR scope resolver from `hr_scope` grants (D-SEC-6/7/8, #464),
 * replacing the ten per-module "everyone resolves to all" stubs.
 *
 * Semantics, in order:
 * - Owner ⇒ "all". Administrator's `*`/`*` wildcard ⇒ "all" through
 *   the ordinary statement evaluation.
 * - Member: the widest allowed scope wins across roles
 *   (scope_all > scope_direct_reports > own), with deny beating allow
 *   per action (existing RBAC): deny `scope_all` plus allow
 *   `scope_direct_reports` ⇒ "direct-reports".
 * - No scope grant ⇒ "own" (secure default, D-SEC-7/8): plain
 *   read/list no longer implies "all", and an unlinked own actor sees
 *   nothing / scope-404. No backfill is applied to existing roles.
 * - An explicit deny of `scope_own` with no wider allow ⇒ "own" with
 *   the linked employee row suppressed (`employeeId: null`) and
 *   `userIds: []`, so the actor sees nothing — not even rows they
 *   created. `evaluate` alone cannot distinguish that deny
 *   from no grant, hence the statement scan.
 * - `kind: "none"` (not an active managed member) ⇒ "own" with no
 *   linked row; the route permission check refuses anyway.
 *
 * "direct-reports" is self plus one manager level, matching the
 * existing service semantics. The linked row is looked up for every
 * other case, including "all" (adapters may pass the id through;
 * services key visibility off the scope first). The resolver is a
 * required dependency in every HR service (#464 follow-up):
 * production wiring (deps.ts) supplies this resolver and unit fakes
 * supply their own, so omitting it can never widen an actor to
 * "all".
 */
export function createHrScopeResolver(deps: HrScopeDeps): HrScopeResolver {
  return {
    async resolve(actorId, orgId): Promise<HrScopeResolution> {
      const eff = await deps.permissions.resolve(orgId, actorId)

      if (eff.kind === "none") {
        return { scope: "own", employeeId: null, userIds: [actorId] }
      }

      let scope: HrScope = "all"
      let suppressLinkedRow = false
      if (eff.kind === "member") {
        const can = (action: string) =>
          evaluate(eff.statements, {
            resource: "hr_scope",
            action,
            resourceId: orgId,
          })
        if (can("scope_all")) {
          scope = "all"
        } else if (can("scope_direct_reports")) {
          scope = "direct-reports"
        } else {
          scope = "own"
          suppressLinkedRow = eff.statements.some(
            (s) =>
              s.effect === "deny" &&
              appliesTo(s, {
                resource: "hr_scope",
                action: "scope_own",
                resourceId: orgId,
              })
          )
        }
      }

      const linked = suppressLinkedRow
        ? null
        : await deps.employees.findByUserId(orgId, actorId)
      const employeeId = linked?.id ?? null

      let userIds: string[]
      if (scope === "all" || suppressLinkedRow) {
        userIds = []
      } else if (scope === "own" || employeeId === null) {
        userIds = [actorId]
      } else {
        const reportUserIds = await deps.employees.findDirectReportUserIds(
          orgId,
          employeeId
        )
        userIds = [...new Set([actorId, ...reportUserIds.filter(Boolean)])]
      }

      return { scope, employeeId, userIds }
    },
  }
}

/**
 * Adapters to the three existing scope-port shapes. Structural only —
 * no imports from the ten HR modules, so no import cycle.
 */

/** `{ scope, employeeId }` — employee, org-structure, attendance, leave,
 * expenses, performance, training and reports. */
export const asEmployeeScopeResolver = (resolver: HrScopeResolver) => ({
  async resolve(actorId: string, orgId: string) {
    const { scope, employeeId } = await resolver.resolve(actorId, orgId)
    return { scope, employeeId }
  },
})

/** `{ scope, userIds }` — recruitment (scope by `created_by`). */
export const asUserIdsScopeResolver = (resolver: HrScopeResolver) => ({
  async resolve(actorId: string, orgId: string) {
    const { scope, userIds } = await resolver.resolve(actorId, orgId)
    return { scope, userIds }
  },
})

/** `{ scope, userIds, employeeId }` — onboarding. */
export const asOnboardingScopeResolver = (resolver: HrScopeResolver) => ({
  async resolve(actorId: string, orgId: string) {
    const { scope, userIds, employeeId } = await resolver.resolve(
      actorId,
      orgId
    )
    return { scope, userIds, employeeId }
  },
})
