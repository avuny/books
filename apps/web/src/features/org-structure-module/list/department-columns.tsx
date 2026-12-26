import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getOrgDisplayName } from "../lib/org-structure-preview.js"
import { OrgStatusBadge } from "../components/index.js"
import type { DepartmentListItemDto, OrgStructureStatus } from "../types.js"

export type DepartmentColumnsCopy = {
  name: string
  code: string
  parent: string
  head: string
  status: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (name: string) => string
  getStatusLabel: (status: OrgStructureStatus) => string
  getParentName: (parentId: string) => string | null
  getHeadName: (employeeId: string) => string | null
  unknownParent: string
  unknownHead: string
  formatDate: (iso: string) => string
}

type DepartmentColumnsOptions = {
  copy: DepartmentColumnsCopy
  getActions: (department: DepartmentListItemDto) => RowAction[]
  /** Active UI locale, so a translated department name resolves (#1946 pilot). */
  locale?: string
}

export function createDepartmentColumns({
  copy,
  getActions,
  locale,
}: DepartmentColumnsOptions): ColumnDef<DepartmentListItemDto>[] {
  return [
    {
      accessorKey: "nameEn",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {getOrgDisplayName(row.original, locale)}
        </div>
      ),
    },
    {
      accessorKey: "code",
      header: copy.code,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {row.original.code}
        </span>
      ),
    },
    {
      accessorKey: "parentId",
      header: copy.parent,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.parentId
            ? (copy.getParentName(row.original.parentId) ?? copy.unknownParent)
            : "—"}
        </span>
      ),
    },
    {
      accessorKey: "headEmployeeId",
      header: copy.head,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.headEmployeeId
            ? (copy.getHeadName(row.original.headEmployeeId) ??
              copy.unknownHead)
            : "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <OrgStatusBadge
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
        <span className="text-xs text-muted-foreground tabular-nums">
          {copy.formatDate(row.original.createdAt)}
        </span>
      ),
    },
    createActionsColumn<DepartmentListItemDto>({
      headerLabel: copy.actions,
      triggerLabel: (department) =>
        copy.actionsFor(getOrgDisplayName(department, locale)),
      getActions,
    }),
  ]
}
