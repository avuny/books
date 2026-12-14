import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { reportErrorMessageKey } from "../reports-api.js"
import type { ReportAvailability } from "../types.js"

/**
 * Hub states (SPEC section 7): loading, empty, error and
 * unavailable/locked are distinct screens. A server refusal is
 * shown with its localized reason and a retry where retrying can
 * help; it never reads as "nothing here".
 */

export function ReportLoadingState() {
  const { t } = useTranslation("reports")
  return (
    <div
      className="flex flex-col gap-2"
      role="status"
      aria-label={t("states.loading")}
    >
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-40 w-full" />
    </div>
  )
}

export function ReportEmptyState() {
  const { t } = useTranslation("reports")
  return (
    <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
      <p className="text-sm font-medium text-foreground">
        {t("states.emptyTitle")}
      </p>
      <p className="text-sm text-muted-foreground">
        {t("states.emptyDescription")}
      </p>
    </div>
  )
}

export function ReportErrorState({
  error,
  onRetry,
}: {
  error: unknown
  onRetry: () => void
}) {
  const { t } = useTranslation("reports")
  const messageKey = reportErrorMessageKey(error)
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-2 rounded-lg border border-border bg-card p-4 text-card-foreground"
    >
      <p className="text-sm font-medium">{t("states.errorTitle")}</p>
      {messageKey ? (
        <p className="text-sm text-muted-foreground">{t(messageKey)}</p>
      ) : null}
      <Button size="sm" variant="outline" onClick={onRetry}>
        {t("actions.retry")}
      </Button>
    </div>
  )
}

/** Locked: the catalog says the caller lacks the per-report key. */
export function ReportLockedState() {
  const { t } = useTranslation("reports")
  return (
    <div className="flex flex-col items-start gap-1 rounded-lg border border-border bg-muted/40 p-4">
      <p className="text-sm font-medium text-foreground">
        {t("states.noPermissionTitle")}
      </p>
      <p className="text-sm text-muted-foreground">
        {t("states.noPermissionDescription")}
      </p>
    </div>
  )
}

/**
 * Unavailable: the catalog marks the source module off or not yet
 * available (D-REP-7). Shown above the endpoint's own refusal,
 * which is fetched and rendered separately — never hidden.
 */
export function ReportUnavailableState({
  availability,
}: {
  availability: Exclude<ReportAvailability, "AVAILABLE">
}) {
  const { t } = useTranslation("reports")
  const sourceOff = availability === "SOURCE_MODULE_DISABLED"
  return (
    <div className="flex flex-col items-start gap-1 rounded-lg border border-border bg-muted/40 p-4">
      <p className="text-sm font-medium text-foreground">
        {sourceOff
          ? t("states.sourceOffTitle")
          : t("states.sourceUnavailableTitle")}
      </p>
      <p className="text-sm text-muted-foreground">
        {sourceOff
          ? t("states.sourceOffDescription")
          : t("states.sourceUnavailableDescription")}
      </p>
    </div>
  )
}
