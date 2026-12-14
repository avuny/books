import { Outlet, createFileRoute } from "@tanstack/react-router"

import { SessionGate } from "@/features/auth"

export const Route = createFileRoute("/organization")({
  component: OrganizationLayout,
})

function OrganizationLayout() {
  return (
    <SessionGate>
      <div className="flex h-screen flex-col bg-muted">
        <Outlet />
      </div>
    </SessionGate>
  )
}
