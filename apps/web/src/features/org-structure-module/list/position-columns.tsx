import type { ColumnDef } from "@tanstack/react-table"
import { TriangleAlert } from "lucide-react"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import {
  computeVacancy,
  getPositionDisplayName,
} from "../lib/org-structure-preview.js"
import { OrgStatusBadge } from "../components/index.js"
import type { OrgStructureStatus, PositionListItemDto } from "../types.js"

export type PositionColumnsCopy = {
  title: string
  code: string
  department: string
  grade: string
  headcount: string
  vacancy: string
  status: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (name: string) => string
  getStatusLabel: (status: OrgStructureStatus) => string
  getDepartmentName: (departmentId: string) => string | null
  getGradeName: (gradeId: string) => string | null
  unknownDepartment: string
  unknownGrade: string
  /** "2 of 5" style vacancy text. */
  vacancyLabel: (vacancy: number, planned: number) => string
  vacancyExceededLabel: string
  formatDate: (iso: string) => string
}

type PositionColumnsOptions = {
  copy: PositionColumnsCopy
  getActions: (position: PositionListItemDto) => RowAction[]
}

export function createPositionColumns({
  copy,
  getActions,
}: PositionColumnsOptions): ColumnDef<PositionListItemDto>[] {
  return [
    {
      accessorKey: "titleEn",
      header: copy.title,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {getPositionDisplayName(row.original)}
        </div>
      ),
    },
    {
      accessorKey: "code",
      header: copy.code,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.code}
        </span>
      ),
    },
    {
      accessorKey: "departmentId",
      header: copy.department,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.departmentId
            ? (copy.getDepartmentName(row.original.departmentId) ??
              copy.unknownDepartment)
            : copy.unknownDepartment}
        </span>
      ),
    },
    {
      accessorKey: "gradeId",
      header: copy.grade,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.gradeId
            ? (copy.getGradeName(row.original.gradeId) ?? copy.unknownGrade)
            : "—"}
        </span>
      ),
    },
    {
      accessorKey: "headcountPlanned",
      header: copy.headcount,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.headcountPlanned ?? "—"}
        </span>
      ),
    },
    {
      id: "vacancy",
      header: copy.vacancy,
      enableSorting: false,
      cell: ({ row }) => {
        const { vacancy, exceeded } = computeVacancy(
          row.original.vacancyCount,
          row.original.headcountExceeded,
        )
        if (vacancy == null || row.original.headcountPlanned == null) {
          return (
            <span className="text-sm text-muted-foreground tabular-nums">
              —
            </span>
          )
        }
        return (
          <span className="inline-flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
            {copy.vacancyLabel(vacancy, row.original.headcountPlanned)}
            {exceeded ? (
              <span
                className="inline-flex items-center gap-1 text-destructive"
                title={copy.vacancyExceededLabel}
              >
                <TriangleAlert className="size-4" aria-hidden />
                <span className="sr-only">{copy.vacancyExceededLabel}</span>
              </span>
            ) : null}
          </span>
        )
      },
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
        <span className="text-muted-foreground text-xs tabular-nums">
          {copy.formatDate(row.original.createdAt)}
        </span>
      ),
    },
    createActionsColumn<PositionListItemDto>({
      headerLabel: copy.actions,
      triggerLabel: (position) =>
        copy.actionsFor(getPositionDisplayName(position)),
      getActions,
    }),
  ]
}
