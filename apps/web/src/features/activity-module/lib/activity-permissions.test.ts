import { describe, expect, it } from "vitest"
import type {
  PermissionAction,
  PermissionResource,
  PermissionSnapshot,
} from "@avuny/contracts"

import { deriveActivityAbilities } from "./activity-permissions.js"

function snapshot(
  statements: {
    resource: PermissionResource
    action: PermissionAction
    resourceId?: string
  }[],
): PermissionSnapshot {
  return {
    isOwner: false,
    statements: statements.map((s) => ({
      effect: "allow" as const,
      resource: s.resource,
      action: s.action,
      resourceId: s.resourceId ?? "*",
    })),
  }
}

describe("deriveActivityAbilities", () => {
  it("grants nothing without statements", () => {
    expect(deriveActivityAbilities(snapshot([]))).toEqual({
      canCreate: false,
      canRead: false,
      canUpdate: false,
      canDelete: false,
      canComplete: false,
    })
  })

  it("maps the crm-activity actions, including the dedicated complete grant", () => {
    // Statements carry the catalog (snake_case) resource; the hyphenated
    // permission key is parsed to the same form by `hasPermission`.
    expect(
      deriveActivityAbilities(
        snapshot([
          { resource: "crm_activity", action: "create" },
          { resource: "crm_activity", action: "read" },
          { resource: "crm_activity", action: "complete" },
        ]),
      ),
    ).toEqual({
      canCreate: true,
      canRead: true,
      canUpdate: false,
      canDelete: false,
      canComplete: true,
    })
  })

  it("does not grant from another resource's actions", () => {
    expect(
      deriveActivityAbilities(
        snapshot([{ resource: "lead", action: "create" }]),
      ),
    ).toEqual({
      canCreate: false,
      canRead: false,
      canUpdate: false,
      canDelete: false,
      canComplete: false,
    })
  })
})
