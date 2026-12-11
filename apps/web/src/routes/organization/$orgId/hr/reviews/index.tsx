import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ReviewsPage } from "@/features/performance-module"

export const Route = createFileRoute("/organization/$orgId/hr/reviews/")({
  component: ReviewsPageRoute,
})

function ReviewsPageRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <ReviewsPage
      orgId={orgId}
      onViewReview={(reviewId) =>
        navigate({
          to: "/organization/$orgId/hr/reviews/$reviewId",
          params: { orgId, reviewId },
        })
      }
    />
  )
}
