import { createFileRoute } from "@tanstack/react-router"

import { UserList } from "@/features/platform-user-module"

export const Route = createFileRoute("/_authed/users/")({
  component: UserList,
})
