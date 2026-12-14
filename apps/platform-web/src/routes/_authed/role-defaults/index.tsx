import { createFileRoute } from "@tanstack/react-router"

import { SeedChangePage } from "@/features/platform-seed-change-module"

export const Route = createFileRoute("/_authed/role-defaults/")({
  component: SeedChangePage,
})
