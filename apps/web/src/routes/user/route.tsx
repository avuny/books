import { Outlet, createFileRoute } from "@tanstack/react-router"

import { SessionGate } from "@/features/auth"
import { SettingsLayout } from "@/features/user"

export const Route = createFileRoute("/user")({
  component: UserLayout,
})

function UserLayout() {
  return (
    <SessionGate>
      <SettingsLayout>
        <Outlet />
      </SettingsLayout>
    </SessionGate>
  )
}
