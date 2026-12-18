import type { ReactNode } from "react"
import { ArrowLeft } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { ExpenseStatusBadge } from "../components/index.js"
import type { ExpenseAdvanceDto, ExpenseAdvanceStatus } from "../types.js"

export type ExpenseAdvanceDetailsViewCopy = {
  backLabel: string
  overviewTitle: string
  employeeLabel: string
  amountLabel: string
  settledLabel: string
  balanceLabel: string
  currencyLabel: string
  purposeLabel: string
  statusLabel: string
  decidedByLabel: string
  decidedAtLabel: string
  decisionNoteLabel: string
  givenAtLabel: string
  settledAtLabel: string
  createdLabel: string
  updatedLabel: string
  unknownEmployee: string
  getAdvanceStatusLabel: (status: ExpenseAdvanceStatus) => string
  formatMoney: (amountMinor: string, currency: string) => string
  /** Decided-by text; never the raw user id (#1632). */
  formatApprover: (decidedBy: string | null) => string
}

export interface ExpenseAdvanceDetailsViewProps {
  advance: ExpenseAdvanceDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the advance when loading failed. */
  errorMessage?: string | null
  copy: ExpenseAdvanceDetailsViewCopy
  /** Already-translated status of THIS advance. */
  statusLabel: string
  /** Employee display name, or null when unknown. */
  employeeName: string | null
  /** Already formatted for the current locale. */
  decidedAt: string | null
  givenAt: string | null
  settledAt: string | null
  createdAt: string
  updatedAt: string
  onBack?: () => void
  /** Usually the lifecycle actions; omit when the user can't act. */
  actions?: ReactNode
}

function Field({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      {children}
    </div>
  )
}

function TextValue({ value }: { value: string | null | undefined }) {
  return (
    <dd className="font-medium text-foreground">{value ?? "—"}</dd>
  )
}

export function ExpenseAdvanceDetailsView({
  advance,
  isLoading,
  errorMessage,
  copy,
  statusLabel,
  employeeName,
  decidedAt,
  givenAt,
  settledAt,
  createdAt,
  updatedAt,
  onBack,
  actions,
}: ExpenseAdvanceDetailsViewProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (errorMessage || !advance) {
    return (
      <div className="flex flex-col gap-4">
        {onBack ? (
          <Button type="button" variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            {copy.backLabel}
          </Button>
        ) : null}
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-foreground">
          {employeeName ?? copy.unknownEmployee}
        </h1>
        <ExpenseStatusBadge
          kind="advance"
          status={advance.status}
          label={statusLabel}
        />
      </div>

      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}

      <div className="flex flex-col gap-4">
        <h2 className="text-base font-semibold text-foreground">
          {copy.overviewTitle}
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label={copy.employeeLabel}>
            <TextValue value={employeeName ?? copy.unknownEmployee} />
          </Field>
          <Field label={copy.amountLabel}>
            <TextValue
              value={copy.formatMoney(advance.amountMinor, advance.currency)}
            />
          </Field>
          <Field label={copy.settledLabel}>
            <TextValue
              value={copy.formatMoney(
                advance.settledAmountMinor,
                advance.currency,
              )}
            />
          </Field>
          <Field label={copy.balanceLabel}>
            <TextValue
              value={copy.formatMoney(advance.balanceMinor, advance.currency)}
            />
          </Field>
          <Field label={copy.currencyLabel}>
            <TextValue value={advance.currency} />
          </Field>
          <Field label={copy.purposeLabel}>
            <TextValue value={advance.purpose} />
          </Field>
          <Field label={copy.statusLabel}>
            <dd>
              <ExpenseStatusBadge
                kind="advance"
                status={advance.status}
                label={statusLabel}
              />
            </dd>
          </Field>
          <Field label={copy.decidedByLabel}>
            <TextValue value={copy.formatApprover(advance.decidedBy)} />
          </Field>
          <Field label={copy.decidedAtLabel}>
            <TextValue value={decidedAt} />
          </Field>
          <Field label={copy.decisionNoteLabel}>
            <TextValue value={advance.decisionNote} />
          </Field>
          <Field label={copy.givenAtLabel}>
            <TextValue value={givenAt} />
          </Field>
          <Field label={copy.settledAtLabel}>
            <TextValue value={settledAt} />
          </Field>
          <Field label={copy.createdLabel}>
            <TextValue value={createdAt} />
          </Field>
          <Field label={copy.updatedLabel}>
            <TextValue value={updatedAt} />
          </Field>
        </dl>
      </div>

      {onBack ? (
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            {copy.backLabel}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
