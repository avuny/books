import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { EmployeeDetails } from "@/features/employee-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/employees/$employeeId",
)({
  component: EmployeeDetailsPage,
})

function EmployeeDetailsPage() {
  const { orgId, employeeId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <EmployeeDetails
      orgId={orgId}
      employeeId={employeeId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/hr/employees", params: { orgId } })
      }
    />
  )
}
