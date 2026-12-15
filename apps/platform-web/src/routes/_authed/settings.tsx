import { createFileRoute } from "@tanstack/react-router"

import { NewOrgDefaultsSettings } from "@/features/platform-settings-module"

export const Route = createFileRoute("/_authed/settings")({
  component: NewOrgDefaultsSettings,
})
