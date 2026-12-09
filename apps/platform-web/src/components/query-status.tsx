import { useEffect, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Spinner } from "@workspace/ui/components/spinner"

/** The slice of a react-query result the status components read. */
export interface QueryStatusState {
  isPending: boolean
  isError: boolean
  failureCount: number
}

export type QueryStatusKind = "loading" | "retrying" | "error" | "ready"

/**
 * Which status a screen should show for a query (#1026). A first load that
 * has already failed once and is being retried is "retrying", not plain
 * "loading": the admin can tell a broken deploy from a slow query. Once the
 * retries are exhausted react-query flips to isError and the error branch
 * (with its retry button) takes over.
 */
export function queryStatusKind(query: QueryStatusState): QueryStatusKind {
  if (query.isError) return "error"
  if (!query.isPending) return "ready"
  return query.failureCount > 0 ? "retrying" : "loading"
}

/** Spinner row for a pending query; says so when the load is a retry. */
export function QueryLoading({ query }: { query: QueryStatusState }) {
  const { t } = useTranslation("platform-admin")
  const retrying = queryStatusKind(query) === "retrying"

  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner className="size-4" />
      {retrying ? t("shell.retrying") : t("shell.loading")}
    </div>
  )
}

/** Error branch: the screen's message plus a retry button, not only a link away. */
export function QueryError({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  const { t } = useTranslation("platform-admin")

  return (
    <div className="space-y-3">
      <Alert variant="destructive">
        <AlertDescription>{message}</AlertDescription>
      </Alert>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {t("shell.retry")}
      </Button>
    </div>
  )
}

/**
 * One place for every admin screen (#1026): while any query is retrying
 * after a failure, say so above the screen instead of leaving each screen's
 * plain "Loading…" spinner to imply the page never loads.
 */
export function RetryingBanner() {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const [retrying, setRetrying] = useState(false)

  useEffect(() => {
    const cache = queryClient.getQueryCache()
    const check = () =>
      setRetrying(
        cache
          .getAll()
          .some(
            (query) =>
              query.state.fetchStatus === "fetching" &&
              query.state.fetchFailureCount > 0
          )
      )
    check()
    return cache.subscribe(check)
  }, [queryClient])

  if (!retrying) return null

  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-border bg-muted px-4 py-2 text-sm text-muted-foreground"
    >
      <Spinner className="size-4" />
      {t("shell.retrying")}
    </div>
  )
}
