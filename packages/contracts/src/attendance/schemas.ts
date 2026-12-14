import { z } from "@avuny/zod"
import {
  ATTENDANCE_CORRECTION_DECISIONS,
  ATTENDANCE_CORRECTION_REASON_MAX_LENGTH,
  ATTENDANCE_CORRECTION_REASON_MIN_LENGTH,
  ATTENDANCE_CORRECTION_STATUSES,
  ATTENDANCE_DAY_TYPES,
  ATTENDANCE_DECISION_NOTE_MAX_LENGTH,
  ATTENDANCE_DEFAULT_PAGE,
  ATTENDANCE_DEFAULT_PAGE_SIZE,
  ATTENDANCE_HOLIDAY_CALENDAR_CODE_MAX_LENGTH,
  ATTENDANCE_HOLIDAY_CALENDAR_CODE_MIN_LENGTH,
  ATTENDANCE_MAX_PAGE_SIZE,
  ATTENDANCE_MINUTES_MIN,
  ATTENDANCE_MINUTES_PER_DAY,
  ATTENDANCE_NAME_MAX_LENGTH,
  ATTENDANCE_NAME_MIN_LENGTH,
  ATTENDANCE_OPTION_DEFAULT_LIMIT,
  ATTENDANCE_OPTION_MAX_LIMIT,
  ATTENDANCE_OVERTIME_MULTIPLIER_MIN,
  ATTENDANCE_RECORD_STATUSES,
  ATTENDANCE_SEARCH_MAX_LENGTH,
  ATTENDANCE_SHIFT_CODE_MAX_LENGTH,
  ATTENDANCE_SHIFT_CODE_MIN_LENGTH,
  ATTENDANCE_SOURCES,
  ATTENDANCE_STATUSES,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const AttendanceRecordStatusSchema = z.enum(
  ATTENDANCE_RECORD_STATUSES,
)
export const AttendanceSourceSchema = z.enum(ATTENDANCE_SOURCES)
export const AttendanceCorrectionStatusSchema = z.enum(
  ATTENDANCE_CORRECTION_STATUSES,
)
export const AttendanceCorrectionDecisionSchema = z.enum(
  ATTENDANCE_CORRECTION_DECISIONS,
)
export const AttendanceStatusSchema = z.enum(ATTENDANCE_STATUSES)
export const AttendanceDayTypeSchema = z.enum(ATTENDANCE_DAY_TYPES)

const isIsoDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

/**
 * Business-day date (YYYY-MM-DD, H3: dates use the organization time
 * zone, never UTC). One shape for every attendance date field — never
 * defined twice (employee precedent).
 */
export const AttendanceDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })
  .refine(isIsoDate, { message: "Date must be a valid date" })

/** Time of day (HH:mm, 24-hour clock) for shift start / end times. */
export const AttendanceTimeOfDaySchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { message: "Time must be HH:mm" })

const AttendanceCodeSchema = (min: number, max: number) =>
  z.string().trim().min(min).max(max)

const AttendanceNameSchema = z
  .string()
  .trim()
  .min(ATTENDANCE_NAME_MIN_LENGTH)
  .max(ATTENDANCE_NAME_MAX_LENGTH)

const AttendanceMinutesSchema = z
  .number()
  .int()
  .min(ATTENDANCE_MINUTES_MIN)
  .max(ATTENDANCE_MINUTES_PER_DAY)

/** Weekly off days as weekday numbers (0 = Sunday … 6 = Saturday). */
const AttendanceWeeklyOffDaysSchema = z
  .array(z.number().int().min(0).max(6))
  .max(7)
  .refine((days) => new Set(days).size === days.length, {
    message: "Weekly off days must not repeat",
  })

const ListQueryBase = {
  page: z.coerce.number().int().min(1).default(ATTENDANCE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ATTENDANCE_MAX_PAGE_SIZE)
    .default(ATTENDANCE_DEFAULT_PAGE_SIZE),
  // No `.transform()` here: a transform after `.optional()` makes the
  // key REQUIRED in the inferred output type (employee precedent). Empty
  // strings are normalized downstream: the service passes
  // `query.search || undefined` and the repository treats a falsy
  // search as no filter.
  search: z.string().trim().max(ATTENDANCE_SEARCH_MAX_LENGTH).optional(),
}

