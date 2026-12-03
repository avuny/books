import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { CampaignStatusBadge } from "../components/index.js"
import type {
  CampaignChannel,
  CampaignListItemDto,
  CampaignStatus,
} from "../types.js"

export type CampaignColumnsCopy = {
  name: string
  channel: string
  status: string
  dates: string
  cost: string
  recipients: string
  attributedLeads: string
  owner: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (campaignName: string) => string
  getStatusLabel: (status: CampaignStatus) => string
  getChannelLabel: (channel: CampaignChannel) => string
  getOwnerName: (ownerId: string) => string | null
  unknownOwner: string
  formatCost: (costMinor: string | null, currencyCode: string | null) => string
  formatDates: (startDate: string | null, endDate: string | null) => string
  formatDate: (iso: string) => string
}

type CampaignColumnsOptions = {
  copy: CampaignColumnsCopy
  getActions: (campaign: CampaignListItemDto) => RowAction[]
}

export function createCampaignColumns({
  copy,
  getActions,
}: CampaignColumnsOptions): ColumnDef<CampaignListItemDto>[] {
  return [
    {
      accessorKey: "name",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">{row.original.name}</div>
      ),
    },
    {
      accessorKey: "channel",
      header: copy.channel,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {copy.getChannelLabel(row.original.channel)}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <CampaignStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
      ),
    },
    {
      id: "dates",
      header: copy.dates,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {copy.formatDates(row.original.startDate, row.original.endDate)}
        </span>
      ),
    },
    {
      id: "cost",
      header: copy.cost,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {copy.formatCost(row.original.costMinor, row.original.currencyCode)}
        </span>
      ),
    },
    {
      accessorKey: "recipientCount",
      header: copy.recipients,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {row.original.recipientCount}
        </span>
      ),
    },
    {
      accessorKey: "attributedLeadCount",
      header: copy.attributedLeads,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {row.original.attributedLeadCount}
        </span>
      ),
    },
    {
      accessorKey: "ownerId",
      header: copy.owner,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {copy.getOwnerName(row.original.ownerId) ?? copy.unknownOwner}
        </span>
      ),
    },
    {
      accessorKey: "createdAt",
      header: copy.created,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {copy.formatDate(row.original.createdAt)}
        </span>
      ),
    },
    createActionsColumn<CampaignListItemDto>({
      headerLabel: copy.actions,
      triggerLabel: (campaign) => copy.actionsFor(campaign.name),
      getActions,
    }),
  ]
}
