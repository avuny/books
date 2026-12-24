import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { ApiErrorState } from "@/components/query-error-state"

import { ReviewStatusBadge } from "../components/index.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import { useGoalListQuery, useReviewListQuery } from "../performance-api.js"
import { GOAL_WEIGHT_BPS_MAX } from "../types.js"

export type CalibrationGridProps = {
  orgId: string
  cycleId: string
}

/**
 * Calibration grid (SPEC §7, D-PERF-12): a client-side read view over
 * `listReviews?cycleId=` plus the cycle's goals, with no dedicated
 * endpoint in v1. One row per review: employee, status, final rating,
 * and the employee's goal weights in the cycle, summed against the
 * 10000 bps close rule (R1). First page only (pageSize 100); a cycle
 * with more than 100 reviews or goals needs a paginated grid.
 */
export function CalibrationGrid({ orgId, cycleId }: CalibrationGridProps) {
  const { t } = useTranslation("performance")

  const {
    reviews,
    isLoading: reviewsLoading,
    isError: reviewsError,
    error: reviewsFetchError,
    refetch: refetchReviews,
  } = useReviewListQuery(orgId, {
    page: 1,
    pageSize: 100,
    scope: "all",
    cycleId,
  })
  const {
    goals,
    isLoading: goalsLoading,
    isError: goalsError,
    error: goalsFetchError,
    refetch: refetchGoals,
  } = useGoalListQuery(orgId, {
    page: 1,
    pageSize: 100,
    scope: "all",
    search: "",
    cycleId,
  })
  const { getReviewStatusLabel } = usePerformanceLabels()

  const weightsByEmployee = useMemo(() => {
    const sums = new Map<string, number>()
    for (const goal of goals) {
      sums.set(
        goal.employeeId,
        (sums.get(goal.employeeId) ?? 0) + goal.weightBps
      )
    }
    return sums
  }, [goals])

  if (reviewsLoading || goalsLoading) return null
  if (reviewsError || goalsError) {
    return (
      <ApiErrorState
        error={reviewsFetchError ?? goalsFetchError}
        onRetry={() => {
          void refetchReviews()
          void refetchGoals()
        }}
        testId="calibration-grid-error"
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("calibration.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("calibration.description")}
        </p>
      </div>

      {reviews.length === 0 ? (
        <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
          <p className="text-sm font-medium text-foreground">
            {t("calibration.empty.title")}
          </p>
          <p className="text-sm text-muted-foreground">
            {t("calibration.empty.description")}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-start">
                <th className="px-3 py-2 text-start font-medium text-muted-foreground">
                  {t("table.employee")}
                </th>
                <th className="px-3 py-2 text-start font-medium text-muted-foreground">
                  {t("table.status")}
                </th>
                <th className="px-3 py-2 text-start font-medium text-muted-foreground">
                  {t("table.rating")}
                </th>
                <th className="px-3 py-2 text-start font-medium text-muted-foreground">
                  {t("table.weight")}
                </th>
              </tr>
            </thead>
            <tbody>
              {reviews.map((review) => {
                const weights = weightsByEmployee.get(review.employeeId) ?? 0
                return (
                  <tr key={review.id} className="border-b last:border-0">
                    <td className="px-3 py-2 font-medium text-foreground">
                      {review.employeeName ?? t("table.unknownEmployee")}
                    </td>
                    <td className="px-3 py-2">
                      <ReviewStatusBadge
                        status={review.status}
                        label={getReviewStatusLabel(review.status)}
                      />
                    </td>
                    <td className="px-3 py-2 text-muted-foreground tabular-nums">
                      {review.finalRating ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground tabular-nums">
                      {weights} / {GOAL_WEIGHT_BPS_MAX}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
