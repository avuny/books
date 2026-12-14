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

/**
 * Already-translated validation messages for the attendance forms, built
 * by the containers from the `attendance` namespace (`copy.validation.*`)
 * and passed in here. The schemas take only strings: no `t()`, no locale
 * branch, and no code naming any locale.
 *
 * English values are byte-identical to what the forms showed before this
 * change (explicit literals, and zod's own defaults for the length,
 * number and datetime checks); only the Arabic values are new.
 * Deliberately without explicit messages: the enum defaults
 * (boolean/status/day-type/decision selects — fixed options with valid
 * defaults) and `invalid_type` for string fields (react-hook-form only
 * writes strings for text inputs), so those issues cannot surface in the
 * app. A non-numeric entry in a numeric text input does surface, as NaN,
 * so `invalidNumber` is wired on every piped number schema.
 */
export type AttendanceFormValidationStrings = {
  invalidId: string
  invalidDate: string
  invalidTime: string
  invalidDatetime: string
  weeklyOffDaysRepeat: string
  proposedValueRequired: string
  textRequired: string
  codeTooLong: string
  nameTooLong: string
  textTooLong: string
  invalidNumber: string
  notInteger: string
  numberTooSmall: string
  minutesTooBig: string
  weekdayTooBig: string
  weeklyOffDaysTooMany: string
  multiplierTooSmall: string
}
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Blank → null; a non-blank value must be a uuid. */
const optionalUuid = (validation: AttendanceFormValidationStrings) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .pipe(z.string().regex(UUID_PATTERN, validation.invalidId).nullable())

/** A link the API requires: blank is a validation error, never null. */
const requiredUuid = (validation: AttendanceFormValidationStrings) =>
  z.string().trim().regex(UUID_PATTERN, validation.invalidId)

/** Blank → null; a non-blank value must be a valid date (`YYYY-MM-DD`). */
const optionalDate = (validation: AttendanceFormValidationStrings) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .pipe(z.string().regex(DATE_PATTERN, validation.invalidDate).nullable())

/** A date the API requires: blank is a validation error, never null. */
const requiredDate = (validation: AttendanceFormValidationStrings) =>
  z.string().trim().regex(DATE_PATTERN, validation.invalidDate)

/** A time of day the API requires (`HH:mm`, 24-hour clock). */
const requiredTime = (validation: AttendanceFormValidationStrings) =>
  z.string().trim().regex(TIME_PATTERN, validation.invalidTime)

/**
 * An optional integer the form holds as text: blank means "not set"
 * (sent as null — the contract field is nullish).
 */
const optionalInt = (
  validation: AttendanceFormValidationStrings,
  min: number,
  max: number
) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : Number(value)))
    .pipe(
      z
        .number({ error: validation.invalidNumber })
        .int({ error: validation.notInteger })
        .min(min, { error: validation.numberTooSmall })
        .max(max, { error: validation.minutesTooBig })
        .nullable()
    )

/**
 * An optional integer the form holds as text: blank means "omit"
 * (the contract field has a server default — shift break / grace
 * minutes default to 0).
 */
const optionalIntOrOmit = (
  validation: AttendanceFormValidationStrings,
  min: number,
  max: number
) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? undefined : Number(value)))
    .pipe(
      z
        .number({ error: validation.invalidNumber })
        .int({ error: validation.notInteger })
        .min(min, { error: validation.numberTooSmall })
        .max(max, { error: validation.minutesTooBig })
        .optional()
    )

/**
 * A required decimal the form holds as text: blank or non-numeric is
 * a validation error, never 0.
 */
const requiredDecimal = (
  validation: AttendanceFormValidationStrings,
  minExclusive: number
) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? Number.NaN : Number(value)))
    .pipe(
      z
        .number({ error: validation.invalidNumber })
        .gt(minExclusive, { error: validation.multiplierTooSmall })
    )

/** A boolean the form holds as a "true" / "false" select value. */
const booleanSelect = z
  .enum(["true", "false"])
  .transform((value) => value === "true")

/** A boolean select on update: blank means "unchanged". */
const optionalBooleanSelect = z
  .union([z.enum(["true", "false"]), z.literal("")])
  .optional()
  .transform((value) =>
    value === "" || value === undefined ? undefined : value === "true"
  )

/** A status the UI may set: ACTIVE / INACTIVE. Blank means "unchanged". */
const optionalStatus = z
  .union([z.enum(["ACTIVE", "INACTIVE"]), z.literal("")])
  .optional()
  .transform((value) =>
    value === "" || value === undefined ? undefined : value
  )

