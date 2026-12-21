// Pure derivation for the Settings branch-management seam (#665 slice 2).
import type {
  BranchSettingsBranch,
  BranchSettingsLoadState,
} from "../types"

export type BranchSettingsRow = {
  branch: BranchSettingsBranch
  /** Deactivation is offered only for an active, non-default, unblocked branch. */
  canDeactivate: boolean
  /** The default can move only to an active branch that is not already it. */
  canSetDefault: boolean
}

export type BranchSettingsViewState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "permission-denied" }
  | { kind: "empty"; canManage: boolean }
  | { kind: "ready"; canManage: boolean; rows: BranchSettingsRow[] }

/**
 * Order and action availability for the management list. The default branch
 * leads, active branches precede inactive ones, then the provider's order is
 * kept (stable) — the provider owns naming/sorting in the reader's language.
 * Blockers arrive already resolved by the server/provider; this seam never
 * invents a reason a branch cannot change, it only mirrors the ones given.
 */
export function branchSettingsViewState(
  load: BranchSettingsLoadState
): BranchSettingsViewState {
  if (load.status === "loading") return { kind: "loading" }
  if (load.status === "error") return { kind: "error" }
  if (load.status === "permission-denied") return { kind: "permission-denied" }
  if (load.branches.length === 0) {
    return { kind: "empty", canManage: load.canManage }
  }
  const rank = (branch: BranchSettingsBranch) =>
    (branch.isDefault ? 0 : 2) + (branch.isActive ? 0 : 1)
  const rows = load.branches
    .map((branch, index) => ({ branch, index }))
    .sort((a, b) => rank(a.branch) - rank(b.branch) || a.index - b.index)
    .map(({ branch }) => ({
      branch,
      canDeactivate:
        load.canManage &&
        branch.isActive &&
        !branch.isDefault &&
        branch.blockers.length === 0,
      canSetDefault: load.canManage && branch.isActive && !branch.isDefault,
    }))
  return { kind: "ready", canManage: load.canManage, rows }
}
