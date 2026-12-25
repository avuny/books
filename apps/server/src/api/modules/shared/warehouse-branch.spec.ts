import { describe, expect, it } from "vitest"

import { branchAssignmentDecision, initialBranchAssignmentDecision } from "./warehouse-branch.js"

describe("B2 branch ownership rule (#659)", () => {
  it("allows a branch assignment while nothing references the warehouse", () => {
    expect(
      branchAssignmentDecision({ hasStock: false, hasOpenDocuments: false, isReferenced: false })
    ).toEqual({ allowed: true })
  })

  it("refuses once anything references it, and names why", () => {
    // Any one of the three is enough: a warehouse emptied last month has no stock and no open
    // documents, and its branch still cannot move because the movements are on the record.
    for (const usage of [
      { hasStock: true, hasOpenDocuments: false, isReferenced: true },
      { hasStock: false, hasOpenDocuments: true, isReferenced: true },
      { hasStock: false, hasOpenDocuments: false, isReferenced: true },
    ]) {
      expect(branchAssignmentDecision(usage)).toEqual({
        allowed: false,
        reason: "WAREHOUSE_BRANCH_IMMUTABLE",
      })
    }
  })

  it("never carries a reason when the assignment is allowed", () => {
    // A caller must not be able to read a refusal reason off a pass.
    expect(branchAssignmentDecision({ hasStock: false, hasOpenDocuments: false, isReferenced: false }))
      .not.toHaveProperty("reason")
  })

  it("always allows a new warehouse's first assignment", () => {
    expect(initialBranchAssignmentDecision()).toEqual({ allowed: true })
  })
})
