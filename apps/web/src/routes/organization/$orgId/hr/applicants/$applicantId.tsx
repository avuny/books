import { createFileRoute } from "@tanstack/react-router"

import { ApplicantDetails } from "@/features/recruitment-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/applicants/$applicantId",
)({
  component: ApplicantDetailsRoute,
})

function ApplicantDetailsRoute() {
  const { orgId, applicantId } = Route.useParams()

  return <ApplicantDetails orgId={orgId} applicantId={applicantId} />
}
