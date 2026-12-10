import { describe, expect, it } from "vitest"

import {
  allowedApplicationStages,
  allowedOpeningActions,
  canEditOfferTerms,
} from "./recruitment-transitions.js"

describe("recruitment transitions", () => {
  it("openings move only forward; FILLED and CLOSED are terminal", () => {
    expect(allowedOpeningActions("DRAFT")).toEqual(["OPEN", "CLOSED"])
    expect(allowedOpeningActions("OPEN")).toEqual([
      "ON_HOLD",
      "FILLED",
      "CLOSED",
    ])
    expect(allowedOpeningActions("FILLED")).toEqual([])
    expect(allowedOpeningActions("CLOSED")).toEqual([])
  })

  it("applications move forward through the pipeline; HIRED and REJECTED are terminal", () => {
    expect(allowedApplicationStages("APPLIED")).toContain("SCREENING")
    expect(allowedApplicationStages("APPLIED")).toContain("REJECTED")
    expect(allowedApplicationStages("OFFER")).toEqual(["HIRED", "REJECTED"])
    expect(allowedApplicationStages("HIRED")).toEqual([])
    expect(allowedApplicationStages("REJECTED")).toEqual([])
  })

  it("offer terms are editable only while DRAFT", () => {
    expect(canEditOfferTerms("DRAFT")).toBe(true)
    expect(canEditOfferTerms("SENT")).toBe(false)
    expect(canEditOfferTerms("ACCEPTED")).toBe(false)
  })
})
