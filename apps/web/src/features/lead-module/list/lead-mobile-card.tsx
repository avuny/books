import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { LeadStatusBadge } from "../components/index.js"
import type { LeadListItemDto, LeadSource, LeadStatus } from "../types.js"

export type LeadMobileCardCopy = {
  companyLabel: string
  sourceLabel: string
  ownerLabel: string
  createdLabel: string
  getStatusLabel: (status: LeadStatus) => string
  getSourceLabel: (source: LeadSource | null) => string
  getOwnerName: (ownerId: string) => string | null
  unknownOwner: string
  formatDate: (iso: string) => string
}

export type LeadMobileCardProps = {
  lead: LeadListItemDto
  copy: LeadMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function LeadMobileCard({
  lead,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: LeadMobileCardProps) {
  return (
    <DataTableMobileCard
      title={lead.companyName ?? lead.contactName}
      badge={
        <LeadStatusBadge
          status={lead.status}
          label={copy.getStatusLabel(lead.status)}
        />
      }
      fields={[
        { label: copy.companyLabel, value: lead.companyName ?? "—" },
        {
          label: copy.sourceLabel,
          value: lead.source ? copy.getSourceLabel(lead.source) : "—",
        },
        {
          label: copy.ownerLabel,
          value: copy.getOwnerName(lead.ownerId) ?? copy.unknownOwner,
        },
        { label: copy.createdLabel, value: copy.formatDate(lead.createdAt) },
      ]}
      actions={
        <DataTableRowActions
          actions={actions}
          triggerLabel={actionsTriggerLabel}
        />
      }
      onClick={onClick}
    />
  )
}
