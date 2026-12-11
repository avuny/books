import { z } from "@avuny/zod"
import {
  SELF_SERVICE_DECISION_NOTE_MAX_LENGTH,
  SELF_SERVICE_DEFAULT_PAGE,
  SELF_SERVICE_DEFAULT_PAGE_SIZE,
  SELF_SERVICE_MAX_PAGE_SIZE,
  SELF_SERVICE_ME_SECTIONS,
  SELF_SERVICE_PROFILE_CHANGE_DECISIONS,
  SELF_SERVICE_PROFILE_CHANGE_FIELDS,
  SELF_SERVICE_PROFILE_CHANGE_STATUSES,
  SELF_SERVICE_PROPOSED_VALUE_MAX_LENGTH,
  SELF_SERVICE_PROPOSED_VALUE_MIN_LENGTH,
  SELF_SERVICE_SEARCH_MAX_LENGTH,
} from "./constants.js"
import { EmployeeDtoSchema } from "../employee/schemas.js"
import {
  LeaveBalanceOffsetListResponseSchema,
  LeaveDateSchema,
  LeaveRequestOffsetListResponseSchema,
} from "../leave/schemas.js"
import { LEAVE_REASON_MAX_LENGTH, LEAVE_REASON_MIN_LENGTH } from "../leave/constants.js"
import {
  AttendanceRecordDtoSchema,
  AttendanceRecordOffsetListResponseSchema,
  ClockInSchema,
  ClockOutSchema,
} from "../attendance/schemas.js"
import {
  ExpenseClaimOffsetListResponseSchema,
  ExpenseEmployeeBalanceDtoSchema,
} from "../expenses/schemas.js"

/* ---------- enums ---------- */

export const ProfileChangeRequestStatusSchema = z.enum(
  SELF_SERVICE_PROFILE_CHANGE_STATUSES,
)
export const ProfileChangeRequestDecisionSchema = z.enum(
  SELF_SERVICE_PROFILE_CHANGE_DECISIONS,
)
export const ProfileChangeFieldSchema = z.enum(
  SELF_SERVICE_PROFILE_CHANGE_FIELDS,
)
export const MeSectionKeySchema = z.enum(SELF_SERVICE_ME_SECTIONS)

