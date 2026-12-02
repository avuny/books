import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getOvertimeRuleDisplayName } from "../lib/attendance-preview.js"
import { formatMinutes } from "../lib/attendance-dates.js"
import type { AttendanceDayType, OvertimeRuleDto } from "../types.js"

export type OvertimeRuleMobileCardCopy = {
  dailyCapLabel: string
  monthlyCapLabel: string
  effectiveFromLabel: string
  effectiveToLabel: string
  createdLabel: string
  getDayTypeLabel: (dayType: AttendanceDayType) => string
  formatDate: (iso: string) => string
}

export type OvertimeRuleMobileCardProps = {
  rule: OvertimeRuleDto
  copy: OvertimeRuleMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function OvertimeRuleMobileCard({
  rule,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: OvertimeRuleMobileCardProps) {
  return (
    <DataTableMobileCard
      title={getOvertimeRuleDisplayName(rule)}
      fields={[
        {
          label: copy.dailyCapLabel,
          value: formatMinutes(rule.dailyCapMinutes),
        },
        {
          label: copy.monthlyCapLabel,
          value: formatMinutes(rule.monthlyCapMinutes),
        },
        { label: copy.effectiveFromLabel, value: rule.effectiveFrom },
        {
          label: copy.effectiveToLabel,
          value: rule.effectiveTo ?? "—",
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(rule.createdAt),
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
