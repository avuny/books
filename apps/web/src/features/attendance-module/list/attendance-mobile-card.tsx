import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { formatMinutes, isoToTimeOfDay } from "../lib/attendance-dates.js"
import { AttendanceRecordStatusBadge } from "../components/index.js"
import type {
  AttendanceRecordDto,
  AttendanceRecordStatus,
  AttendanceSource,
} from "../types.js"

export type AttendanceMobileCardCopy = {
  workDateLabel: string
  checkInLabel: string
  checkOutLabel: string
  sourceLabel: string
  lateLabel: string
  workedLabel: string
  overtimeLabel: string
  getEmployeeName: (employeeId: string) => string | null
  unknownEmployee: string
  getSourceLabel: (source: AttendanceSource) => string
  getRecordStatusLabel: (status: AttendanceRecordStatus) => string
}

export type AttendanceMobileCardProps = {
  record: AttendanceRecordDto
  copy: AttendanceMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function AttendanceMobileCard({
  record,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: AttendanceMobileCardProps) {
  return (
    <DataTableMobileCard
      title={
        copy.getEmployeeName(record.employeeId) ?? copy.unknownEmployee
      }
      badge={
        <AttendanceRecordStatusBadge
          status={record.status}
          label={copy.getRecordStatusLabel(record.status)}
        />
      }
      fields={[
        { label: copy.workDateLabel, value: record.workDate },
        {
          label: copy.checkInLabel,
          value: isoToTimeOfDay(record.checkInAt),
        },
        {
          label: copy.checkOutLabel,
          value: record.checkOutAt
            ? isoToTimeOfDay(record.checkOutAt)
            : "—",
        },
        {
          label: copy.sourceLabel,
          value: copy.getSourceLabel(record.source),
        },
        { label: copy.lateLabel, value: formatMinutes(record.lateMinutes) },
        {
          label: copy.workedLabel,
          value: formatMinutes(record.workedMinutes),
        },
        {
          label: copy.overtimeLabel,
          value: formatMinutes(record.overtimeMinutes),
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