const ListQueryBase = {
  page: z.coerce.number().int().min(1).default(SELF_SERVICE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(SELF_SERVICE_MAX_PAGE_SIZE)
    .default(SELF_SERVICE_DEFAULT_PAGE_SIZE),
  // No `.transform()` here: a transform after `.optional()` makes the
  // key REQUIRED in the inferred output type (employee precedent). Empty
  // strings are normalized downstream: the service passes
  // `query.search || undefined` and the repository treats a falsy
  // search as no filter.
  search: z.string().trim().max(SELF_SERVICE_SEARCH_MAX_LENGTH).optional(),
}

/* ================= /me home ================= */

/**
 * MeEmployeeSummaryDtoSchema — the linked employee as /me shows them.
 * Sensitive fields are omitted entirely, not merely masked (H7, the
 * EmployeeListItemDtoSchema precedent): `nationalId` and `birthDate`
 * never appear in a /me summary. The full profile (with D-EMP-3
 * masking) comes from GET /me/profile, which calls the employee
 * service's `get`.
 */
export const MeEmployeeSummaryDtoSchema = EmployeeDtoSchema.omit({
  nationalId: true,
  birthDate: true,
})
export type MeEmployeeSummaryDto = z.infer<typeof MeEmployeeSummaryDtoSchema>

/**
 * MeHomeDtoSchema — GET /me (self-service SPEC §4, D-SS-4). `linked`
 * is false when the member has no linked employee row: then
 * `employee` is null and `sections` is empty — a 200 empty state,
 * not an error (SPEC AC3). `sections` lists only the sections whose
 * owning module is effective (R2); a section whose owner is off is
 * absent, not errored. Payslips and documents never appear here in
 * v1 (D-SS-5).
 */
export const MeHomeDtoSchema = z.object({
  employee: MeEmployeeSummaryDtoSchema.nullable(),
  linked: z.boolean(),
  sections: z.array(MeSectionKeySchema),
})
export type MeHomeDto = z.infer<typeof MeHomeDtoSchema>

/* ================= /me sections (read-only, owning DTOs) ================= */

/**
 * MeLeaveSectionDtoSchema — GET /me/leave. The requests and balances
 * are the owning leave service's own list responses, called with the
 * linked employee id; nothing is redefined here (D-SS-3: the owning
 * service enforces its own read/list permission + own scope).
 */
export const MeLeaveSectionDtoSchema = z.object({
  employeeId: z.string().uuid(),
  requests: LeaveRequestOffsetListResponseSchema,
  balances: LeaveBalanceOffsetListResponseSchema,
})
export type MeLeaveSectionDto = z.infer<typeof MeLeaveSectionDtoSchema>

/**
 * MeAttendanceSectionDtoSchema — GET /me/attendance. `openRecord` is
 * the currently OPEN record, if any — it is what the clock-out
 * button acts on; null means the employee is not clocked in.
 */
export const MeAttendanceSectionDtoSchema = z.object({
  employeeId: z.string().uuid(),
  records: AttendanceRecordOffsetListResponseSchema,
  openRecord: AttendanceRecordDtoSchema.nullable(),
})
export type MeAttendanceSectionDto = z.infer<
  typeof MeAttendanceSectionDtoSchema
>

/**
 * MeExpensesSectionDtoSchema — GET /me/expenses. Claims are
 * read-only from /me (D-SS-5): filing a claim stays in the expenses
 * UI. The balance is the owning expenses service's derived balance
 * (computed at read time, nothing stored).
 */
export const MeExpensesSectionDtoSchema = z.object({
  employeeId: z.string().uuid(),
  claims: ExpenseClaimOffsetListResponseSchema,
  balance: ExpenseEmployeeBalanceDtoSchema,
})
export type MeExpensesSectionDto = z.infer<typeof MeExpensesSectionDtoSchema>

/**
 * MeProfileDtoSchema — GET /me/profile. The employee DTO is the
 * owning employee service's shape; the service masks `nationalId` /
 * `birthDate` without `read_sensitive:employee` (D-EMP-3). Own
 * salary / payslip data, when payroll lands, uses the own-record
 * permission, not `read_sensitive` (SPEC §4 R3).
 */
export const MeProfileDtoSchema = z.object({
  employee: EmployeeDtoSchema,
})
export type MeProfileDto = z.infer<typeof MeProfileDtoSchema>

/* ================= /me writes (thin delegation to owning services) ================= */

/**
 * MeCreateLeaveRequestSchema — POST /me/leave/requests body. Mirrors
 * the leave module's CreateLeaveRequestSchema minus `employeeId`:
 * the employee id comes only from the authenticated member link (R1),
 * never from the client. It is re-stated rather than `.omit()`-ed
 * because the owning schema carries a `.superRefine()` date-range
 * check, which `.omit()` cannot carry over; keep the two in sync
 * (same date rules, same half-day rules, same reason limits).
 */
export const MeCreateLeaveRequestSchema = z
  .object({
    leaveTypeId: z.string().uuid(),
    startDate: LeaveDateSchema,
    endDate: LeaveDateSchema,
    startHalfDay: z.boolean().default(false),
    endHalfDay: z.boolean().default(false),
    reason: z
      .string()
      .trim()
      .min(LEAVE_REASON_MIN_LENGTH)
      .max(LEAVE_REASON_MAX_LENGTH),
  })
  .superRefine((v, ctx) => {
    if (v.endDate < v.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date must be on or after start date",
      })
    }
    if (
      v.startDate !== v.endDate &&
      (v.startHalfDay || v.endHalfDay)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["startHalfDay"],
        message: "Half-day flags apply only to a single-day request",
      })
    }
    if (v.startHalfDay && v.endHalfDay && v.startDate === v.endDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endHalfDay"],
        message: "A single day cannot be two half days",
      })
    }
  })
export type MeCreateLeaveRequestInput = z.infer<
  typeof MeCreateLeaveRequestSchema
>

/**
 * MeClockInSchema — POST /me/attendance/clock-in body. The owning
 * attendance ClockInSchema minus `employeeId`, which the service sets
 * from the member link (R1). ClockInSchema is a plain object, so
 * `.omit()` carries it over exactly.
 */
export const MeClockInSchema = ClockInSchema.omit({ employeeId: true })
export type MeClockInInput = z.infer<typeof MeClockInSchema>

/** MeClockOutSchema — POST /me/attendance/clock-out body (no employee id in the owning schema). */
export const MeClockOutSchema = ClockOutSchema
export type MeClockOutInput = z.infer<typeof MeClockOutSchema>

/* ================= profile-change request ================= */

