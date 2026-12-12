import type { EffectivePermissions } from "@avuny/contracts"

/**
 * Shared HR scope resolution (D-SEC-6/7, #464). One global `hr_scope`
 * resource carries the grantable actions `scope_own`,
 * `scope_direct_reports` and `scope_all`; the resolver below reads the
 * actor's effective permissions once, plus their linked employee row,
 * and adapts the result to the three scope-port shapes the HR modules
 * already depend on. Scope is a role-level HR property, not
 * per-resource: the existing per-resource `read_all:*` bypasses stay
 * live and can widen a single module on top of this.
 */
export type HrScope = "all" | "direct-reports" | "own"

export interface HrScopeResolution {
  scope: HrScope
  /** The actor's linked employee row id in this organization, if any. */
  employeeId: string | null
  /**
   * The `created_by` user-id set for user-id-scoped modules
   * (recruitment, onboarding): "all" ⇒ [], "own" ⇒ [actorId],
   * "direct-reports" ⇒ [actorId, ...direct reports' user ids],
   * deduplicated.
   */
  userIds: string[]
}

/** The slice of the employee repository the resolver reads. */
export interface HrScopeEmployeePort {
  findByUserId(
    orgId: string,
    userId: string
  ): Promise<{ id: string } | null>
  findDirectReportUserIds(
    orgId: string,
    managerEmployeeId: string
  ): Promise<string[]>
}

export interface HrScopeDeps {
  /**
   * Effective-permissions resolver, not the boolean permission checker:
   * scope needs the statements themselves (widest grant wins, deny
   * beats allow per action), which a boolean cannot answer.
   */
  permissions: {
    resolve(orgId: string, userId: string): Promise<EffectivePermissions>
  }
  employees: HrScopeEmployeePort
}

export interface HrScopeResolver {
  resolve(actorId: string, orgId: string): Promise<HrScopeResolution>
}
