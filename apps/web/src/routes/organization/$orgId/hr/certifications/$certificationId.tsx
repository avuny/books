
import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { CertificationDetails } from "@/features/training-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/certifications/$certificationId",
)({
  component: CertificationDetailsRoute,
})

function CertificationDetailsRoute() {
  const { orgId, certificationId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <CertificationDetails
      orgId={orgId}
      certificationId={certificationId}
      onBack={() =>
        navigate({
          to: "/organization/$orgId/hr/certifications",
          params: { orgId },
        })
      }
    />
  )
}
