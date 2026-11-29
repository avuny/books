import { createFileRoute } from "@tanstack/react-router"

import { RegistryViewer } from "@/features/platform-registry-module"

export const Route = createFileRoute("/_authed/registry/")({
  component: RegistryViewer,
})
