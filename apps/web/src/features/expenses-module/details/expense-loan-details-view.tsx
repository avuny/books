import { useState, type ReactNode } from "react"
import { ArrowLeft } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { ExpenseStatusBadge } from "../components/index.js"
import type {
  ExpenseLoanDto,
  ExpenseLoanInstallmentDto,
  ExpenseLoanInstallmentStatus,
  ExpenseLoanStatus,
} from "../types.js"

export type ExpenseLoanTab = "overview" | "schedule"

export type ExpenseLoanDetailsViewCopy = {
  backLabel: string
  tabs: Record<ExpenseLoanTab, string>
  tabsLabel: string
  overviewTitle: string
  scheduleTitle: string
  employeeLabel: string
  principalLabel: string
  outstandingLabel: string
  currencyLabel: string
  purposeLabel: string
  installmentsLabel: string
  firstDueDateLabel: string
  statusLabel: string
  decidedByLabel: string
  decidedAtLabel: string
  decisionNoteLabel: string
  disbursedAtLabel: string
  createdLabel: string
  updatedLabel: string
  installmentPaidAtLabel: string
  noSchedule: string
  unknownEmployee: string
  getLoanStatusLabel: (status: ExpenseLoanStatus) => string
  getInstallmentStatusLabel: (status: ExpenseLoanInstallmentStatus) => string
  formatDate: (iso: string) => string
  formatMoney: (amountMinor: string, currency: string) => string
  /** Decided-by text; never the raw user id (#1632). */
  formatApprover: (decidedBy: string | null) => string
}

export interface ExpenseLoanDetailsViewProps {
  loan: ExpenseLoanDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the loan when loading failed. */
  errorMessage?: string | null
  copy: ExpenseLoanDetailsViewCopy
  /** Already-translated status of THIS loan. */
  statusLabel: string
  /** Employee display name, or null when unknown. */
  employeeName: string | null
  /** Already formatted for the current locale. */
  decidedAt: string | null
  disbursedAt: string | null
  createdAt: string
  updatedAt: string
  onBack?: () => void
  /** Usually the lifecycle actions; omit when the user can't act. */
  actions?: ReactNode
}

const TABS: readonly ExpenseLoanTab[] = ["overview", "schedule"]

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

function InstallmentRow({
  installment,
  copy,
  loan,
}: {
  installment: ExpenseLoanInstallmentDto
  copy: ExpenseLoanDetailsViewCopy
  loan: ExpenseLoanDto
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">
          #{installment.sequence} ·{" "}
          {copy.formatDate(installment.dueDate)}
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {installment.paidAt
            ? `${copy.installmentPaidAtLabel}: ${copy.formatDate(installment.paidAt)}`
            : copy.getInstallmentStatusLabel(installment.status)}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <p className="text-sm font-medium text-foreground tabular-nums">
          {copy.formatMoney(installment.amountMinor, loan.currency)}
        </p>
        <ExpenseStatusBadge
          kind="installment"
          status={installment.status}
          label={copy.getInstallmentStatusLabel(installment.status)}
        />
      </div>
    </li>
  )
}

export function ExpenseLoanDetailsView({
  loan,
  isLoading,
  errorMessage,
  copy,
  statusLabel,
  employeeName,
  decidedAt,
  disbursedAt,
  createdAt,
  updatedAt,
  onBack,
  actions,
}: ExpenseLoanDetailsViewProps) {
  const [tab, setTab] = useState<ExpenseLoanTab>("overview")

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (errorMessage || !loan) {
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
          kind="loan"
          status={loan.status}
          label={statusLabel}
        />
      </div>

      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}

      <div
        role="tablist"
        aria-label={copy.tabsLabel}
        className="flex flex-wrap gap-1 rounded-lg bg-muted p-1"
      >
        {TABS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            onClick={() => setTab(item)}
            className={
              tab === item
                ? "rounded-md bg-background px-3 py-1.5 text-sm font-medium text-foreground shadow-xs"
                : "rounded-md px-3 py-1.5 text-sm text-muted-foreground"
            }
          >
            {copy.tabs[item]}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-foreground">
            {copy.overviewTitle}
          </h2>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Field label={copy.employeeLabel}>
              <TextValue value={employeeName ?? copy.unknownEmployee} />
            </Field>
            <Field label={copy.principalLabel}>
              <TextValue
                value={copy.formatMoney(loan.principalMinor, loan.currency)}
              />
            </Field>
            <Field label={copy.outstandingLabel}>
              <TextValue
                value={copy.formatMoney(loan.outstandingMinor, loan.currency)}
              />
            </Field>
            <Field label={copy.currencyLabel}>
              <TextValue value={loan.currency} />
            </Field>
            <Field label={copy.purposeLabel}>
              <TextValue value={loan.purpose} />
            </Field>
            <Field label={copy.installmentsLabel}>
              <TextValue value={String(loan.installmentCount)} />
            </Field>
            <Field label={copy.firstDueDateLabel}>
              <TextValue value={copy.formatDate(loan.firstDueDate)} />
            </Field>
            <Field label={copy.statusLabel}>
              <dd>
                <ExpenseStatusBadge
                  kind="loan"
                  status={loan.status}
                  label={statusLabel}
                />
              </dd>
            </Field>
            <Field label={copy.decidedByLabel}>
              <TextValue value={copy.formatApprover(loan.decidedBy)} />
            </Field>
            <Field label={copy.decidedAtLabel}>
              <TextValue value={decidedAt} />
            </Field>
            <Field label={copy.decisionNoteLabel}>
              <TextValue value={loan.decisionNote} />
            </Field>
            <Field label={copy.disbursedAtLabel}>
              <TextValue value={disbursedAt} />
            </Field>
            <Field label={copy.createdLabel}>
              <TextValue value={createdAt} />
            </Field>
            <Field label={copy.updatedLabel}>
              <TextValue value={updatedAt} />
            </Field>
          </dl>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-foreground">
            {copy.scheduleTitle}
          </h2>
          {loan.installments.length === 0 ? (
            <p className="text-sm text-muted-foreground">{copy.noSchedule}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {loan.installments.map((installment) => (
                <InstallmentRow
                  key={installment.id}
                  installment={installment}
                  copy={copy}
                  loan={loan}
                />
              ))}
            </ul>
          )}
        </div>
      )}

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
