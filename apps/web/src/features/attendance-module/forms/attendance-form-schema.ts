import { z } from "@avuny/zod"
import {
  ATTENDANCE_CORRECTION_REASON_MAX_LENGTH,
  ATTENDANCE_DECISION_NOTE_MAX_LENGTH,
  ATTENDANCE_HOLIDAY_CALENDAR_CODE_MAX_LENGTH,
  ATTENDANCE_HOLIDAY_CALENDAR_CODE_MIN_LENGTH,
  ATTENDANCE_MINUTES_PER_DAY,
  ATTENDANCE_NAME_MAX_LENGTH,
  ATTENDANCE_NAME_MIN_LENGTH,
  ATTENDANCE_OVERTIME_MULTIPLIER_MIN,
  ATTENDANCE_SHIFT_CODE_MAX_LENGTH,
  ATTENDANCE_SHIFT_CODE_MIN_LENGTH,
} from "@avuny/contracts/attendance"

import type {
  AttendanceCorrectionDecision,
  AttendanceDayType,
  AttendanceStatus,
  ClockInInput,
  ClockOutInput,
  CreateAttendanceCorrectionInput,
  CreateHolidayCalendarInput,
  CreateHolidayInput,
  CreateOvertimeRuleInput,
  CreateShiftAssignmentInput,
  CreateShiftInput,
  DecideAttendanceCorrectionInput,
  HolidayCalendarDto,
  HolidayDto,
  OvertimeRuleDto,
  ShiftAssignmentDto,
  ShiftDto,
  UpdateHolidayCalendarInput,
  UpdateHolidayInput,
  UpdateOvertimeRuleInput,
  UpdateShiftAssignmentInput,
  UpdateShiftInput,
} from "../types.js"

// Bounds mirror the contract limits (the contracts package is the source
// of truth). Text inputs are always strings, and a blank optional field
// means "not set" (sent as null, or omitted for the status, the id
// links and the shift minutes — the server defaults those to 0).
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Blank → null; a non-blank value must be a uuid. */
const optionalUuid = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .pipe(z.string().regex(UUID_PATTERN, "Invalid id").nullable())

/** A link the API requires: blank is a validation error, never null. */
const requiredUuid = z.string().trim().regex(UUID_PATTERN, "Invalid id")

/** Blank → null; a non-blank value must be a valid date (`YYYY-MM-DD`). */
const optionalDate = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .pipe(z.string().regex(DATE_PATTERN, "Invalid date").nullable())

/** A date the API requires: blank is a validation error, never null. */
const requiredDate = z.string().trim().regex(DATE_PATTERN, "Invalid date")

/** A time of day the API requires (`HH:mm`, 24-hour clock). */
const requiredTime = z.string().trim().regex(TIME_PATTERN, "Invalid time")

/**
 * An optional integer the form holds as text: blank means "not set"
 * (sent as null — the contract field is nullish).
 */
const optionalInt = (min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : Number(value)))
    .pipe(z.number().int().min(min).max(max).nullable())

/**
 * An optional integer the form holds as text: blank means "omit"
 * (the contract field has a server default — shift break / grace
 * minutes default to 0).
 */
const optionalIntOrOmit = (min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? undefined : Number(value)))
    .pipe(z.number().int().min(min).max(max).optional())

/**
 * A required decimal the form holds as text: blank or non-numeric is
 * a validation error, never 0.
 */
const requiredDecimal = (minExclusive: number) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? Number.NaN : Number(value)))
    .pipe(z.number().gt(minExclusive))

/** A boolean the form holds as a "true" / "false" select value. */
const booleanSelect = z
  .enum(["true", "false"])
  .transform((value) => value === "true")

/** A boolean select on update: blank means "unchanged". */
const optionalBooleanSelect = z
  .union([z.enum(["true", "false"]), z.literal("")])
  .optional()
  .transform((value) =>
    value === "" || value === undefined ? undefined : value === "true",
  )

/** A status the UI may set: ACTIVE / INACTIVE. Blank means "unchanged". */
const optionalStatus = z
  .union([z.enum(["ACTIVE", "INACTIVE"]), z.literal("")])
  .optional()
  .transform((value) =>
    value === "" || value === undefined ? undefined : value,
  )

/** Client-supplied shift code (backend `CreateShiftSchema` requires it). */
const shiftCode = z
  .string()
  .trim()
  .min(ATTENDANCE_SHIFT_CODE_MIN_LENGTH)
  .max(ATTENDANCE_SHIFT_CODE_MAX_LENGTH)

/** Client-supplied holiday-calendar code. */
const holidayCalendarCode = z
  .string()
  .trim()
  .min(ATTENDANCE_HOLIDAY_CALENDAR_CODE_MIN_LENGTH)
  .max(ATTENDANCE_HOLIDAY_CALENDAR_CODE_MAX_LENGTH)

