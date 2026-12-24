// UI state only. No i18n, API, auth or navigation knowledge.
import type { BranchContextLoadState, BranchContextOption } from "../types"

export type BranchContextSelectorState =
  | { kind: "loading" }
  | { kind: "error" }
  /** The member is authorized for no branch: say so, offer nothing. */
  | { kind: "none" }
  /**
   * Exactly one authorized branch: name it, but render no selector — a
   * one-option dropdown is a redundant step (#665 acceptance criterion 1).
   */
  | { kind: "single"; branch: BranchContextOption }
  | {
      kind: "multiple"
      branches: (BranchContextOption & { active: boolean })[]
      selected: BranchContextOption
    }

/**
 * What the shell branch selector may show, from the provider's state alone.
 *
 * The provider's list is already the member's authorized set, so this never
 * decides which branches exist. A remembered selection that is no longer
 * offered (access revoked, branch deactivated) falls back to the default
 * branch, then to the first offered — the stale id is never displayed as if
 * it were still the member's context.
 */
export function branchContextSelectorState(
  state: BranchContextLoadState
): BranchContextSelectorState {
  if (state.status === "loading") return { kind: "loading" }
  if (state.status === "error") return { kind: "error" }
  if (state.branches.length === 0) return { kind: "none" }
  if (state.branches.length === 1) {
    return { kind: "single", branch: state.branches[0] }
  }
  const selected =
    state.branches.find((branch) => branch.id === state.selectedBranchId) ??
    state.branches.find((branch) => branch.isDefault) ??
    state.branches[0]
  return {
    kind: "multiple",
    selected,
    branches: state.branches.map((branch) => ({
      ...branch,
      active: branch.id === selected.id,
    })),
  }
}
