import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getShiftDisplayName } from "../lib/attendance-preview.js"
import { AttendanceStatusBadge } from "../components/index.js"
import type { AttendanceStatus, ShiftDto } from "../types.js"

export type ShiftMobileCardCopy = {
  codeLabel: string
  startLabel: string
  endLabel: string
  createdLabel: string
  getStatusLabel: (status: AttendanceStatus) => string
  formatDate: (iso: string) => string
}

export type ShiftMobileCardProps = {
  shift: ShiftDto
  copy: ShiftMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function ShiftMobileCard({
  shift,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: ShiftMobileCardProps) {
  return (
    <DataTableMobileCard
      title={getShiftDisplayName(shift)}
      badge={
        <AttendanceStatusBadge
          status={shift.status}
          label={copy.getStatusLabel(shift.status)}
        />
      }
      fields={[
        { label: copy.codeLabel, value: shift.code },
        {
          label: copy.startLabel,
          value: shift.startTime,
        },
        { label: copy.endLabel, value: shift.endTime },
        { label: copy.createdLabel, value: copy.formatDate(shift.createdAt) },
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
