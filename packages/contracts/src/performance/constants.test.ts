import { describe, expect, it } from "vitest"
import {
  FEEDBACK_REQUEST_STATUSES,
  GOAL_STATUSES,
  PERFORMANCE_AUDIT_EVENTS,
  REVIEW_CYCLE_STATUSES,
  REVIEW_STATUSES,
} from "./constants.js"

describe("performance constants", () => {
  it("goal statuses cover draft, active, completed and cancelled", () => {
    expect(GOAL_STATUSES).toEqual([
      "DRAFT",
      "ACTIVE",
      "COMPLETED",
      "CANCELLED",
    ])
  })

  it("review cycle statuses cover draft, open and closed", () => {
    expect(REVIEW_CYCLE_STATUSES).toEqual(["DRAFT", "OPEN", "CLOSED"])
  })

  it("review statuses cover draft to closed", () => {
    expect(REVIEW_STATUSES).toEqual([
      "DRAFT",
      "IN_PROGRESS",
      "SUBMITTED",
      "REVIEWED",
      "CLOSED",
    ])
  })

  it("feedback request statuses cover invited and submitted", () => {
    expect(FEEDBACK_REQUEST_STATUSES).toEqual(["INVITED", "SUBMITTED"])
  })

  it("audit events are namespaced per resource", () => {
    expect(PERFORMANCE_AUDIT_EVENTS.GOAL_CREATED).toBe("hr_goal.created")
    expect(PERFORMANCE_AUDIT_EVENTS.REVIEW_CYCLE_CLOSED).toBe(
      "hr_review_cycle.closed"
    )
    expect(PERFORMANCE_AUDIT_EVENTS.REVIEW_CLOSED).toBe("hr_review.closed")
    expect(PERFORMANCE_AUDIT_EVENTS.REVIEW_DELETED).toBe(
      "hr_review.deleted"
    )
  })
})
