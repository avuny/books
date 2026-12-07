import { createFileRoute } from "@tanstack/react-router"

import { Dashboard } from "@/features/platform-dashboard-module"

export const Route = createFileRoute("/_authed/dashboard")({
  component: Dashboard,
})