/** Client-supplied shift code (backend `CreateShiftSchema` requires it). */
const shiftCode = (validation: AttendanceFormValidationStrings) =>
  z
    .string()
    .trim()
    .min(ATTENDANCE_SHIFT_CODE_MIN_LENGTH, { error: validation.textRequired })
    .max(ATTENDANCE_SHIFT_CODE_MAX_LENGTH, { error: validation.codeTooLong })

/** Client-supplied holiday-calendar code. */
const holidayCalendarCode = (validation: AttendanceFormValidationStrings) =>
  z
    .string()
    .trim()
    .min(ATTENDANCE_HOLIDAY_CALENDAR_CODE_MIN_LENGTH, {
      error: validation.textRequired,
    })
    .max(ATTENDANCE_HOLIDAY_CALENDAR_CODE_MAX_LENGTH, {
      error: validation.codeTooLong,
    })

const bilingualName = (validation: AttendanceFormValidationStrings) => ({
  nameEn: z
    .string()
    .trim()
    .min(ATTENDANCE_NAME_MIN_LENGTH, { error: validation.textRequired })
    .max(ATTENDANCE_NAME_MAX_LENGTH, { error: validation.nameTooLong }),
  nameAr: z
    .string()
    .trim()
    .min(ATTENDANCE_NAME_MIN_LENGTH, { error: validation.textRequired })
    .max(ATTENDANCE_NAME_MAX_LENGTH, { error: validation.nameTooLong }),
})

/**
 * Weekly off days as comma-separated weekday numbers ("0,5,6",
 * 0 = Sunday). Blank means "no weekly off days".
 */
const weekdaysText = (validation: AttendanceFormValidationStrings) =>
  z
    .string()
    .trim()
    .transform((value) => {
      if (value === "") return []
      return value.split(",").map((part) => Number(part.trim()))
    })
    .pipe(
      z
        .array(
          z
            .number({ error: validation.invalidNumber })
            .int({ error: validation.notInteger })
            .min(0, { error: validation.numberTooSmall })
            .max(6, { error: validation.weekdayTooBig })
        )
        .max(7, { error: validation.weeklyOffDaysTooMany })
        .refine((days) => new Set(days).size === days.length, {
          message: validation.weeklyOffDaysRepeat,
        })
    )

/**
 * Weekly off days on update: blank means "unchanged" (the stored set
 * stays), otherwise the sent list replaces it.
 */
const optionalWeekdaysText = (validation: AttendanceFormValidationStrings) =>
  z
    .string()
    .trim()
    .transform((value) => {
      if (value === "") return undefined
      return value.split(",").map((part) => Number(part.trim()))
    })
    .pipe(
      z
        .array(
          z
            .number({ error: validation.invalidNumber })
            .int({ error: validation.notInteger })
            .min(0, { error: validation.numberTooSmall })
            .max(6, { error: validation.weekdayTooBig })
        )
        .max(7, { error: validation.weeklyOffDaysTooMany })
        .refine((days) => new Set(days).size === days.length, {
          message: validation.weeklyOffDaysRepeat,
        })
        .optional()
    )

/** A datetime the form holds as a `datetime-local` input value. */
const optionalDatetimeLocal = (validation: AttendanceFormValidationStrings) =>
  z
    .string()
    .trim()
    .transform((value) => {
      if (value === "") return null
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? value : date.toISOString()
    })
    .pipe(z.string().datetime({ error: validation.invalidDatetime }).nullable())

/* ---------------------------------- shift ---------------------------------- */

export function createShiftFormSchema(
  validation: AttendanceFormValidationStrings
) {
  return z.object({
    code: shiftCode(validation),
    ...bilingualName(validation),
    startTime: requiredTime(validation),
    endTime: requiredTime(validation),
    breakMinutes: optionalIntOrOmit(validation, 0, ATTENDANCE_MINUTES_PER_DAY),
    graceMinutes: optionalIntOrOmit(validation, 0, ATTENDANCE_MINUTES_PER_DAY),
    crossesMidnight: booleanSelect,
    weeklyOffDays: weekdaysText(validation),
  })
}

export function updateShiftFormSchema(
  validation: AttendanceFormValidationStrings
) {
  return z.object({
    code: shiftCode(validation),
    ...bilingualName(validation),
    startTime: requiredTime(validation),
    endTime: requiredTime(validation),
    breakMinutes: optionalIntOrOmit(validation, 0, ATTENDANCE_MINUTES_PER_DAY),
    graceMinutes: optionalIntOrOmit(validation, 0, ATTENDANCE_MINUTES_PER_DAY),
    crossesMidnight: optionalBooleanSelect,
    weeklyOffDays: optionalWeekdaysText(validation),
    status: optionalStatus,
  })
}

