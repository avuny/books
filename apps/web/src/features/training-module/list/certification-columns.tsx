
import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { CertificationValidityBadge } from "../components/index.js"
import type {
  CertificationListItemDto,
  CertificationValidity,
} from "../types.js"

export type CertificationColumnsCopy = {
  name: string
  employee: string
  course: string
  issued: string
  expires: string
  validity: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (certificationName: string) => string
  getValidityLabel: (validity: CertificationValidity) => string
  /** Name snapshot in the UI locale. */
  getCertificationName: (
    certification: CertificationListItemDto,
  ) => string
  formatDate: (iso: string) => string
  unknownEmployee: string
}

type CertificationColumnsOptions = {
  copy: CertificationColumnsCopy
  getActions: (certification: CertificationListItemDto) => RowAction[]
}

/**
 * Shared by the all / my / expiring certification lists. The list
 * item deliberately omits certificateNumber (detail-only, D-TRN-14).
 */
export function createCertificationColumns({
  copy,
  getActions,
}: CertificationColumnsOptions): ColumnDef<CertificationListItemDto>[] {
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
      accessorKey: "courseCode",
      header: copy.course,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {row.original.courseCode ?? "—"}
        </span>
      ),
    },
    {
      accessorKey: "issuedOn",
      header: copy.issued,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {copy.formatDate(row.original.issuedOn)}
        </span>
      ),
    },
    {
      accessorKey: "expiresOn",
      header: copy.expires,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.expiresOn
            ? copy.formatDate(row.original.expiresOn)
            : "—"}
        </span>
      ),
    },
    {
      id: "validity",
      header: copy.validity,
      enableSorting: false,
      cell: ({ row }) => (
        <CertificationValidityBadge
          validity={row.original.validity}
          label={copy.getValidityLabel(row.original.validity)}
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
    createActionsColumn<CertificationListItemDto>({
      headerLabel: copy.actions,
      triggerLabel: (certification) =>
        copy.actionsFor(copy.getCertificationName(certification)),
      getActions,
    }),
  ]
}
