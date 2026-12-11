import type { OperationalBranchBlockerDto, OperationalBranchBlockerKind } from "@avuny/contracts"
import type { OperationalBranch, Tx } from "@avuny/db"

/**
 * One registered deactivation check. A check returns the blocker it found, or null.
 * B2 and B7 add warehouse, register, shift and document checks with their own `kind`, which extends
 * OPERATIONAL_BRANCH_BLOCKER_KINDS at the same time (the response schema is built from it).
 */
export interface OperationalBranchBlockerCheck {
  kind: OperationalBranchBlockerKind
  check(branch: OperationalBranch, tx?: Tx): Promise<OperationalBranchBlockerDto | null>
}

/**
 * The default branch cannot be deactivated or deleted: every organization keeps one, so the flag
 * has to move first (set-default). This is the only check B1 registers.
 */
export const DEFAULT_BRANCH_CHECK: OperationalBranchBlockerCheck = {
  kind: "default_branch",
  async check(branch) {
    if (!branch.isDefault) return null
    return { kind: "default_branch", message: "This is the default branch", count: null }
  },
}

/**
 * The blocker registry. `blockers()` is the one place that decides what blocks a deactivation, so
 * the deactivate route and the blocker read cannot disagree, and the caller always learns which
 * checks actually ran (`registeredKinds`) instead of reading an empty list as "no dependencies".
 */
export function createOperationalBranchBlockerRegistry(checks: OperationalBranchBlockerCheck[] = [DEFAULT_BRANCH_CHECK]) {
  return {
    registeredKinds: (): OperationalBranchBlockerKind[] => checks.map((c) => c.kind),
    async blockers(branch: OperationalBranch, tx?: Tx): Promise<OperationalBranchBlockerDto[]> {
      const found: OperationalBranchBlockerDto[] = []
      for (const check of checks) {
        const blocker = await check.check(branch, tx)
        if (blocker) found.push(blocker)
      }
      return found
    },
  }
}

export type OperationalBranchBlockerRegistry = ReturnType<typeof createOperationalBranchBlockerRegistry>

/** B1: only the default-branch rule is registered. B2 and B7 pass their checks in. */
export const operationalBranchBlockerRegistry = createOperationalBranchBlockerRegistry()
