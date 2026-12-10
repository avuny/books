import { AlertTriangle, Lock, RefreshCw } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

/**
 * The three honest states a screen has when its request did not return data (#1049):
 * the request failed, or it was refused. Both are rendered by this one component so a
 * page cannot render its empty state - a claim about the data - for either of them.
 * A genuinely empty, successful response is not handled here: that is the screen's
 * own empty state.
 */
export type QueryErrorStateCopy = {
  failedTitle: string
  failedDescription: string
  forbiddenTitle: string
  forbiddenDescription: string
  retry: string
}

export type QueryErrorStateProps = {
  /** The HTTP status when one came back; anything that is not 403 reads as a failure. */
  status?: number
  copy: QueryErrorStateCopy
  /** A failed request offers a retry; a refused one does not, so the button is failure-only. */
  onRetry?: () => void
  /** The server's own message, when it carried one (e.g. which permission or plan is missing). */
  detail?: string
  testId?: string
  /**
   * `panel` fills the table's empty slot, which is where a first load that failed belongs.
   * `banner` is the strip above rows that are still on screen, for a refetch that failed
   * after a successful load (#1282): the rows stay, and the strip says they may be stale
   * and offers the retry that clears it.
   */
  variant?: "panel" | "banner"
}

export function QueryErrorState({
  status,
  copy,
  onRetry,
  detail,
  testId = "query-error-state",
  variant = "panel",
}: QueryErrorStateProps) {
  const forbidden = status === 403
  const Icon = forbidden ? Lock : AlertTriangle
  const title = forbidden ? copy.forbiddenTitle : copy.failedTitle
  const description = forbidden
    ? copy.forbiddenDescription
    : copy.failedDescription

  if (variant === "banner") {
    return (
      <div
        data-testid={testId}
        data-state={forbidden ? "forbidden" : "failed"}
        data-variant="banner"
        role="alert"
        className="flex flex-col gap-2 border-b border-destructive/30 bg-destructive/5 px-4 py-3 text-left sm:flex-row sm:items-center sm:gap-3"
      >
        <Icon className="size-4 shrink-0 text-destructive" aria-hidden />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-sm font-medium text-foreground">{title}</p>
          <p className="text-xs text-muted-foreground">{description}</p>
          {detail ? (
            <p className="text-xs text-muted-foreground">{detail}</p>
          ) : null}
        </div>
        {!forbidden && onRetry ? (
          <Button
            variant="outline"
            size="sm"
            className="sm:ml-auto"
            onClick={onRetry}
          >
            <RefreshCw className="size-4" aria-hidden />
            {copy.retry}
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <div
      data-testid={testId}
      data-state={forbidden ? "forbidden" : "failed"}
      role="alert"
      className="flex flex-col items-center gap-1 px-6 py-16 text-center"
    >
      <Icon className="mb-2 size-6 text-muted-foreground" aria-hidden />
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="text-sm text-muted-foreground">{description}</p>
      {detail ? (
        <p className="text-xs text-muted-foreground">{detail}</p>
      ) : null}
      {!forbidden && onRetry ? (
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          onClick={onRetry}
        >
          <RefreshCw className="size-4" aria-hidden />
          {copy.retry}
        </Button>
      ) : null}
    </div>
  )
}
