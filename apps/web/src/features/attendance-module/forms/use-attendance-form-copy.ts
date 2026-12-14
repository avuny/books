import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"

import { useAttendanceLabels } from "../lib/use-attendance-labels.js"
import type { AttendanceFormValidationStrings } from "./attendance-form-schema.js"
import type {
  AttendanceSelectFieldCopy,
  ClockInFormCopy,
  ClockOutFormCopy,
  CorrectionFormCopy,
  DecideCorrectionFormCopy,
  HolidayCalendarFormCopy,
  HolidayFormCopy,
  OvertimeRuleFormCopy,
  ShiftAssignmentFormCopy,
  ShiftFormCopy,
} from "./attendance-form-types.js"

function useStatusOptions(): AttendanceSelectFieldCopy["options"] {
  const { getStatusLabel } = useAttendanceLabels()
  return useMemo(
    () =>
      (["ACTIVE", "INACTIVE"] as const).map((value) => ({
        value,
        label: getStatusLabel(value),
      })),
    [getStatusLabel]
  )
}

function useDayTypeOptions(): AttendanceSelectFieldCopy["options"] {
  const { getDayTypeLabel } = useAttendanceLabels()
  return useMemo(
    () =>
      (["WORKDAY", "WEEKLY_OFF", "HOLIDAY"] as const).map((value) => ({
        value,
        label: getDayTypeLabel(value),
      })),
    [getDayTypeLabel]
  )
}

function useDecisionOptions(): AttendanceSelectFieldCopy["options"] {
  const { getCorrectionStatusLabel } = useAttendanceLabels()
  return useMemo(
    () =>
      (["APPROVED", "REJECTED"] as const).map((value) => ({
        value,
        label: getCorrectionStatusLabel(value),
      })),
    [getCorrectionStatusLabel]
  )
}

type FormMode = "create" | "update"

/** Validation messages from the attendance locale files, already translated. */
function attendanceValidationCopy(
  t: TFunction<"attendance">
): AttendanceFormValidationStrings {
  return {
    invalidId: t("validation.invalidId"),
    invalidDate: t("validation.invalidDate"),
    invalidTime: t("validation.invalidTime"),
    invalidDatetime: t("validation.invalidDatetime"),
    weeklyOffDaysRepeat: t("validation.weeklyOffDaysRepeat"),
    proposedValueRequired: t("validation.proposedValueRequired"),
    textRequired: t("validation.textRequired"),
    codeTooLong: t("validation.codeTooLong"),
    nameTooLong: t("validation.nameTooLong"),
    textTooLong: t("validation.textTooLong"),
    invalidNumber: t("validation.invalidNumber"),
    notInteger: t("validation.notInteger"),
    numberTooSmall: t("validation.numberTooSmall"),
    minutesTooBig: t("validation.minutesTooBig"),
    weekdayTooBig: t("validation.weekdayTooBig"),
    weeklyOffDaysTooMany: t("validation.weeklyOffDaysTooMany"),
    multiplierTooSmall: t("validation.multiplierTooSmall"),
  }
}

/**
 * Localized copy for the shift create / update form. The `status`
 * field is only present on update (create always starts ACTIVE).
 */
export function useShiftFormCopy(mode: FormMode): ShiftFormCopy {
  const { t } = useTranslation("attendance")
  const statusOptions = useStatusOptions()
  // Memoized so the form's schema (built from copy.validation) is rebuilt
  // only when the language or mode changes, not on every render.
  return useMemo<ShiftFormCopy>(
    () => ({
      title: t(`shift.${mode}.title`),
      description: t(`shift.${mode}.description`),
      validation: attendanceValidationCopy(t),
      code: {
        label: t("fields.code.label"),
        placeholder: t("fields.code.label"),
        required: true,
      },
      nameEn: {
        label: t("fields.nameEn.label"),
        placeholder: t("fields.nameEn.label"),
        required: true,
      },
      nameAr: {
        label: t("fields.nameAr.label"),
        placeholder: t("fields.nameAr.label"),
        required: true,
      },
      startTime: {
        label: t("fields.startTime.label"),
        placeholder: t("fields.startTime.label"),
        required: true,
      },
      endTime: {
        label: t("fields.endTime.label"),
        placeholder: t("fields.endTime.label"),
        required: true,
      },
      breakMinutes: {
        label: t("fields.breakMinutes.label"),
        placeholder: t("fields.breakMinutes.label"),
      },
      graceMinutes: {
        label: t("fields.graceMinutes.label"),
        placeholder: t("fields.graceMinutes.label"),
      },
      crossesMidnight: {
        ...{
          label: t("fields.crossesMidnight.label"),
          placeholder: t("fields.crossesMidnight.label"),
          required: true,
        },
        options: [
          { value: "true", label: t("labels.yes") },
          { value: "false", label: t("labels.no") },
        ],
      },
      weeklyOffDays: {
        ...{
          label: t("fields.weeklyOffDays.label"),
          placeholder: t("fields.weeklyOffDays.label"),
        },
        // Weekday numbers, 0 = Sunday — the placeholder shows the format.
        placeholder: "5,6",
      },
      ...(mode === "update"
        ? {
            status: {
              ...{
                label: t("fields.status.label"),
                placeholder: t("fields.status.label"),
              },
              options: statusOptions,
            },
          }
        : null),
      submitLabel: t(`shift.${mode}.submitLabel`),
      submittingLabel: t(`shift.${mode}.submittingLabel`),
    }),
    [mode, statusOptions, t]
  )
}

