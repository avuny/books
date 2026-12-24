// Composition only: strings + provider state wired into the pure view.
import { useTranslation } from "react-i18next"

import { branchHistoryViewState } from "../lib"
import type { BranchHistoryProvider } from "../types"
import { BranchHistoryView } from "./branch-history-view"

/**
 * Settings branch audit/history (#665 slice 6), deliberately unconnected
 * and unmounted: B1 (#658) and the platform audit read have not landed,
 * so no provider exists yet and this slice invents no audit store or
 * endpoint. When they land, the Settings route passes a provider backed
 * by their contracts — actor, time and previous value here are the seam
 * that wiring lands on.
 */
export function BranchHistory({
  provider,
}: {
  provider: BranchHistoryProvider
}) {
  const { t, i18n } = useTranslation("operational-branch")
  return (
    <BranchHistoryView
      state={branchHistoryViewState(provider)}
      onLoadMore={provider.loadMore}
      onRetry={provider.retry}
      copy={{
        title: t("history.title"),
        description: t("history.description"),
        loading: t("history.loading"),
        error: t("history.error"),
        retry: t("history.retry"),
        permissionDenied: t("history.permissionDenied"),
        empty: t("history.empty"),
        kinds: {
          created: t("history.kinds.created"),
          updated: t("history.kinds.updated"),
          deactivated: t("history.kinds.deactivated"),
          reactivated: t("history.kinds.reactivated"),
          "set-default": t("history.kinds.setDefault"),
          "warehouse-assigned": t("history.kinds.warehouseAssigned"),
          "warehouse-unassigned": t("history.kinds.warehouseUnassigned"),
          "member-assigned": t("history.kinds.memberAssigned"),
          "member-unassigned": t("history.kinds.memberUnassigned"),
        },
        actorLabel: t("history.actor"),
        systemActor: t("history.systemActor"),
        timeLabel: t("history.time"),
        timeUnknown: t("history.timeUnknown"),
        previousValueLabel: t("history.previousValue"),
        newValueLabel: t("history.newValue"),
        previousValueMissing: t("history.previousValueMissing"),
        loadMore: t("history.loadMore"),
        loadingMore: t("history.loadingMore"),
        formatTime: (occurredAt) =>
          new Intl.DateTimeFormat(i18n.language, {
            dateStyle: "medium",
            timeStyle: "short",
          }).format(new Date(occurredAt)),
      }}
    />
  )
}
