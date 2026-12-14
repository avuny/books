import { useTranslation } from "react-i18next"

import { QueryErrorState } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

type ApiErrorStateProps = {
  /** The query's error, whatever shape the client threw (axios, fetch, orval). */
  error: unknown
  /** Refetch the failed query. Offered for failures, not for a 403. */
  onRetry: () => void
  testId?: string
  /** `panel` for the empty slot, `banner` for the strip above rows that stayed (#1282). */
  variant?: "panel" | "banner"
}

const statusOf = (error: unknown): number | undefined => {
  if (typeof error !== "object" || error === null) return undefined
  const response = (error as { response?: unknown }).response
  if (typeof response !== "object" || response === null) return undefined
  const status = (response as { status?: unknown }).status
  return typeof status === "number" ? status : undefined
}

/**
 * Every screen's answer to a request that did not return data (#1049): a failure says
 * the request failed and offers a retry, a refusal says access is refused and names the
 * server's reason when it sent one. Neither may ever read as "there is nothing here".
 */
export function ApiErrorState({
  error,
  onRetry,
  testId,
  variant,
}: ApiErrorStateProps) {
  const { t } = useTranslation("common")
  const detail = parseApiError(error).message

  return (
    <QueryErrorState
      status={statusOf(error)}
      onRetry={onRetry}
      detail={detail}
      testId={testId}
      variant={variant}
      copy={{
        failedTitle: t("queryError.failed.title"),
        failedDescription: t("queryError.failed.description"),
        forbiddenTitle: t("queryError.forbidden.title"),
        forbiddenDescription: t("queryError.forbidden.description"),
        retry: t("queryError.failed.retry"),
      }}
    />
  )
}
