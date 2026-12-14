import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getLeaveTypeDisplayName } from "../lib/leave-preview.js"
import type { LeaveTypeDto } from "../types.js"

export type LeaveTypeMobileCardCopy = {
  codeLabel: string
  paidLabel: string
  requiresAttachmentLabel: string
  maxConsecutiveDaysLabel: string
  statusLabel: string
  paidYes: string
  paidNo: string
  requiredYes: string
  requiredNo: string
  noLimit: string
  statusDraft: string
  statusActive: string
  statusInactive: string
  language: string
}

export type LeaveTypeMobileCardProps = {
  leaveType: LeaveTypeDto
  copy: LeaveTypeMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function LeaveTypeMobileCard({
  leaveType,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: LeaveTypeMobileCardProps) {
  return (
    <DataTableMobileCard
      title={getLeaveTypeDisplayName(leaveType, copy.language)}
      fields={[
        { label: copy.codeLabel, value: leaveType.code },
        {
          label: copy.paidLabel,
          value: leaveType.paid ? copy.paidYes : copy.paidNo,
        },
        {
          label: copy.requiresAttachmentLabel,
          value: leaveType.requiresAttachment
            ? copy.requiredYes
            : copy.requiredNo,
        },
        {
          label: copy.maxConsecutiveDaysLabel,
          value:
            leaveType.maxConsecutiveDays === null
              ? copy.noLimit
              : String(leaveType.maxConsecutiveDays),
        },
        {
          label: copy.statusLabel,
          value:
            leaveType.status === "ACTIVE"
              ? copy.statusActive
              : leaveType.status === "DRAFT"
                ? copy.statusDraft
                : copy.statusInactive,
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
