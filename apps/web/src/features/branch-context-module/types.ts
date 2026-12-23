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

/* ---------------- Per-module filter/column seam (#665 slice 3) ---------------- */

/** All authorized branches, or one of them — never an unoffered branch. */
export type BranchFilterSelection =
  | { kind: "all" }
  | { kind: "branch"; branchId: string }

export type BranchFilterLoadState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "permission-denied" }
  | {
      status: "ready"
      /** Authorized branches only — scoping is the server's job (B3/B4/B5). */
      branches: BranchContextOption[]
      selection: BranchFilterSelection
      /**
       * Whether the all-branches view is offered. Cosmetic only — the
       * server decides which records/aggregates a member may see.
       */
      canViewAll: boolean
    }

/**
 * What a connected per-module provider must supply. `selectFilter` reports
 * the member's choice; it filters nothing in the browser — the module's
 * server-scoped read (B4/B5) returns only what the member may see.
 */
export type BranchFilterProvider = {
  state: BranchFilterLoadState
  selectFilter?: (selection: BranchFilterSelection) => void
  retry?: () => void
}

/**
 * One record's branch for a list column/badge, resolved by the
 * server/provider. `warehouseLabel` names the warehouse a branch was
 * derived from where the server derived it (B2 owns the assignment);
 * absent branch means unassigned — the seam invents none.
 */
export type BranchColumnValue = {
  branch?: BranchContextOption | null
  warehouseLabel?: string
}

/* ---------------- Create/edit form seam (#665 slice 4) ---------------- */

/**
 * OD-9: branch type is a closed descriptive enum. The values create no
 * authorization or accounting behaviour; B1 (#658) owns the contract that
 * will carry them.
 */
export type BranchType =
  "store" | "distribution_center" | "office" | "showroom" | "workshop" | "other"

/** What the create/edit form collects. Nothing here is sent anywhere yet. */
export type BranchFormValues = {
  name: string
  code: string
  type: BranchType
  address: string
}

export type BranchFormField = keyof BranchFormValues

export type BranchFormMode =
  | { kind: "create" }
  | { kind: "edit"; branchId: string; initial: BranchFormValues }

/**
 * Server-resolved form errors, already localized by the provider/server.
 * `form` is the whole-form refusal (for example a duplicate code reported
 * without a field); field entries name their field.
 */
export type BranchFormServerErrors = Partial<
  Record<BranchFormField | "form", string>
>

/**
 * What a connected form provider must supply. `submit` is optional: absent,
 * the form renders read-only rather than guessing a B1 endpoint. Client
 * validation covers required fields only — every other rule (code format,
 * uniqueness, length) belongs to the B1 contract and arrives back through
 * `serverErrors`.
 */
export type BranchFormProvider = {
  mode: BranchFormMode
  submitting?: boolean
  serverErrors?: BranchFormServerErrors
  submit?: (values: BranchFormValues) => void
  cancel?: () => void
}

/* ------------- Lifecycle/assignment actions seam (#665 slice 5) ------------- */

/** Settings lifecycle actions B6 confirms before the server performs them. */
export type BranchLifecycleAction = "deactivate" | "reactivate" | "set-default"

/**
 * One deactivation blocker, resolved by the server/provider: `checkLabel`
 * names the registered check kind that blocked it, `message` the localized
 * reason. The seam invents neither (B6 matrix §3/§5).
 */
export type BranchBlocker = {
  checkLabel: string
  message: string
}

/**
 * One warehouse/member assignment option. `assigned` is the server's current
 * state; `disabledReason` is a localized server refusal to change it (for
 * example a virtual warehouse), shown rather than hidden.
 */
export type BranchAssignmentOption = {
  id: string
  label: string
  assigned: boolean
  disabledReason?: string
}

/**
 * What a connected lifecycle/assignment provider must supply. Every callback
 * is optional: absent, the surface renders read-only rather than guessing a
 * B1/B2/B3 endpoint. `registeredCheckLabels` names the deactivation checks
 * the server actually ran — an empty blocker list with no registered checks
 * is rendered as "no registered checks", never as "safe to deactivate".
 * `canManage` is cosmetic only; the server enforces (B3).
 */
export type BranchSettingsActionsProvider = {
  action: BranchLifecycleAction
  branch: Pick<
    BranchSettingsBranch,
    "id" | "label" | "code" | "isDefault" | "isActive"
  >
  canManage: boolean
  blockers?: BranchBlocker[]
  registeredCheckLabels?: string[]
  warehouses?: BranchAssignmentOption[]
  members?: BranchAssignmentOption[]
  submitting?: boolean
  /** Localized whole-action refusal from the server, shown verbatim. */
  serverError?: string
  confirm?: () => void
  cancel?: () => void
  toggleWarehouse?: (warehouseId: string, assigned: boolean) => void
  toggleMember?: (memberId: string, assigned: boolean) => void
}

/* ------------- Settings audit/history seam (#665 slice 6) ------------- */

/**
 * Material branch changes the history shows (B6 matrix §5, #914 principle
 * 5). A closed descriptive set: it names what happened, it grants nothing,
 * and B1 (#658) plus the platform audit read own the contract behind it.
 */
export type BranchHistoryEventKind =
  | "created"
  | "updated"
  | "deactivated"
  | "reactivated"
  | "set-default"
  | "warehouse-assigned"
  | "warehouse-unassigned"
  | "member-assigned"
  | "member-unassigned"

/**
 * One changed field on a history entry. Labels and values arrive resolved
 * in the reader's language from the provider/server; an absent
 * `previousValue` means the platform recorded none — the seam shows that
 * plainly rather than inventing a previous value.
 */
export type BranchHistoryChange = {
  fieldLabel: string
  previousValue?: string
  newValue?: string
}

/**
 * One audit/history entry: what happened, who did it, when, and the
 * previous values where the platform recorded them. `actorLabel` is absent
 * for a system change the platform attributes to no member.
 */
export type BranchHistoryEntry = {
  id: string
  kind: BranchHistoryEventKind
  actorLabel?: string
  /** ISO timestamp from the platform audit read. */
  occurredAt: string
  changes?: BranchHistoryChange[]
}

export type BranchHistoryLoadState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "permission-denied" }
  | {
      status: "ready"
      entries: BranchHistoryEntry[]
      /** Older entries exist beyond this page, per the provider. */
      hasMore?: boolean
    }

/**
 * What a connected history provider must supply. B6 invents no audit
 * store: entries are read from what the platform layer provides, already
 * scoped to what the member may see (B3). `loadMore` is optional — absent,
 * no older-entries control is offered rather than guessing a cursor.
 */
export type BranchHistoryProvider = {
  branch: Pick<BranchSettingsBranch, "id" | "label" | "code">
  state: BranchHistoryLoadState
  loadingMore?: boolean
  loadMore?: () => void
  retry?: () => void
}
