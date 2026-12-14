import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getOrgDisplayName } from "../lib/org-structure-preview.js"
import { OrgStatusBadge } from "../components/index.js"
import type { BranchListItemDto, OrgStructureStatus } from "../types.js"

export type BranchMobileCardCopy = {
  codeLabel: string
  addressLabel: string
  createdLabel: string
  getStatusLabel: (status: OrgStructureStatus) => string
  formatDate: (iso: string) => string
}

export type BranchMobileCardProps = {
  branch: BranchListItemDto
  copy: BranchMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function BranchMobileCard({
  branch,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: BranchMobileCardProps) {
  return (
    <DataTableMobileCard
      title={getOrgDisplayName(branch)}
      badge={
        <OrgStatusBadge
          status={branch.status}
          label={copy.getStatusLabel(branch.status)}
        />
      }
      fields={[
        { label: copy.codeLabel, value: branch.code },
        { label: copy.addressLabel, value: branch.address ?? "—" },
        { label: copy.createdLabel, value: copy.formatDate(branch.createdAt) },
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
