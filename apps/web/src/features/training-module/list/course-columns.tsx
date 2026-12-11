
import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { CourseStatusBadge, MandatoryBadge } from "../components/index.js"
import type { CourseDto, CourseStatus } from "../types.js"

export type CourseColumnsCopy = {
  code: string
  name: string
  duration: string
  provider: string
  mandatory: string
  status: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (courseName: string) => string
  getStatusLabel: (status: CourseStatus) => string
  getMandatoryLabel: (mandatory: boolean) => string
  /** Bilingual name snapshot in the UI locale. */
  getCourseName: (course: CourseDto) => string
  formatDate: (iso: string) => string
}

type CourseColumnsOptions = {
  copy: CourseColumnsCopy
  getActions: (course: CourseDto) => RowAction[]
}

export function createCourseColumns({
  copy,
  getActions,
}: CourseColumnsOptions): ColumnDef<CourseDto>[] {
  return [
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
      id: "name",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {copy.getCourseName(row.original)}
        </div>
      ),
    },
    {
      accessorKey: "durationMinutes",
      header: copy.duration,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.durationMinutes}
        </span>
      ),
    },
    {
      accessorKey: "providerName",
      header: copy.provider,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.providerName ?? "—"}
        </span>
      ),
    },
    {
      id: "mandatory",
      header: copy.mandatory,
      enableSorting: false,
      cell: ({ row }) => (
        <MandatoryBadge
          mandatory={row.original.mandatory}
          label={copy.getMandatoryLabel(row.original.mandatory)}
        />
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <CourseStatusBadge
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
    createActionsColumn<CourseDto>({
      headerLabel: copy.actions,
      triggerLabel: (course) => copy.actionsFor(copy.getCourseName(course)),
      getActions,
    }),
  ]
}
