import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { EmployeeList } from "@/features/employee-module"

export const Route = createFileRoute("/organization/$orgId/hr/employees/")({
  component: EmployeesPage,
})

function EmployeesPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <EmployeeList
      orgId={orgId}
      onViewEmployee={(employeeId) =>
        navigate({
          to: "/organization/$orgId/hr/employees/$employeeId",
          params: { orgId, employeeId },
        })
      }
    />
  )
}