const bilingualName = {
  nameEn: z
    .string()
    .trim()
    .min(ATTENDANCE_NAME_MIN_LENGTH)
    .max(ATTENDANCE_NAME_MAX_LENGTH),
  nameAr: z
    .string()
    .trim()
    .min(ATTENDANCE_NAME_MIN_LENGTH)
    .max(ATTENDANCE_NAME_MAX_LENGTH),
}

/**
 * Weekly off days as comma-separated weekday numbers ("0,5,6",
 * 0 = Sunday). Blank means "no weekly off days".
 */
const weekdaysText = z
  .string()
  .trim()
  .transform((value) => {
    if (value === "") return []
    return value.split(",").map((part) => Number(part.trim()))
  })
  .pipe(
    z
      .array(z.number().int().min(0).max(6))
      .max(7)
      .refine((days) => new Set(days).size === days.length, {
        message: "Weekly off days must not repeat",
      }),
  )

/**
 * Weekly off days on update: blank means "unchanged" (the stored set
 * stays), otherwise the sent list replaces it.
 */
const optionalWeekdaysText = z
  .string()
  .trim()
  .transform((value) => {
    if (value === "") return undefined
    return value.split(",").map((part) => Number(part.trim()))
  })
  .pipe(
    z
      .array(z.number().int().min(0).max(6))
      .max(7)
      .refine((days) => new Set(days).size === days.length, {
        message: "Weekly off days must not repeat",
      })
      .optional(),
  )

/** A datetime the form holds as a `datetime-local` input value. */
const optionalDatetimeLocal = z
  .string()
  .trim()
  .transform((value) => {
    if (value === "") return null
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : date.toISOString()
  })
  .pipe(z.string().datetime().nullable())

/* ---------------------------------- shift ---------------------------------- */

export const CreateShiftFormSchema = z.object({
  code: shiftCode,
  ...bilingualName,
  startTime: requiredTime,
  endTime: requiredTime,
  breakMinutes: optionalIntOrOmit(0, ATTENDANCE_MINUTES_PER_DAY),
  graceMinutes: optionalIntOrOmit(0, ATTENDANCE_MINUTES_PER_DAY),
  crossesMidnight: booleanSelect,
  weeklyOffDays: weekdaysText,
})

export const UpdateShiftFormSchema = z.object({
  code: shiftCode,
  ...bilingualName,
  startTime: requiredTime,
  endTime: requiredTime,
  breakMinutes: optionalIntOrOmit(0, ATTENDANCE_MINUTES_PER_DAY),
  graceMinutes: optionalIntOrOmit(0, ATTENDANCE_MINUTES_PER_DAY),
  crossesMidnight: optionalBooleanSelect,
  weeklyOffDays: optionalWeekdaysText,
  status: optionalStatus,
})

export type ShiftFormInput = z.input<typeof UpdateShiftFormSchema>
export type ShiftFormValues = z.output<typeof UpdateShiftFormSchema>

export function toCreateShiftInput(values: ShiftFormValues): CreateShiftInput {
  const { status: _status, ...create } = values
  return {
    ...create,
    // The update form leaves these optional (blank = unchanged); the
    // create contract requires them, with the same defaults the
    // contract declares (0 / false / []).
    breakMinutes: create.breakMinutes ?? 0,
    graceMinutes: create.graceMinutes ?? 0,
    crossesMidnight: create.crossesMidnight ?? false,
    weeklyOffDays: create.weeklyOffDays ?? [],
  }
}

export function toUpdateShiftInput(values: ShiftFormValues): UpdateShiftInput {
  return values
}

export function getCreateShiftDefaults(): ShiftFormInput {
  return {
    code: "",
    nameEn: "",
    nameAr: "",
    startTime: "08:00",
    endTime: "16:00",
    breakMinutes: "",
    graceMinutes: "",
    crossesMidnight: "false",
    weeklyOffDays: "",
  }
}

export function getUpdateShiftDefaults(shift: ShiftDto): ShiftFormInput {
  return {
    code: shift.code,
    nameEn: shift.nameEn,
    nameAr: shift.nameAr ?? "",
    startTime: shift.startTime,
    endTime: shift.endTime,
    breakMinutes:
      shift.breakMinutes == null ? "" : String(shift.breakMinutes),
    graceMinutes:
      shift.graceMinutes == null ? "" : String(shift.graceMinutes),
    crossesMidnight: shift.crossesMidnight ? "true" : "false",
    weeklyOffDays: shift.weeklyOffDays.join(","),
    status: shift.status,
  }
}

/* ---------------------------- shift assignment ----------------------------- */

/**
 * One schema for create and update. The employee cannot change on
 * update (contract `UpdateShiftAssignmentSchema` has no employeeId),
 * so the update form shows the employee picker disabled and the
 * container strips the field before sending.
 */
