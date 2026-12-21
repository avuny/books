// The branch-context seam (#665 slice 1, B6).
//
// B1 (#658, branch contracts/master) and B3 (#660, member scope + API
// enforcement) have not landed, so there is no branch endpoint to call and
// this slice deliberately does not invent one: no guessed URLs, no
// warehouse-to-branch map, no browser-side filtering of unfiltered data and
// no client-side authorization. The shell selector below consumes only this
// typed provider; when B1/B3 land, one provider implementation reads their
// contract and the selector wires into the sidebar head unchanged.
//
// Branch context is display context, never authorization: `branches` must
// arrive already filtered to what the member may see (server-side, B3), and
// every backend endpoint re-enforces scope independently.

/** One branch the member is authorized to work in, as offered by the provider. */
export type BranchContextOption = {
  id: string
  /** Display name in the reader's language, resolved by the provider/server. */
  label: string
  /** Short branch code, shown beside the name where space allows. */
  code?: string
  /** The organization default branch, used when no context is selected yet. */
  isDefault?: boolean
}

export type BranchContextLoadState =
  | { status: "loading" }
  | { status: "error" }
  | {
      status: "ready"
      /** Authorized branches only — filtering is the server's job (B3). */
      branches: BranchContextOption[]
      /** The member's current context, or null before one is chosen. */
      selectedBranchId: string | null
    }

/**
 * What a connected provider must supply. `selectBranch` records the member's
 * context choice; it grants nothing — the server re-checks scope on every
 * request regardless of what the shell displays.
 */
export type BranchContextProvider = {
  state: BranchContextLoadState
  selectBranch: (branchId: string) => void
  /** Re-run the load after an error, where the provider supports it. */
  retry?: () => void
}

/* ---------------- Settings management seam (#665 slice 2) ---------------- */

/**
 * One branch as the Settings management list shows it. Labels (including
 * warehouse/member assignment names and blocker reasons) arrive resolved in
 * the reader's language from the provider/server — B1 (#658) owns the branch
 * contract these will be read from, B3 (#660) the member scope behind them.
 */
export type BranchSettingsBranch = {
  id: string
  label: string
  code?: string
  isDefault: boolean
  isActive: boolean
  /** Warehouse names assigned to this branch (B2 owns the assignment). */
  warehouses: string[]
  /** Member names scoped to this branch (B3 owns the scope). */
  members: string[]
  /**
   * Server-resolved reasons this branch cannot be deactivated yet, already
   * localized. Empty means nothing blocks it; the seam invents no reasons.
   */
  blockers: string[]
}

export type BranchSettingsLoadState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "permission-denied" }
  | {
      status: "ready"
      branches: BranchSettingsBranch[]
      /**
       * Whether management actions are offered. Cosmetic only — hiding a
       * button authorizes nothing; the server enforces (B3).
       */
      canManage: boolean
    }

/**
 * What a connected Settings provider must supply. Every action is optional:
 * an absent callback hides its entry point rather than guessing a route or
 * endpoint. Create/edit open the provider's own flow when B1 lands.
 */
export type BranchSettingsProvider = {
  state: BranchSettingsLoadState
  createBranch?: () => void
  editBranch?: (branchId: string) => void
  deactivateBranch?: (branchId: string) => void
  setDefaultBranch?: (branchId: string) => void
  retry?: () => void
}
