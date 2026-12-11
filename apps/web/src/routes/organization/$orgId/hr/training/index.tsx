
import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { TrainingPage } from "@/features/training-module"

export const Route = createFileRoute("/organization/$orgId/hr/training/")({
  component: TrainingPageRoute,
})

function TrainingPageRoute() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <TrainingPage
      orgId={orgId}
      onViewCourse={(courseId) =>
        navigate({
          to: "/organization/$orgId/hr/training/$courseId",
          params: { orgId, courseId },
        })
      }
    />
  )
}
