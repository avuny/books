import type {
  HrLeaveLedger,
  HrLeavePolicy,
  HrLeaveRequest,
  HrLeaveType,
} from "@avuny/db"
import type {
  LeaveBalanceDto,
  LeaveLedgerEntryDto,
  LeavePolicyDto,
  LeaveRequestDto,
  LeaveTypeDto,
} from "@avuny/contracts/leave"
import { formatDateColumn } from "../shared/date-column.js"
import { halfUnitsFromDaysString } from "./leave.rules.js"

/**
 * Leave DTO mappers (HR 04, #467). Drizzle `numeric(10, 2)` parses
 * to a JS string; the contracts DTOs are integer half-day units
 * (1 = half a day, 2 = one day), so days convert here with
 * `halfUnitsFromDaysString` (halfUnits = days * 2, exact at 2dp) —
 * never store a float (attendance.mapper.ts precedent). Drizzle
 * `date()` columns come back from the driver as `Date` objects
 * despite the string row type, so every date field is formatted to
 * plain YYYY-MM-DD at this boundary (#1351/#1430). Leave DTOs
 * carry employee ids only — never employee PII (H7): the sensitive-
 * field matrix test asserts no national id or birth date leaks
 * through any leave list.
 *
 * Name mapping (contracts is the authority; the DB keeps its own
 * column names): DB `kind` -> DTO `entryType`, DB `days` /
 * `days_computed` / `entitlement_days` -> `quantityHalfUnits` /
 * `daysHalfUnits` / `entitlementHalfUnits`, DB `request_id` -> DTO
 * `leaveRequestId`, DB `half_day_start` / `half_day_end` -> DTO
 * `startHalfDay` / `endHalfDay`, DB `type_id` -> DTO `leaveTypeId`.
 * The ledger has no `deleted_at` column (append-only, H8), so the
 * DTO's `deletedAt` is always null.
 */
export function toLeaveTypeDto(row: HrLeaveType): LeaveTypeDto {
  const carryOverRule = (row.carryOverRule ?? { mode: "NONE" }) as {
    mode?: "NONE" | "CARRY_ALL" | "CARRY_UP_TO_DAYS"
    maxHalfUnits?: number
  }
  const restriction = (row.restriction ?? {}) as {
    gender?: "MALE" | "FEMALE"
    minTenureMonths?: number
    maxTenureMonths?: number
  }
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    paid: row.paid,
    requiresAttachment: row.requiresAttachment,
    maxConsecutiveDays: row.maxConsecutiveDays,
    accrualRuleRef: row.accrualRuleRef,
    carryOverMode: carryOverRule.mode ?? "NONE",
    carryOverMaxHalfUnits: carryOverRule.maxHalfUnits ?? null,
    restriction:
      restriction.gender !== undefined ||
      restriction.minTenureMonths !== undefined ||
      restriction.maxTenureMonths !== undefined
        ? {
            gender: restriction.gender,
            minTenureMonths: restriction.minTenureMonths,
            maxTenureMonths: restriction.maxTenureMonths,
          }
        : null,
    status: row.status as LeaveTypeDto["status"],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

/** Leave types carry no sensitive fields, so the list item is the DTO. */
export function toLeavePolicyDto(row: HrLeavePolicy): LeavePolicyDto {
  return {
    id: row.id,
    orgId: row.orgId,
    leaveTypeId: row.leaveTypeId,
    gradeId: row.gradeId,
    branchId: row.branchId,
    contractType: row.contractType,
    entitlementHalfUnits: halfUnitsFromDaysString(row.entitlementDays),
    effectiveFrom: formatDateColumn(row.effectiveFrom),
    effectiveTo: formatDateColumn(row.effectiveTo),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

export function toLeaveRequestDto(row: HrLeaveRequest): LeaveRequestDto {
  const chain = (row.approverChain ?? []) as Array<{
    approverId: string
    status: "PENDING" | "APPROVED" | "REJECTED"
  }>
  const approvers = chain.map((s) => s.approverId)
  const current =
    chain.find((s) => s.status === "PENDING")?.approverId ?? null
  return {
    id: row.id,
    orgId: row.orgId,
    employeeId: row.employeeId,
    leaveTypeId: row.leaveTypeId,
    startDate: formatDateColumn(row.startDate),
    endDate: formatDateColumn(row.endDate),
    startHalfDay: row.halfDayStart,
    endHalfDay: row.halfDayEnd,
    daysHalfUnits: halfUnitsFromDaysString(row.daysComputed),
    status: row.status as LeaveRequestDto["status"],
    requestedBy: row.requestedBy,
    approvers,
    currentApproverId: current,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    decisionNote: row.decisionNote,
    reason: row.reason ?? "",
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

export function toLeaveLedgerEntryDto(row: HrLeaveLedger): LeaveLedgerEntryDto {
  return {
    id: row.id,
    orgId: row.orgId,
    employeeId: row.employeeId,
    leaveTypeId: row.leaveTypeId,
    leaveRequestId: row.requestId,
    entryType: row.kind as LeaveLedgerEntryDto["entryType"],
    quantityHalfUnits: halfUnitsFromDaysString(row.days),
    reason: row.reason,
    effectiveDate: formatDateColumn(row.effectiveDate),
    period: row.period,
    idempotencyKey: row.idempotencyKey,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: null,
  }
}

/**
 * A computed balance (R1): the ledger sum, broken down by the
 * contracts formula — accruedHalfUnits = ACCRUAL + CARRY_OVER +
 * positive ADJUSTMENT, usedHalfUnits = abs(USAGE + EXPIRY + negative
 * ADJUSTMENT), balanceHalfUnits = accrued - used. The caller passes
 * the already-computed parts (see `computeBalance` in leave.rules.ts);
 * this mapper only shapes the DTO, with `asOfDate` the date the
 * balance was computed for.
 */
export function toLeaveBalanceDto(input: {
  employeeId: string
  leaveTypeId: string
  balanceHalfUnits: number
  accruedHalfUnits: number
  usedHalfUnits: number
  asOfDate: string
}): LeaveBalanceDto {
  return {
    employeeId: input.employeeId,
    leaveTypeId: input.leaveTypeId,
    balanceHalfUnits: input.balanceHalfUnits,
    accruedHalfUnits: input.accruedHalfUnits,
    usedHalfUnits: input.usedHalfUnits,
    asOfDate: input.asOfDate,
  }
}
