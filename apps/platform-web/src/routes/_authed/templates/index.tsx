import { createFileRoute } from "@tanstack/react-router"

import { Templates } from "@/features/platform-notification-module"

export const Route = createFileRoute("/_authed/templates/")({
  component: Templates,
})
