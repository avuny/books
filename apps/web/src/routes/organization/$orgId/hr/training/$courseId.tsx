
import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { CourseDetails } from "@/features/training-module"

export const Route = createFileRoute(
  "/organization/$orgId/hr/training/$courseId",
)({
  component: CourseDetailsRoute,
})

function CourseDetailsRoute() {
  const { orgId, courseId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <CourseDetails
      orgId={orgId}
      courseId={courseId}
      onBack={() =>
        navigate({ to: "/organization/$orgId/hr/training", params: { orgId } })
      }
    />
  )
}