export function useShiftAssignmentFormCopy(
  mode: FormMode
): ShiftAssignmentFormCopy {
  const { t } = useTranslation("attendance")
  // Memoized so the form's schema (built from copy.validation) is rebuilt
  // only when the language or mode changes, not on every render.
  return useMemo<ShiftAssignmentFormCopy>(
    () => ({
      title: t(`shiftAssignment.${mode}.title`),
      description: t(`shiftAssignment.${mode}.description`),
      validation: attendanceValidationCopy(t),
      employee: {
        label: t("fields.employee.label"),
        placeholder: t("fields.employee.label"),
        required: true,
      },
      shift: {
        label: t("fields.shift.label"),
        placeholder: t("fields.shift.label"),
        required: true,
      },
      effectiveFrom: {
        label: t("fields.effectiveFrom.label"),
        placeholder: t("fields.effectiveFrom.label"),
        required: true,
      },
      effectiveTo: {
        label: t("fields.effectiveTo.label"),
        placeholder: t("fields.effectiveTo.label"),
      },
      submitLabel: t(`shiftAssignment.${mode}.submitLabel`),
      submittingLabel: t(`shiftAssignment.${mode}.submittingLabel`),
    }),
    [mode, t]
  )
}

export function useClockInFormCopy(): ClockInFormCopy {
  const { t } = useTranslation("attendance")
  // Memoized so the form's schema (built from copy.validation) is rebuilt
  // only when the language or mode changes, not on every render.
  return useMemo<ClockInFormCopy>(
    () => ({
      title: t("record.clockIn.title"),
      description: t("record.clockIn.description"),
      validation: attendanceValidationCopy(t),
      employee: {
        label: t("fields.employee.label"),
        placeholder: t("fields.employee.label"),
        required: true,
      },
      workDate: {
        label: t("fields.workDate.label"),
        placeholder: t("fields.workDate.label"),
        required: true,
      },
      checkInAt: {
        label: t("fields.checkInAt.label"),
        placeholder: t("fields.checkInAt.label"),
        required: true,
      },
      submitLabel: t("record.clockIn.submitLabel"),
      submittingLabel: t("record.clockIn.submittingLabel"),
    }),
    [t]
  )
}

export function useClockOutFormCopy(): ClockOutFormCopy {
  const { t } = useTranslation("attendance")
  // Memoized so the form's schema (built from copy.validation) is rebuilt
  // only when the language or mode changes, not on every render.
  return useMemo<ClockOutFormCopy>(
    () => ({
      title: t("record.clockOut.title"),
      description: t("record.clockOut.description"),
      validation: attendanceValidationCopy(t),
      checkOutAt: {
        label: t("fields.checkOutAt.label"),
        placeholder: t("fields.checkOutAt.label"),
        required: true,
      },
      submitLabel: t("record.clockOut.submitLabel"),
      submittingLabel: t("record.clockOut.submittingLabel"),
    }),
    [t]
  )
}

export function useCorrectionFormCopy(): CorrectionFormCopy {
  const { t } = useTranslation("attendance")
  // Memoized so the form's schema (built from copy.validation) is rebuilt
  // only when the language or mode changes, not on every render.
  return useMemo<CorrectionFormCopy>(
    () => ({
      title: t("correction.create.title"),
      description: t("correction.create.description"),
      validation: attendanceValidationCopy(t),
      reason: {
        label: t("fields.reason.label"),
        placeholder: t("fields.reason.label"),
        required: true,
      },
      proposedCheckInAt: {
        label: t("fields.proposedCheckInAt.label"),
        placeholder: t("fields.proposedCheckInAt.label"),
      },
      proposedCheckOutAt: {
        label: t("fields.proposedCheckOutAt.label"),
        placeholder: t("fields.proposedCheckOutAt.label"),
      },
      proposedWorkDate: {
        label: t("fields.proposedWorkDate.label"),
        placeholder: t("fields.proposedWorkDate.label"),
      },
      submitLabel: t("correction.create.submitLabel"),
      submittingLabel: t("correction.create.submittingLabel"),
    }),
    [t]
  )
}

export function useDecideCorrectionFormCopy(): DecideCorrectionFormCopy {
  const { t } = useTranslation("attendance")
  const decisionOptions = useDecisionOptions()
  // Memoized so the form's schema (built from copy.validation) is rebuilt
  // only when the language or mode changes, not on every render.
  return useMemo<DecideCorrectionFormCopy>(
    () => ({
      title: t("correction.decide.title"),
      description: t("correction.decide.description"),
      validation: attendanceValidationCopy(t),
      decision: {
        ...{
          label: t("fields.decision.label"),
          placeholder: t("fields.decision.label"),
          required: true,
        },
        options: decisionOptions,
      },
      note: {
        label: t("fields.decisionNote.label"),
        placeholder: t("fields.decisionNote.label"),
      },
      submitLabel: t("correction.decide.submitLabel"),
      submittingLabel: t("correction.decide.submittingLabel"),
    }),
    [decisionOptions, t]
  )
}

