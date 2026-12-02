import { ArrowLeft } from "lucide-react"
import type { ReactNode } from "react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { AttendanceRecordStatusBadge } from "../components/index.js"
import type { AttendanceRecordDto } from "../types.js"

export type AttendanceRecordDetailsViewCopy = {
  backLabel: string
  employeeLabel: string
  workDateLabel: string
  checkInLabel: string
  checkOutLabel: string
  sourceLabel: string
  statusLabel: string
  lateLabel: string
  earlyLabel: string
  workedLabel: string
  overtimeLabel: string
  shiftLabel: string
  noShift: string
  createdLabel: string
  updatedLabel: string
  unknownEmployee: string
  unknownShift: string
}

export interface AttendanceRecordDetailsViewProps {
  record: AttendanceRecordDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the record when loading failed. */
  errorMessage?: string | null
  copy: AttendanceRecordDetailsViewCopy
  /** Already-translated status of THIS record. */
  statusLabel: string
  /** Already-translated source of THIS record. */
  sourceLabel: string
  /** Employee display name, or null when unknown. */
  employeeName: string | null
  /** Shift display name, or null when unknown. */
  shiftName: string | null
  /** Already formatted for the current locale (`HH:mm`). */
  checkInAt: string
  /** Already formatted for the current locale, or null while OPEN. */
  checkOutAt: string | null
  lateMinutes: string
  earlyMinutes: string
  workedMinutes: string
  overtimeMinutes: string
  /** Already formatted for the current locale. */
  createdAt: string
  updatedAt: string
  onBack?: () => void
  /** Usually the clock-out / correction actions; omit when the user can't act. */
  actions?: ReactNode
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      {children}
    </div>
  )
}

function TextValue({ value }: { value: string | null | undefined }) {
  return (
    <dd className="font-medium text-foreground">{value ? value : "—"}</dd>
  )
}

// UI only. No i18n, API, auth or navigation knowledge.
export function AttendanceRecordDetailsView({
  record,
  isLoading,
  errorMessage,
  copy,
  statusLabel,
  sourceLabel,
  employeeName,
  shiftName,
  checkInAt,
  checkOutAt,
  lateMinutes,
  earlyMinutes,
  workedMinutes,
  overtimeMinutes,
  createdAt,
  updatedAt,
  onBack,
  actions,
}: AttendanceRecordDetailsViewProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        {onBack ? (
          <div>
            <Button type="button" variant="ghost" size="sm" disabled>
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
              {copy.backLabel}
            </Button>
          </div>
        ) : null}
        <div className="grid gap-4">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    )
  }

  if (!record) {
    return (
      <div className="flex flex-col gap-6">
        {onBack ? (
          <div>
            <Button type="button" variant="ghost" size="sm" onClick={onBack}>
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
              {copy.backLabel}
            </Button>
          </div>
        ) : null}
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {onBack ? (
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            {copy.backLabel}
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {employeeName ?? copy.unknownEmployee}
            </h1>
            <AttendanceRecordStatusBadge
              status={record.status}
              label={statusLabel}
            />
          </div>
          <p className="text-sm text-muted-foreground tabular-nums">
            {record.workDate}
          </p>
        </div>

        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>

      <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <Field label={copy.employeeLabel}>
            <TextValue
              value={employeeName ?? copy.unknownEmployee}
            />
          </Field>
          <Field label={copy.workDateLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {record.workDate}
            </dd>
          </Field>
          <Field label={copy.checkInLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {checkInAt}
            </dd>
          </Field>
          <Field label={copy.checkOutLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {checkOutAt ?? "—"}
            </dd>
          </Field>
          <Field label={copy.sourceLabel}>
            <TextValue value={sourceLabel} />
          </Field>
          <Field label={copy.statusLabel}>
            <dd className="font-medium text-foreground">{statusLabel}</dd>
          </Field>
          <Field label={copy.lateLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {lateMinutes}
            </dd>
          </Field>
          <Field label={copy.earlyLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {earlyMinutes}
            </dd>
          </Field>
          <Field label={copy.workedLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {workedMinutes}
            </dd>
          </Field>
          <Field label={copy.overtimeLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {overtimeMinutes}
            </dd>
          </Field>
          <Field label={copy.shiftLabel}>
            <dd className="font-medium text-foreground">
              {record.shiftId
                ? (shiftName ?? copy.unknownShift)
                : copy.noShift}
            </dd>
          </Field>
          <Field label={copy.createdLabel}>
            <dd className="text-foreground">{createdAt}</dd>
          </Field>
          <Field label={copy.updatedLabel}>
            <dd className="text-foreground">{updatedAt}</dd>
          </Field>
        </dl>
      </div>
    </div>
  )
}
