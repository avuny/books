import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import type { ShiftAssignmentDto } from "../types.js"

export type ShiftAssignmentMobileCardCopy = {
  shiftLabel: string
  effectiveFromLabel: string
  effectiveToLabel: string
  createdLabel: string
  getEmployeeName: (employeeId: string) => string | null
  unknownEmployee: string
  getShiftName: (shiftId: string) => string | null
  unknownShift: string
  formatDate: (iso: string) => string
}

export type ShiftAssignmentMobileCardProps = {
  assignment: ShiftAssignmentDto
  copy: ShiftAssignmentMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function ShiftAssignmentMobileCard({
  assignment,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: ShiftAssignmentMobileCardProps) {
  return (
    <DataTableMobileCard
      title={
        copy.getEmployeeName(assignment.employeeId) ?? copy.unknownEmployee
      }
      fields={[
        {
          label: copy.shiftLabel,
          value:
            copy.getShiftName(assignment.shiftId) ?? copy.unknownShift,
        },
        { label: copy.effectiveFromLabel, value: assignment.effectiveFrom },
        {
          label: copy.effectiveToLabel,
          value: assignment.effectiveTo ?? "—",
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(assignment.createdAt),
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