export type ShiftFormInput = z.input<ReturnType<typeof updateShiftFormSchema>>
export type ShiftFormValues = z.output<ReturnType<typeof updateShiftFormSchema>>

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
    breakMinutes: shift.breakMinutes == null ? "" : String(shift.breakMinutes),
    graceMinutes: shift.graceMinutes == null ? "" : String(shift.graceMinutes),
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
export function shiftAssignmentFormSchema(
  validation: AttendanceFormValidationStrings
) {
  return z.object({
    employeeId: requiredUuid(validation),
    shiftId: requiredUuid(validation),
    effectiveFrom: requiredDate(validation),
    effectiveTo: optionalDate(validation),
  })
}

export type ShiftAssignmentFormInput = z.input<
  ReturnType<typeof shiftAssignmentFormSchema>
>
export type ShiftAssignmentFormValues = z.output<
  ReturnType<typeof shiftAssignmentFormSchema>
>

export function toCreateShiftAssignmentInput(
  values: ShiftAssignmentFormValues
): CreateShiftAssignmentInput {
  return values
}

export function toUpdateShiftAssignmentInput(
  values: ShiftAssignmentFormValues
): UpdateShiftAssignmentInput {
  const { employeeId: _employeeId, ...update } = values
  return update
}

export function getCreateShiftAssignmentDefaults(): ShiftAssignmentFormInput {
  return { employeeId: "", shiftId: "", effectiveFrom: "", effectiveTo: "" }
}

export function getUpdateShiftAssignmentDefaults(
  assignment: ShiftAssignmentDto
): ShiftAssignmentFormInput {
  return {
    employeeId: assignment.employeeId,
    shiftId: assignment.shiftId,
    effectiveFrom: assignment.effectiveFrom,
    effectiveTo: assignment.effectiveTo ?? "",
  }
}

/* ------------------------------- clock in/out ------------------------------ */

export function clockInFormSchema(validation: AttendanceFormValidationStrings) {
  return z.object({
    employeeId: requiredUuid(validation),
    workDate: requiredDate(validation),
    checkInAt: requiredTime(validation),
  })
}

export type ClockInFormInput = z.input<ReturnType<typeof clockInFormSchema>>
export type ClockInFormValues = z.output<ReturnType<typeof clockInFormSchema>>

export function toClockInInput(
  values: ClockInFormValues,
  toIso: (workDate: string, time: string) => string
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

export function clockOutFormSchema(
  validation: AttendanceFormValidationStrings
) {
  return z.object({
    checkOutAt: requiredTime(validation),
  })
}

export type ClockOutFormInput = z.input<ReturnType<typeof clockOutFormSchema>>
export type ClockOutFormValues = z.output<ReturnType<typeof clockOutFormSchema>>

export function toClockOutInput(
  values: ClockOutFormValues,
  workDate: string,
  toIso: (workDate: string, time: string) => string
): ClockOutInput {
  return { checkOutAt: toIso(workDate, values.checkOutAt) }
}

/* ------------------------------- correction -------------------------------- */

export function createCorrectionFormSchema(
  validation: AttendanceFormValidationStrings
) {
  return z
    .object({
      reason: z
        .string()
        .trim()
        .min(1, { error: validation.textRequired })
        .max(ATTENDANCE_CORRECTION_REASON_MAX_LENGTH, {
          error: validation.textTooLong,
        }),
      proposedCheckInAt: optionalDatetimeLocal(validation),
      proposedCheckOutAt: optionalDatetimeLocal(validation),
      proposedWorkDate: optionalDate(validation),
    })
    .refine(
      (v) =>
        v.proposedCheckInAt != null ||
        v.proposedCheckOutAt != null ||
        v.proposedWorkDate != null,
      { message: validation.proposedValueRequired }
    )
}

export type CorrectionFormInput = z.input<
  ReturnType<typeof createCorrectionFormSchema>
>
export type CorrectionFormValues = z.output<
  ReturnType<typeof createCorrectionFormSchema>
>

export function toCreateCorrectionInput(
  recordId: string,
  values: CorrectionFormValues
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

export function decideCorrectionFormSchema(
  validation: AttendanceFormValidationStrings
) {
  return z.object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    note: z
      .string()
      .trim()
      .max(ATTENDANCE_DECISION_NOTE_MAX_LENGTH, {
        error: validation.textTooLong,
      })
      .transform((value) => (value === "" ? null : value)),
  })
}

