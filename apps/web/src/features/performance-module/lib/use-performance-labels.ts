import { useTranslation } from "react-i18next"

import type {
  FeedbackRequestStatus,
  GoalStatus,
  ReviewCycleStatus,
  ReviewStatus,
} from "../types.js"

export function usePerformanceLabels() {
  const { t } = useTranslation("performance")
  return {
    getGoalStatusLabel: (status: GoalStatus) =>
      t(`labels.goalStatuses.${status}`),
    getReviewCycleStatusLabel: (status: ReviewCycleStatus) =>
      t(`labels.reviewCycleStatuses.${status}`),
    getReviewStatusLabel: (status: ReviewStatus) =>
      t(`labels.reviewStatuses.${status}`),
    getFeedbackRequestStatusLabel: (status: FeedbackRequestStatus) =>
      t(`labels.feedbackRequestStatuses.${status}`),
    formatDate: (iso: string) => {
      const d = new Date(iso)
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString()
    },
    formatDateTime: (iso: string) => {
      const d = new Date(iso)
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleString()
    },
  }
}
