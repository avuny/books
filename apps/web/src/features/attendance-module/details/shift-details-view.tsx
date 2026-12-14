import { ArrowLeft } from "lucide-react"
import type { ReactNode } from "react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { getShiftDisplayName } from "../lib/attendance-preview.js"
import { AttendanceStatusBadge } from "../components/index.js"
import type { ShiftDto } from "../types.js"

export type ShiftAssignmentSummary = {
  id: string
  employeeName: string
  effectiveFrom: string
  effectiveTo: string | null
}

export type ShiftDetailsViewCopy = {
  backLabel: string
  codeLabel: string
  nameEnLabel: string
  nameArLabel: string
  startLabel: string
  endLabel: string
  breakLabel: string
  graceLabel: string
  crossesMidnightLabel: string
  weeklyOffDaysLabel: string
  statusLabel: string
  createdLabel: string
  updatedLabel: string
  assignmentsLabel: string
  employeeLabel: string
  effectiveFromLabel: string
  effectiveToLabel: string
  unknownEmployee: string
  emptyAssignments: string
}

export interface ShiftDetailsViewProps {
  shift: ShiftDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the shift when loading failed. */
  errorMessage?: string | null
  copy: ShiftDetailsViewCopy
  /** Already-translated status of THIS shift. */
  statusLabel: string
  /** Already-translated Yes/No for crosses-midnight. */
  crossesMidnightLabel: string
  /** Weekday names joined, or "" when the shift has no weekly off days. */
  weeklyOffDays: string
  assignments: ShiftAssignmentSummary[]
  assignmentsLoading: boolean
  /** Already localized. */
  assignmentsError?: string | null
  /** Already formatted for the current locale. */
  createdAt: string
  updatedAt: string
  onBack?: () => void
  /** Usually the lifecycle + edit actions; omit when the user can't act. */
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
export function ShiftDetailsView({
  shift,
  isLoading,
  errorMessage,
  copy,
  statusLabel,
  crossesMidnightLabel,
  weeklyOffDays,
  assignments,
  assignmentsLoading,
  assignmentsError,
  createdAt,
  updatedAt,
  onBack,
  actions,
}: ShiftDetailsViewProps) {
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

  if (!shift) {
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
              {getShiftDisplayName(shift)}
            </h1>
            <AttendanceStatusBadge status={shift.status} label={statusLabel} />
          </div>
          <p className="text-sm text-muted-foreground tabular-nums">
            {shift.code}
          </p>
        </div>

        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>

      <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <Field label={copy.codeLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {shift.code}
            </dd>
          </Field>
          <Field label={copy.nameEnLabel}>
            <TextValue value={shift.nameEn} />
          </Field>
          <Field label={copy.nameArLabel}>
            <TextValue value={shift.nameAr} />
          </Field>
          <Field label={copy.startLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {shift.startTime}
            </dd>
          </Field>
          <Field label={copy.endLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {shift.endTime}
            </dd>
          </Field>
          <Field label={copy.breakLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {shift.breakMinutes}
            </dd>
          </Field>
          <Field label={copy.graceLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {shift.graceMinutes}
            </dd>
          </Field>
          <Field label={copy.crossesMidnightLabel}>
            <TextValue value={crossesMidnightLabel} />
          </Field>
          <Field label={copy.weeklyOffDaysLabel}>
            <TextValue value={weeklyOffDays || null} />
          </Field>
          <Field label={copy.statusLabel}>
            <dd className="font-medium text-foreground">{statusLabel}</dd>
          </Field>
          <Field label={copy.createdLabel}>
            <dd className="text-foreground">{createdAt}</dd>
          </Field>
          <Field label={copy.updatedLabel}>
            <dd className="text-foreground">{updatedAt}</dd>
          </Field>
        </dl>
      </div>

      <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
        <h2 className="text-base font-semibold text-foreground">
          {copy.assignmentsLabel}
        </h2>
        {assignmentsLoading ? (
          <div className="mt-2 grid gap-2" aria-busy="true">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ) : assignmentsError ? (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {assignmentsError}
          </p>
        ) : assignments.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {copy.emptyAssignments}
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {assignments.map((assignment) => (
              <li
                key={assignment.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <span className="font-medium text-foreground">
                  {assignment.employeeName}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {assignment.effectiveFrom} —{" "}
                  {assignment.effectiveTo ?? "…"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
