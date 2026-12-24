// UI only. No i18n, API, auth or navigation knowledge: copy, state and
// callbacks arrive already resolved from the container/provider.
import { Button } from "@workspace/ui/components/button"

import type {
  BranchActionRefusal,
  BranchAssignmentRow,
  BranchSettingsActionsViewState,
} from "../lib"
import type { BranchLifecycleAction } from "../types"

export type BranchSettingsActionsCopy = {
  titles: Record<BranchLifecycleAction, string>
  descriptions: Record<BranchLifecycleAction, string>
  confirmLabels: Record<BranchLifecycleAction, string>
  confirming: string
  cancel: string
  defaultLabel: string
  inactiveLabel: string
  blockersLabel: string
  registeredChecksLabel: string
  noRegisteredChecks: string
  warehousesLabel: string
  membersLabel: string
  noneAssigned: string
  assignedLabel: string
  notAssignedLabel: string
  refusals: Record<BranchActionRefusal, string>
  toggleWarehouseAria: (warehouse: string, branch: string) => string
  toggleMemberAria: (member: string, branch: string) => string
}

export type BranchSettingsActionsViewProps = {
  copy: BranchSettingsActionsCopy
  state: BranchSettingsActionsViewState
  onConfirm?: () => void
  onCancel?: () => void
  onToggleWarehouse?: (warehouseId: string, assigned: boolean) => void
  onToggleMember?: (memberId: string, assigned: boolean) => void
}

function AssignmentSection({
  label,
  rows,
  copy,
  branchLabel,
  aria,
  onToggle,
}: {
  label: string
  rows: BranchAssignmentRow[]
  copy: BranchSettingsActionsCopy
  branchLabel: string
  aria: (name: string, branch: string) => string
  onToggle?: (id: string, assigned: boolean) => void
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h3 className="text-sm font-medium text-foreground">{label}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.noneAssigned}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {rows.map(({ option, canToggle }) => (
            <li
              key={option.id}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <span className="min-w-0 text-sm text-foreground">
                {option.label}
                {option.disabledReason ? (
                  <span className="block text-xs text-muted-foreground">
                    {option.disabledReason}
                  </span>
                ) : null}
              </span>
              <Button
                type="button"
                variant={option.assigned ? "secondary" : "outline"}
                size="sm"
                aria-pressed={option.assigned}
                aria-label={aria(option.label, branchLabel)}
                disabled={!canToggle}
                onClick={() => onToggle?.(option.id, !option.assigned)}
              >
                {option.assigned ? copy.assignedLabel : copy.notAssignedLabel}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Settings lifecycle/assignment actions seam (#665 slice 5): deactivate /
 * reactivate / set-default confirmation with blocker preview, plus
 * warehouse/member assignment toggles, behind the typed provider in
 * `../types`. Deliberately unconnected and unmounted until B1 (#658),
 * B2 (#659) and B3 (#660) land — no endpoint is guessed, an empty blocker
 * list is never rendered as "safe", and `canManage` only hides UI.
 */
export function BranchSettingsActionsView({
  copy,
  state,
  onConfirm,
  onCancel,
  onToggleWarehouse,
  onToggleMember,
}: BranchSettingsActionsViewProps) {
  return (
    <section
      data-testid="branch-settings-actions"
      data-action={state.action}
      aria-label={copy.titles[state.action]}
      className="flex min-w-0 flex-col gap-4"
    >
      <div className="min-w-0">
        <h2 className="text-xl font-semibold text-foreground">
          {copy.titles[state.action]}
        </h2>
        <p className="text-sm text-muted-foreground">
          {copy.descriptions[state.action]}
        </p>
        <p className="mt-2 text-sm text-foreground">
          {state.branchLabel}
          {state.branchCode ? (
            <span className="text-muted-foreground"> ({state.branchCode})</span>
          ) : null}
          {state.isDefault ? (
            <span className="text-muted-foreground">
              {" · "}
              {copy.defaultLabel}
            </span>
          ) : null}
          {!state.isActive ? (
            <span className="text-muted-foreground">
              {" · "}
              {copy.inactiveLabel}
            </span>
          ) : null}
        </p>
      </div>

      {state.action === "deactivate" ? (
        <div className="flex min-w-0 flex-col gap-2">
          {state.blockers.length > 0 ? (
            <>
              <h3 className="text-sm font-medium text-foreground">
                {copy.blockersLabel}
              </h3>
              <ul className="flex flex-col gap-1">
                {state.blockers.map((blocker) => (
                  <li
                    key={`${blocker.checkLabel}:${blocker.message}`}
                    className="text-sm text-muted-foreground"
                  >
                    <span className="font-medium text-foreground">
                      {blocker.checkLabel}
                    </span>
                    {" — "}
                    {blocker.message}
                  </li>
                ))}
              </ul>
            </>
          ) : state.noRegisteredChecks ? (
            <p className="text-sm text-muted-foreground">
              {copy.noRegisteredChecks}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {copy.registeredChecksLabel}:{" "}
              {state.registeredCheckLabels.join(", ")}
            </p>
          )}
        </div>
      ) : null}

      <AssignmentSection
        label={copy.warehousesLabel}
        rows={state.warehouses}
        copy={copy}
        branchLabel={state.branchLabel}
        aria={copy.toggleWarehouseAria}
        onToggle={onToggleWarehouse}
      />
      <AssignmentSection
        label={copy.membersLabel}
        rows={state.members}
        copy={copy}
        branchLabel={state.branchLabel}
        aria={copy.toggleMemberAria}
        onToggle={onToggleMember}
      />

      {state.refusal ? (
        <p className="text-sm text-muted-foreground">
          {copy.refusals[state.refusal]}
        </p>
      ) : null}
      {state.serverError ? (
        <p role="alert" className="text-sm text-destructive">
          {state.serverError}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!state.canConfirm} onClick={onConfirm}>
          {state.submitting
            ? copy.confirming
            : copy.confirmLabels[state.action]}
        </Button>
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            disabled={state.submitting}
            onClick={onCancel}
          >
            {copy.cancel}
          </Button>
        ) : null}
      </div>
    </section>
  )
}
