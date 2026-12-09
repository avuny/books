import { createFileRoute } from "@tanstack/react-router"

import { PagesList } from "@/features/platform-site-module"

export const Route = createFileRoute("/_authed/site/")({
  component: PagesList,
})
