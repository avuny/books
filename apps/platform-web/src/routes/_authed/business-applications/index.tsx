import { createFileRoute } from "@tanstack/react-router"

import { BusinessApplicationsList } from "@/features/platform-business-application-module"

export const Route = createFileRoute("/_authed/business-applications/")({
  component: BusinessApplicationsList,
})
