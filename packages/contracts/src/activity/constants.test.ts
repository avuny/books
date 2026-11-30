import { describe, expect, it } from "vitest"
import { ACTIVITY_STATUSES, ACTIVITY_TYPES } from "./constants.js"

describe("activity constants", () => {
  it("defines the five activity types (ACT-D1, SPEC §5.2)", () => {
    expect(ACTIVITY_TYPES).toEqual(["CALL", "EMAIL", "MEETING", "NOTE", "TASK"])
  })

  it("defines the three derived statuses (ACT-D1, SPEC §3.1)", () => {
    expect(ACTIVITY_STATUSES).toEqual(["OPEN", "COMPLETED", "CANCELLED"])
  })
})
