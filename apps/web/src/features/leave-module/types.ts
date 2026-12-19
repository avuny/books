import type {
  AdjustLeaveLedgerInput,
  AdjustLeaveLedgerResponse,
  CreateLeavePolicyInput,
  CreateLeaveRequestInput,
  CreateLeaveTypeInput,
  DecideLeaveRequestInput,
  DecideLeaveRequestResponse,
  LeaveBalanceDto,
  LeaveLedgerEntryDto,
  LeaveLedgerEntryType,
  LeavePolicyDto,
  LeaveRequestDto,
  LeaveRequestStatus,
  LeaveTypeDto,
  LeaveTypeOptionDto,
  LeaveTypeRestriction,
  LeaveTypeStatus,
  PreviewLeaveDayCountInput,
  PreviewLeaveDayCountResponse,
  RunLeaveAccrualInput,
  RunLeaveAccrualReason,
  RunLeaveAccrualResponse,
  UpdateLeavePolicyInput,
  UpdateLeaveRequestInput,
  UpdateLeaveTypeInput,
} from "@avuny/contracts/leave"
import { LEAVE_REQUEST_STATUSES } from "@avuny/contracts/leave"

export type {
  AdjustLeaveLedgerInput,
  AdjustLeaveLedgerResponse,
  CreateLeavePolicyInput,
  CreateLeaveRequestInput,
  CreateLeaveTypeInput,
  DecideLeaveRequestInput,
  DecideLeaveRequestResponse,
  LeaveBalanceDto,
  LeaveLedgerEntryDto,
  LeaveLedgerEntryType,
  LeavePolicyDto,
  LeaveRequestDto,
  LeaveRequestStatus,
  LeaveTypeDto,
  LeaveTypeOptionDto,
  LeaveTypeRestriction,
  LeaveTypeStatus,
  PreviewLeaveDayCountInput,
  PreviewLeaveDayCountResponse,
  RunLeaveAccrualInput,
  RunLeaveAccrualReason,
  RunLeaveAccrualResponse,
  UpdateLeavePolicyInput,
  UpdateLeaveRequestInput,
  UpdateLeaveTypeInput,
}
export { LEAVE_REQUEST_STATUSES }

// RECONCILED (Bot-007, 2026-12-03): every name above is the real
// `packages/contracts/src/leave` export — contracts is the source of
// truth and the web never redefines a shape. The server sends no
// denormalized employee / leave-type names: the feature resolves
// display names client-side (`useEmployeeNames` / `useLeaveTypeNames`
// in `leave-api.ts`). There is no leave-request delete (D-LVE-1),
// no separate approve/reject input (`DecideLeaveRequestInput` covers
// both), and no team-calendar DTO (the calendar is derived from
// `listLeaveRequests`).

// UI-only types live here, never in the contracts.

/** List tab scope: every request, or one status. */
export type LeaveRequestScope = "all" | LeaveRequestStatus

/**
 * What the signed-in user may do with leave; used ONLY to show/hide UI.
 * Permission keys follow `docs/modules/hr/NAV.md` §2. The leave module
 * has NO `read_sensitive` key in NAV.md, so `canReadSensitive` is always
 * false: leave DTOs carry no sensitive fields (no national IDs, no salary
 * data). A request's reason is visible only inside the caller's scope
 * (own / reports / all), which the server enforces.
 */
export interface LeaveAbilities {
  canListRequests: boolean
  canCreateRequest: boolean
  canReadRequest: boolean
  canUpdateRequest: boolean
  canApproveRequest: boolean
  canReadAllRequests: boolean
  canListTypes: boolean
  canCreateType: boolean
  canReadType: boolean
  canUpdateType: boolean
  canDeleteType: boolean
  canAdjustLedger: boolean
  canReadSensitive: false
}

/**
 * One day of the team calendar, derived client-side from APPROVED
 * leave requests (`useTeamCalendarQuery` in `leave-api.ts`): one entry
 * per working date of each approved request in the range. `halfDay`
 * is true when that date is a half day (start or end half-day flag).
 * `employeeName` is resolved client-side (`useEmployeeNames`); null
 * while the names page has not loaded.
 */
export interface TeamCalendarEntryDto {
  date: string
  employeeId: string
  employeeName: string | null
  leaveTypeId: string
  leaveRequestId: string
  status: LeaveRequestStatus
  halfDay: boolean
}
