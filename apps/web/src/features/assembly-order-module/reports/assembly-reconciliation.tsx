import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useAssemblyReconciliation } from "../assembly-order-api"
import {
  AssemblyReconciliationView,
  type AssemblyInvariantView,
} from "./assembly-reconciliation-view"

/** Contract locale keys for the six invariant titles, so the ar view is not the server's English. */
function invariantTitleKey(id: string) {
  switch (id) {
    case "I1":
      return "reports.invariant.I1" as const
    case "I2":
      return "reports.invariant.I2" as const
    case "I3":
      return "reports.invariant.I3" as const
    case "I4":
      return "reports.invariant.I4" as const
    case "I5":
      return "reports.invariant.I5" as const
    case "I6":
      return "reports.invariant.I6" as const
    default:
      return null
  }
}

/** I1 to I6, read only: what the nightly check runs, on demand. */
export function AssemblyReconciliationReport({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("assembly-order")
  const { reconciliation, isLoading, isFetching, error, refetch } =
    useAssemblyReconciliation(orgId)

  const checkedAtLine = t("reports.reconciliation.checkedAt", {
    when: reconciliation
      ? new Intl.DateTimeFormat(i18n.language, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(new Date(reconciliation.checkedAt))
      : "—",
  })

  const invariants: AssemblyInvariantView[] = (
    reconciliation?.invariants ?? []
  ).map((invariant) => {
    const titleKey = invariantTitleKey(invariant.id)
    return {
      id: invariant.id,
      title: titleKey ? t(titleKey) : invariant.title,
      status: invariant.status,
      statusLabel:
        invariant.status === "pass"
          ? t("reports.reconciliation.pass")
          : t("reports.reconciliation.fail"),
      offenderCountLabel: t("reports.reconciliation.offenders", {
        count: invariant.offenderCount,
      }),
      skippedLabel:
        invariant.skippedCount > 0
          ? t("reports.reconciliation.skipped", {
              count: invariant.skippedCount,
            })
          : null,
      offenders: invariant.offenders.map((offender) => ({
        ref: offender.ref,
        detailLabel: Object.entries(offender.detail ?? {})
          .map(([key, value]) => `${key}: ${value ?? "—"}`)
          .join(" · "),
      })),
    }
  })

  const failed = invariants.filter(
    (invariant) => invariant.status === "fail"
  ).length

  return (
    <AssemblyReconciliationView
      copy={{
        title: t("reports.reconciliation.title"),
        description: t("reports.reconciliation.description"),
        refresh: t("reports.reconciliation.refresh"),
        checking: t("reports.reconciliation.checking"),
        ok: t("reports.reconciliation.ok"),
        failed: t("reports.reconciliation.failed", { count: failed }),
        noOffenders: t("reports.reconciliation.noOffenders"),
        ref: t("reports.reconciliation.ref"),
        detail: t("reports.reconciliation.detail"),
        error: t("reports.reconciliation.error"),
        checkedAtLine,
      }}
      invariants={invariants}
      isLoading={isLoading}
      isFetching={isFetching}
      error={
        error
          ? parseApiError(error).message || t("reports.reconciliation.error")
          : null
      }
      onRefresh={() => void refetch()}
    />
  )
}