/**
 * CreateProfileChangeRequestSchema — POST /me/profile-change-requests
 * body (SPEC §3, §4 AC4). A filed request starts PENDING (set by the
 * service, never by the client): it is already awaiting an HR
 * decision. `proposedValue` is a plain string; the service validates
 * it against the named `field` (e.g. a `birthDate` proposal must be a
 * YYYY-MM-DD date, a name proposal must fit the employee name
 * limits). A proposal for a sensitive field (`nationalId`,
 * `birthDate`) is stored, but masked without `read_sensitive` and
 * never put in activity-log metadata (H7).
 */
export const CreateProfileChangeRequestSchema = z.object({
  field: ProfileChangeFieldSchema,
  proposedValue: z
    .string()
    .trim()
    .min(SELF_SERVICE_PROPOSED_VALUE_MIN_LENGTH)
    .max(SELF_SERVICE_PROPOSED_VALUE_MAX_LENGTH),
})
export type CreateProfileChangeRequestInput = z.infer<
  typeof CreateProfileChangeRequestSchema
>

/**
 * DecideProfileChangeRequestSchema — POST
 * .../profile-change-requests/{id}/decide body (SPEC §4 AC4, H12).
 * Approving moves the request to APPROVED (event
 * `hr_self.change_decided`); rejecting moves it to REJECTED (same
 * event — the registry carries one `decide` action, D-SS-1). A
 * decided request cannot be decided again
 * (HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED, 409), and the
 * requester cannot decide their own request
 * (HR_SELF_SELF_DECISION, 403).
 */
export const DecideProfileChangeRequestSchema = z.object({
  decision: ProfileChangeRequestDecisionSchema,
  note: z
    .string()
    .trim()
    .max(SELF_SERVICE_DECISION_NOTE_MAX_LENGTH)
    .nullish(),
})
export type DecideProfileChangeRequestInput = z.infer<
  typeof DecideProfileChangeRequestSchema
>

export const ProfileChangeRequestParamSchema = z.object({
  profileChangeRequestId: z.string().uuid(),
})
export type ProfileChangeRequestParam = z.infer<
  typeof ProfileChangeRequestParamSchema
>

export const ProfileChangeRequestOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  status: ProfileChangeRequestStatusSchema.optional(),
  field: ProfileChangeFieldSchema.optional(),
})
export type ProfileChangeRequestOffsetListQuery = z.infer<
  typeof ProfileChangeRequestOffsetListQuerySchema
>

/**
 * ProfileChangeRequestDtoSchema — the stored request (self-service
 * SPEC §3). `requestedBy` is the filing member, set by the service,
 * never by the client. `decidedBy` / `decidedAt` / `decisionNote`
 * are null until the request is decided. `proposedValue` carries
 * the proposal, masked to null when `field` is `nationalId` or
 * `birthDate` and the caller is neither the requester nor a
 * `read_sensitive:employee` holder (H7, D-SEC-5/G2); it never
 * appears in activity-log metadata.
 *
 * `requestedByName` / `decidedByName` are the display names the UI
 * shows instead of the member UUIDs (#835, Bot-001 inspection): the
 * linked employee's `{firstNameEn} {lastNameEn}` (the /me display
 * convention — the home view shows the English name in both locales),
 * resolved by the service from the member link at read time, never
 * stored. Null when the member has no linked employee (an HR decider
 * need not be an employee); the UI shows an em dash then, never a UUID.
 */
export const ProfileChangeRequestDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  employeeId: z.string().uuid(),
  field: ProfileChangeFieldSchema,
  proposedValue: z.string().nullable(),
  status: ProfileChangeRequestStatusSchema,
  requestedBy: z.string().uuid(),
  requestedByName: z.string().nullable(),
  decidedBy: z.string().uuid().nullable(),
  decidedByName: z.string().nullable(),
  decidedAt: z.string().datetime().nullable(),
  decisionNote: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type ProfileChangeRequestDto = z.infer<
  typeof ProfileChangeRequestDtoSchema
>

export const ProfileChangeRequestOffsetListResponseSchema = z.object({
  items: z.array(ProfileChangeRequestDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ProfileChangeRequestOffsetListResponse = z.infer<
  typeof ProfileChangeRequestOffsetListResponseSchema
>

/** Decide response: the request in its new state. */
export const DecideProfileChangeRequestResponseSchema = z.object({
  request: ProfileChangeRequestDtoSchema,
})
export type DecideProfileChangeRequestResponse = z.infer<
  typeof DecideProfileChangeRequestResponseSchema
>
