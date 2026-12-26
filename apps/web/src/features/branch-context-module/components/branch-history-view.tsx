// UI only. No i18n, API, auth or navigation knowledge: copy, state and
// callbacks arrive already resolved from the container/provider.
import { Button } from "@workspace/ui/components/button"

import type { BranchHistoryViewState } from "../lib"
import type { BranchHistoryEventKind } from "../types"

export type BranchHistoryCopy = {
  title: string
  description: string
  loading: string
  error: string
  retry: string
  permissionDenied: string
  empty: string
  kinds: Record<BranchHistoryEventKind, string>
  actorLabel: string
  systemActor: string
  timeLabel: string
  timeUnknown: string
  previousValueLabel: string
  newValueLabel: string
  previousValueMissing: string
  loadMore: string
  loadingMore: string
  /** Formats an ISO timestamp in the reader's language/calendar. */
  formatTime: (occurredAt: string) => string
}

export type BranchHistoryViewProps = {
  copy: BranchHistoryCopy
  state: BranchHistoryViewState
  onLoadMore?: () => void
  onRetry?: () => void
}

/**
 * Settings branch audit/history seam (#665 slice 6): material changes with
 * actor, time and previous value (B6 matrix §5, #914 principle 5), behind
 * the typed provider in `../types`. Deliberately unconnected and unmounted
 * until B1 (#658) and the platform audit read land — no audit store is
 * invented here, and a missing previous value is stated, never filled in.
 */
export function BranchHistoryView({
  copy,
  state,
  onLoadMore,
  onRetry,
}: BranchHistoryViewProps) {
  return (
    <section
      data-testid="branch-history"
      aria-label={copy.title}
      className="flex min-w-0 flex-col gap-4"
    >
      <div className="min-w-0">
        <h2 className="text-xl font-semibold text-foreground">{copy.title}</h2>
        <p className="text-sm text-muted-foreground">{copy.description}</p>
        <p className="mt-2 text-sm text-foreground">
          {state.branchLabel}
          {state.branchCode ? (
            <span className="text-muted-foreground"> ({state.branchCode})</span>
          ) : null}
        </p>
      </div>

      {state.status === "loading" ? (
        <p className="text-sm text-muted-foreground">{copy.loading}</p>
      ) : state.status === "error" ? (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">
            {copy.error}
          </p>
          {state.canRetry ? (
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              {copy.retry}
            </Button>
          ) : null}
        </div>
      ) : state.status === "permission-denied" ? (
        <p className="text-sm text-muted-foreground">{copy.permissionDenied}</p>
      ) : state.isEmpty ? (
        <p className="text-sm text-muted-foreground">{copy.empty}</p>
      ) : (
        <>
          <ol className="flex flex-col gap-3">
            {state.rows.map(({ entry, previousValueMissing, timeUnknown }) => (
              <li key={entry.id} className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {copy.kinds[entry.kind]}
                </p>
                <p className="text-sm text-muted-foreground">
                  {copy.actorLabel}: {entry.actorLabel ?? copy.systemActor}
                  {" · "}
                  {copy.timeLabel}:{" "}
                  {timeUnknown ? (
                    copy.timeUnknown
                  ) : (
                    <time dateTime={entry.occurredAt}>
                      {copy.formatTime(entry.occurredAt)}
                    </time>
                  )}
                </p>
                {(entry.changes ?? []).length > 0 ? (
                  <ul className="mt-1 flex flex-col gap-1">
                    {(entry.changes ?? []).map((change) => (
                      <li
                        key={change.fieldLabel}
                        className="text-sm text-muted-foreground"
                      >
                        <span className="font-medium text-foreground">
                          {change.fieldLabel}
                        </span>
                        {change.previousValue !== undefined ? (
                          <>
                            {" — "}
                            {copy.previousValueLabel}: {change.previousValue}
                          </>
                        ) : null}
                        {change.newValue !== undefined ? (
                          <>
                            {" — "}
                            {copy.newValueLabel}: {change.newValue}
                          </>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {previousValueMissing ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {copy.previousValueMissing}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
          {state.canLoadMore || state.loadingMore ? (
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!state.canLoadMore}
                onClick={onLoadMore}
              >
                {state.loadingMore ? copy.loadingMore : copy.loadMore}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}
