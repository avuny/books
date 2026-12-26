import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactNode } from "react"

import type { RoleDto } from "../types"
import { RoleDetailsView } from "./role-details-view"

const SYSTEM_HINT =
  "System roles are managed by the platform and can’t be edited or deleted."

function role(isSystem: boolean): RoleDto {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    orgId: isSystem ? null : "00000000-0000-4000-8000-000000000002",
    name: isSystem ? "Viewer" : "Bookkeeper",
    description: null,
    isSystem,
    memberCount: 3,
    permissions: [],
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  }
}

function render(isSystem: boolean): string {
  const current = role(isSystem)
  return renderToString(
    (
      <RoleDetailsView
        role={current}
        roleName={current.name}
        isLoading={false}
        copy={{
          backLabel: "Back to roles",
          systemLabel: "System",
          customLabel: "Custom",
          systemHint: SYSTEM_HINT,
          membersLabel: "Members",
          createdLabel: "Created",
          updatedLabel: "Last updated",
          permissionsTitle: "Permissions",
          summary: {
            empty: "This role has no permissions.",
            denyLabel: "Deny",
          },
        }}
        groups={[]}
        getResourceLabel={(resource) => resource}
        getActionLabel={(action) => action}
        createdAt="24 Dec 2026"
        updatedAt="24 Dec 2026"
      />
    ) as ReactNode
  )
}

describe("RoleDetailsView system hint (#1536)", () => {
  it("shows the existing systemHint for a system role, so the missing edit button is explained", () => {
    expect(render(true)).toContain(SYSTEM_HINT)
  })

  it("does not show the systemHint for a custom role", () => {
    expect(render(false)).not.toContain(SYSTEM_HINT)
  })
})
