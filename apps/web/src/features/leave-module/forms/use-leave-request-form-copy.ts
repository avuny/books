import { useTranslation } from "react-i18next"

import { leaveValidationCopy } from "./leave-form-validation.js"

import type { HalfDayOption } from "./leave-request-form-schema.js"
import type { LeaveRequestFormCopy } from "./leave-request-form-types.js"

export function useLeaveRequestFormCopy(
  mode: "create" | "update",
): LeaveRequestFormCopy {
  const { t } = useTranslation("leave")

  const halfDayOptions = (
    field: "startHalfDay" | "endHalfDay",
  ): { value: HalfDayOption; label: string }[] => [
    { value: "full", label: t(`fields.${field}.options.full`) },
    { value: "half", label: t(`fields.${field}.options.half`) },
  ]

  return {
    validation: leaveValidationCopy(t),
    title: t(`${mode}.title`),
    description: t(`${mode}.description`),
    leaveType: {
      label: t("fields.leaveTypeId.label"),
      placeholder: t("fields.leaveTypeId.placeholder"),
      required: true,
    },
    employeeId: {
      label: t("fields.employeeId.label"),
      placeholder: t("fields.employeeId.placeholder"),
    },
    startDate: {
      label: t("fields.startDate.label"),
      placeholder: t("fields.startDate.placeholder"),
      required: true,
    },
    endDate: {
      label: t("fields.endDate.label"),
      placeholder: t("fields.endDate.placeholder"),
      required: true,
    },
    startHalfDay: {
      label: t("fields.startHalfDay.label"),
      placeholder: t("fields.startHalfDay.label"),
      options: halfDayOptions("startHalfDay"),
    },
    endHalfDay: {
      label: t("fields.endHalfDay.label"),
      placeholder: t("fields.endHalfDay.label"),
      options: halfDayOptions("endHalfDay"),
    },
    reason: {
      label: t("fields.reason.label"),
      placeholder: t("fields.reason.placeholder"),
    },
    insufficientBalance: t("form.insufficientBalance"),
    submitLabel: t(`${mode}.submitLabel`),
    submittingLabel: t(`${mode}.submittingLabel`),
  }
}
