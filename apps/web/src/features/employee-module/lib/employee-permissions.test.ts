import { describe, expect, it } from "vitest"
import type { PermissionSnapshot } from "@avuny/contracts"

import { deriveEmployeeAbilities } from "./employee-permissions"

const none: PermissionSnapshot = { isOwner: false, statements: [] }

describe("deriveEmployeeAbilities", () => {
  it("grants everything to the organization owner", () => {
    expect(deriveEmployeeAbilities({ isOwner: true, statements: [] })).toEqual({
      canList: true,
      canCreate: true,
      canRead: true,
      canUpdate: true,
      canDelete: true,
      canTerminate: true,
      canReadSensitive: true,
    })
  })

  it("grants nothing with no statements", () => {
    expect(deriveEmployeeAbilities(none)).toEqual({
      canList: false,
      canCreate: false,
      canRead: false,
      canUpdate: false,
      canDelete: false,
      canTerminate: false,
      canReadSensitive: false,
    })
  })

  it("grants only the listed actions (viewer: list + read)", () => {
    expect(
      deriveEmployeeAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "employee",
            action: "list",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "employee",
            action: "read",
            resourceId: "*",
          },
        ],
      })
    ).toEqual({
      canList: true,
      canCreate: false,
      canRead: true,
      canUpdate: false,
      canDelete: false,
      canTerminate: false,
      canReadSensitive: false,
    })
  })

  it("grants terminate and read_sensitive separately from update", () => {
    expect(
      deriveEmployeeAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "employee",
            action: "update",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "employee",
            action: "terminate",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "employee",
            action: "read_sensitive",
            resourceId: "*",
          },
        ],
      })
    ).toEqual({
      canList: false,
      canCreate: false,
      canRead: false,
      canUpdate: true,
      canDelete: false,
      canTerminate: true,
      canReadSensitive: true,
    })
  })

  it("lets a deny beat an allow", () => {
    expect(
      deriveEmployeeAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "employee",
            action: "delete",
            resourceId: "*",
          },
          {
            effect: "deny",
            resource: "employee",
            action: "delete",
            resourceId: "*",
          },
        ],
      }).canDelete
    ).toBe(false)
  })
})
