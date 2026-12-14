import { Button } from "@workspace/ui/components/button"

import {
  PartyEmails,
  PartyPhones,
  PartyTypeBadge,
} from "@/features/party-module"

import type { LeadConvertPreview } from "../lib/lead-preview.js"

export type ConvertLeadDialogViewCopy = {
  description: string
  note: string
  previewTitle: string
  previewNameLabel: string
  previewEmailLabel: string
  previewPhoneLabel: string
  primaryEmailLabel: string
  primaryPhoneLabel: string
  partyTypeLabel: string
  salesEnabledNote: string
  salesDisabledNotice: string
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
}

export interface ConvertLeadDialogViewProps {
  preview: LeadConvertPreview
  salesEnabled: boolean
  copy: ConvertLeadDialogViewCopy
  isPending: boolean
  /** Already localized. Shown in the dialog-level alert. */
  errorMessage?: string | null
  onConfirm: () => void
  onCancel: () => void
}

// UI only. No i18n, API, auth or navigation knowledge.
export function ConvertLeadDialogView({
  preview,
  salesEnabled,
  copy,
  isPending,
  errorMessage,
  onConfirm,
  onCancel,
}: ConvertLeadDialogViewProps) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{copy.description}</p>

      {/* The Party that will be created (D-CRM-2: never an existing Party) */}
      <div className="rounded-lg border border-border bg-card p-4 text-card-foreground">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          {copy.previewTitle}
        </h3>
        <dl className="grid grid-cols-1 gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <dt className="text-xs text-muted-foreground">
              {copy.previewNameLabel}
            </dt>
            <dd className="font-medium text-foreground">
              {preview.displayName}
            </dd>
            <PartyTypeBadge
              partyType={preview.partyType}
              label={copy.partyTypeLabel}
            />
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {copy.previewEmailLabel}
            </dt>
            <dd>
              <PartyEmails
                emails={preview.emails}
                primaryLabel={copy.primaryEmailLabel}
              />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {copy.previewPhoneLabel}
            </dt>
            <dd>
              <PartyPhones
                phones={preview.phones}
                primaryLabel={copy.primaryPhoneLabel}
              />
            </dd>
          </div>
        </dl>
      </div>

      <p className="text-sm text-muted-foreground">{copy.note}</p>

      {salesEnabled ? (
        <p className="text-sm text-muted-foreground">
          {copy.salesEnabledNote}
        </p>
      ) : (
        <p className="rounded-lg border border-border bg-muted p-3 text-sm text-muted-foreground">
          {copy.salesDisabledNotice}
        </p>
      )}

      {errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isPending}
        >
          {copy.cancelLabel}
        </Button>
        <Button type="button" onClick={onConfirm} disabled={isPending}>
          {isPending ? copy.submittingLabel : copy.submitLabel}
        </Button>
      </div>
    </div>
  )
}