export const ShiftAssignmentFormSchema = z.object({
  employeeId: requiredUuid,
  shiftId: requiredUuid,
  effectiveFrom: requiredDate,
  effectiveTo: optionalDate,
})

export type ShiftAssignmentFormInput = z.input<
  typeof ShiftAssignmentFormSchema
>
export type ShiftAssignmentFormValues = z.output<
  typeof ShiftAssignmentFormSchema
>

export function toCreateShiftAssignmentInput(
  values: ShiftAssignmentFormValues,
): CreateShiftAssignmentInput {
  return values
}

export function toUpdateShiftAssignmentInput(
  values: ShiftAssignmentFormValues,
): UpdateShiftAssignmentInput {
  const { employeeId: _employeeId, ...update } = values
  return update
}

export function getCreateShiftAssignmentDefaults(): ShiftAssignmentFormInput {
  return { employeeId: "", shiftId: "", effectiveFrom: "", effectiveTo: "" }
}

export function getUpdateShiftAssignmentDefaults(
  assignment: ShiftAssignmentDto,
): ShiftAssignmentFormInput {
  return {
    employeeId: assignment.employeeId,
    shiftId: assignment.shiftId,
    effectiveFrom: assignment.effectiveFrom,
    effectiveTo: assignment.effectiveTo ?? "",
  }
}

/* ------------------------------- clock in/out ------------------------------ */

export const ClockInFormSchema = z.object({
  employeeId: requiredUuid,
  workDate: requiredDate,
  checkInAt: requiredTime,
})

export type ClockInFormInput = z.input<typeof ClockInFormSchema>
export type ClockInFormValues = z.output<typeof ClockInFormSchema>

export function toClockInInput(
  values: ClockInFormValues,
  toIso: (workDate: string, time: string) => string,
): ClockInInput {
  return {
    employeeId: values.employeeId,
    workDate: values.workDate,
    checkInAt: toIso(values.workDate, values.checkInAt),
    // The form does not collect a source: a clock-in from the web UI
    // is WEB (the contract defaults it to WEB too).
    source: "WEB",
  }
}

export const ClockOutFormSchema = z.object({
  checkOutAt: requiredTime,
})

export type ClockOutFormInput = z.input<typeof ClockOutFormSchema>
export type ClockOutFormValues = z.output<typeof ClockOutFormSchema>

export function toClockOutInput(
  values: ClockOutFormValues,
  workDate: string,
  toIso: (workDate: string, time: string) => string,
): ClockOutInput {
  return { checkOutAt: toIso(workDate, values.checkOutAt) }
}

/* ------------------------------- correction -------------------------------- */

export const CreateCorrectionFormSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1)
      .max(ATTENDANCE_CORRECTION_REASON_MAX_LENGTH),
    proposedCheckInAt: optionalDatetimeLocal,
    proposedCheckOutAt: optionalDatetimeLocal,
    proposedWorkDate: optionalDate,
  })
  .refine(
    (v) =>
      v.proposedCheckInAt != null ||
      v.proposedCheckOutAt != null ||
      v.proposedWorkDate != null,
    { message: "Send at least one proposed value" },
  )

export type CorrectionFormInput = z.input<typeof CreateCorrectionFormSchema>
export type CorrectionFormValues = z.output<typeof CreateCorrectionFormSchema>

export function toCreateCorrectionInput(
  recordId: string,
  values: CorrectionFormValues,
): CreateAttendanceCorrectionInput {
  return { recordId, ...values }
}

export function getCreateCorrectionDefaults(): CorrectionFormInput {
  return {
    reason: "",
    proposedCheckInAt: "",
    proposedCheckOutAt: "",
    proposedWorkDate: "",
  }
}

export const DecideCorrectionFormSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  note: z
    .string()
    .trim()
    .max(ATTENDANCE_DECISION_NOTE_MAX_LENGTH)
    .transform((value) => (value === "" ? null : value)),
})

export type DecideCorrectionFormInput = z.input<
  typeof DecideCorrectionFormSchema
>
export type DecideCorrectionFormValues = z.output<
  typeof DecideCorrectionFormSchema
>

export function toDecideCorrectionInput(
  values: DecideCorrectionFormValues,
): DecideAttendanceCorrectionInput {
  return values
}

export function getDecideCorrectionDefaults(): DecideCorrectionFormInput {
  return { decision: "APPROVED", note: "" }
}

/* ---------------------------- holiday calendar ----------------------------- */

export const CreateHolidayCalendarFormSchema = z.object({
  code: holidayCalendarCode,
  ...bilingualName,
  branchId: optionalUuid,
})

export const UpdateHolidayCalendarFormSchema = z.object({
  code: holidayCalendarCode,
  ...bilingualName,
  branchId: optionalUuid,
  status: optionalStatus,
})

