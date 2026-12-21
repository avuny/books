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
