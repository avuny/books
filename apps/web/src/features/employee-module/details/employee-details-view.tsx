import { useState, type ReactNode } from "react"
import { ArrowLeft, Lock } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { getEmployeeDisplayName } from "../lib/employee-preview.js"
import type { SensitiveFieldDisplay } from "../lib/employee-preview.js"
import { EmployeeStatusBadge } from "../components/index.js"
import type { EmployeeDto } from "../types.js"

export type EmployeeTab = "profile" | "employment" | "history" | "contacts"

export type EmployeeDetailsViewCopy = {
  backLabel: string
  tabs: Record<EmployeeTab, string>
  tabsLabel: string
  profileTitle: string
  employmentTitle: string
  historyTitle: string
  contactsTitle: string
  codeLabel: string
  firstNameLabel: string
  lastNameLabel: string
  firstNameArLabel: string
  lastNameArLabel: string
  emailLabel: string
  phoneLabel: string
  nationalIdLabel: string
  birthDateLabel: string
  hireDateLabel: string
  statusLabel: string
  departmentLabel: string
  positionLabel: string
  branchLabel: string
  managerLabel: string
  userLabel: string
  partyLabel: string
  terminationDateLabel: string
  terminationReasonLabel: string
  timelineCreated: string
  timelineCurrentStatus: string
  noHistory: string
  noEmergencyContacts: string
  /** Note shown under the tabs: the Documents tab stays hidden until the attachments module exists. */
  documentsHiddenNote: string
  maskedReason: string
  createdLabel: string
  updatedLabel: string
}

export interface EmployeeDetailsViewProps {
  employee: EmployeeDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the employee when loading failed. */
  errorMessage?: string | null
  copy: EmployeeDetailsViewCopy
  /** Already-translated status of THIS employee. */
  statusLabel: string
  /** Manager display name, or null when unknown. */
  managerName: string | null
  unknownManager: string
  /** Sensitive fields, already resolved to a value or a lock label. */
  nationalId: SensitiveFieldDisplay
  birthDate: SensitiveFieldDisplay
  /** Already formatted for the current locale. */
  createdAt: string
  updatedAt: string
  terminationDate: string
  hireDate: string
  onBack?: () => void
  /** Usually the lifecycle + edit actions; omit when the user can't act. */
  actions?: ReactNode
}

const TABS: readonly EmployeeTab[] = [
  "profile",
  "employment",
  "history",
  "contacts",
]

function MaskedValue({
  field,
  reason,
}: {
  field: SensitiveFieldDisplay
  reason: string
}) {
  return (
    <dd className="font-medium text-foreground">
      {field.masked ? (
        <span
          className="inline-flex items-center gap-1"
          title={reason}
          aria-label={reason}
        >
          <Lock className="size-4" aria-hidden />
          {field.display}
        </span>
      ) : (
        field.display
      )}
    </dd>
  )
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
    <dd className="font-medium text-foreground">{value ? value : "—"}</dd>
  )
}

