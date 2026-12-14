
import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import type { MandatoryTrainingGapDto } from "../types.js"

export type MandatoryGapColumnsCopy = {
  code: string
  course: string
  employee: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (employeeName: string) => string
  getCourseName: (gap: MandatoryTrainingGapDto) => string
  unknownEmployee: string
}

type MandatoryGapColumnsOptions = {
  copy: MandatoryGapColumnsCopy
  getActions: (gap: MandatoryTrainingGapDto) => RowAction[]
}

export function createMandatoryGapColumns({
  copy,
  getActions,
}: MandatoryGapColumnsOptions): ColumnDef<MandatoryTrainingGapDto>[] {
  return [
    {
      accessorKey: "courseCode",
      header: copy.code,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {row.original.courseCode}
        </span>
      ),
    },
    {
      id: "course",
      header: copy.course,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {copy.getCourseName(row.original)}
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
    createActionsColumn<MandatoryTrainingGapDto>({
      headerLabel: copy.actions,
      triggerLabel: (gap) =>
        copy.actionsFor(gap.employeeName ?? copy.unknownEmployee),
      getActions,
    }),
  ]
}