export type DecideCorrectionFormInput = z.input<
  ReturnType<typeof decideCorrectionFormSchema>
>
export type DecideCorrectionFormValues = z.output<
  ReturnType<typeof decideCorrectionFormSchema>
>

export function toDecideCorrectionInput(
  values: DecideCorrectionFormValues
): DecideAttendanceCorrectionInput {
  return values
}

export function getDecideCorrectionDefaults(): DecideCorrectionFormInput {
  return { decision: "APPROVED", note: "" }
}

/* ---------------------------- holiday calendar ----------------------------- */

export function createHolidayCalendarFormSchema(
  validation: AttendanceFormValidationStrings
) {
  return z.object({
    code: holidayCalendarCode(validation),
    ...bilingualName(validation),
    branchId: optionalUuid(validation),
  })
}

export function updateHolidayCalendarFormSchema(
  validation: AttendanceFormValidationStrings
) {
  return z.object({
    code: holidayCalendarCode(validation),
    ...bilingualName(validation),
    branchId: optionalUuid(validation),
    status: optionalStatus,
  })
}

export type HolidayCalendarFormInput = z.input<
  ReturnType<typeof updateHolidayCalendarFormSchema>
>
export type HolidayCalendarFormValues = z.output<
  ReturnType<typeof updateHolidayCalendarFormSchema>
>

export function toCreateHolidayCalendarInput(
  values: HolidayCalendarFormValues
): CreateHolidayCalendarInput {
  const { status: _status, ...create } = values
  return create
}

export function toUpdateHolidayCalendarInput(
  values: HolidayCalendarFormValues
): UpdateHolidayCalendarInput {
  return values
}

export function getCreateHolidayCalendarDefaults(): HolidayCalendarFormInput {
  return { code: "", nameEn: "", nameAr: "", branchId: "" }
}

export function getUpdateHolidayCalendarDefaults(
  calendar: HolidayCalendarDto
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
export function holidayFormSchema(validation: AttendanceFormValidationStrings) {
  return z.object({
    calendarId: requiredUuid(validation),
    date: requiredDate(validation),
    ...bilingualName(validation),
    paid: booleanSelect,
  })
}

export type HolidayFormInput = z.input<ReturnType<typeof holidayFormSchema>>
export type HolidayFormValues = z.output<ReturnType<typeof holidayFormSchema>>

export function toCreateHolidayInput(
  values: HolidayFormValues
): CreateHolidayInput {
  return values
}

export function toUpdateHolidayInput(
  values: HolidayFormValues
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

export function getUpdateHolidayDefaults(
  holiday: HolidayDto
): HolidayFormInput {
  return {
    calendarId: holiday.calendarId,
    date: holiday.date,
    nameEn: holiday.nameEn,
    nameAr: holiday.nameAr ?? "",
    paid: holiday.paid ? "true" : "false",
  }
}

/* ------------------------------ overtime rule ------------------------------ */

export function createOvertimeRuleFormSchema(
  validation: AttendanceFormValidationStrings
) {
  return z.object({
    dayType: z.enum(["WORKDAY", "WEEKLY_OFF", "HOLIDAY"]),
    multiplier: requiredDecimal(validation, ATTENDANCE_OVERTIME_MULTIPLIER_MIN),
    dailyCapMinutes: optionalInt(validation, 0, ATTENDANCE_MINUTES_PER_DAY),
    monthlyCapMinutes: optionalInt(validation, 0, ATTENDANCE_MINUTES_PER_DAY),
    effectiveFrom: requiredDate(validation),
    effectiveTo: optionalDate(validation),
  })
}

export function updateOvertimeRuleFormSchema(
  validation: AttendanceFormValidationStrings
) {
  return createOvertimeRuleFormSchema(validation)
}

export type OvertimeRuleFormInput = z.input<
  ReturnType<typeof updateOvertimeRuleFormSchema>
>
export type OvertimeRuleFormValues = z.output<
  ReturnType<typeof updateOvertimeRuleFormSchema>
>

export function toCreateOvertimeRuleInput(
  values: OvertimeRuleFormValues
): CreateOvertimeRuleInput {
  return values
}

export function toUpdateOvertimeRuleInput(
  values: OvertimeRuleFormValues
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
  rule: OvertimeRuleDto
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
