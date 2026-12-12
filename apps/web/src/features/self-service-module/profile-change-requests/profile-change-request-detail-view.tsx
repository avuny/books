import { useState } from "react"

import { Button } from "@workspace/ui/components/button"

import { formatLocalDate } from "../lib/self-service-format.js"
import type { ProfileChangeRequestDto } from "../types.js"

export type ProfileChangeRequestDetailViewCopy = {
  title: string
  fields: {
    field: string
    proposedValue: string
    status: string
    requestedBy: string
    decidedBy: string
    decidedAt: string
    decisionNote: string
    createdAt: string
  }
  /** Shown when a sensitive proposed value is masked (null). */
  maskedValue: string
  fieldLabels: Record<string, string>
  statuses: Record<string, string>
  decideTitle: string
  decideDescription: string
  noteLabel: string
  notePlaceholder: string
  approveLabel: string
  rejectLabel: string
  decidingLabel: string
  backLabel: string
}

export type ProfileChangeRequestDetailViewProps = {
  copy: ProfileChangeRequestDetailViewCopy
  request: ProfileChangeRequestDto
  /** BCP 47 locale ("en" / "ar") for formatting Decided at / Created. */
  locale: string
  /** Decide buttons render only when true (HR roles holding `decide:hr-self`). The server still refuses self-decision (H12). */
  canDecide: boolean
  isDeciding: boolean
  /** Already localized. Shown in a `role="alert"` paragraph. */
  decideErrorMessage: string | null
  onDecide: (decision: "APPROVED" | "REJECTED", note: string) => void
  onBack: () => void
}

// Pure view: copy + request only. No i18n, API, auth or navigation knowledge.
export function ProfileChangeRequestDetailView({
  copy,
  request,
  locale,
  canDecide,
  isDeciding,
  decideErrorMessage,
  onDecide,
  onBack,
}: ProfileChangeRequestDetailViewProps) {
  const [note, setNote] = useState("")
  const rows: { label: string; value: string }[] = [
    {
      label: copy.fields.field,
      value: copy.fieldLabels[request.field] ?? request.field,
    },
    {
      label: copy.fields.proposedValue,
      value: request.proposedValue ?? copy.maskedValue,
    },
    {
      label: copy.fields.status,
      value: copy.statuses[request.status] ?? request.status,
    },
    {
      label: copy.fields.requestedBy,
      value: request.requestedByName ?? "—",
    },
    {
      label: copy.fields.decidedBy,
      value: request.decidedByName ?? "—",
    },
    {
      label: copy.fields.decidedAt,
      value: formatLocalDate(request.decidedAt, locale),
    },
    { label: copy.fields.decisionNote, value: request.decisionNote ?? "—" },
    {
      label: copy.fields.createdAt,
      value: formatLocalDate(request.createdAt, locale),
    },
  ]
  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">{copy.title}</h1>
      </div>
      <dl className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-card p-4 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="text-right font-medium text-foreground">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      {canDecide && request.status === "PENDING" ? (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <h2 className="text-base font-semibold text-foreground">
            {copy.decideTitle}
          </h2>
          <p className="text-sm text-muted-foreground">
            {copy.decideDescription}
          </p>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="decide-note"
              className="text-xs text-muted-foreground"
            >
              {copy.noteLabel}
            </label>
            <input
              id="decide-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={copy.notePlaceholder}
              disabled={isDeciding}
              className="rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
          {decideErrorMessage ? (
            <p role="alert" className="text-sm text-destructive">
              {decideErrorMessage}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => onDecide("APPROVED", note)}
              disabled={isDeciding}
            >
              {isDeciding ? copy.decidingLabel : copy.approveLabel}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onDecide("REJECTED", note)}
              disabled={isDeciding}
            >
              {isDeciding ? copy.decidingLabel : copy.rejectLabel}
            </Button>
          </div>
        </div>
      ) : null}
      <button
        type="button"
        onClick={onBack}
        className="self-start text-sm font-medium text-foreground underline underline-offset-2"
      >
        {copy.backLabel}
      </button>
    </div>
  )
}
