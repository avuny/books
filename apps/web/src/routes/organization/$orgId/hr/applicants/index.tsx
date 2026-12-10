import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ApplicantsPage } from "@/features/recruitment-module"

export const Route = createFileRoute("/organization/$orgId/hr/applicants/")({
  component: ApplicantsPageRoute,
})

function ApplicantsPageRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <ApplicantsPage
      orgId={orgId}
      onViewApplicant={(applicantId) =>
        navigate({
          to: "/organization/$orgId/hr/applicants/$applicantId",
          params: { orgId, applicantId },
        })
      }
    />
  )
}
