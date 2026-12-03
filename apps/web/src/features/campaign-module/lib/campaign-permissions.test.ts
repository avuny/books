import { describe, expect, it } from "vitest"
import type { PermissionSnapshot } from "@avuny/contracts"

import { deriveCampaignAbilities } from "./campaign-permissions"

const snapshot = (statements: PermissionSnapshot["statements"]) => ({
  isOwner: false,
  statements,
})

describe("deriveCampaignAbilities", () => {
  it("grants each campaign action from its own statement", () => {
    expect(
      deriveCampaignAbilities(
        snapshot([
          {
            effect: "allow",
            resource: "campaign",
            action: "create",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "campaign",
            action: "read",
            resourceId: "*",
          },
        ])
      )
    ).toEqual({
      canCreate: true,
      canRead: true,
      canUpdate: false,
      canDelete: false,
    })
  })

  it("grants nothing without campaign statements", () => {
    expect(deriveCampaignAbilities(snapshot([]))).toEqual({
      canCreate: false,
      canRead: false,
      canUpdate: false,
      canDelete: false,
    })
  })

  it("grants everything to the organization owner", () => {
    expect(deriveCampaignAbilities({ isOwner: true, statements: [] })).toEqual({
      canCreate: true,
      canRead: true,
      canUpdate: true,
      canDelete: true,
    })
  })
})
