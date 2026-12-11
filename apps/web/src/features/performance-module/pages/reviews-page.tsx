import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import { ReviewCycleDetails } from "../details/index.js"
import { ReviewCycleList, ReviewList } from "../list/index.js"

export type ReviewsPageProps = {
  orgId: string
  /** The route decides how to navigate to the review page. */
  onViewReview: (reviewId: string) => void
}

type ReviewsTab = "reviews" | "cycles"

/**
 * Reviews home (`/hr/reviews`, D-PERF-3): the reviews list, with
 * review cycles as a tab (cycles have no sidebar entry of their own).
 * A cycle's detail opens in place when picked from the cycles tab.
 */
export function ReviewsPage({ orgId, onViewReview }: ReviewsPageProps) {
  const { t } = useTranslation("performance")
  const [tab, setTab] = useState<ReviewsTab>("reviews")
  const [cycleId, setCycleId] = useState<string | null>(null)

  if (cycleId) {
    return (
      <ReviewCycleDetails
        orgId={orgId}
        cycleId={cycleId}
        onBack={() => setCycleId(null)}
        onViewReview={onViewReview}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("list.reviews.title")}
        className="flex flex-wrap gap-1"
      >
        {(
          [
            ["reviews", t("list.reviews.title")],
            ["cycles", t("list.reviewCycles.title")],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            variant={tab === value ? "default" : "ghost"}
            size="sm"
            onClick={() => setTab(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === "reviews" ? (
        <ReviewList orgId={orgId} onViewReview={onViewReview} />
      ) : (
        <ReviewCycleList orgId={orgId} onViewCycle={(id) => setCycleId(id)} />
      )}
    </div>
  )
}
