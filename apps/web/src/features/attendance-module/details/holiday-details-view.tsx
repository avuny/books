import { ArrowLeft } from "lucide-react"
import type { ReactNode } from "react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { getHolidayDisplayName } from "../lib/attendance-preview.js"
import type { HolidayDto } from "../types.js"

export type HolidayDetailsViewCopy = {
  backLabel: string
  calendarLabel: string
  dateLabel: string
  nameEnLabel: string
  nameArLabel: string
  paidLabel: string
  createdLabel: string
  updatedLabel: string
  unknownCalendar: string
}

export interface HolidayDetailsViewProps {
  holiday: HolidayDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the holiday when loading failed. */
  errorMessage?: string | null
  copy: HolidayDetailsViewCopy
  /** Calendar display name, or null when unknown. */
  calendarName: string | null
  /** Already-translated Yes/No for paid. */
  paidLabel: string
  /** Already formatted for the current locale. */
  createdAt: string
  updatedAt: string
  onBack?: () => void
  /** Usually the edit + delete actions; omit when the user can't act. */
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
export function HolidayDetailsView({
  holiday,
  isLoading,
  errorMessage,
  copy,
  calendarName,
  paidLabel,
  createdAt,
  updatedAt,
  onBack,
  actions,
}: HolidayDetailsViewProps) {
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

  if (!holiday) {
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
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {getHolidayDisplayName(holiday)}
          </h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            {holiday.date}
          </p>
        </div>

        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>

      <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <Field label={copy.calendarLabel}>
            <dd className="font-medium text-foreground">
              {calendarName ?? copy.unknownCalendar}
            </dd>
          </Field>
          <Field label={copy.dateLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {holiday.date}
            </dd>
          </Field>
          <Field label={copy.nameEnLabel}>
            <TextValue value={holiday.nameEn} />
          </Field>
          <Field label={copy.nameArLabel}>
            <TextValue value={holiday.nameAr} />
          </Field>
          <Field label={copy.paidLabel}>
            <TextValue value={paidLabel} />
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
