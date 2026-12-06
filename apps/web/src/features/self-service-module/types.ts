import type { EmployeeDto } from "@avuny/contracts/employee"
import type {
  CreateProfileChangeRequestInput,
  DecideProfileChangeRequestInput,
  MeAttendanceSectionDto,
  MeClockInInput,
  MeClockOutInput,
  MeCreateLeaveRequestInput,
  MeEmployeeSummaryDto,
  MeExpensesSectionDto,
  MeHomeDto,
  MeLeaveSectionDto,
  MeProfileDto,
  MeSectionKey,
  ProfileChangeField,
  ProfileChangeRequestDecision,
  ProfileChangeRequestDto,
  ProfileChangeRequestStatus,
} from "@avuny/contracts/self-service"
import type {
  AttendanceRecordDto,
  AttendanceRecordStatus,
} from "@avuny/contracts/attendance"
import type {
  ExpenseClaimDto,
  ExpenseClaimStatus,
  ExpenseEmployeeBalanceDto,
} from "@avuny/contracts/expenses"
import type {
  LeaveBalanceDto,
  LeaveRequestDto,
  LeaveRequestStatus,
  LeaveTypeDto,
} from "@avuny/contracts/leave"

// RECONCILED (Bot-007, web, 2026-12-05): every DTO name above is the
// real contracts export — `EmployeeDto` lives in `@avuny/contracts/employee`,
// the rest in `@avuny/contracts/self-service` (and owning-module) —
// contracts is the source of truth and the web never redefines a shape.
// The /me DTOs carry no sensitive fields (no national IDs, birth dates,
// salary or bank data) and no other employee's data (R4). The home
// summary is the employee DTO minus nationalId / birthDate (D-EMP-3);
// the profile is the full (masked) EmployeeDto from the owning service.

export type {
  AttendanceRecordDto,
  AttendanceRecordStatus,
  CreateProfileChangeRequestInput,
  DecideProfileChangeRequestInput,
  EmployeeDto,
  ExpenseClaimDto,
  ExpenseClaimStatus,
  ExpenseEmployeeBalanceDto,
  LeaveBalanceDto,
  LeaveRequestDto,
  LeaveRequestStatus,
  LeaveTypeDto,
  MeAttendanceSectionDto,
  MeClockInInput,
  MeClockOutInput,
  MeCreateLeaveRequestInput,
  MeEmployeeSummaryDto,
  MeExpensesSectionDto,
  MeHomeDto,
  MeLeaveSectionDto,
  MeProfileDto,
  MeSectionKey,
  ProfileChangeField,
  ProfileChangeRequestDecision,
  ProfileChangeRequestDto,
  ProfileChangeRequestStatus,
}

/** Which /me sections the home says are present (contracts `MeHomeDto.sections`). */
export type SelfServiceSectionKey = MeSectionKey

/**
 * What the signed-in user may do in /me; used ONLY to show/hide UI.
 * Permission keys follow the #471 registry entries (kebab-case
 * resources; `hasPermission` normalizes them to the registry's
 * snake_case). There is no `read_sensitive` key for self-service in
 * NAV.md, so `canReadSensitive` is always false: /me DTOs carry no
 * sensitive fields. Clock in/out run under the attendance module's
 * own create/update grants (owning service enforces them); leave
 * create runs under `create:hr_leave_request`.
 *
 * OPEN ITEM: the clock buttons are keyed on `create/update:hr_attendance`
 * while the server requires `request_change:hr-self` first (D-EMP-5) —
 * the server enforces; the UI only hides buttons. Kept as-is; see
 * `lib/self-service-permissions.ts`.
 */
export interface SelfServiceAbilities {
  canReadSelf: boolean
  canRequestChange: boolean
  canDecideChangeRequest: boolean
  canCreateLeaveRequest: boolean
  canClockIn: boolean
  canClockOut: boolean
  canReadSensitive: false
}

/**
 * Fields a member may ask HR to change (contracts
 * `SELF_SERVICE_PROFILE_CHANGE_FIELDS`, D-SS-6 — the list is a proposal
 * for Bot-001/Khaled to confirm).
 */
export const PROFILE_CHANGE_FIELDS: readonly ProfileChangeField[] = [
  "firstNameEn",
  "lastNameEn",
  "firstNameAr",
  "lastNameAr",
  "nationalId",
  "birthDate",
] as const

/** Lifecycle of a profile-change request (contracts `SELF_SERVICE_PROFILE_CHANGE_STATUSES`). */
export const PROFILE_CHANGE_REQUEST_STATUSES = [
  "DRAFT",
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const