const OptionsQueryBase = {
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(ATTENDANCE_OPTION_MAX_LIMIT)
    .default(ATTENDANCE_OPTION_DEFAULT_LIMIT),
  cursor: z.string().optional(),
  search: z.string().trim().max(ATTENDANCE_SEARCH_MAX_LENGTH).optional(),
}

/* ================= shift ================= */

/**
 * CreateShiftSchema — POST body (attendance SPEC §3).
 * The code is client-supplied, unique per organization (duplicate codes
 * are refused with HR_SHIFT_CODE_CONFLICT, 409 — org-structure
 * precedent). Initial status is always ACTIVE, set by the service,
 * never by the client. `endTime` at or before `startTime` means the
 * shift crosses midnight, so `crossesMidnight` must be true then.
 * `weeklyOffDays` are weekday numbers (0 = Sunday).
 */
export const CreateShiftSchema = z
  .object({
    code: AttendanceCodeSchema(
      ATTENDANCE_SHIFT_CODE_MIN_LENGTH,
      ATTENDANCE_SHIFT_CODE_MAX_LENGTH,
    ),
    nameEn: AttendanceNameSchema,
    nameAr: AttendanceNameSchema,
    startTime: AttendanceTimeOfDaySchema,
    endTime: AttendanceTimeOfDaySchema,
    breakMinutes: AttendanceMinutesSchema.default(0),
    graceMinutes: AttendanceMinutesSchema.default(0),
    crossesMidnight: z.boolean().default(false),
    weeklyOffDays: AttendanceWeeklyOffDaysSchema.default([]),
  })
  .superRefine((v, ctx) => {
    if (v.endTime <= v.startTime && !v.crossesMidnight) {
      ctx.addIssue({
        code: "custom",
        path: ["crossesMidnight"],
        message:
          "A shift ending at or before its start time crosses midnight",
      })
    }
  })
export type CreateShiftInput = z.infer<typeof CreateShiftSchema>

/**
 * UpdateShiftSchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 * The service validates the stored shift's times against
 * `crossesMidnight` after the patch (the schema cannot see the stored
 * values). A sent array replaces the stored set.
 */
export const UpdateShiftSchema = z
  .object({
    code: AttendanceCodeSchema(
      ATTENDANCE_SHIFT_CODE_MIN_LENGTH,
      ATTENDANCE_SHIFT_CODE_MAX_LENGTH,
    ).optional(),
    nameEn: AttendanceNameSchema.optional(),
    nameAr: AttendanceNameSchema.optional(),
    startTime: AttendanceTimeOfDaySchema.optional(),
    endTime: AttendanceTimeOfDaySchema.optional(),
    breakMinutes: AttendanceMinutesSchema.optional(),
    graceMinutes: AttendanceMinutesSchema.optional(),
    crossesMidnight: z.boolean().optional(),
    weeklyOffDays: AttendanceWeeklyOffDaysSchema.optional(),
    status: AttendanceStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateShiftInput = z.infer<typeof UpdateShiftSchema>

export const ShiftParamSchema = z.object({
  shiftId: z.string().uuid(),
})
export type ShiftParam = z.infer<typeof ShiftParamSchema>

export const ShiftOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  status: AttendanceStatusSchema.optional(),
})
export type ShiftOffsetListQuery = z.infer<typeof ShiftOffsetListQuerySchema>

/** Cursor-paginated `{ id, name }` options for reusable selectors (lead pattern). */
export const ShiftOptionsSchema = z.object({
  ...OptionsQueryBase,
  status: AttendanceStatusSchema.optional(),
})
export type ShiftOptionsQuery = z.infer<typeof ShiftOptionsSchema>

export const ShiftOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type ShiftOptionCursor = z.infer<typeof ShiftOptionCursorSchema>

