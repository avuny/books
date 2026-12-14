import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ReviewDetails } from "@/features/performance-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/reviews/$reviewId",
)({
  component: ReviewDetailsRoute,
})

function ReviewDetailsRoute() {
  const { orgId, reviewId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <ReviewDetails
      orgId={orgId}
      reviewId={reviewId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/hr/reviews", params: { orgId } })
      }
    />
  )
}
