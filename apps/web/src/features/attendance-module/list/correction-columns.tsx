import type { ReactNode } from "react"
import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { useAttendanceRecord } from "../attendance-api.js"
import { getCorrectionDisplayName } from "../lib/attendance-preview.js"
import { AttendanceCorrectionStatusBadge } from "../components/index.js"
import type {
  AttendanceCorrectionDto,
  AttendanceCorrectionStatus,
  AttendanceRecordDto,
} from "../types.js"

export type CorrectionColumnsCopy = {
  employee: string
  workDate: string
  reason: string
  requestedBy: string
  decidedBy: string
  status: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (name: string) => string
  getEmployeeName: (employeeId: string) => string | null
  unknownEmployee: string
  getCorrectionStatusLabel: (status: AttendanceCorrectionStatus) => string
}

type CorrectionColumnsOptions = {
  orgId: string
  copy: CorrectionColumnsCopy
  getActions: (correction: AttendanceCorrectionDto) => RowAction[]
}

/**
 * The correction has no employee or work date of its own — both come
 * from its record. Each cell fetches that one record (cached by
 * react-query under the record detail key).
 */
function CorrectionRecordCell({
  orgId,
  recordId,
  children,
}: {
  orgId: string
  recordId: string
  children: (record: AttendanceRecordDto | null) => ReactNode
}) {
  const { record } = useAttendanceRecord(orgId, recordId)
  return <>{children(record)}</>
}

export function createCorrectionColumns({
  orgId,
  copy,
  getActions,
}: CorrectionColumnsOptions): ColumnDef<AttendanceCorrectionDto>[] {
  return [
    {
      accessorKey: "recordId",
      header: copy.employee,
      enableSorting: false,
      cell: ({ row }) => (
        <CorrectionRecordCell orgId={orgId} recordId={row.original.recordId}>
          {(record) => (
            <div className="font-medium text-foreground">
              {record
                ? (copy.getEmployeeName(record.employeeId) ??
                  copy.unknownEmployee)
                : "—"}
            </div>
          )}
        </CorrectionRecordCell>
      ),
    },
    {
      id: "workDate",
      header: copy.workDate,
      enableSorting: false,
      cell: ({ row }) => (
        <CorrectionRecordCell orgId={orgId} recordId={row.original.recordId}>
          {(record) => (
            <span className="text-muted-foreground text-sm tabular-nums">
              {record?.workDate ?? "—"}
            </span>
          )}
        </CorrectionRecordCell>
      ),
    },
    {
      accessorKey: "reason",
      header: copy.reason,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {getCorrectionDisplayName(row.original)}
        </span>
      ),
    },
    {
      accessorKey: "requestedBy",
      header: copy.requestedBy,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-xs break-all">
          {row.original.requestedBy}
        </span>
      ),
    },
    {
      accessorKey: "decidedBy",
      header: copy.decidedBy,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-xs break-all">
          {row.original.decidedBy ?? "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <AttendanceCorrectionStatusBadge
          status={row.original.status}
          label={copy.getCorrectionStatusLabel(row.original.status)}
        />
      ),
    },
    createActionsColumn<AttendanceCorrectionDto>({
      headerLabel: copy.actions,
      triggerLabel: (correction) =>
        copy.actionsFor(getCorrectionDisplayName(correction)),
      getActions,
    }),
  ]
}
