import type {
  HrAssetHandover,
  HrChecklistInstance,
  HrChecklistInstanceItem,
  HrChecklistTemplate,
  HrChecklistTemplateItem,
  HrFinalSettlement,
  HrFinalSettlementLine,
} from "@avuny/db"
import type {
  AssetHandoverDto,
  AssetHandoverStatus,
  ChecklistInstanceDto,
  ChecklistInstanceItemDto,
  ChecklistInstanceItemStatus,
  ChecklistInstanceStatus,
  ChecklistItemOwnerRole,
  ChecklistTemplateDto,
  ChecklistTemplateItemDto,
  ChecklistTemplateType,
  FinalSettlementDto,
  FinalSettlementLineDto,
  FinalSettlementLineKind,
  FinalSettlementLineSourceType,
  FinalSettlementListItemDto,
  FinalSettlementStatus,
  MyChecklistTaskDto,
} from "@avuny/contracts/onboarding"
import type { MyChecklistTaskRow } from "./checklist-instance.repository.js"
import { resolveInstanceType } from "./onboarding.rules.js"

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null)

/**
 * Schema notes (the 0109 amendment, pre-merge fix round):
 * - `hr_checklist_instances.completed_by` exists, so the instance
 *   DTO's `completedBy` comes from the row; it is null until the
 *   instance is COMPLETED (enforced by
 *   ck_hr_checklist_instance_completed_by).
 * - `hr_final_settlements` has NO `source_rule_versions` column, so
 *   the DTO's `sourceRuleVersions` is always null — no rule versions
 *   exist yet (D-ONB-6 deviation).
 * - `hr_final_settlement_lines` HAS `note` / `source_data` /
 *   `sort_order` columns (0109 amendment); the line DTO carries them.
 * - `hr_asset_handovers` HAS a `note` column (0109 amendment); the
 *   handover DTO carries it.
 */

/* ---------- checklist templates ---------- */

