import { ArrowLeft } from "lucide-react"
import type { ReactNode } from "react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { getOrgDisplayName } from "../lib/org-structure-preview.js"
import { OrgStatusBadge } from "../components/index.js"
import type { DepartmentDto } from "../types.js"

export type DepartmentDetailsViewCopy = {
  backLabel: string
  codeLabel: string
  nameEnLabel: string
  nameArLabel: string
  parentLabel: string
  headLabel: string
  statusLabel: string
  createdLabel: string
  updatedLabel: string
  noParent: string
  noHead: string
  unknownParent: string
  unknownHead: string
}

export interface DepartmentDetailsViewProps {
  department: DepartmentDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the department when loading failed. */
  errorMessage?: string | null
  copy: DepartmentDetailsViewCopy
  /** Already-translated status of THIS department. */
  statusLabel: string
  /** Parent display name, or null when unknown. */
  parentName: string | null
  /** Head display name, or null when unknown. */
  headName: string | null
  /** Already formatted for the current locale. */
  createdAt: string
  updatedAt: string
  onBack?: () => void
  /** Name already resolved for the active locale; falls back to the row's own. */
  displayName?: string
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
export function DepartmentDetailsView({
  department,
  isLoading,
  errorMessage,
  copy,
  statusLabel,
  parentName,
  headName,
  createdAt,
  updatedAt,
  onBack,
  actions,
  displayName,
}: DepartmentDetailsViewProps) {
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

  if (!department) {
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
              {displayName ?? getOrgDisplayName(department)}
            </h1>
            <OrgStatusBadge status={department.status} label={statusLabel} />
          </div>
          <p className="text-sm text-muted-foreground tabular-nums">
            {department.code}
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
              {department.code}
            </dd>
          </Field>
          <Field label={copy.nameEnLabel}>
            <TextValue value={department.nameEn} />
          </Field>
          <Field label={copy.nameArLabel}>
            <TextValue value={department.nameAr} />
          </Field>
          <Field label={copy.parentLabel}>
            <dd className="font-medium text-foreground">
              {department.parentId
                ? (parentName ?? copy.unknownParent)
                : copy.noParent}
            </dd>
          </Field>
          <Field label={copy.headLabel}>
            <dd className="font-medium text-foreground">
              {department.headEmployeeId
                ? (headName ?? copy.unknownHead)
                : copy.noHead}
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
