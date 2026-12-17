import { useTranslation } from "react-i18next"

import { allowedCourseStatusTargets } from "../lib/training-transitions.js"
import { useTrainingLabels } from "../lib/use-training-labels.js"
import type { CourseStatus } from "../types.js"
import type {
  CourseFormCopy,
  UpdateCourseFormCopy,
} from "./course-form-types.js"

export function useCourseFormCopy(mode: "create"): CourseFormCopy
export function useCourseFormCopy(
  mode: "update",
  status: CourseStatus
): UpdateCourseFormCopy
export function useCourseFormCopy(
  mode: "create" | "update",
  status?: CourseStatus
): CourseFormCopy | UpdateCourseFormCopy {
  const { t } = useTranslation("training")
  const { getCourseStatusLabel } = useTrainingLabels()
  const base = {
    validation: {
      monthsWholeNumber: t("validation.monthsWholeNumber"),
      codeRequired: t("validation.codeRequired"),
      monthsOutOfRange: t("validation.monthsOutOfRange"),
      nameRequired: t("validation.nameRequired"),
    },
    title: t(`course.${mode}.title`),
    description: t(`course.${mode}.description`),
    code: {
      label: t("fields.code.label"),
      placeholder: t("fields.code.placeholder"),
    },
    nameEn: {
      label: t("fields.nameEn.label"),
      placeholder: t("fields.nameEn.placeholder"),
    },
    nameAr: {
      label: t("fields.nameAr.label"),
      placeholder: t("fields.nameAr.placeholder"),
    },
    descriptionEn: {
      label: t("fields.descriptionEn.label"),
      placeholder: t("fields.descriptionEn.placeholder"),
    },
    descriptionAr: {
      label: t("fields.descriptionAr.label"),
      placeholder: t("fields.descriptionAr.placeholder"),
    },
    durationMinutes: {
      label: t("fields.durationMinutes.label"),
      placeholder: t("fields.durationMinutes.placeholder"),
    },
    providerName: {
      label: t("fields.providerName.label"),
      placeholder: t("fields.providerName.placeholder"),
    },
    mandatory: { label: t("fields.mandatory.label") },
    validityMonths: {
      label: t("fields.validityMonths.label"),
      placeholder: t("fields.validityMonths.placeholder"),
    },
    submit: t(`course.${mode}.submitLabel`),
    submitting: t(`course.${mode}.submittingLabel`),
  }
  if (mode === "update") {
    return {
      ...base,
      status: {
        label: t("fields.status.label"),
        placeholder: t("fields.status.placeholder"),
      },
      statusOptions: allowedCourseStatusTargets(status ?? "ACTIVE").map(
        (value) => ({ value, label: getCourseStatusLabel(value) })
      ),
    }
  }
  return base
}
