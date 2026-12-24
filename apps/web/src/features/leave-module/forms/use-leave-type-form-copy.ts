import { useTranslation } from "react-i18next"

import { leaveValidationCopy } from "./leave-form-validation.js"

import type { LeaveTypeFormCopy } from "./leave-type-form-types.js"

export function useLeaveTypeFormCopy(
  mode: "create" | "update"
): LeaveTypeFormCopy {
  const { t } = useTranslation("leave")

  return {
    validation: leaveValidationCopy(t),
    title: t(`leaveTypes.${mode}.title`),
    description: t(`leaveTypes.${mode}.description`),
    code: {
      label: t("fields.code.label"),
      required: true,
    },
    nameEn: {
      label: t("fields.nameEn.label"),
      placeholder: t("fields.nameEn.placeholder"),
      required: true,
    },
    nameAr: {
      label: t("fields.nameAr.label"),
      placeholder: t("fields.nameAr.placeholder"),
      required: true,
    },
    paid: {
      label: t("fields.paid.label"),
      placeholder: t("fields.paid.placeholder"),
      options: [
        { value: "paid", label: t("fields.paid.options.yes") },
        { value: "unpaid", label: t("fields.paid.options.no") },
      ],
    },
    requiresAttachment: {
      label: t("fields.requiresAttachment.label"),
      placeholder: t("fields.requiresAttachment.placeholder"),
      options: [
        {
          value: "required",
          label: t("fields.requiresAttachment.options.yes"),
        },
        {
          value: "not-required",
          label: t("fields.requiresAttachment.options.no"),
        },
      ],
    },
    carryOverMode: {
      label: t("fields.carryOverMode.label"),
      options: [
        { value: "NONE", label: t("labels.carryOverModes.NONE") },
        { value: "CARRY_ALL", label: t("labels.carryOverModes.CARRY_ALL") },
        {
          value: "CARRY_UP_TO_DAYS",
          label: t("labels.carryOverModes.CARRY_UP_TO_DAYS"),
        },
      ],
    },
    maxConsecutiveDays: {
      label: t("fields.maxConsecutiveDays.label"),
      placeholder: t("fields.maxConsecutiveDays.placeholder"),
    },
    submitLabel: t(`leaveTypes.${mode}.submitLabel`),
    submittingLabel: t(`leaveTypes.${mode}.submittingLabel`),
  }
}