/**
 * Localized copy for the holiday-calendar create / update form. The
 * `status` field is only present on update.
 */
export function useHolidayCalendarFormCopy(
  mode: FormMode
): HolidayCalendarFormCopy {
  const { t } = useTranslation("attendance")
  const statusOptions = useStatusOptions()
  // Memoized so the form's schema (built from copy.validation) is rebuilt
  // only when the language or mode changes, not on every render.
  return useMemo<HolidayCalendarFormCopy>(
    () => ({
      title: t(`holidayCalendar.${mode}.title`),
      description: t(`holidayCalendar.${mode}.description`),
      validation: attendanceValidationCopy(t),
      code: {
        label: t("fields.code.label"),
        placeholder: t("fields.code.label"),
        required: true,
      },
      nameEn: {
        label: t("fields.nameEn.label"),
        placeholder: t("fields.nameEn.label"),
        required: true,
      },
      nameAr: {
        label: t("fields.nameAr.label"),
        placeholder: t("fields.nameAr.label"),
        required: true,
      },
      branch: {
        label: t("fields.branch.label"),
        placeholder: t("fields.branch.label"),
      },
      ...(mode === "update"
        ? {
            status: {
              ...{
                label: t("fields.status.label"),
                placeholder: t("fields.status.label"),
              },
              options: statusOptions,
            },
          }
        : null),
      submitLabel: t(`holidayCalendar.${mode}.submitLabel`),
      submittingLabel: t(`holidayCalendar.${mode}.submittingLabel`),
    }),
    [mode, statusOptions, t]
  )
}

export function useHolidayFormCopy(mode: FormMode): HolidayFormCopy {
  const { t } = useTranslation("attendance")
  // Memoized so the form's schema (built from copy.validation) is rebuilt
  // only when the language or mode changes, not on every render.
  return useMemo<HolidayFormCopy>(
    () => ({
      title: t(`holiday.${mode}.title`),
      description: t(`holiday.${mode}.description`),
      validation: attendanceValidationCopy(t),
      calendar: {
        label: t("fields.calendar.label"),
        placeholder: t("fields.calendar.label"),
        required: true,
      },
      date: {
        label: t("fields.date.label"),
        placeholder: t("fields.date.label"),
        required: true,
      },
      nameEn: {
        label: t("fields.nameEn.label"),
        placeholder: t("fields.nameEn.label"),
        required: true,
      },
      nameAr: {
        label: t("fields.nameAr.label"),
        placeholder: t("fields.nameAr.label"),
        required: true,
      },
      paid: {
        ...{
          label: t("fields.paid.label"),
          placeholder: t("fields.paid.label"),
          required: true,
        },
        options: [
          { value: "true", label: t("labels.yes") },
          { value: "false", label: t("labels.no") },
        ],
      },
      submitLabel: t(`holiday.${mode}.submitLabel`),
      submittingLabel: t(`holiday.${mode}.submittingLabel`),
    }),
    [mode, t]
  )
}

export function useOvertimeRuleFormCopy(mode: FormMode): OvertimeRuleFormCopy {
  const { t } = useTranslation("attendance")
  const dayTypeOptions = useDayTypeOptions()
  // Memoized so the form's schema (built from copy.validation) is rebuilt
  // only when the language or mode changes, not on every render.
  return useMemo<OvertimeRuleFormCopy>(
    () => ({
      title: t(`overtimeRule.${mode}.title`),
      description: t(`overtimeRule.${mode}.description`),
      validation: attendanceValidationCopy(t),
      dayType: {
        ...{
          label: t("fields.dayType.label"),
          placeholder: t("fields.dayType.label"),
          required: true,
        },
        options: dayTypeOptions,
      },
      multiplier: {
        label: t("fields.multiplier.label"),
        placeholder: t("fields.multiplier.label"),
        required: true,
      },
      dailyCapMinutes: {
        label: t("fields.dailyCapMinutes.label"),
        placeholder: t("fields.dailyCapMinutes.label"),
      },
      monthlyCapMinutes: {
        label: t("fields.monthlyCapMinutes.label"),
        placeholder: t("fields.monthlyCapMinutes.label"),
      },
      effectiveFrom: {
        label: t("fields.effectiveFrom.label"),
        placeholder: t("fields.effectiveFrom.label"),
        required: true,
      },
      effectiveTo: {
        label: t("fields.effectiveTo.label"),
        placeholder: t("fields.effectiveTo.label"),
      },
      submitLabel: t(`overtimeRule.${mode}.submitLabel`),
      submittingLabel: t(`overtimeRule.${mode}.submittingLabel`),
    }),
    [dayTypeOptions, mode, t]
  )
}
