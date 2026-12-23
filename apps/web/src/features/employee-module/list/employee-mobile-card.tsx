import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getEmployeeDisplayName } from "../lib/employee-preview.js"
import { EmployeeStatusBadge } from "../components/index.js"
import type { EmployeeListItemDto, EmployeeStatus } from "../types.js"

export type EmployeeMobileCardCopy = {
  codeLabel: string
  departmentLabel: string
  branchLabel: string
  hireDateLabel: string
  createdLabel: string
  getStatusLabel: (status: EmployeeStatus) => string
  formatDate: (iso: string) => string
}

export type EmployeeMobileCardProps = {
  employee: EmployeeListItemDto
  copy: EmployeeMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function EmployeeMobileCard({
  employee,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: EmployeeMobileCardProps) {
  return (
    <DataTableMobileCard
      title={getEmployeeDisplayName(employee)}
      badge={
        <EmployeeStatusBadge
          status={employee.status}
          label={copy.getStatusLabel(employee.status)}
        />
      }
      fields={[
        { label: copy.codeLabel, value: employee.code },
        {
          label: copy.departmentLabel,
          value: employee.departmentId ?? "—",
        },
        { label: copy.branchLabel, value: employee.branchId ?? "—" },
        {
          label: copy.hireDateLabel,
          value: employee.hireDate ? copy.formatDate(employee.hireDate) : "—",
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(employee.createdAt),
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
