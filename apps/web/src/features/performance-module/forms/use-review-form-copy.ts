import { useTranslation } from "react-i18next"

import { reviewStatusOptions } from "../lib/performance-transitions.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import type { ReviewStatus } from "../types.js"
import type {
  ReviewFormCopy,
  UpdateReviewFormCopy,
} from "./review-form-types.js"

export function useReviewFormCopy(mode: "create"): ReviewFormCopy
export function useReviewFormCopy(
  mode: "update",
  status: ReviewStatus
): UpdateReviewFormCopy
export function useReviewFormCopy(
  mode: "create" | "update",
  status?: ReviewStatus
): ReviewFormCopy | UpdateReviewFormCopy {
  const { t } = useTranslation("performance")
  const { getReviewStatusLabel } = usePerformanceLabels()
  if (mode === "update") {
    return {
      title: t("review.update.title"),
      description: t("review.update.description"),
      selfSectionsTitle: t("review.details.selfSectionsTitle"),
      managerSectionsTitle: t("review.details.managerSectionsTitle"),
      sectionText: { placeholder: t("fields.sectionText.placeholder") },
      sectionRating: { label: t("fields.ratingValue.label") },
      finalRating: { label: t("fields.finalRating.label") },
      noRatingScale: t("review.noRatingScale"),
      status: {
        label: t("fields.status.label"),
        placeholder: t("fields.status.placeholder"),
      },
      statusOptions: reviewStatusOptions(status ?? "DRAFT").map((value) => ({
        value,
        label: getReviewStatusLabel(value),
      })),
      submit: t("review.update.submitLabel"),
      submitting: t("review.update.submittingLabel"),
    }
  }
  return {
    title: t("review.create.title"),
    description: t("review.create.description"),
    cycle: {
      label: t("fields.cycleId.label"),
      placeholder: t("fields.cycleId.placeholder"),
    },
    employee: {
      label: t("fields.employeeId.label"),
      placeholder: t("fields.employeeId.placeholder"),
    },
    submit: t("review.create.submitLabel"),
    submitting: t("review.create.submittingLabel"),
  }
}
