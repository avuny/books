import { createFileRoute } from "@tanstack/react-router"

import { UserDetail } from "@/features/platform-user-module"

export const Route = createFileRoute("/_authed/users/$userId")({
  component: UserRoute,
})

function UserRoute() {
  const { userId } = Route.useParams()
  return <UserDetail userId={userId} />
}
