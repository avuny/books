// Copy shapes for the attendance forms. A copy hook returns one of these
// per form; the pure form components only know the shape, never i18n.

import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { AttendanceFormValidationStrings } from "./attendance-form-schema.js"

/** A select field: the label plus the value/label pairs it offers. */
export type AttendanceSelectFieldCopy = FieldCopy & {
  options: { value: string; label: string }[]
}

/** Shared copy for every attendance create / update form. */
export type AttendanceResourceFormCopy = {
  title: string
  description: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: AttendanceFormValidationStrings
  /** Client-supplied code (backend `Create*Schema` requires it). */
  code: FieldCopy
  /** Omitted on create; on update offers ACTIVE / INACTIVE. */
  status?: AttendanceSelectFieldCopy
  submitLabel: string
  submittingLabel: string
}

/** Bilingual name (shifts, holiday calendars and holidays keep it). */
export type BilingualNameFormCopy = AttendanceResourceFormCopy & {
  nameEn: FieldCopy
  nameAr: FieldCopy
}

export type ShiftFormCopy = BilingualNameFormCopy & {
  startTime: FieldCopy
  endTime: FieldCopy
  breakMinutes: FieldCopy
  graceMinutes: FieldCopy
  crossesMidnight: AttendanceSelectFieldCopy
  weeklyOffDays: FieldCopy
}

export type ShiftAssignmentFormCopy = {
  title: string
  description: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: AttendanceFormValidationStrings
  employee: FieldCopy
  shift: FieldCopy
  effectiveFrom: FieldCopy
  effectiveTo: FieldCopy
  submitLabel: string
  submittingLabel: string
}

export type ClockInFormCopy = {
  title: string
  description: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: AttendanceFormValidationStrings
  employee: FieldCopy
  workDate: FieldCopy
  checkInAt: FieldCopy
  submitLabel: string
  submittingLabel: string
}

export type ClockOutFormCopy = {
  title: string
  description: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: AttendanceFormValidationStrings
  checkOutAt: FieldCopy
  submitLabel: string
  submittingLabel: string
}

export type CorrectionFormCopy = {
  title: string
  description: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: AttendanceFormValidationStrings
  reason: FieldCopy
  proposedCheckInAt: FieldCopy
  proposedCheckOutAt: FieldCopy
  proposedWorkDate: FieldCopy
  submitLabel: string
  submittingLabel: string
}

export type DecideCorrectionFormCopy = {
  title: string
  description: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: AttendanceFormValidationStrings
  decision: AttendanceSelectFieldCopy
  note: FieldCopy
  submitLabel: string
  submittingLabel: string
}

export type HolidayCalendarFormCopy = BilingualNameFormCopy & {
  branch: FieldCopy
}

export type HolidayFormCopy = {
  title: string
  description: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: AttendanceFormValidationStrings
  calendar: FieldCopy
  date: FieldCopy
  nameEn: FieldCopy
  nameAr: FieldCopy
  paid: AttendanceSelectFieldCopy
  submitLabel: string
  submittingLabel: string
}

export type OvertimeRuleFormCopy = {
  title: string
  description: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: AttendanceFormValidationStrings
  dayType: AttendanceSelectFieldCopy
  multiplier: FieldCopy
  dailyCapMinutes: FieldCopy
  monthlyCapMinutes: FieldCopy
  effectiveFrom: FieldCopy
  effectiveTo: FieldCopy
  submitLabel: string
  submittingLabel: string
}
