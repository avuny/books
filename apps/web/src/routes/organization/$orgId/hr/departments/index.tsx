import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { DepartmentList } from "@/features/org-structure-module"

export const Route = createFileRoute("/organization/$orgId/hr/departments/")({
  component: DepartmentsPage,
})

function DepartmentsPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <DepartmentList
      orgId={orgId}
      onViewDepartment={(departmentId) =>
        navigate({
          to: "/organization/$orgId/hr/departments/$departmentId",
          params: { orgId, departmentId },
        })
      }
    />
  )
}
