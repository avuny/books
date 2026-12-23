// Pure derivation for the Settings lifecycle/assignment seam (#665 slice 5).
import type {
  BranchAssignmentOption,
  BranchSettingsActionsProvider,
} from "../types"

export type BranchActionRefusal =
  | "permission"
  | "read-only"
  | "already-default"
  | "default-branch"
  | "inactive"
  | "already-active"
  | "blocked"

export type BranchAssignmentRow = {
  option: BranchAssignmentOption
  /** A toggle is offered only where changing it is not refused. */
  canToggle: boolean
}

export type BranchSettingsActionsViewState = {
  action: BranchSettingsActionsProvider["action"]
  branchLabel: string
  branchCode?: string
  isDefault: boolean
  isActive: boolean
  /** Confirmation is offered only when nothing refuses the action. */
  canConfirm: boolean
  refusal: BranchActionRefusal | null
  blockers: NonNullable<BranchSettingsActionsProvider["blockers"]>
  registeredCheckLabels: string[]
  /**
   * Deactivate with no blockers and no registered checks: the preview must
   * say so plainly instead of implying the branch is safe to deactivate.
   */
  noRegisteredChecks: boolean
  warehouses: BranchAssignmentRow[]
  members: BranchAssignmentRow[]
  submitting: boolean
  serverError?: string
}

function refusalFor(
  provider: BranchSettingsActionsProvider
): BranchActionRefusal | null {
  const { action, branch } = provider
  if (!provider.canManage) return "permission"
  if (!provider.confirm) return "read-only"
  if (action === "deactivate") {
    if (!branch.isActive) return "inactive"
    if (branch.isDefault) return "default-branch"
    if ((provider.blockers ?? []).length > 0) return "blocked"
  }
  if (action === "reactivate" && branch.isActive) return "already-active"
  if (action === "set-default") {
    if (branch.isDefault) return "already-default"
    if (!branch.isActive) return "inactive"
  }
  return null
}

function rows(
  provider: BranchSettingsActionsProvider,
  options: BranchAssignmentOption[] | undefined,
  toggle: unknown
): BranchAssignmentRow[] {
  return (options ?? []).map((option) => ({
    option,
    canToggle:
      provider.canManage &&
      Boolean(toggle) &&
      !provider.submitting &&
      !option.disabledReason,
  }))
}

export function branchSettingsActionsViewState(
  provider: BranchSettingsActionsProvider
): BranchSettingsActionsViewState {
  const refusal = refusalFor(provider)
  const blockers = provider.blockers ?? []
  const registeredCheckLabels = provider.registeredCheckLabels ?? []
  return {
    action: provider.action,
    branchLabel: provider.branch.label,
    branchCode: provider.branch.code,
    isDefault: provider.branch.isDefault,
    isActive: provider.branch.isActive,
    canConfirm: refusal === null && !provider.submitting,
    refusal,
    blockers,
    registeredCheckLabels,
    noRegisteredChecks:
      provider.action === "deactivate" &&
      blockers.length === 0 &&
      registeredCheckLabels.length === 0,
    warehouses: rows(provider, provider.warehouses, provider.toggleWarehouse),
    members: rows(provider, provider.members, provider.toggleMember),
    submitting: Boolean(provider.submitting),
    serverError: provider.serverError,
  }
}
