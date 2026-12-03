import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { LeaveStatusBadge } from "../components/index.js"
import type { LeaveRequestDto, LeaveRequestStatus } from "../types.js"

export type LeaveRequestMobileCardCopy = {
  typeLabel: string
  datesLabel: string
  daysLabel: string
  decidedByLabel: string
  createdLabel: string
  getStatusLabel: (status: LeaveRequestStatus) => string
  formatDate: (iso: string) => string
  formatDays: (halfUnits: number) => string
  getEmployeeName: (employeeId: string) => string | null
  getLeaveTypeName: (leaveTypeId: string) => string | null
  unknownEmployee: string
  unknownType: string
}

export type LeaveRequestMobileCardProps = {
  request: LeaveRequestDto
  copy: LeaveRequestMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function LeaveRequestMobileCard({
  request,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: LeaveRequestMobileCardProps) {
  return (
    <DataTableMobileCard
      title={copy.getEmployeeName(request.employeeId) ?? copy.unknownEmployee}
      badge={
        <LeaveStatusBadge
          status={request.status}
          label={copy.getStatusLabel(request.status)}
        />
      }
      fields={[
        {
          label: copy.typeLabel,
          value:
            copy.getLeaveTypeName(request.leaveTypeId) ?? copy.unknownType,
        },
        {
          label: copy.datesLabel,
          value:
            request.startDate === request.endDate
              ? copy.formatDate(request.startDate)
              : `${copy.formatDate(request.startDate)} – ${copy.formatDate(request.endDate)}`,
        },
        {
          label: copy.daysLabel,
          value: copy.formatDays(request.daysHalfUnits),
        },
        {
          label: copy.decidedByLabel,
          value: request.decidedBy ?? "—",
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(request.createdAt),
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
