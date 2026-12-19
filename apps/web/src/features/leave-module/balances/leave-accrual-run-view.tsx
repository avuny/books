import { Button } from "@workspace/ui/components/button"
import { Field, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"

import type { RunLeaveAccrualResponse } from "../types.js"

export type LeaveAccrualRunViewCopy = {
  title: string
  description: string
  periodLabel: string
  runLabel: string
  runningLabel: string
  invalidPeriod: string
  /** Already-localised result summary for the period that ran. */
  resultTitle: string
  processedLabel: string
  createdLabel: string
  skippedLabel: string
  reasonsTitle: string
  /** Shown when every considered employee accrued (no skip reasons). */
  noReasons: string
  /** Already-translated skip-reason label. */
  getReasonLabel: (reason: string) => string
}

export interface LeaveAccrualRunViewProps {
  copy: LeaveAccrualRunViewCopy
  /** `YYYY-MM`, controlled by the container. */
  period: string
  onPeriodChange: (period: string) => void
  onRun: () => void
  isPending: boolean
  /** The chosen period is not a valid `YYYY-MM` month. */
  periodInvalid: boolean
  /** Result of the last run, or null before the first one. */
  result: RunLeaveAccrualResponse | null
  /** Already localized. Shown instead of a result when the run failed. */
  errorMessage?: string | null
}

// UI only. No i18n, API, auth or navigation knowledge.
export function LeaveAccrualRunView({
  copy,
  period,
  onPeriodChange,
  onRun,
  isPending,
  periodInvalid,
  result,
  errorMessage,
}: LeaveAccrualRunViewProps) {
  return (
    <section className="flex flex-col gap-3 rounded-md border border-border bg-card px-4 py-4">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-foreground">
          {copy.title}
        </h2>
        <p className="text-sm text-muted-foreground">{copy.description}</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Field className="w-[200px] max-w-full">
          <FieldLabel htmlFor="leave-accrual-period">
            {copy.periodLabel}
          </FieldLabel>
          <Input
            id="leave-accrual-period"
            type="month"
            value={period}
            disabled={isPending}
            aria-invalid={periodInvalid}
            onChange={(event) => onPeriodChange(event.target.value)}
          />
        </Field>
        <Button
          type="button"
          size="sm"
          disabled={isPending || periodInvalid}
          onClick={onRun}
        >
          {isPending ? copy.runningLabel : copy.runLabel}
        </Button>
      </div>

      {periodInvalid ? (
        <p role="alert" className="text-sm text-destructive">
          {copy.invalidPeriod}
        </p>
      ) : null}

      {errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}

      {result ? (
        <div role="status" className="flex flex-col gap-2">
          <p className="text-sm font-medium text-foreground">
            {copy.resultTitle}
          </p>
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <div className="flex items-baseline gap-2">
              <dt className="text-muted-foreground">{copy.processedLabel}</dt>
              <dd className="font-medium text-foreground tabular-nums">
                {result.processed}
              </dd>
            </div>
            <div className="flex items-baseline gap-2">
              <dt className="text-muted-foreground">{copy.createdLabel}</dt>
              <dd className="font-medium text-foreground tabular-nums">
                {result.created}
              </dd>
            </div>
            <div className="flex items-baseline gap-2">
              <dt className="text-muted-foreground">{copy.skippedLabel}</dt>
              <dd className="font-medium text-foreground tabular-nums">
                {result.skipped}
              </dd>
            </div>
          </dl>
          {result.reasons.length === 0 ? (
            <p className="text-sm text-muted-foreground">{copy.noReasons}</p>
          ) : (
            <>
              <h3 className="text-sm font-medium text-foreground">
                {copy.reasonsTitle}
              </h3>
              <ul className="flex flex-col gap-1">
                {result.reasons.map(({ reason, count }) => (
                  <li
                    key={reason}
                    className="flex flex-wrap items-baseline justify-between gap-2 text-sm"
                  >
                    <span className="text-muted-foreground">
                      {copy.getReasonLabel(reason)}
                    </span>
                    <span className="font-medium text-foreground tabular-nums">
                      {count}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : null}
    </section>
  )
}
