import { useTranslation } from "react-i18next"

import { useAttendanceLabels } from "../lib/use-attendance-labels.js"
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

function field(t: (key: string) => string, key: string, required = false) {
  return {
    label: t(`fields.${key}.label`),
    placeholder: t(`fields.${key}.label`),
    ...(required ? { required: true } : null),
  }
}

function booleanOptions(t: (key: string) => string): { value: string; label: string }[] {
  return [
    { value: "true", label: t("labels.yes") },
    { value: "false", label: t("labels.no") },
  ]
}

function useStatusOptions(): AttendanceSelectFieldCopy["options"] {
  const { getStatusLabel } = useAttendanceLabels()
  return (["ACTIVE", "INACTIVE"] as const).map((value) => ({
    value,
    label: getStatusLabel(value),
  }))
}

function useDayTypeOptions(): AttendanceSelectFieldCopy["options"] {
  const { getDayTypeLabel } = useAttendanceLabels()
  return (["WORKDAY", "WEEKLY_OFF", "HOLIDAY"] as const).map((value) => ({
    value,
    label: getDayTypeLabel(value),
  }))
}

function useDecisionOptions(): AttendanceSelectFieldCopy["options"] {
  const { getCorrectionStatusLabel } = useAttendanceLabels()
  return (["APPROVED", "REJECTED"] as const).map((value) => ({
    value,
    label: getCorrectionStatusLabel(value),
  }))
}

type FormMode = "create" | "update"

/**
 * Localized copy for the shift create / update form. The `status`
 * field is only present on update (create always starts ACTIVE).
 */
export function useShiftFormCopy(mode: FormMode): ShiftFormCopy {
  const { t } = useTranslation("attendance")
  const statusOptions = useStatusOptions()
  return {
    title: t(`shift.${mode}.title`),
    description: t(`shift.${mode}.description`),
    code: field(t, "code", true),
    nameEn: field(t, "nameEn", true),
    nameAr: field(t, "nameAr", true),
    startTime: field(t, "startTime", true),
    endTime: field(t, "endTime", true),
    breakMinutes: field(t, "breakMinutes"),
    graceMinutes: field(t, "graceMinutes"),
    crossesMidnight: {
      ...field(t, "crossesMidnight", true),
      options: booleanOptions(t),
    },
    weeklyOffDays: {
      ...field(t, "weeklyOffDays"),
      // Weekday numbers, 0 = Sunday — the placeholder shows the format.
      placeholder: "5,6",
    },
    ...(mode === "update"
      ? { status: { ...field(t, "status"), options: statusOptions } }
      : null),
    submitLabel: t(`shift.${mode}.submitLabel`),
    submittingLabel: t(`shift.${mode}.submittingLabel`),
  }
}

export function useShiftAssignmentFormCopy(
  mode: FormMode,
): ShiftAssignmentFormCopy {
  const { t } = useTranslation("attendance")
  return {
    title: t(`shiftAssignment.${mode}.title`),
    description: t(`shiftAssignment.${mode}.description`),
    employee: field(t, "employee", true),
    shift: field(t, "shift", true),
    effectiveFrom: field(t, "effectiveFrom", true),
    effectiveTo: field(t, "effectiveTo"),
    submitLabel: t(`shiftAssignment.${mode}.submitLabel`),
    submittingLabel: t(`shiftAssignment.${mode}.submittingLabel`),
  }
}

export function useClockInFormCopy(): ClockInFormCopy {
  const { t } = useTranslation("attendance")
  return {
    title: t("record.clockIn.title"),
    description: t("record.clockIn.description"),
    employee: field(t, "employee", true),
    workDate: field(t, "workDate", true),
    checkInAt: field(t, "checkInAt", true),
    submitLabel: t("record.clockIn.submitLabel"),
    submittingLabel: t("record.clockIn.submittingLabel"),
  }
}