export function toChecklistTemplateDto(
  row: HrChecklistTemplate,
  itemCount: number
): ChecklistTemplateDto {
  return {
    id: row.id,
    orgId: row.orgId,
    type: row.type as ChecklistTemplateType,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    descriptionEn: row.descriptionEn,
    descriptionAr: row.descriptionAr,
    isActive: row.isActive,
    itemCount,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function toChecklistTemplateItemDto(
  row: HrChecklistTemplateItem
): ChecklistTemplateItemDto {
  return {
    id: row.id,
    orgId: row.orgId,
    templateId: row.templateId,
    titleEn: row.titleEn,
    titleAr: row.titleAr,
    ownerRole: row.ownerRole as ChecklistItemOwnerRole,
    dueOffsetDays: row.dueOffsetDays,
    sortOrder: row.sortOrder,
    isRequired: row.isRequired,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/* ---------- checklist instances ---------- */

export interface ChecklistInstanceCounts {
  total: number
  completed: number
  skipped: number
}

/**
 * Instance DTO. `type` lives on the template row, not the instance
 * row, so the service passes the joined template type in;
 * `completedBy` comes from the instance row itself (0109 amendment).
 * `employeeName` is resolved by the service through the EmployeePort
 * and passed in — the DTO carries the display name so the web never
 * joins it from a roster page (002 review 7604287714).
 */
export function toChecklistInstanceDto(
  row: HrChecklistInstance,
  templateType: ChecklistTemplateType | null,
  counts: ChecklistInstanceCounts,
  employeeName: string | null
): ChecklistInstanceDto {
  return {
    id: row.id,
    orgId: row.orgId,
    templateId: row.templateId,
    employeeId: row.employeeId,
    employeeName,
    type: resolveInstanceType(templateType),
    status: row.status as ChecklistInstanceStatus,
    // start_date / due_date / completed_at are `date` columns:
    // drizzle returns them as "YYYY-MM-DD" strings already.
    startDate: row.startDate,
    dueDate: row.dueDate,
    notes: row.notes,
    totalItems: counts.total,
    completedItems: counts.completed,
    skippedItems: counts.skipped,
    completedBy: row.completedBy,
    completedAt: row.completedAt,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function toChecklistInstanceItemDto(
  row: HrChecklistInstanceItem
): ChecklistInstanceItemDto {
  return {
    id: row.id,
    orgId: row.orgId,
    instanceId: row.instanceId,
    templateItemId: row.templateItemId,
    titleEn: row.titleEn,
    titleAr: row.titleAr,
    ownerRole: row.ownerRole as ChecklistItemOwnerRole,
    assigneeUserId: row.assigneeUserId,
    dueDate: row.dueDate,
    status: row.status as ChecklistInstanceItemStatus,
    completedBy: row.completedBy,
    completedAt: iso(row.completedAt),
    note: row.note,
    sortOrder: row.sortOrder,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function toMyChecklistTaskDto(row: MyChecklistTaskRow): MyChecklistTaskDto {
  return {
    id: row.item.id,
    orgId: row.item.orgId,
    instanceId: row.item.instanceId,
    templateId: row.templateId,
    employeeId: row.employeeId,
    templateItemId: row.item.templateItemId,
    titleEn: row.item.titleEn,
    titleAr: row.item.titleAr,
    ownerRole: row.item.ownerRole as ChecklistItemOwnerRole,
    assigneeUserId: row.item.assigneeUserId,
    dueDate: row.item.dueDate,
    status: row.item.status as ChecklistInstanceItemStatus,
    instanceStatus: row.instanceStatus,
    createdAt: row.item.createdAt.toISOString(),
    updatedAt: row.item.updatedAt.toISOString(),
  }
}

/* ---------- asset handovers ---------- */

export function toAssetHandoverDto(row: HrAssetHandover): AssetHandoverDto {
  return {
    id: row.id,
    orgId: row.orgId,
    instanceId: row.instanceId,
    assetId: row.assetId,
    status: row.status as AssetHandoverStatus,
    handedBy: row.handedBy,
    handedAt: iso(row.handedAt),
    note: row.note,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/* ---------- final settlements ---------- */

export interface SettlementTotals {
  totalEarningsMinor: string
  totalRecoveriesMinor: string
  netMinor: string
  unrecoveredMinor: string
}

/**
 * Settlement amounts are sensitive (H7): `includeAmounts` is true
 * only when the caller holds `read_sensitive:hr-final-settlement`;
 * the service decides, the mapper only renders. The lines array is
 * present only on the detail DTO, never on list rows. `employeeName`
 * is resolved by the service through the EmployeePort and passed in
 * (same reason as the instance DTO).
 */
export function toFinalSettlementDto(
  row: HrFinalSettlement,
  lines: HrFinalSettlementLine[],
  totals: SettlementTotals,
  includeAmounts: boolean,
  employeeName: string | null
): FinalSettlementDto {
  return {
    id: row.id,
    orgId: row.orgId,
    employeeId: row.employeeId,
    employeeName,
    status: row.status as FinalSettlementStatus,
    approvalNote: row.approvalNote,
    reviewedBy: row.reviewedBy,
    reviewedAt: iso(row.reviewedAt),
    approvedBy: row.approvedBy,
    approvedAt: iso(row.approvedAt),
    postedAt: iso(row.postedAt),
    // R1 gap: hr_final_settlements has no source_rule_versions column.
    sourceRuleVersions: null,
    totalEarningsMinor: includeAmounts ? totals.totalEarningsMinor : null,
    totalRecoveriesMinor: includeAmounts ? totals.totalRecoveriesMinor : null,
    netMinor: includeAmounts ? totals.netMinor : null,
    unrecoveredMinor: includeAmounts ? totals.unrecoveredMinor : null,
    lines: lines.map((line) => toFinalSettlementLineDto(line, includeAmounts)),
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** List rows carry amounts (masked without read_sensitive) but never lines. */
export function toFinalSettlementListItemDto(
  row: HrFinalSettlement,
  totals: SettlementTotals,
  includeAmounts: boolean,
  employeeName: string | null
): FinalSettlementListItemDto {
  return {
    id: row.id,
    orgId: row.orgId,
    employeeId: row.employeeId,
    employeeName,
    status: row.status as FinalSettlementStatus,
    approvalNote: row.approvalNote,
    reviewedBy: row.reviewedBy,
    reviewedAt: iso(row.reviewedAt),
    approvedBy: row.approvedBy,
    approvedAt: iso(row.approvedAt),
    postedAt: iso(row.postedAt),
    totalEarningsMinor: includeAmounts ? totals.totalEarningsMinor : null,
    totalRecoveriesMinor: includeAmounts ? totals.totalRecoveriesMinor : null,
    netMinor: includeAmounts ? totals.netMinor : null,
    unrecoveredMinor: includeAmounts ? totals.unrecoveredMinor : null,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/**
 * Line DTO. Money is bigint minor units in the DB (H2) and travels
 * as a string (MinorUnitsSchema). Line amounts follow the same
 * `read_sensitive:hr-final-settlement` boolean as the settlement
 * totals (D-SEC-5/G1, #464): without it `amountMinor` and
 * `sourceData` (an open record that can carry amounts) come back
 * null. `label` and `note` stay: free text the settlement reader
 * already sees.
 */
export function toFinalSettlementLineDto(
  row: HrFinalSettlementLine,
  includeAmounts: boolean
): FinalSettlementLineDto {
  return {
    id: row.id,
    orgId: row.orgId,
    settlementId: row.settlementId,
    kind: row.kind as FinalSettlementLineKind,
    sourceType: row.sourceType as FinalSettlementLineSourceType,
    sourceId: row.sourceId,
    sourceData: includeAmounts
      ? ((row.sourceData as Record<string, unknown> | null) ?? null)
      : null,
    label: row.label,
    amountMinor: includeAmounts ? String(row.amountMinor) : null,
    balanceHalfUnits: row.balanceHalfUnits,
    isPayable: row.isPayable,
    note: row.note,
    sortOrder: row.sortOrder,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}
