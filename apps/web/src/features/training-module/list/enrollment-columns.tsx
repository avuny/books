
import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import {
  EnrollmentResultBadge,
  EnrollmentStatusBadge,
} from "../components/index.js"
import type {
  EnrollmentDto,
  EnrollmentResult,
  EnrollmentStatus,
} from "../types.js"

export type EnrollmentColumnsCopy = {
  employee: string
  course: string
  starts: string
  status: string
  result: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (employeeName: string) => string
  getStatusLabel: (status: EnrollmentStatus) => string
  getResultLabel: (result: EnrollmentResult) => string
  getCourseName: (enrollment: EnrollmentDto) => string | null
  formatDateTime: (iso: string) => string
  formatDate: (iso: string) => string
  unknownEmployee: string
  unknownCourse: string
}

type EnrollmentColumnsOptions = {
  copy: EnrollmentColumnsCopy
  getActions: (enrollment: EnrollmentDto) => RowAction[]
}

export function createEnrollmentColumns({
  copy,
  getActions,
}: EnrollmentColumnsOptions): ColumnDef<EnrollmentDto>[] {
  return [
    {
      accessorKey: "employeeId",
      header: copy.employee,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {row.original.employeeName ?? copy.unknownEmployee}
        </div>
      ),
    },
    {
      id: "course",
      header: copy.course,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {copy.getCourseName(row.original) ?? copy.unknownCourse}
        </span>
      ),
    },
    {
      id: "starts",
      header: copy.starts,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.sessionStartsAt
            ? copy.formatDateTime(row.original.sessionStartsAt)
            : "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <EnrollmentStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
      ),
    },
    {
      id: "result",
      header: copy.result,
      enableSorting: false,
      cell: ({ row }) =>
        row.original.result ? (
          <EnrollmentResultBadge
            result={row.original.result}
            label={copy.getResultLabel(row.original.result)}
          />
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        ),
    },
    {
      accessorKey: "createdAt",
      header: copy.created,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-xs tabular-nums">
          {copy.formatDate(row.original.createdAt)}
        </span>
      ),
    },
    createActionsColumn<EnrollmentDto>({
      headerLabel: copy.actions,
      triggerLabel: (enrollment) =>
        copy.actionsFor(enrollment.employeeName ?? copy.unknownEmployee),
      getActions,
    }),
  ]
}
