import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { DepartmentDetails } from "@/features/org-structure-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/departments/$departmentId"
)({
  component: DepartmentDetailsPage,
})

function DepartmentDetailsPage() {
  const { orgId, departmentId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <DepartmentDetails
      orgId={orgId}
      departmentId={departmentId}
      onBack={() =>
        navigate({
          to: "/organization/$orgId/hr/departments",
          params: { orgId },
        })
      }
    />
  )
}
