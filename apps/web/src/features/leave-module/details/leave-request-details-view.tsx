import { useState, type ReactNode } from "react"
import { ArrowLeft } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { LeaveStatusBadge } from "../components/index.js"
import type {
  LeaveLedgerEntryDto,
  LeaveLedgerEntryType,
  LeaveRequestDto,
} from "../types.js"

export type LeaveRequestTab = "overview" | "ledger"

export type LeaveRequestDetailsViewCopy = {
  backLabel: string
  tabs: Record<LeaveRequestTab, string>
  tabsLabel: string
  overviewTitle: string
  ledgerTitle: string
  employeeLabel: string
  typeLabel: string
  datesLabel: string
  daysLabel: string
  statusLabel: string
  reasonLabel: string
  decidedByLabel: string
  decidedAtLabel: string
  createdLabel: string
  updatedLabel: string
  noLedger: string
  unknownEmployee: string
  unknownType: string
  getLedgerKindLabel: (kind: LeaveLedgerEntryType) => string
}

export interface LeaveRequestDetailsViewProps {
  request: LeaveRequestDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the request when loading failed. */
  errorMessage?: string | null
  copy: LeaveRequestDetailsViewCopy
  /** Already-translated status of THIS request. */
  statusLabel: string
  /** Employee / leave-type display names, or null when unknown. */
  employeeName: string | null
  leaveTypeName: string | null
  /** Already formatted for the current locale. */
  dates: string
  days: string
  decidedAt: string | null
  createdAt: string
  updatedAt: string
  ledgerEntries: LeaveLedgerEntryDto[]
  ledgerLoading: boolean
  /** Already localized. */
  ledgerError?: string | null
  /** Already formatted for the current locale. */
  formatLedgerDate: (iso: string) => string
  formatLedgerDays: (halfUnits: number) => string
  onBack?: () => void
  /** Usually the lifecycle actions; omit when the user can't act. */
  actions?: ReactNode
}

const TABS: readonly LeaveRequestTab[] = ["overview", "ledger"]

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

export function LeaveRequestDetailsView({
  request,
  isLoading,
  errorMessage,
  copy,
  statusLabel,
  employeeName,
  leaveTypeName,
  dates,
  days,
  decidedAt,
  createdAt,
  updatedAt,
  ledgerEntries,
  ledgerLoading,
  ledgerError,
  formatLedgerDate,
  formatLedgerDays,
  onBack,
  actions,
}: LeaveRequestDetailsViewProps) {
  const [tab, setTab] = useState<LeaveRequestTab>("overview")

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (errorMessage || !request) {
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
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-foreground">
            {employeeName ?? copy.unknownEmployee}
          </h1>
          <p className="text-sm text-muted-foreground">
            {leaveTypeName ?? copy.unknownType} · {dates}
          </p>
        </div>
        {actions}
      </div>

      <div role="tablist" aria-label={copy.tabsLabel} className="flex gap-1">
        {TABS.map((item) => (
          <Button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            variant={tab === item ? "default" : "ghost"}
            size="sm"
            onClick={() => setTab(item)}
          >
            {copy.tabs[item]}
          </Button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-foreground">
            {copy.overviewTitle}
          </h2>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={copy.employeeLabel}>
              <TextValue value={employeeName ?? copy.unknownEmployee} />
            </Field>
            <Field label={copy.typeLabel}>
              <TextValue value={leaveTypeName ?? copy.unknownType} />
            </Field>
            <Field label={copy.datesLabel}>
              <TextValue value={dates} />
            </Field>
            <Field label={copy.daysLabel}>
              <TextValue value={days} />
            </Field>
            <Field label={copy.statusLabel}>
              <dd>
                <LeaveStatusBadge status={request.status} label={statusLabel} />
              </dd>
            </Field>
            <Field label={copy.reasonLabel}>
              <TextValue value={request.reason} />
            </Field>
            <Field label={copy.decidedByLabel}>
              <TextValue value={request.decidedBy} />
            </Field>
            <Field label={copy.decidedAtLabel}>
              <TextValue value={decidedAt} />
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
            {copy.ledgerTitle}
          </h2>
          {ledgerError ? (
            <p role="alert" className="text-sm text-destructive">
              {ledgerError}
            </p>
          ) : ledgerLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : ledgerEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground">{copy.noLedger}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {ledgerEntries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {copy.getLedgerKindLabel(entry.entryType)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {entry.reason ?? "—"}
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="text-sm font-medium text-foreground tabular-nums">
                      {formatLedgerDays(entry.quantityHalfUnits)}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {formatLedgerDate(entry.createdAt)}
                    </p>
                  </div>
                </li>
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
