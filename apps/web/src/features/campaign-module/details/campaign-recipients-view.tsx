import { Plus, Trash2 } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import type { CampaignRecipientDto } from "../types.js"

export type CampaignRecipientsViewCopy = {
  title: string
  empty: string
  addLabel: string
  removeLabel: string
  kindLabel: string
  createdLabel: string
  leadKind: string
  partyKind: string
}

export interface CampaignRecipientsViewProps {
  recipients: CampaignRecipientDto[]
  isLoading: boolean
  /** Already localized. Shown instead of the list when loading failed. */
  errorMessage?: string | null
  copy: CampaignRecipientsViewCopy
  /** Already formatted for the current locale. */
  formatDate: (iso: string) => string
  canManage: boolean
  onAdd?: () => void
  onRemove?: (recipient: CampaignRecipientDto) => void
}

// UI only. No i18n, API, auth or navigation knowledge.
export function CampaignRecipientsView({
  recipients,
  isLoading,
  errorMessage,
  copy,
  formatDate,
  canManage,
  onAdd,
  onRemove,
}: CampaignRecipientsViewProps) {
  return (
    <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">
          {copy.title}
        </h2>
        {canManage && onAdd ? (
          <Button type="button" size="sm" onClick={onAdd}>
            <Plus className="size-4" aria-hidden />
            {copy.addLabel}
          </Button>
        ) : null}
      </div>

      {isLoading ? (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : recipients.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.empty}</p>
      ) : (
        <ul className="divide-y divide-border">
          {recipients.map((recipient) => (
            <li
              key={recipient.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {recipient.addresseeName ?? "—"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {copy.kindLabel}:{" "}
                  {recipient.addresseeKind === "lead"
                    ? copy.leadKind
                    : copy.partyKind}
                  {" · "}
                  {copy.createdLabel}: {formatDate(recipient.createdAt)}
                </p>
              </div>
              {canManage && onRemove ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={copy.removeLabel}
                  onClick={() => onRemove(recipient)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
