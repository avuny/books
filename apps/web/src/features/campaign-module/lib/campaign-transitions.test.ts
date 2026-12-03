import { describe, expect, it } from "vitest"

import {
  allowedCampaignActions,
  isCampaignAttributable,
} from "./campaign-transitions"

describe("allowedCampaignActions", () => {
  it("offers activate and cancel for a draft campaign", () => {
    expect(allowedCampaignActions("DRAFT")).toEqual({
      canActivate: true,
      canComplete: false,
      canCancel: true,
    })
  })

  it("offers complete and cancel for an active campaign", () => {
    expect(allowedCampaignActions("ACTIVE")).toEqual({
      canActivate: false,
      canComplete: true,
      canCancel: true,
    })
  })

  it("offers no moves for completed or cancelled campaigns", () => {
    expect(allowedCampaignActions("COMPLETED")).toEqual({
      canActivate: false,
      canComplete: false,
      canCancel: false,
    })
    expect(allowedCampaignActions("CANCELLED")).toEqual({
      canActivate: false,
      canComplete: false,
      canCancel: false,
    })
  })
})

describe("isCampaignAttributable", () => {
  it("is true for draft and active, false for terminal states", () => {
    expect(isCampaignAttributable("DRAFT")).toBe(true)
    expect(isCampaignAttributable("ACTIVE")).toBe(true)
    expect(isCampaignAttributable("COMPLETED")).toBe(false)
    expect(isCampaignAttributable("CANCELLED")).toBe(false)
  })
})
