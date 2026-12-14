import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { useAttendanceRecord } from "../attendance-api.js"
import { getCorrectionDisplayName } from "../lib/attendance-preview.js"
import { AttendanceCorrectionStatusBadge } from "../components/index.js"
import type {
  AttendanceCorrectionDto,
  AttendanceCorrectionStatus,
} from "../types.js"

export type CorrectionMobileCardCopy = {
  employeeLabel: string
  workDateLabel: string
  requestedByLabel: string
  decidedByLabel: string
  getEmployeeName: (employeeId: string) => string | null
  unknownEmployee: string
  getCorrectionStatusLabel: (status: AttendanceCorrectionStatus) => string
}

export type CorrectionMobileCardProps = {
  orgId: string
  correction: AttendanceCorrectionDto
  copy: CorrectionMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function CorrectionMobileCard({
  orgId,
  correction,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: CorrectionMobileCardProps) {
  // The employee and work date come from the correction's record.
  const { record } = useAttendanceRecord(orgId, correction.recordId)

  return (
    <DataTableMobileCard
      title={getCorrectionDisplayName(correction)}
      badge={
        <AttendanceCorrectionStatusBadge
          status={correction.status}
          label={copy.getCorrectionStatusLabel(correction.status)}
        />
      }
      fields={[
        {
          label: copy.employeeLabel,
          value: record
            ? (copy.getEmployeeName(record.employeeId) ??
              copy.unknownEmployee)
            : "—",
        },
        { label: copy.workDateLabel, value: record?.workDate ?? "—" },
        { label: copy.requestedByLabel, value: correction.requestedBy },
        {
          label: copy.decidedByLabel,
          value: correction.decidedBy ?? "—",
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
