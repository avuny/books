import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { RecruitmentPage } from "@/features/recruitment-module"

export const Route = createFileRoute("/organization/$orgId/hr/recruitment/")({
  component: RecruitmentPageRoute,
})

function RecruitmentPageRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <RecruitmentPage
      orgId={orgId}
      onViewOpening={(jobOpeningId) =>
        navigate({
          to: "/organization/$orgId/hr/recruitment/$jobOpeningId",
          params: { orgId, jobOpeningId },
        })
      }
    />
  )
}
