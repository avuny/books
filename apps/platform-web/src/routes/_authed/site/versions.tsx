import { createFileRoute } from "@tanstack/react-router"

import { SitePublishPanel } from "@/features/platform-site-publish-module"

export const Route = createFileRoute("/_authed/site/versions")({
  component: SitePublishPanel,
})
