import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { CertificationsPage } from "@/features/training-module"

export const Route = createFileRoute("/organization/$orgId/hr/certifications/")(
  {
    component: CertificationsPageRoute,
  }
)

function CertificationsPageRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <CertificationsPage
      orgId={orgId}
      onViewCertification={(certificationId) =>
        navigate({
          to: "/organization/$orgId/hr/certifications/$certificationId",
          params: { orgId, certificationId },
        })
      }
    />
  )
}
