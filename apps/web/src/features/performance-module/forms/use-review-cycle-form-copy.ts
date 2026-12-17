import { useTranslation } from "react-i18next"

import { reviewCycleStatusOptions } from "../lib/performance-transitions.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import type { ReviewCycleStatus } from "../types.js"
import type {
  ReviewCycleFormCopy,
  UpdateReviewCycleFormCopy,
} from "./review-cycle-form-types.js"

export function useReviewCycleFormCopy(mode: "create"): ReviewCycleFormCopy
export function useReviewCycleFormCopy(
  mode: "update",
  status: ReviewCycleStatus
): UpdateReviewCycleFormCopy
export function useReviewCycleFormCopy(
  mode: "create" | "update",
  status?: ReviewCycleStatus
): ReviewCycleFormCopy | UpdateReviewCycleFormCopy {
  const { t } = useTranslation("performance")
  const { getReviewCycleStatusLabel } = usePerformanceLabels()
  const base = {
    validation: {
      dateFormat: t("validation.dateFormat"),
      nameRequired: t("validation.nameRequired"),
    },
    title: t(`reviewCycle.${mode}.title`),
    description: t(`reviewCycle.${mode}.description`),
    name: {
      label: t("fields.name.label"),
      placeholder: t("fields.name.placeholder"),
    },
    periodStart: {
      label: t("fields.periodStart.label"),
      placeholder: t("fields.periodStart.placeholder"),
    },
    periodEnd: {
      label: t("fields.periodEnd.label"),
      placeholder: t("fields.periodEnd.placeholder"),
    },
    submit: t(`reviewCycle.${mode}.submitLabel`),
    submitting: t(`reviewCycle.${mode}.submittingLabel`),
  }
  if (mode === "update") {
    return {
      ...base,
      template: {
        label: t("fields.templateId.label"),
        placeholder: t("fields.templateId.placeholder"),
      },
      status: {
        label: t("fields.status.label"),
        placeholder: t("fields.status.placeholder"),
      },
      statusOptions: reviewCycleStatusOptions(status ?? "DRAFT").map(
        (value) => ({ value, label: getReviewCycleStatusLabel(value) })
      ),
    }
  }
  return base
}
