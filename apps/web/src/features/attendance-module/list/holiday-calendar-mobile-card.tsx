import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getHolidayCalendarDisplayName } from "../lib/attendance-preview.js"
import { AttendanceStatusBadge } from "../components/index.js"
import type { AttendanceStatus, HolidayCalendarDto } from "../types.js"

export type HolidayCalendarMobileCardCopy = {
  codeLabel: string
  branchLabel: string
  createdLabel: string
  getStatusLabel: (status: AttendanceStatus) => string
  getBranchName: (branchId: string) => string | null
  unknownBranch: string
  wholeOrganization: string
  formatDate: (iso: string) => string
}

export type HolidayCalendarMobileCardProps = {
  calendar: HolidayCalendarDto
  copy: HolidayCalendarMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function HolidayCalendarMobileCard({
  calendar,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: HolidayCalendarMobileCardProps) {
  return (
    <DataTableMobileCard
      title={getHolidayCalendarDisplayName(calendar)}
      badge={
        <AttendanceStatusBadge
          status={calendar.status}
          label={copy.getStatusLabel(calendar.status)}
        />
      }
      fields={[
        { label: copy.codeLabel, value: calendar.code },
        {
          label: copy.branchLabel,
          value: calendar.branchId
            ? (copy.getBranchName(calendar.branchId) ?? copy.unknownBranch)
            : copy.wholeOrganization,
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(calendar.createdAt),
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