// UI only. No i18n, API, auth or navigation knowledge.
export function EmployeeDetailsView({
  employee,
  isLoading,
  errorMessage,
  copy,
  statusLabel,
  managerName,
  unknownManager,
  nationalId,
  birthDate,
  createdAt,
  updatedAt,
  terminationDate,
  hireDate,
  onBack,
  actions,
}: EmployeeDetailsViewProps) {
  const [tab, setTab] = useState<EmployeeTab>("profile")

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

  if (!employee) {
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

  const displayName = getEmployeeDisplayName(employee)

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

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {displayName}
            </h1>
            <EmployeeStatusBadge status={employee.status} label={statusLabel} />
          </div>
          <p className="text-sm text-muted-foreground tabular-nums">
            {employee.code}
          </p>
        </div>

        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>

      {/* Tabs — Documents stays hidden until the attachments module exists. */}
      <div
        role="tablist"
        aria-label={copy.tabsLabel}
        className="flex flex-wrap gap-2 border-b border-border pb-px"
      >
        {TABS.map((value) => (
          <Button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            variant={tab === value ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setTab(value)}
          >
            {copy.tabs[value]}
          </Button>
        ))}
      </div>

      {tab === "profile" ? (
        <div
          role="tabpanel"
          className="rounded-lg border border-border bg-card p-5 text-card-foreground"
        >
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            {copy.profileTitle}
          </h2>
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <Field label={copy.codeLabel}>
              <dd className="font-medium text-foreground tabular-nums">
                {employee.code}
              </dd>
            </Field>
            <Field label={copy.firstNameLabel}>
              <TextValue value={employee.firstNameEn} />
            </Field>
            <Field label={copy.lastNameLabel}>
              <TextValue value={employee.lastNameEn} />
            </Field>
            <Field label={copy.firstNameArLabel}>
              <TextValue value={employee.firstNameAr} />
            </Field>
            <Field label={copy.lastNameArLabel}>
              <TextValue value={employee.lastNameAr} />
            </Field>
            <Field label={copy.emailLabel}>
              <dd className="font-medium text-foreground">
                {employee.email ? (
                  <bdi dir="ltr" className="text-start">
                    {employee.email}
                  </bdi>
                ) : (
                  "—"
                )}
              </dd>
            </Field>
            <Field label={copy.phoneLabel}>
              <dd className="font-medium text-foreground">
                {employee.phone ? (
                  <bdi dir="ltr" className="text-start">
                    {employee.phone}
                  </bdi>
                ) : (
                  "—"
                )}
              </dd>
            </Field>
            <Field label={copy.nationalIdLabel}>
              <MaskedValue field={nationalId} reason={copy.maskedReason} />
            </Field>
            <Field label={copy.birthDateLabel}>
              <MaskedValue field={birthDate} reason={copy.maskedReason} />
            </Field>
            <Field label={copy.hireDateLabel}>
              <dd className="text-foreground">{hireDate || "—"}</dd>
            </Field>
          </dl>
        </div>
      ) : null}

      {tab === "employment" ? (
        <div
          role="tabpanel"
          className="rounded-lg border border-border bg-card p-5 text-card-foreground"
        >
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            {copy.employmentTitle}
          </h2>
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <Field label={copy.statusLabel}>
              <dd className="font-medium text-foreground">{statusLabel}</dd>
            </Field>
            <Field label={copy.departmentLabel}>
              <TextValue value={employee.departmentId} />
            </Field>
            <Field label={copy.positionLabel}>
              <TextValue value={employee.positionId} />
            </Field>
            <Field label={copy.branchLabel}>
              <TextValue value={employee.branchId} />
            </Field>
            <Field label={copy.managerLabel}>
              <dd className="font-medium text-foreground">
                {employee.managerId
                  ? (managerName ?? unknownManager)
                  : "—"}
              </dd>
            </Field>
            <Field label={copy.userLabel}>
              <TextValue value={employee.userId} />
            </Field>
            <Field label={copy.partyLabel}>
              <TextValue value={employee.partyId} />
            </Field>
            <Field label={copy.terminationDateLabel}>
              <dd className="text-foreground">{terminationDate || "—"}</dd>
            </Field>
            <Field label={copy.terminationReasonLabel}>
              <TextValue value={employee.terminationReason} />
            </Field>
            <Field label={copy.createdLabel}>
              <dd className="text-foreground">{createdAt}</dd>
            </Field>
            <Field label={copy.updatedLabel}>
              <dd className="text-foreground">{updatedAt}</dd>
            </Field>
          </dl>
        </div>
      ) : null}

      {tab === "history" ? (
        <div
          role="tabpanel"
          className="rounded-lg border border-border bg-card p-5 text-card-foreground"
        >
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            {copy.historyTitle}
          </h2>
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <Field label={copy.timelineCreated}>
              <dd className="text-foreground">{createdAt}</dd>
            </Field>
            <Field label={copy.timelineCurrentStatus}>
              <dd className="font-medium text-foreground">
                {statusLabel}
                <span className="block text-xs font-normal text-muted-foreground">
                  {updatedAt}
                </span>
              </dd>
            </Field>
          </dl>
          <p className="mt-4 text-sm text-muted-foreground">
            {copy.noHistory}
          </p>
        </div>
      ) : null}

      {tab === "contacts" ? (
        <div
          role="tabpanel"
          className="rounded-lg border border-border bg-card p-5 text-card-foreground"
        >
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            {copy.contactsTitle}
          </h2>
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <Field label={copy.emailLabel}>
              <dd className="font-medium text-foreground">
                {employee.email ? (
                  <bdi dir="ltr" className="text-start">
                    {employee.email}
                  </bdi>
                ) : (
                  "—"
                )}
              </dd>
            </Field>
            <Field label={copy.phoneLabel}>
              <dd className="font-medium text-foreground">
                {employee.phone ? (
                  <bdi dir="ltr" className="text-start">
                    {employee.phone}
                  </bdi>
                ) : (
                  "—"
                )}
              </dd>
            </Field>
          </dl>
          <p className="mt-4 text-sm text-muted-foreground">
            {copy.noEmergencyContacts}
          </p>
        </div>
      ) : null}

      <p className="text-sm text-muted-foreground">
        {copy.documentsHiddenNote}
      </p>
    </div>
  )
}
