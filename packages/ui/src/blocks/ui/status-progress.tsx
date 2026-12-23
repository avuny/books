// UI only. No i18n, API or navigation knowledge: labels come in as props.
import { CheckIcon } from "lucide-react"
import { cn } from "@workspace/ui/lib/utils"

export type StatusProgressStep = { key: string; label: string }

export type StatusProgressProps = {
  steps: StatusProgressStep[]
  /** Index of the current step in `steps`. Steps before it show as done. */
  currentIndex: number
  /** The current step is only partly done (for example partially received). */
  partial?: boolean
  /** The document ended outside the normal path (cancelled). All steps show muted. */
  stopped?: boolean
  ariaLabel?: string
  className?: string
}

/** Horizontal progress bar of a document's statuses: done, current, upcoming. */
export function StatusProgress({
  steps,
  currentIndex,
  partial = false,
  stopped = false,
  ariaLabel,
  className,
}: StatusProgressProps) {
  return (
    <ol
      className={cn("flex w-full items-center", className)}
      aria-label={ariaLabel}
    >
      {steps.map((step, i) => {
        const done = !stopped && i < currentIndex
        const current = !stopped && i === currentIndex
        return (
          <li
            key={step.key}
            aria-current={current ? "step" : undefined}
            className={cn(
              "flex items-center",
              i < steps.length - 1 && "flex-1"
            )}
          >
            <div className="flex flex-col items-center gap-1">
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-full border text-xs font-medium",
                  done && "border-primary bg-primary text-primary-foreground",
                  current &&
                    !partial &&
                    "border-primary bg-primary text-primary-foreground ring-4 ring-primary/20",
                  current &&
                    partial &&
                    "border-primary bg-background text-primary ring-4 ring-primary/20",
                  !done &&
                    !current &&
                    "border-border bg-background text-muted-foreground"
                )}
              >
                {done || (current && !partial) ? (
                  <CheckIcon className="size-3.5" aria-hidden="true" />
                ) : (
                  i + 1
                )}
              </span>
              <span
                className={cn(
                  "text-xs",
                  current
                    ? "font-medium text-foreground"
                    : "text-muted-foreground"
                )}
              >
                {step.label}
              </span>
            </div>
            {i < steps.length - 1 ? (
              <span
                className={cn(
                  "mx-2 mb-5 h-0.5 flex-1 rounded",
                  done ? "bg-primary" : "bg-border"
                )}
                aria-hidden="true"
              />
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
