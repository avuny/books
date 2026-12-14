import type { ReactNode } from "react"

export type SelfServiceSectionCopy = {
  title: string
  description: string
  /** Already localized loading line, shown while the section loads — never the card title with an ellipsis (#835, defect 3). */
  loadingLabel: string
}

export type SelfServiceSectionProps = {
  copy: SelfServiceSectionCopy
  /** Renders NOTHING when false — a section whose owning module is not effective never appears (R2). */
  present: boolean
  isLoading: boolean
  isError: boolean
  errorMessage: string | null
  emptyMessage: string | null
  onRetry?: () => void
  retryLabel: string
  children: ReactNode
}

// Pure view: copy + state only. No i18n, API, auth or navigation knowledge.
export function SelfServiceSection({
  copy,
  present,
  isLoading,
  isError,
  errorMessage,
  emptyMessage,
  onRetry,
  retryLabel,
  children,
}: SelfServiceSectionProps) {
  if (!present) return null
  return (
    <section
      aria-label={copy.title}
      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4"
    >
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-foreground">
          {copy.title}
        </h2>
        <p className="text-sm text-muted-foreground">{copy.description}</p>
      </div>
      {isLoading ? (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {copy.loadingLabel}
        </p>
      ) : isError ? (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="text-sm font-medium text-foreground underline underline-offset-2"
            >
              {retryLabel}
            </button>
          ) : null}
        </div>
      ) : emptyMessage ? (
        <p className="text-sm text-muted-foreground">{emptyMessage}</p>
      ) : (
        children
      )}
    </section>
  )
}
