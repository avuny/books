import { createFileRoute } from "@tanstack/react-router"

import { AppTypesList } from "@/features/platform-app-type-module"

export const Route = createFileRoute("/_authed/app-types/")({
  component: AppTypesList,
})
