import { createFileRoute } from "@tanstack/react-router"

import { SiteMatrix } from "@/features/platform-site-module"

export const Route = createFileRoute("/_authed/site/matrix")({
  component: SiteMatrix,
})
