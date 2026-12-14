import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getOrgDisplayName } from "../lib/org-structure-preview.js"
import { OrgStatusBadge } from "../components/index.js"
import type { GradeListItemDto, OrgStructureStatus } from "../types.js"

export type GradeMobileCardCopy = {
  codeLabel: string
  rankLabel: string
  createdLabel: string
  getStatusLabel: (status: OrgStructureStatus) => string
  formatDate: (iso: string) => string
}

export type GradeMobileCardProps = {
  grade: GradeListItemDto
  copy: GradeMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function GradeMobileCard({
  grade,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: GradeMobileCardProps) {
  return (
    <DataTableMobileCard
      title={getOrgDisplayName(grade)}
      badge={
        <OrgStatusBadge
          status={grade.status}
          label={copy.getStatusLabel(grade.status)}
        />
      }
      fields={[
        { label: copy.codeLabel, value: grade.code },
        { label: copy.rankLabel, value: String(grade.rank) },
        { label: copy.createdLabel, value: copy.formatDate(grade.createdAt) },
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