export type HolidayCalendarFormInput = z.input<
  typeof UpdateHolidayCalendarFormSchema
>
export type HolidayCalendarFormValues = z.output<
  typeof UpdateHolidayCalendarFormSchema
>

export function toCreateHolidayCalendarInput(
  values: HolidayCalendarFormValues,
): CreateHolidayCalendarInput {
  const { status: _status, ...create } = values
  return create
}

export function toUpdateHolidayCalendarInput(
  values: HolidayCalendarFormValues,
): UpdateHolidayCalendarInput {
  return values
}

export function getCreateHolidayCalendarDefaults(): HolidayCalendarFormInput {
  return { code: "", nameEn: "", nameAr: "", branchId: "" }
}

export function getUpdateHolidayCalendarDefaults(
  calendar: HolidayCalendarDto,
): HolidayCalendarFormInput {
  return {
    code: calendar.code,
    nameEn: calendar.nameEn,
    nameAr: calendar.nameAr ?? "",
    branchId: calendar.branchId ?? "",
    status: calendar.status,
  }
}

/* --------------------------------- holiday --------------------------------- */

/**
 * One schema for create and update. The calendar cannot change on
 * update (contract `UpdateHolidaySchema` has no calendarId), so the
 * update form shows the calendar picker disabled and the container
 * strips the field before sending.
 */
export const HolidayFormSchema = z.object({
  calendarId: requiredUuid,
  date: requiredDate,
  ...bilingualName,
  paid: booleanSelect,
})

export type HolidayFormInput = z.input<typeof HolidayFormSchema>
export type HolidayFormValues = z.output<typeof HolidayFormSchema>

export function toCreateHolidayInput(
  values: HolidayFormValues,
): CreateHolidayInput {
  return values
}

export function toUpdateHolidayInput(
  values: HolidayFormValues,
): UpdateHolidayInput {
  const { calendarId: _calendarId, ...update } = values
  return update
}

export function getCreateHolidayDefaults(): HolidayFormInput {
  return {
    calendarId: "",
    date: "",
    nameEn: "",
    nameAr: "",
    paid: "true",
  }
}

export function getUpdateHolidayDefaults(holiday: HolidayDto): HolidayFormInput {
  return {
    calendarId: holiday.calendarId,
    date: holiday.date,
    nameEn: holiday.nameEn,
    nameAr: holiday.nameAr ?? "",
    paid: holiday.paid ? "true" : "false",
  }
}

/* ------------------------------ overtime rule ------------------------------ */

export const CreateOvertimeRuleFormSchema = z.object({
  dayType: z.enum(["WORKDAY", "WEEKLY_OFF", "HOLIDAY"]),
  multiplier: requiredDecimal(ATTENDANCE_OVERTIME_MULTIPLIER_MIN),
  dailyCapMinutes: optionalInt(0, ATTENDANCE_MINUTES_PER_DAY),
  monthlyCapMinutes: optionalInt(0, ATTENDANCE_MINUTES_PER_DAY),
  effectiveFrom: requiredDate,
  effectiveTo: optionalDate,
})

export const UpdateOvertimeRuleFormSchema = CreateOvertimeRuleFormSchema

export type OvertimeRuleFormInput = z.input<
  typeof UpdateOvertimeRuleFormSchema
>
export type OvertimeRuleFormValues = z.output<
  typeof UpdateOvertimeRuleFormSchema
>

export function toCreateOvertimeRuleInput(
  values: OvertimeRuleFormValues,
): CreateOvertimeRuleInput {
  return values
}

export function toUpdateOvertimeRuleInput(
  values: OvertimeRuleFormValues,
): UpdateOvertimeRuleInput {
  return values
}

export function getCreateOvertimeRuleDefaults(): OvertimeRuleFormInput {
  return {
    dayType: "WORKDAY",
    multiplier: "",
    dailyCapMinutes: "",
    monthlyCapMinutes: "",
    effectiveFrom: "",
    effectiveTo: "",
  }
}

export function getUpdateOvertimeRuleDefaults(
  rule: OvertimeRuleDto,
): OvertimeRuleFormInput {
  return {
    dayType: rule.dayType,
    multiplier: String(rule.multiplier),
    dailyCapMinutes:
      rule.dailyCapMinutes == null ? "" : String(rule.dailyCapMinutes),
    monthlyCapMinutes:
      rule.monthlyCapMinutes == null ? "" : String(rule.monthlyCapMinutes),
    effectiveFrom: rule.effectiveFrom,
    effectiveTo: rule.effectiveTo ?? "",
  }
}

/** Status values the update forms offer. */
export type AttendanceFormStatus = AttendanceStatus

/** Day-type values the overtime-rule form offers. */
export type AttendanceFormDayType = AttendanceDayType

/** Decision values the decide-correction form offers. */
export type AttendanceFormDecision = AttendanceCorrectionDecision
