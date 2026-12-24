import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import {
  computeVacancy,
  getPositionDisplayName,
} from "../lib/org-structure-preview.js"
import { OrgStatusBadge } from "../components/index.js"
import type { OrgStructureStatus, PositionListItemDto } from "../types.js"

export type PositionMobileCardCopy = {
  codeLabel: string
  departmentLabel: string
  gradeLabel: string
  headcountLabel: string
  vacancyFieldLabel: string
  vacancyLabel: (vacancy: number, planned: number) => string
  vacancyExceededLabel: string
  createdLabel: string
  getStatusLabel: (status: OrgStructureStatus) => string
  getDepartmentName: (departmentId: string) => string | null
  getGradeName: (gradeId: string) => string | null
  unknownDepartment: string
  unknownGrade: string
  formatDate: (iso: string) => string
}

export type PositionMobileCardProps = {
  position: PositionListItemDto
  copy: PositionMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function PositionMobileCard({
  position,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: PositionMobileCardProps) {
  const { vacancy, exceeded } = computeVacancy(
    position.vacancyCount,
    position.headcountExceeded
  )
  const vacancyValue =
    vacancy == null || position.headcountPlanned == null
      ? "—"
      : exceeded
        ? `${copy.vacancyLabel(vacancy, position.headcountPlanned)} — ${copy.vacancyExceededLabel}`
        : copy.vacancyLabel(vacancy, position.headcountPlanned)
  return (
    <DataTableMobileCard
      title={getPositionDisplayName(position)}
      badge={
        <OrgStatusBadge
          status={position.status}
          label={copy.getStatusLabel(position.status)}
        />
      }
      fields={[
        { label: copy.codeLabel, value: position.code },
        {
          label: copy.departmentLabel,
          value: position.departmentId
            ? (copy.getDepartmentName(position.departmentId) ??
              copy.unknownDepartment)
            : copy.unknownDepartment,
        },
        {
          label: copy.gradeLabel,
          value: position.gradeId
            ? (copy.getGradeName(position.gradeId) ?? copy.unknownGrade)
            : "—",
        },
        {
          label: copy.headcountLabel,
          value:
            position.headcountPlanned == null
              ? "—"
              : String(position.headcountPlanned),
        },
        {
          label: copy.vacancyFieldLabel,
          value: vacancyValue,
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(position.createdAt),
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
