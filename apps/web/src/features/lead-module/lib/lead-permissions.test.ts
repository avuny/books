import { describe, expect, it } from "vitest"
import type { PermissionSnapshot } from "@avuny/contracts"

import { deriveLeadAbilities } from "./lead-permissions"

const none: PermissionSnapshot = { isOwner: false, statements: [] }

describe("deriveLeadAbilities", () => {
  it("grants everything to the organization owner", () => {
    expect(deriveLeadAbilities({ isOwner: true, statements: [] })).toEqual({
      canCreate: true,
      canRead: true,
      canUpdate: true,
      canDelete: true,
      canQualify: true,
      canConvert: true,
    })
  })

  it("grants nothing with no statements", () => {
    expect(deriveLeadAbilities(none)).toEqual({
      canCreate: false,
      canRead: false,
      canUpdate: false,
      canDelete: false,
      canQualify: false,
      canConvert: false,
    })
  })

  it("grants only the listed actions (viewer: list + read)", () => {
    expect(
      deriveLeadAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "lead",
            action: "list",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "lead",
            action: "read",
            resourceId: "*",
          },
        ],
      })
    ).toEqual({
      canCreate: false,
      canRead: true,
      canUpdate: false,
      canDelete: false,
      canQualify: false,
      canConvert: false,
    })
  })

  it("grants the lifecycle actions separately from update", () => {
    expect(
      deriveLeadAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "lead",
            action: "update",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "lead",
            action: "qualify",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "lead",
            action: "convert",
            resourceId: "*",
          },
        ],
      })
    ).toEqual({
      canCreate: false,
      canRead: false,
      canUpdate: true,
      canDelete: false,
      canQualify: true,
      canConvert: true,
    })
  })

  it("lets a deny beat an allow", () => {
    expect(
      deriveLeadAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "lead",
            action: "delete",
            resourceId: "*",
          },
          {
            effect: "deny",
            resource: "lead",
            action: "delete",
            resourceId: "*",
          },
        ],
      }).canDelete
    ).toBe(false)
  })
})
