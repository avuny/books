import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getOvertimeRuleDisplayName } from "../lib/attendance-preview.js"
import { formatMinutes } from "../lib/attendance-dates.js"
import type { AttendanceDayType, OvertimeRuleDto } from "../types.js"

export type OvertimeRuleColumnsCopy = {
  dayType: string
  multiplier: string
  dailyCapMinutes: string
  monthlyCapMinutes: string
  effectiveFrom: string
  effectiveTo: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (name: string) => string
  getDayTypeLabel: (dayType: AttendanceDayType) => string
  formatDate: (iso: string) => string
}

type OvertimeRuleColumnsOptions = {
  copy: OvertimeRuleColumnsCopy
  getActions: (rule: OvertimeRuleDto) => RowAction[]
}

export function createOvertimeRuleColumns({
  copy,
  getActions,
}: OvertimeRuleColumnsOptions): ColumnDef<OvertimeRuleDto>[] {
  return [
    {
      accessorKey: "dayType",
      header: copy.dayType,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {copy.getDayTypeLabel(row.original.dayType)}
        </div>
      ),
    },
    {
      accessorKey: "multiplier",
      header: copy.multiplier,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          × {row.original.multiplier}
        </span>
      ),
    },
    {
      accessorKey: "dailyCapMinutes",
      header: copy.dailyCapMinutes,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {formatMinutes(row.original.dailyCapMinutes)}
        </span>
      ),
    },
    {
      accessorKey: "monthlyCapMinutes",
      header: copy.monthlyCapMinutes,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {formatMinutes(row.original.monthlyCapMinutes)}
        </span>
      ),
    },
    {
      accessorKey: "effectiveFrom",
      header: copy.effectiveFrom,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.effectiveFrom}
        </span>
      ),
    },
    {
      accessorKey: "effectiveTo",
      header: copy.effectiveTo,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.effectiveTo ?? "—"}
        </span>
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
    createActionsColumn<OvertimeRuleDto>({
      headerLabel: copy.actions,
      triggerLabel: (rule) =>
        copy.actionsFor(getOvertimeRuleDisplayName(rule)),
      getActions,
    }),
  ]
}
