import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { OpportunityStageBadge } from "../components/index.js"
import type { OpportunityStage } from "../types.js"
import type { OpportunityListRow } from "./opportunity-columns.js"

export type OpportunityMobileCardCopy = {
  leadLabel: string
  amountLabel: string
  expectedCloseDateLabel: string
  ownerLabel: string
  createdLabel: string
  getStageLabel: (stage: OpportunityStage) => string
}

export type OpportunityMobileCardProps = {
  opportunity: OpportunityListRow
  copy: OpportunityMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

// UI only. No i18n, API, auth or navigation knowledge.
export function OpportunityMobileCard({
  opportunity,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: OpportunityMobileCardProps) {
  return (
    <DataTableMobileCard
      title={opportunity.title}
      badge={
        <OpportunityStageBadge
          stage={opportunity.stage}
          label={copy.getStageLabel(opportunity.stage)}
        />
      }
      fields={[
        { label: copy.leadLabel, value: opportunity.leadName },
        { label: copy.amountLabel, value: opportunity.amountLabel },
        {
          label: copy.expectedCloseDateLabel,
          value: opportunity.expectedCloseDateLabel,
        },
        { label: copy.ownerLabel, value: opportunity.ownerName },
        { label: copy.createdLabel, value: opportunity.createdLabel },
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
