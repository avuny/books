import { createFileRoute } from "@tanstack/react-router"

import { Jobs } from "@/features/platform-job-module"

export const Route = createFileRoute("/_authed/jobs/")({
  component: Jobs,
})
