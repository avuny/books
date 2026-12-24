// Composition only: strings + provider state wired into the pure view.
import { useTranslation } from "react-i18next"

import { branchSettingsActionsViewState } from "../lib"
import type { BranchSettingsActionsProvider } from "../types"
import { BranchSettingsActionsView } from "./branch-settings-actions-view"

/**
 * Settings lifecycle/assignment actions (#665 slice 5), deliberately
 * unconnected and unmounted: B1 (#658), B2 (#659) and B3 (#660) have not
 * landed, so no provider exists yet and this slice invents no endpoint.
 * When they land, the Settings route passes a provider backed by their
 * contracts — confirmation, blocker preview and assignment toggles here
 * are the seam that wiring lands on.
 */
export function BranchSettingsActions({
  provider,
}: {
  provider: BranchSettingsActionsProvider
}) {
  const { t } = useTranslation("operational-branch")
  return (
    <BranchSettingsActionsView
      state={branchSettingsActionsViewState(provider)}
      onConfirm={provider.confirm}
      onCancel={provider.cancel}
      onToggleWarehouse={provider.toggleWarehouse}
      onToggleMember={provider.toggleMember}
      copy={{
        titles: {
          deactivate: t("actions.deactivate.title"),
          reactivate: t("actions.reactivate.title"),
          "set-default": t("actions.setDefault.title"),
        },
        descriptions: {
          deactivate: t("actions.deactivate.description"),
          reactivate: t("actions.reactivate.description"),
          "set-default": t("actions.setDefault.description"),
        },
        confirmLabels: {
          deactivate: t("actions.deactivate.confirm"),
          reactivate: t("actions.reactivate.confirm"),
          "set-default": t("actions.setDefault.confirm"),
        },
        confirming: t("actions.confirming"),
        cancel: t("actions.cancel"),
        defaultLabel: t("settings.labels.default"),
        inactiveLabel: t("settings.labels.inactive"),
        blockersLabel: t("settings.labels.blockers"),
        registeredChecksLabel: t("actions.registeredChecks"),
        noRegisteredChecks: t("actions.noRegisteredChecks"),
        warehousesLabel: t("settings.labels.warehouses"),
        membersLabel: t("settings.labels.members"),
        noneAssigned: t("settings.labels.noneAssigned"),
        assignedLabel: t("actions.assigned"),
        notAssignedLabel: t("actions.notAssigned"),
        refusals: {
          permission: t("actions.refusals.permission"),
          "read-only": t("actions.refusals.readOnly"),
          "already-default": t("actions.refusals.alreadyDefault"),
          "default-branch": t("actions.refusals.defaultBranch"),
          inactive: t("actions.refusals.inactive"),
          "already-active": t("actions.refusals.alreadyActive"),
          blocked: t("actions.refusals.blocked"),
        },
        toggleWarehouseAria: (warehouse, branch) =>
          t("actions.toggleWarehouseAria", { warehouse, branch }),
        toggleMemberAria: (member, branch) =>
          t("actions.toggleMemberAria", { member, branch }),
      }}
    />
  )
}
