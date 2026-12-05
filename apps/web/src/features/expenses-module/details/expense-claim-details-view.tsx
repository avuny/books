import { useState, type ReactNode } from "react"
import { ArrowLeft } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { ExpenseStatusBadge } from "../components/index.js"
import type {
  ExpenseClaimDto,
  ExpenseClaimLineDto,
  ExpenseClaimStatus,
} from "../types.js"

export type ExpenseClaimTab = "overview" | "lines" | "receipts"

export type ExpenseClaimDetailsViewCopy = {
  backLabel: string
  tabs: Record<ExpenseClaimTab, string>
  tabsLabel: string
  overviewTitle: string
  linesTitle: string
  receiptsTitle: string
  employeeLabel: string
  currencyLabel: string
  totalLabel: string
  statusLabel: string
  noteLabel: string
  decidedByLabel: string
  decidedAtLabel: string
  decisionNoteLabel: string
  reimbursedAtLabel: string
  reimbursementMethodLabel: string
  createdLabel: string
  updatedLabel: string
  lineCategoryLabel: string
  lineDateLabel: string
  lineDescriptionLabel: string
  lineAmountLabel: string
  noLines: string
  unknownEmployee: string
  unknownCategory: string
  getClaimStatusLabel: (status: ExpenseClaimStatus) => string
  getCategoryName: (categoryId: string) => string | null
  formatDate: (iso: string) => string
  formatMoney: (amountMinor: string, currency: string) => string
}

export interface ExpenseClaimDetailsViewProps {
  claim: ExpenseClaimDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the claim when loading failed. */
  errorMessage?: string | null
  copy: ExpenseClaimDetailsViewCopy
  /** Already-translated status of THIS claim. */
  statusLabel: string
  /** Employee display name, or null when unknown. */
  employeeName: string | null
  /** Already formatted for the current locale. */
  decidedAt: string | null
  reimbursedAt: string | null
  createdAt: string
  updatedAt: string
  onBack?: () => void
  /** Usually the lifecycle actions; omit when the user can't act. */
  actions?: ReactNode
  /** Receipts panel (attachments module, target hr_expense_claim). */
  receipts?: ReactNode
}

const TABS: readonly ExpenseClaimTab[] = ["overview", "lines", "receipts"]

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

function LineRow({
  line,
  copy,
  claim,
}: {
  line: ExpenseClaimLineDto
  copy: ExpenseClaimDetailsViewCopy
  claim: ExpenseClaimDto
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">
          {copy.getCategoryName(line.categoryId) ?? copy.unknownCategory}
        </p>
        <p className="text-sm text-muted-foreground">{line.description}</p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {copy.formatDate(line.expenseDate)}
        </p>
      </div>
      <p className="text-sm font-medium text-foreground tabular-nums">
        {copy.formatMoney(line.amountMinor, claim.currency)}
      </p>
    </li>
  )
}

export function ExpenseClaimDetailsView({
  claim,
  isLoading,
  errorMessage,
  copy,
  statusLabel,
  employeeName,
  decidedAt,
  reimbursedAt,
  createdAt,
  updatedAt,
  onBack,
  actions,
  receipts,
}: ExpenseClaimDetailsViewProps) {
  const [tab, setTab] = useState<ExpenseClaimTab>("overview")

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (errorMessage || !claim) {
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
          kind="claim"
          status={claim.status}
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
            <Field label={copy.currencyLabel}>
              <TextValue value={claim.currency} />
            </Field>
            <Field label={copy.totalLabel}>
              <TextValue
                value={copy.formatMoney(claim.totalAmountMinor, claim.currency)}
              />
            </Field>
            <Field label={copy.statusLabel}>
              <dd>
                <ExpenseStatusBadge
                  kind="claim"
                  status={claim.status}
                  label={statusLabel}
                />
              </dd>
            </Field>
            <Field label={copy.noteLabel}>
              <TextValue value={claim.note} />
            </Field>
            <Field label={copy.decidedByLabel}>
              <TextValue value={claim.decidedBy} />
            </Field>
            <Field label={copy.decidedAtLabel}>
              <TextValue value={decidedAt} />
            </Field>
            <Field label={copy.decisionNoteLabel}>
              <TextValue value={claim.decisionNote} />
            </Field>
            <Field label={copy.reimbursedAtLabel}>
              <TextValue value={reimbursedAt} />
            </Field>
            <Field label={copy.reimbursementMethodLabel}>
              <TextValue value={claim.reimbursementMethod} />
            </Field>
            <Field label={copy.createdLabel}>
              <TextValue value={createdAt} />
            </Field>
            <Field label={copy.updatedLabel}>
              <TextValue value={updatedAt} />
            </Field>
          </dl>
        </div>
      ) : tab === "lines" ? (
        <div className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-foreground">
            {copy.linesTitle}
          </h2>
          {claim.lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">{copy.noLines}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {claim.lines.map((line) => (
                <LineRow key={line.id} line={line} copy={copy} claim={claim} />
              ))}
            </ul>
          )}
          <p className="text-sm font-medium text-foreground" aria-live="polite">
            {copy.totalLabel}:{" "}
            {copy.formatMoney(claim.totalAmountMinor, claim.currency)}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-foreground">
            {copy.receiptsTitle}
          </h2>
          {receipts}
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