export function useClockOutFormCopy(): ClockOutFormCopy {
  const { t } = useTranslation("attendance")
  return {
    title: t("record.clockOut.title"),
    description: t("record.clockOut.description"),
    checkOutAt: field(t, "checkOutAt", true),
    submitLabel: t("record.clockOut.submitLabel"),
    submittingLabel: t("record.clockOut.submittingLabel"),
  }
}

export function useCorrectionFormCopy(): CorrectionFormCopy {
  const { t } = useTranslation("attendance")
  return {
    title: t("correction.create.title"),
    description: t("correction.create.description"),
    reason: field(t, "reason", true),
    proposedCheckInAt: field(t, "proposedCheckInAt"),
    proposedCheckOutAt: field(t, "proposedCheckOutAt"),
    proposedWorkDate: field(t, "proposedWorkDate"),
    submitLabel: t("correction.create.submitLabel"),
    submittingLabel: t("correction.create.submittingLabel"),
  }
}

export function useDecideCorrectionFormCopy(): DecideCorrectionFormCopy {
  const { t } = useTranslation("attendance")
  const decisionOptions = useDecisionOptions()
  return {
    title: t("correction.decide.title"),
    description: t("correction.decide.description"),
    decision: {
      ...field(t, "decision", true),
      options: decisionOptions,
    },
    note: field(t, "decisionNote"),
    submitLabel: t("correction.decide.submitLabel"),
    submittingLabel: t("correction.decide.submittingLabel"),
  }
}

/**
 * Localized copy for the holiday-calendar create / update form. The
 * `status` field is only present on update.
 */
export function useHolidayCalendarFormCopy(
  mode: FormMode,
): HolidayCalendarFormCopy {
  const { t } = useTranslation("attendance")
  const statusOptions = useStatusOptions()
  return {
    title: t(`holidayCalendar.${mode}.title`),
    description: t(`holidayCalendar.${mode}.description`),
    code: field(t, "code", true),
    nameEn: field(t, "nameEn", true),
    nameAr: field(t, "nameAr", true),
    branch: field(t, "branch"),
    ...(mode === "update"
      ? { status: { ...field(t, "status"), options: statusOptions } }
      : null),
    submitLabel: t(`holidayCalendar.${mode}.submitLabel`),
    submittingLabel: t(`holidayCalendar.${mode}.submittingLabel`),
  }
}

export function useHolidayFormCopy(mode: FormMode): HolidayFormCopy {
  const { t } = useTranslation("attendance")
  return {
    title: t(`holiday.${mode}.title`),
    description: t(`holiday.${mode}.description`),
    calendar: field(t, "calendar", true),
    date: field(t, "date", true),
    nameEn: field(t, "nameEn", true),
    nameAr: field(t, "nameAr", true),
    paid: {
      ...field(t, "paid", true),
      options: booleanOptions(t),
    },
    submitLabel: t(`holiday.${mode}.submitLabel`),
    submittingLabel: t(`holiday.${mode}.submittingLabel`),
  }
}

export function useOvertimeRuleFormCopy(mode: FormMode): OvertimeRuleFormCopy {
  const { t } = useTranslation("attendance")
  const dayTypeOptions = useDayTypeOptions()
  return {
    title: t(`overtimeRule.${mode}.title`),
    description: t(`overtimeRule.${mode}.description`),
    dayType: {
      ...field(t, "dayType", true),
      options: dayTypeOptions,
    },
    multiplier: field(t, "multiplier", true),
    dailyCapMinutes: field(t, "dailyCapMinutes"),
    monthlyCapMinutes: field(t, "monthlyCapMinutes"),
    effectiveFrom: field(t, "effectiveFrom", true),
    effectiveTo: field(t, "effectiveTo"),
    submitLabel: t(`overtimeRule.${mode}.submitLabel`),
    submittingLabel: t(`overtimeRule.${mode}.submittingLabel`),
  }
}
