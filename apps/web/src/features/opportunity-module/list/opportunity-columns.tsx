import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { OpportunityStageBadge } from "../components/index.js"
import type { OpportunityListItemDto, OpportunityStage } from "../types.js"

/**
 * One deal row as the table and mobile card see it: names resolved and
 * money/dates already formatted by the container. Pure views never format.
 */
export type OpportunityListRow = {
  id: string
  title: string
  leadName: string
  amountLabel: string
  stage: OpportunityStage
  expectedCloseDateLabel: string
  ownerName: string
  createdLabel: string
}

export type OpportunityColumnsCopy = {
  title: string
  lead: string
  amount: string
  stage: string
  expectedCloseDate: string
  owner: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (name: string) => string
  getStageLabel: (stage: OpportunityStage) => string
}

type OpportunityColumnsOptions = {
  copy: OpportunityColumnsCopy
  getActions: (row: OpportunityListRow) => RowAction[]
}

export function createOpportunityColumns({
  copy,
  getActions,
}: OpportunityColumnsOptions): ColumnDef<OpportunityListRow>[] {
  return [
    {
      accessorKey: "title",
      header: copy.title,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">{row.original.title}</div>
      ),
    },
    {
      accessorKey: "leadName",
      header: copy.lead,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.leadName}
        </span>
      ),
    },
    {
      accessorKey: "amountLabel",
      header: copy.amount,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {row.original.amountLabel}
        </span>
      ),
    },
    {
      id: "stage",
      header: copy.stage,
      enableSorting: false,
      cell: ({ row }) => (
        <OpportunityStageBadge
          stage={row.original.stage}
          label={copy.getStageLabel(row.original.stage)}
        />
      ),
    },
    {
      accessorKey: "expectedCloseDateLabel",
      header: copy.expectedCloseDate,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {row.original.expectedCloseDateLabel}
        </span>
      ),
    },
    {
      accessorKey: "ownerName",
      header: copy.owner,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.ownerName}
        </span>
      ),
    },
    {
      accessorKey: "createdLabel",
      header: copy.created,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {row.original.createdLabel}
        </span>
      ),
    },
    createActionsColumn<OpportunityListRow>({
      headerLabel: copy.actions,
      triggerLabel: (row) => copy.actionsFor(row.title),
      getActions,
    }),
  ]
}

export type OpportunityListRowDeps = {
  getLeadName: (leadId: string) => string | null
  getOwnerName: (ownerId: string) => string | null
  formatAmount: (item: OpportunityListItemDto) => string
  formatDate: (iso: string) => string
  /** Date-only values (expected close) render without a timezone shift. */
  formatDateOnly: (iso: string) => string
  unknownLead: string
  unknownOwner: string
}

/** Pure mapper: DTO + resolved names/formatters → the view-model row. */
export function mapOpportunityListItemToRow(
  item: OpportunityListItemDto,
  deps: OpportunityListRowDeps
): OpportunityListRow {
  return {
    id: item.id,
    title: item.title,
    leadName: deps.getLeadName(item.leadId) ?? deps.unknownLead,
    amountLabel: deps.formatAmount(item),
    stage: item.stage,
    expectedCloseDateLabel: item.expectedCloseDate
      ? deps.formatDateOnly(item.expectedCloseDate)
      : "—",
    ownerName: deps.getOwnerName(item.ownerId) ?? deps.unknownOwner,
    createdLabel: deps.formatDate(item.createdAt),
  }
}
