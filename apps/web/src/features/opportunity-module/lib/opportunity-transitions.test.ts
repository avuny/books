import { describe, expect, it } from "vitest"

import {
  allowedOpportunityActions,
  isOpenStage,
} from "./opportunity-transitions.js"

describe("isOpenStage", () => {
  it("treats the four non-terminal stages as open", () => {
    expect(isOpenStage("PROSPECTING")).toBe(true)
    expect(isOpenStage("NEGOTIATION")).toBe(true)
  })

  it("treats WON and LOST as terminal", () => {
    expect(isOpenStage("WON")).toBe(false)
    expect(isOpenStage("LOST")).toBe(false)
  })
})

describe("allowedOpportunityActions", () => {
  it("offers only advance on an early open stage", () => {
    expect(allowedOpportunityActions("PROSPECTING", false)).toEqual({
      canAdvance: true,
      canWin: false,
      canLose: false,
      canReopen: false,
      winNeedsParty: false,
    })
  })

  it("offers win and lose in NEGOTIATION with a converted party", () => {
    const actions = allowedOpportunityActions("NEGOTIATION", true)
    expect(actions.canWin).toBe(true)
    expect(actions.canLose).toBe(true)
    expect(actions.canAdvance).toBe(true)
    expect(actions.canReopen).toBe(false)
  })

  it("blocks win without a party but flags the reason", () => {
    const actions = allowedOpportunityActions("NEGOTIATION", false)
    expect(actions.canWin).toBe(false)
    expect(actions.winNeedsParty).toBe(true)
    expect(actions.canLose).toBe(true)
  })

  it("offers only reopen on LOST", () => {
    const actions = allowedOpportunityActions("LOST", true)
    expect(actions.canReopen).toBe(true)
    expect(actions.canAdvance).toBe(false)
    expect(actions.canWin).toBe(false)
    expect(actions.canLose).toBe(false)
  })

  it("offers nothing on WON — it never reopens", () => {
    expect(allowedOpportunityActions("WON", true)).toEqual({
      canAdvance: false,
      canWin: false,
      canLose: false,
      canReopen: false,
      winNeedsParty: false,
    })
  })

  it("offers nothing for an unknown stage (PIP-P3, resolver)", () => {
    expect(allowedOpportunityActions("DISCOVERY" as never, true)).toEqual({
      canAdvance: false,
      canWin: false,
      canLose: false,
      canReopen: false,
      winNeedsParty: false,
    })
  })
})
