import { describe, expect, it } from "vitest"

import { allowedLeadActions } from "./lead-transitions"

describe("allowedLeadActions", () => {
  it("offers qualify and disqualify for a NEW lead", () => {
    expect(allowedLeadActions("NEW")).toEqual({
      canQualify: true,
      canDisqualify: true,
      canConvert: false,
      canReopen: false,
    })
  })

  it("offers qualify and disqualify for a CONTACTED lead", () => {
    expect(allowedLeadActions("CONTACTED")).toEqual({
      canQualify: true,
      canDisqualify: true,
      canConvert: false,
      canReopen: false,
    })
  })

  it("offers disqualify and convert (but not qualify) for a QUALIFIED lead", () => {
    expect(allowedLeadActions("QUALIFIED")).toEqual({
      canQualify: false,
      canDisqualify: true,
      canConvert: true,
      canReopen: false,
    })
  })

  it("offers only reopen for a DISQUALIFIED lead", () => {
    expect(allowedLeadActions("DISQUALIFIED")).toEqual({
      canQualify: false,
      canDisqualify: false,
      canConvert: false,
      canReopen: true,
    })
  })

  it("offers nothing for a CONVERTED lead (terminal)", () => {
    expect(allowedLeadActions("CONVERTED")).toEqual({
      canQualify: false,
      canDisqualify: false,
      canConvert: false,
      canReopen: false,
    })
  })
})
