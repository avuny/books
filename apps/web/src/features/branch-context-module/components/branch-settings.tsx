// Composition only: strings + provider state wired into the pure view.
import { useTranslation } from "react-i18next"

import { branchSettingsViewState } from "../lib"
import type { BranchSettingsProvider } from "../types"
import { BranchSettingsView } from "./branch-settings-view"

/**
 * Settings → Operational Branches (#665 slice 2), deliberately unconnected
 * and unmounted: B1 (#658) branch contracts and B3 (#660) member scope have
 * not landed, so no provider exists yet and this slice invents no endpoint.
 * When they land, the Settings route passes a provider backed by their
 * contract — create/edit/deactivate/default and the warehouse/member
 * assignment views here are the seam that wiring lands on.
 */
export function BranchSettings({
  provider,
}: {
  provider: BranchSettingsProvider
}) {
  const { t } = useTranslation("operational-branch")
  return (
    <BranchSettingsView
      state={branchSettingsViewState(provider.state)}
      onCreate={provider.createBranch}
      onEdit={provider.editBranch}
      onDeactivate={provider.deactivateBranch}
      onSetDefault={provider.setDefaultBranch}
      onRetry={provider.retry}
      copy={{
        title: t("settings.title"),
        description: t("settings.description"),
        loading: t("settings.loading"),
        error: t("settings.error"),
        retry: t("settings.retry"),
        permissionDenied: t("settings.permissionDenied"),
        emptyTitle: t("settings.empty.title"),
        emptyDescription: t("settings.empty.description"),
        create: t("settings.actions.create"),
        edit: t("settings.actions.edit"),
        deactivate: t("settings.actions.deactivate"),
        setDefault: t("settings.actions.setDefault"),
        defaultLabel: t("settings.labels.default"),
        inactiveLabel: t("settings.labels.inactive"),
        warehousesLabel: t("settings.labels.warehouses"),
        membersLabel: t("settings.labels.members"),
        noneAssigned: t("settings.labels.noneAssigned"),
        blockersLabel: t("settings.labels.blockers"),
        editAria: (branch) => t("settings.actions.editAria", { branch }),
        deactivateAria: (branch) =>
          t("settings.actions.deactivateAria", { branch }),
        setDefaultAria: (branch) =>
          t("settings.actions.setDefaultAria", { branch }),
      }}
    />
  )
}
