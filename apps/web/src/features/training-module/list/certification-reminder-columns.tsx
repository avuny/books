
import type { ColumnDef } from "@tanstack/react-table"

import { ReminderStatusBadge } from "../components/index.js"
import type {
  CertificationReminderDto,
  CertificationReminderStatus,
} from "../types.js"

export type CertificationReminderColumnsCopy = {
  name: string
  employee: string
  leadDays: string
  expires: string
  status: string
  created: string
  getStatusLabel: (status: CertificationReminderStatus) => string
  getCertificationName: (reminder: CertificationReminderDto) => string
  formatDate: (iso: string) => string
  unknownEmployee: string
}

type CertificationReminderColumnsOptions = {
  copy: CertificationReminderColumnsCopy
}

/** Reminders are system rows (D-TRN-11): no row actions. */
export function createCertificationReminderColumns({
  copy,
}: CertificationReminderColumnsOptions): ColumnDef<CertificationReminderDto>[] {
  return [
    {
      id: "name",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {copy.getCertificationName(row.original)}
        </div>
      ),
    },
    {
      accessorKey: "employeeId",
      header: copy.employee,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.employeeName ?? copy.unknownEmployee}
        </span>
      ),
    },
    {
      accessorKey: "leadDays",
      header: copy.leadDays,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.leadDays}
        </span>
      ),
    },
    {
      accessorKey: "expiresOn",
      header: copy.expires,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {copy.formatDate(row.original.expiresOn)}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <ReminderStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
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
  ]
}
