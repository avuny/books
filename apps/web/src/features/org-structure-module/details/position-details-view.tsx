import { ArrowLeft, TriangleAlert } from "lucide-react"
import type { ReactNode } from "react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  computeVacancy,
  getPositionDisplayName,
} from "../lib/org-structure-preview.js"
import { OrgStatusBadge } from "../components/index.js"
import type { PositionDto } from "../types.js"

export type PositionDetailsViewCopy = {
  backLabel: string
  codeLabel: string
  titleEnLabel: string
  titleArLabel: string
  departmentLabel: string
  gradeLabel: string
  headcountLabel: string
  vacancyLabel: string
  statusLabel: string
  createdLabel: string
  updatedLabel: string
  unknownDepartment: string
  unknownGrade: string
  noGrade: string
  /** "2 of 5" style vacancy text. */
  vacancyText: (vacancy: number, planned: number) => string
  vacancyExceededText: string
}

export interface PositionDetailsViewProps {
  position: PositionDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the position when loading failed. */
  errorMessage?: string | null
  copy: PositionDetailsViewCopy
  /** Already-translated status of THIS position. */
  statusLabel: string
  /** Department display name, or null when unknown. */
  departmentName: string | null
  /** Grade display name, or null when unknown. */
  gradeName: string | null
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
export function PositionDetailsView({
  position,
  isLoading,
  errorMessage,
  copy,
  statusLabel,
  departmentName,
  gradeName,
  createdAt,
  updatedAt,
  onBack,
  actions,
}: PositionDetailsViewProps) {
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

  if (!position) {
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

  // Vacancy comes from the single position read itself
  // (`vacancyCount` / `headcountExceeded` on the DTO); nothing is
  // computed from an employee count here.
  const { vacancy, exceeded } = computeVacancy(
    position.vacancyCount,
    position.headcountExceeded,
  )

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
              {getPositionDisplayName(position)}
            </h1>
            <OrgStatusBadge status={position.status} label={statusLabel} />
          </div>
          <p className="text-sm text-muted-foreground tabular-nums">
            {position.code}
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
              {position.code}
            </dd>
          </Field>
          <Field label={copy.titleEnLabel}>
            <TextValue value={position.titleEn} />
          </Field>
          <Field label={copy.titleArLabel}>
            <TextValue value={position.titleAr} />
          </Field>
          <Field label={copy.departmentLabel}>
            <dd className="font-medium text-foreground">
              {departmentName ?? copy.unknownDepartment}
            </dd>
          </Field>
          <Field label={copy.gradeLabel}>
            <dd className="font-medium text-foreground">
              {position.gradeId
                ? (gradeName ?? copy.unknownGrade)
                : copy.noGrade}
            </dd>
          </Field>
          <Field label={copy.headcountLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {position.headcountPlanned ?? "—"}
            </dd>
          </Field>
          <Field label={copy.vacancyLabel}>
            <dd className="font-medium text-foreground tabular-nums">
              {vacancy == null || position.headcountPlanned == null ? (
                "—"
              ) : (
                <span className="inline-flex items-center gap-1">
                  {copy.vacancyText(vacancy, position.headcountPlanned)}
                  {exceeded ? (
                    <span className="inline-flex items-center gap-1 text-destructive">
                      <TriangleAlert className="size-4" aria-hidden />
                      {copy.vacancyExceededText}
                    </span>
                  ) : null}
                </span>
              )}
            </dd>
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
    </div>
  )
}