export const ShiftDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  code: z
    .string()
    .min(ATTENDANCE_SHIFT_CODE_MIN_LENGTH)
    .max(ATTENDANCE_SHIFT_CODE_MAX_LENGTH),
  nameEn: z.string(),
  nameAr: z.string(),
  startTime: AttendanceTimeOfDaySchema,
  endTime: AttendanceTimeOfDaySchema,
  breakMinutes: z.number().int(),
  graceMinutes: z.number().int(),
  crossesMidnight: z.boolean(),
  weeklyOffDays: z.array(z.number().int()),
  status: AttendanceStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type ShiftDto = z.infer<typeof ShiftDtoSchema>

export const ShiftOffsetListResponseSchema = z.object({
  items: z.array(ShiftDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ShiftOffsetListResponse = z.infer<
  typeof ShiftOffsetListResponseSchema
>

export const ShiftOptionDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
})
export type ShiftOptionDto = z.infer<typeof ShiftOptionDtoSchema>

/** Soft-delete response: the id of the soft-deleted shift. */
export const DeleteShiftResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteShiftResponse = z.infer<typeof DeleteShiftResponseSchema>

/* ================= shift assignment ================= */

/**
 * CreateShiftAssignmentSchema — POST body (attendance SPEC §3).
 * `employeeId` / `shiftId` are soft references (plain uuid, no FK —
 * D-EMP-1): the employee and the shift must exist in this organization.
 * `effectiveTo` null means the assignment is open-ended. Overlapping
 * assignments for one employee are refused with
 * HR_SHIFT_ASSIGNMENT_OVERLAP, 409 (service rule).
 */
export const CreateShiftAssignmentSchema = z
  .object({
    employeeId: z.string().uuid(),
    shiftId: z.string().uuid(),
    effectiveFrom: AttendanceDateSchema,
    effectiveTo: AttendanceDateSchema.nullish(),
  })
  .refine(
    (v) => v.effectiveTo == null || v.effectiveTo >= v.effectiveFrom,
    { message: "Effective to must be on or after effective from" },
  )
export type CreateShiftAssignmentInput = z.infer<
  typeof CreateShiftAssignmentSchema
>

/**
 * UpdateShiftAssignmentSchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 * The service validates the stored assignment's effective range after
 * the patch (the schema cannot see the stored values).
 */
export const UpdateShiftAssignmentSchema = z
  .object({
    shiftId: z.string().uuid().optional(),
    effectiveFrom: AttendanceDateSchema.optional(),
    effectiveTo: AttendanceDateSchema.nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateShiftAssignmentInput = z.infer<
  typeof UpdateShiftAssignmentSchema
>

export const ShiftAssignmentParamSchema = z.object({
  assignmentId: z.string().uuid(),
})
export type ShiftAssignmentParam = z.infer<typeof ShiftAssignmentParamSchema>

export const ShiftAssignmentOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  employeeId: z.string().uuid().optional(),
  shiftId: z.string().uuid().optional(),
  effectiveOn: AttendanceDateSchema.optional(),
})
export type ShiftAssignmentOffsetListQuery = z.infer<
  typeof ShiftAssignmentOffsetListQuerySchema
>

export const ShiftAssignmentDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  employeeId: z.string().uuid(),
  shiftId: z.string().uuid(),
  effectiveFrom: AttendanceDateSchema,
  effectiveTo: AttendanceDateSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type ShiftAssignmentDto = z.infer<typeof ShiftAssignmentDtoSchema>

export const ShiftAssignmentOffsetListResponseSchema = z.object({
  items: z.array(ShiftAssignmentDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ShiftAssignmentOffsetListResponse = z.infer<
  typeof ShiftAssignmentOffsetListResponseSchema
>

/** Soft-delete response: the id of the soft-deleted assignment. */
export const DeleteShiftAssignmentResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteShiftAssignmentResponse = z.infer<
  typeof DeleteShiftAssignmentResponseSchema
>

/* ================= attendance record ================= */

/**
 * ClockInSchema — POST .../clock-in body (SPEC §4 R1, R5).
 * The work date follows the organization time zone (H3) and is supplied
 * by the client from the org-timezone date it clocked in on; the service
 * refuses a second open check-in for the same employee and work date
 * with HR_ATTENDANCE_ALREADY_CHECKED_IN, 409. `source` defaults to WEB:
 * the web client omits it, the mobile client sends MOBILE. MANUAL /
 * IMPORT rows are created by correction / import flows, never by
 * clock-in — no biometric device or GPS ingestion exists in v1 (D-HR-5).
 * Status is always OPEN at creation, set by the service.
 */
export const ClockInSchema = z.object({
  employeeId: z.string().uuid(),
  workDate: AttendanceDateSchema,
  checkInAt: z.string().datetime(),
  source: AttendanceSourceSchema.default("WEB"),
})
export type ClockInInput = z.infer<typeof ClockInSchema>

/**
 * ClockOutSchema — POST .../clock-out body (SPEC §4 R2).
 * Closing stores the computed fields on the record (late / early /
 * worked / overtime minutes, from the shift in force on the work date)
 * so later shift edits do not change history. A check-out at or before
 * the check-in is refused with
 * HR_ATTENDANCE_CHECK_OUT_BEFORE_CHECK_IN, 422 (service rule).
 */
export const ClockOutSchema = z.object({
  checkOutAt: z.string().datetime(),
})
export type ClockOutInput = z.infer<typeof ClockOutSchema>

export const AttendanceRecordParamSchema = z.object({
  recordId: z.string().uuid(),
})
export type AttendanceRecordParam = z.infer<
  typeof AttendanceRecordParamSchema
>

export const AttendanceRecordOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  employeeId: z.string().uuid().optional(),
  workDateFrom: AttendanceDateSchema.optional(),
  workDateTo: AttendanceDateSchema.optional(),
  status: AttendanceRecordStatusSchema.optional(),
  source: AttendanceSourceSchema.optional(),
})
export type AttendanceRecordOffsetListQuery = z.infer<
  typeof AttendanceRecordOffsetListQuerySchema
>

/**
 * AttendanceRecordDtoSchema — the stored record (SPEC §3). Computed
 * minutes are null while the record is OPEN and stored at close (R2).
 * `shiftId` is the shift in force on the work date, snapshotted at
 * close. Late / early / worked / overtime minutes are per-employee data
 * subject to scope (AC4): the service applies the scope filter, and
 * they are not sensitive fields under H7.
 */
export const AttendanceRecordDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  employeeId: z.string().uuid(),
  workDate: AttendanceDateSchema,
  checkInAt: z.string().datetime(),
  checkOutAt: z.string().datetime().nullable(),
  source: AttendanceSourceSchema,
  status: AttendanceRecordStatusSchema,
  shiftId: z.string().uuid().nullable(),
  lateMinutes: z.number().int().nullable(),
  earlyMinutes: z.number().int().nullable(),
  workedMinutes: z.number().int().nullable(),
  overtimeMinutes: z.number().int().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type AttendanceRecordDto = z.infer<typeof AttendanceRecordDtoSchema>

export const AttendanceRecordOffsetListResponseSchema = z.object({
  items: z.array(AttendanceRecordDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type AttendanceRecordOffsetListResponse = z.infer<
  typeof AttendanceRecordOffsetListResponseSchema
>

/* ================= attendance correction ================= */

/**
 * CreateAttendanceCorrectionSchema — POST body (SPEC §4 R3, H8, H12).
 * A correction changes a CLOSED record only, and only once approved;
 * the original values are kept on the record. At least one proposed
 * value must be sent. The requester is the caller (set by the service,
 * never by the client); approving one's own request is refused with
 * HR_ATTENDANCE_CORRECTION_SELF_APPROVAL.
 */
export const CreateAttendanceCorrectionSchema = z
  .object({
    recordId: z.string().uuid(),
    reason: z
      .string()
      .trim()
      .min(ATTENDANCE_CORRECTION_REASON_MIN_LENGTH)
      .max(ATTENDANCE_CORRECTION_REASON_MAX_LENGTH),
    proposedCheckInAt: z.string().datetime().nullish(),
    proposedCheckOutAt: z.string().datetime().nullish(),
    proposedWorkDate: AttendanceDateSchema.nullish(),
  })
  .refine(
    (v) =>
      v.proposedCheckInAt != null ||
      v.proposedCheckOutAt != null ||
      v.proposedWorkDate != null,
    { message: "Send at least one proposed value" },
  )
export type CreateAttendanceCorrectionInput = z.infer<
  typeof CreateAttendanceCorrectionSchema
>

/**
 * DecideAttendanceCorrectionSchema — POST .../decide body (SPEC §4 R3,
 * D-HR-6: overtime after the fact with manager approval). Approving
 * applies the proposed values to the record and moves it to CORRECTED
 * (event `hr_attendance.corrected`); rejecting leaves the record
 * untouched. A decided correction cannot be decided again
 * (HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED, 409).
 */
export const DecideAttendanceCorrectionSchema = z.object({
  decision: AttendanceCorrectionDecisionSchema,
  note: z
    .string()
    .trim()
    .max(ATTENDANCE_DECISION_NOTE_MAX_LENGTH)
    .nullish(),
})
export type DecideAttendanceCorrectionInput = z.infer<
  typeof DecideAttendanceCorrectionSchema
>

export const AttendanceCorrectionParamSchema = z.object({
  correctionId: z.string().uuid(),
})
export type AttendanceCorrectionParam = z.infer<
  typeof AttendanceCorrectionParamSchema
>

export const AttendanceCorrectionOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  recordId: z.string().uuid().optional(),
  status: AttendanceCorrectionStatusSchema.optional(),
})
export type AttendanceCorrectionOffsetListQuery = z.infer<
  typeof AttendanceCorrectionOffsetListQuerySchema
>

export const AttendanceCorrectionDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  recordId: z.string().uuid(),
  requestedBy: z.string().uuid(),
  reason: z.string(),
  proposedCheckInAt: z.string().datetime().nullable(),
  proposedCheckOutAt: z.string().datetime().nullable(),
  proposedWorkDate: AttendanceDateSchema.nullable(),
  status: AttendanceCorrectionStatusSchema,
  decidedBy: z.string().uuid().nullable(),
  decidedAt: z.string().datetime().nullable(),
  decisionNote: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type AttendanceCorrectionDto = z.infer<
  typeof AttendanceCorrectionDtoSchema
>

export const AttendanceCorrectionOffsetListResponseSchema = z.object({
  items: z.array(AttendanceCorrectionDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type AttendanceCorrectionOffsetListResponse = z.infer<
  typeof AttendanceCorrectionOffsetListResponseSchema
>

/** Decide response: the correction in its new decided state. */
export const DecideAttendanceCorrectionResponseSchema = z.object({
  correction: AttendanceCorrectionDtoSchema,
})
export type DecideAttendanceCorrectionResponse = z.infer<
  typeof DecideAttendanceCorrectionResponseSchema
>

/* ================= holiday calendar ================= */

/**
 * CreateHolidayCalendarSchema — POST body (attendance SPEC §3).
 * The code is client-supplied, unique per organization (duplicate codes
 * are refused with HR_HOLIDAY_CALENDAR_CODE_CONFLICT, 409 —
 * org-structure precedent). `branchId` null means the calendar applies
 * to the whole organization; set it to assign the calendar to one
 * branch. Initial status is always ACTIVE, set by the service, never by
 * the client.
 */
export const CreateHolidayCalendarSchema = z.object({
  code: AttendanceCodeSchema(
    ATTENDANCE_HOLIDAY_CALENDAR_CODE_MIN_LENGTH,
    ATTENDANCE_HOLIDAY_CALENDAR_CODE_MAX_LENGTH,
  ),
  nameEn: AttendanceNameSchema,
  nameAr: AttendanceNameSchema,
  branchId: z.string().uuid().nullish(),
})
export type CreateHolidayCalendarInput = z.infer<
  typeof CreateHolidayCalendarSchema
>

/**
 * UpdateHolidayCalendarSchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 */
export const UpdateHolidayCalendarSchema = z
  .object({
    code: AttendanceCodeSchema(
      ATTENDANCE_HOLIDAY_CALENDAR_CODE_MIN_LENGTH,
      ATTENDANCE_HOLIDAY_CALENDAR_CODE_MAX_LENGTH,
    ).optional(),
    nameEn: AttendanceNameSchema.optional(),
    nameAr: AttendanceNameSchema.optional(),
    branchId: z.string().uuid().nullable().optional(),
    status: AttendanceStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateHolidayCalendarInput = z.infer<
  typeof UpdateHolidayCalendarSchema
>

export const HolidayCalendarParamSchema = z.object({
  calendarId: z.string().uuid(),
})
export type HolidayCalendarParam = z.infer<typeof HolidayCalendarParamSchema>

export const HolidayCalendarOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  branchId: z.string().uuid().optional(),
  status: AttendanceStatusSchema.optional(),
})
export type HolidayCalendarOffsetListQuery = z.infer<
  typeof HolidayCalendarOffsetListQuerySchema
>

/** Cursor-paginated `{ id, name }` options for reusable selectors (lead pattern). */
export const HolidayCalendarOptionsSchema = z.object({
  ...OptionsQueryBase,
  status: AttendanceStatusSchema.optional(),
})
export type HolidayCalendarOptionsQuery = z.infer<
  typeof HolidayCalendarOptionsSchema
>

export const HolidayCalendarOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type HolidayCalendarOptionCursor = z.infer<
  typeof HolidayCalendarOptionCursorSchema
>

export const HolidayCalendarDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  code: z
    .string()
    .min(ATTENDANCE_HOLIDAY_CALENDAR_CODE_MIN_LENGTH)
    .max(ATTENDANCE_HOLIDAY_CALENDAR_CODE_MAX_LENGTH),
  nameEn: z.string(),
  nameAr: z.string(),
  branchId: z.string().uuid().nullable(),
  status: AttendanceStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type HolidayCalendarDto = z.infer<typeof HolidayCalendarDtoSchema>

export const HolidayCalendarOffsetListResponseSchema = z.object({
  items: z.array(HolidayCalendarDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type HolidayCalendarOffsetListResponse = z.infer<
  typeof HolidayCalendarOffsetListResponseSchema
>

export const HolidayCalendarOptionDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
})
export type HolidayCalendarOptionDto = z.infer<
  typeof HolidayCalendarOptionDtoSchema
>

/** Soft-delete response: the id of the soft-deleted calendar. */
export const DeleteHolidayCalendarResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteHolidayCalendarResponse = z.infer<
  typeof DeleteHolidayCalendarResponseSchema
>

/* ================= holiday ================= */

/**
 * CreateHolidaySchema — POST body (attendance SPEC §3).
 * One date per calendar: a second holiday on the same date in the same
 * calendar is refused with HR_HOLIDAY_DATE_CONFLICT, 409. `paid` marks
 * a paid holiday (leave / payroll read it through the shared holiday
 * function, R6).
 */
export const CreateHolidaySchema = z.object({
  calendarId: z.string().uuid(),
  date: AttendanceDateSchema,
  nameEn: AttendanceNameSchema,
  nameAr: AttendanceNameSchema,
  paid: z.boolean(),
})
export type CreateHolidayInput = z.infer<typeof CreateHolidaySchema>

/**
 * UpdateHolidaySchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 */
export const UpdateHolidaySchema = z
  .object({
    date: AttendanceDateSchema.optional(),
    nameEn: AttendanceNameSchema.optional(),
    nameAr: AttendanceNameSchema.optional(),
    paid: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateHolidayInput = z.infer<typeof UpdateHolidaySchema>

export const HolidayParamSchema = z.object({
  holidayId: z.string().uuid(),
})
export type HolidayParam = z.infer<typeof HolidayParamSchema>

export const HolidayOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  calendarId: z.string().uuid().optional(),
  dateFrom: AttendanceDateSchema.optional(),
  dateTo: AttendanceDateSchema.optional(),
  // No `paid` filter: `z.coerce.boolean()` turns the query string
  // "false" into true, and no boolean query-filter precedent exists in
  // employee / org-structure. Add it with the service when the list UI
  // needs it.
})
export type HolidayOffsetListQuery = z.infer<
  typeof HolidayOffsetListQuerySchema
>

export const HolidayDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  calendarId: z.string().uuid(),
  date: AttendanceDateSchema,
  nameEn: z.string(),
  nameAr: z.string(),
  paid: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type HolidayDto = z.infer<typeof HolidayDtoSchema>

export const HolidayOffsetListResponseSchema = z.object({
  items: z.array(HolidayDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type HolidayOffsetListResponse = z.infer<
  typeof HolidayOffsetListResponseSchema
>

/** Soft-delete response: the id of the soft-deleted holiday. */
export const DeleteHolidayResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteHolidayResponse = z.infer<typeof DeleteHolidayResponseSchema>

/* ================= overtime rule ================= */

/**
 * CreateOvertimeRuleSchema — POST body (SPEC §4 R4, H9).
 * Multipliers and caps are RULE DATA, not constants and not code: the
 * multiplier is a plain positive number supplied by the caller, the caps
 * are minutes (null = no cap), and the rule applies from
 * `effectiveFrom` (to `effectiveTo`, null = open-ended). No statutory
 * figure appears here or in any test used as truth. Overlapping rules
 * for one day type are refused with HR_OVERTIME_RULE_OVERLAP, 409
 * (service rule).
 */
export const CreateOvertimeRuleSchema = z
  .object({
    dayType: AttendanceDayTypeSchema,
    multiplier: z.number().gt(ATTENDANCE_OVERTIME_MULTIPLIER_MIN),
    dailyCapMinutes: z.number().int().min(ATTENDANCE_MINUTES_MIN).nullish(),
    monthlyCapMinutes: z
      .number()
      .int()
      .min(ATTENDANCE_MINUTES_MIN)
      .nullish(),
    effectiveFrom: AttendanceDateSchema,
    effectiveTo: AttendanceDateSchema.nullish(),
  })
  .refine(
    (v) => v.effectiveTo == null || v.effectiveTo >= v.effectiveFrom,
    { message: "Effective to must be on or after effective from" },
  )
export type CreateOvertimeRuleInput = z.infer<typeof CreateOvertimeRuleSchema>

/**
 * UpdateOvertimeRuleSchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 * The service validates the stored rule's effective range after the
 * patch (the schema cannot see the stored values).
 */
export const UpdateOvertimeRuleSchema = z
  .object({
    dayType: AttendanceDayTypeSchema.optional(),
    multiplier: z.number().gt(ATTENDANCE_OVERTIME_MULTIPLIER_MIN).optional(),
    dailyCapMinutes: z
      .number()
      .int()
      .min(ATTENDANCE_MINUTES_MIN)
      .nullable()
      .optional(),
    monthlyCapMinutes: z
      .number()
      .int()
      .min(ATTENDANCE_MINUTES_MIN)
      .nullable()
      .optional(),
    effectiveFrom: AttendanceDateSchema.optional(),
    effectiveTo: AttendanceDateSchema.nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateOvertimeRuleInput = z.infer<typeof UpdateOvertimeRuleSchema>

export const OvertimeRuleParamSchema = z.object({
  ruleId: z.string().uuid(),
})
export type OvertimeRuleParam = z.infer<typeof OvertimeRuleParamSchema>

export const OvertimeRuleOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  dayType: AttendanceDayTypeSchema.optional(),
  effectiveOn: AttendanceDateSchema.optional(),
})
export type OvertimeRuleOffsetListQuery = z.infer<
  typeof OvertimeRuleOffsetListQuerySchema
>

export const OvertimeRuleDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  dayType: AttendanceDayTypeSchema,
  multiplier: z.number(),
  dailyCapMinutes: z.number().int().nullable(),
  monthlyCapMinutes: z.number().int().nullable(),
  effectiveFrom: AttendanceDateSchema,
  effectiveTo: AttendanceDateSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type OvertimeRuleDto = z.infer<typeof OvertimeRuleDtoSchema>

export const OvertimeRuleOffsetListResponseSchema = z.object({
  items: z.array(OvertimeRuleDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type OvertimeRuleOffsetListResponse = z.infer<
  typeof OvertimeRuleOffsetListResponseSchema
>

/** Soft-delete response: the id of the soft-deleted rule. */
export const DeleteOvertimeRuleResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteOvertimeRuleResponse = z.infer<
  typeof DeleteOvertimeRuleResponseSchema
>
