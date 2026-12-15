import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { OpeningDetails } from "@/features/recruitment-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/recruitment/$jobOpeningId",
)({
  component: OpeningDetailsRoute,
})

function OpeningDetailsRoute() {
  const { orgId, jobOpeningId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <OpeningDetails
      orgId={orgId}
      jobOpeningId={jobOpeningId}
      onViewApplicant={(applicantId) =>
        navigate({
          to: "/organization/$orgId/hr/applicants/$applicantId",
          params: { orgId, applicantId },
        })
      }
    />
  )
}
