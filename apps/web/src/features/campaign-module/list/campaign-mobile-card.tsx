import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { CampaignStatusBadge } from "../components/index.js"
import type {
  CampaignChannel,
  CampaignListItemDto,
  CampaignStatus,
} from "../types.js"

export type CampaignMobileCardCopy = {
  channelLabel: string
  costLabel: string
  recipientsLabel: string
  attributedLeadsLabel: string
  createdLabel: string
  getStatusLabel: (status: CampaignStatus) => string
  getChannelLabel: (channel: CampaignChannel) => string
  formatCost: (costMinor: string | null, currencyCode: string | null) => string
  formatDate: (iso: string) => string
}

export type CampaignMobileCardProps = {
  campaign: CampaignListItemDto
  copy: CampaignMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function CampaignMobileCard({
  campaign,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: CampaignMobileCardProps) {
  return (
    <DataTableMobileCard
      title={campaign.name}
      badge={
        <CampaignStatusBadge
          status={campaign.status}
          label={copy.getStatusLabel(campaign.status)}
        />
      }
      fields={[
        {
          label: copy.channelLabel,
          value: copy.getChannelLabel(campaign.channel),
        },
        {
          label: copy.costLabel,
          value: copy.formatCost(campaign.costMinor, campaign.currencyCode),
        },
        {
          label: copy.recipientsLabel,
          value: campaign.recipientCount,
        },
        {
          label: copy.attributedLeadsLabel,
          value: campaign.attributedLeadCount,
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(campaign.createdAt),
        },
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
