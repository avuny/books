import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getOrgDisplayName } from "../lib/org-structure-preview.js"
import { OrgStatusBadge } from "../components/index.js"
import type { DepartmentListItemDto, OrgStructureStatus } from "../types.js"

export type DepartmentMobileCardCopy = {
  codeLabel: string
  parentLabel: string
  headLabel: string
  createdLabel: string
  getStatusLabel: (status: OrgStructureStatus) => string
  getParentName: (parentId: string) => string | null
  getHeadName: (employeeId: string) => string | null
  unknownParent: string
  unknownHead: string
  formatDate: (iso: string) => string
}

export type DepartmentMobileCardProps = {
  department: DepartmentListItemDto
  copy: DepartmentMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
  /** Active UI locale, so a translated name resolves (#1946 pilot). */
  locale?: string
}

export function DepartmentMobileCard({
  department,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
  locale,
}: DepartmentMobileCardProps) {
  return (
    <DataTableMobileCard
      title={getOrgDisplayName(department, locale)}
      badge={
        <OrgStatusBadge
          status={department.status}
          label={copy.getStatusLabel(department.status)}
        />
      }
      fields={[
        { label: copy.codeLabel, value: department.code },
        {
          label: copy.parentLabel,
          value: department.parentId
            ? (copy.getParentName(department.parentId) ?? copy.unknownParent)
            : "—",
        },
        {
          label: copy.headLabel,
          value: department.headEmployeeId
            ? (copy.getHeadName(department.headEmployeeId) ?? copy.unknownHead)
            : "—",
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(department.createdAt),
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
