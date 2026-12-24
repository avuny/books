// Pure derivation for the per-module branch filter/column seam (#665 slice 3).
import type {
  BranchColumnValue,
  BranchContextOption,
  BranchFilterLoadState,
  BranchFilterSelection,
} from "../types"

export type BranchFilterOption =
  { kind: "all" } | { kind: "branch"; branch: BranchContextOption }

export type BranchFilterViewState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "permission-denied" }
  | { kind: "empty" }
  /** One authorized branch: named, no redundant filter control. */
  | { kind: "single"; branch: BranchContextOption }
  | {
      kind: "ready"
      options: BranchFilterOption[]
      /** Normalized selection — always one of `options`. */
      selection: BranchFilterSelection
    }

/**
 * Normalize a provider's filter state for display. The branches arrive
 * already authorized (server-side, B3); this seam never filters records
 * itself and never displays a selection the provider did not offer — a
 * stale remembered branch falls back to all-branches where that view is
 * allowed, otherwise to the default (or first) offered branch.
 */
export function branchFilterViewState(
  load: BranchFilterLoadState
): BranchFilterViewState {
  if (load.status === "loading") return { kind: "loading" }
  if (load.status === "error") return { kind: "error" }
  if (load.status === "permission-denied") return { kind: "permission-denied" }
  if (load.branches.length === 0) return { kind: "empty" }
  if (load.branches.length === 1) {
    return { kind: "single", branch: load.branches[0] }
  }
  const options: BranchFilterOption[] = [
    ...(load.canViewAll ? [{ kind: "all" } as const] : []),
    ...load.branches.map((branch) => ({ kind: "branch", branch }) as const),
  ]
  const offered = (selection: BranchFilterSelection) =>
    selection.kind === "all"
      ? load.canViewAll
      : load.branches.some((branch) => branch.id === selection.branchId)
  const fallback: BranchFilterSelection = load.canViewAll
    ? { kind: "all" }
    : {
        kind: "branch",
        branchId: (
          load.branches.find((branch) => branch.isDefault) ?? load.branches[0]
        ).id,
      }
  return {
    kind: "ready",
    options,
    selection: offered(load.selection) ? load.selection : fallback,
  }
}

export type BranchColumnState =
  | {
      kind: "branch"
      label: string
      code?: string
      /** Warehouse the branch was derived from, when server-supplied. */
      viaWarehouse?: string
    }
  | { kind: "unassigned" }

/**
 * What a list column/badge shows for one record. The branch (including a
 * warehouse-derived one) arrives resolved by the server/provider — B2 owns
 * warehouse assignment, B4/B5 the per-module reads; this seam derives
 * nothing from a warehouse id and invents no branch for a record that has
 * none.
 */
export function branchColumnState(value: BranchColumnValue): BranchColumnState {
  if (!value.branch) return { kind: "unassigned" }
  return {
    kind: "branch",
    label: value.branch.label,
    code: value.branch.code,
    viaWarehouse: value.warehouseLabel,
  }
}
