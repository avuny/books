import { createFileRoute } from "@tanstack/react-router"

import { SiteSettings } from "@/features/platform-site-module"

export const Route = createFileRoute("/_authed/site/settings")({
  component: SiteSettings,
})
