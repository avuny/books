import { describe, expect, it } from "vitest"
import type { PermissionSnapshot } from "@avuny/contracts"

import { deriveOpportunityAbilities } from "./opportunity-permissions.js"

const none: PermissionSnapshot = { isOwner: false, statements: [] }

describe("deriveOpportunityAbilities", () => {
  it("grants everything to the organization owner", () => {
    expect(
      deriveOpportunityAbilities({ isOwner: true, statements: [] })
    ).toEqual({
      canCreate: true,
      canRead: true,
      canUpdate: true,
      canWin: true,
      canLose: true,
    })
  })

  it("grants nothing with no statements", () => {
    expect(deriveOpportunityAbilities(none)).toEqual({
      canCreate: false,
      canRead: false,
      canUpdate: false,
      canWin: false,
      canLose: false,
    })
  })

  it("grants only the listed actions (viewer: list + read)", () => {
    expect(
      deriveOpportunityAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "opportunity",
            action: "list",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "opportunity",
            action: "read",
            resourceId: "*",
          },
        ],
      })
    ).toEqual({
      canCreate: false,
      canRead: true,
      canUpdate: false,
      canWin: false,
      canLose: false,
    })
  })

  it("grants the lifecycle actions separately from update", () => {
    expect(
      deriveOpportunityAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "opportunity",
            action: "update",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "opportunity",
            action: "win",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "opportunity",
            action: "lose",
            resourceId: "*",
          },
        ],
      })
    ).toEqual({
      canCreate: false,
      canRead: false,
      canUpdate: true,
      canWin: true,
      canLose: true,
    })
  })

  it("lets a deny beat an allow", () => {
    expect(
      deriveOpportunityAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "opportunity",
            action: "win",
            resourceId: "*",
          },
          {
            effect: "deny",
            resource: "opportunity",
            action: "win",
            resourceId: "*",
          },
        ],
      }).canWin
    ).toBe(false)
  })
})
