import { describe, expect, it } from "vitest"

import {
  allowedFeedbackRequestStatusTargets,
  allowedGoalStatusTargets,
  allowedReviewCycleStatusTargets,
  allowedReviewStatusTargets,
  canCloseReview,
  canCloseReviewCycle,
  canCreateReviewRevision,
  canDeleteGoal,
  canDeleteReview,
  canDeleteReviewCycle,
  canDeleteReviewTemplate,
  canEditGoal,
  canEditReview,
  canEditReviewCycle,
  canEditReviewTemplate,
  canOpenReviewCycle,
  canRespondFeedbackRequest,
  reviewTransitionAction,
} from "./performance-transitions.js"

describe("performance transitions", () => {
  it("goals edit while DRAFT/ACTIVE and delete only while DRAFT", () => {
    expect(canEditGoal("DRAFT")).toBe(true)
    expect(canEditGoal("ACTIVE")).toBe(true)
    expect(canEditGoal("COMPLETED")).toBe(false)
    expect(canEditGoal("CANCELLED")).toBe(false)
    expect(canDeleteGoal("DRAFT")).toBe(true)
    expect(canDeleteGoal("ACTIVE")).toBe(false)
    expect(allowedGoalStatusTargets("DRAFT")).toEqual([
      "ACTIVE",
      "CANCELLED",
    ])
    expect(allowedGoalStatusTargets("ACTIVE")).toEqual([
      "COMPLETED",
      "CANCELLED",
    ])
    expect(allowedGoalStatusTargets("COMPLETED")).toEqual([])
    expect(allowedGoalStatusTargets("CANCELLED")).toEqual([])
  })

  it("cycles edit/delete while not CLOSED, close only while OPEN", () => {
    expect(canEditReviewCycle("DRAFT")).toBe(true)
    expect(canEditReviewCycle("OPEN")).toBe(true)
    expect(canEditReviewCycle("CLOSED")).toBe(false)
    expect(canDeleteReviewCycle("OPEN")).toBe(true)
    expect(canDeleteReviewCycle("CLOSED")).toBe(false)
    expect(canOpenReviewCycle("DRAFT")).toBe(true)
    expect(canOpenReviewCycle("OPEN")).toBe(false)
    expect(canOpenReviewCycle("CLOSED")).toBe(false)
    expect(canCloseReviewCycle("OPEN")).toBe(true)
    expect(canCloseReviewCycle("DRAFT")).toBe(false)
    expect(canCloseReviewCycle("CLOSED")).toBe(false)
    expect(allowedReviewCycleStatusTargets("DRAFT")).toEqual(["OPEN"])
    expect(allowedReviewCycleStatusTargets("OPEN")).toEqual([])
    expect(allowedReviewCycleStatusTargets("CLOSED")).toEqual([])
  })

  it("templates change only while their cycle is not CLOSED", () => {
    expect(canEditReviewTemplate("OPEN")).toBe(true)
    expect(canEditReviewTemplate("CLOSED")).toBe(false)
    expect(canDeleteReviewTemplate("DRAFT")).toBe(true)
    expect(canDeleteReviewTemplate("CLOSED")).toBe(false)
  })

  it("reviews edit/delete never while CLOSED, close only while REVIEWED", () => {
    expect(canEditReview("DRAFT")).toBe(true)
    expect(canEditReview("REVIEWED")).toBe(true)
    expect(canEditReview("CLOSED")).toBe(false)
    expect(canDeleteReview("REVIEWED")).toBe(true)
    expect(canDeleteReview("CLOSED")).toBe(false)
    // A review in a CLOSED cycle is never offered delete (D-PERF-2);
    // with an unknown cycle the review status alone gates.
    expect(canDeleteReview("REVIEWED", "CLOSED")).toBe(false)
    expect(canDeleteReview("REVIEWED", null)).toBe(true)
    expect(canDeleteReview("REVIEWED")).toBe(true)
    expect(canCloseReview("REVIEWED")).toBe(true)
    expect(canCloseReview("SUBMITTED")).toBe(false)
    expect(canCloseReview("CLOSED")).toBe(false)
    expect(allowedReviewStatusTargets("DRAFT")).toEqual(["IN_PROGRESS"])
    expect(allowedReviewStatusTargets("IN_PROGRESS")).toEqual(["SUBMITTED"])
    expect(allowedReviewStatusTargets("SUBMITTED")).toEqual(["REVIEWED"])
    expect(allowedReviewStatusTargets("REVIEWED")).toEqual([])
    expect(allowedReviewStatusTargets("CLOSED")).toEqual([])
  })

  it("reviews name their forward header action per status (#1353)", () => {
    expect(reviewTransitionAction("DRAFT")).toEqual({
      action: "start",
      target: "IN_PROGRESS",
    })
    expect(reviewTransitionAction("IN_PROGRESS")).toEqual({
      action: "submit",
      target: "SUBMITTED",
    })
    expect(reviewTransitionAction("SUBMITTED")).toEqual({
      action: "markReviewed",
      target: "REVIEWED",
    })
    // REVIEWED moves only through the close endpoint; CLOSED is terminal.
    expect(reviewTransitionAction("REVIEWED")).toBeNull()
    expect(reviewTransitionAction("CLOSED")).toBeNull()
  })

  it("feedback responds only while INVITED; revisions only for CLOSED reviews", () => {
    expect(canRespondFeedbackRequest("INVITED")).toBe(true)
    expect(canRespondFeedbackRequest("SUBMITTED")).toBe(false)
    expect(allowedFeedbackRequestStatusTargets("INVITED")).toEqual([
      "SUBMITTED",
    ])
    expect(allowedFeedbackRequestStatusTargets("SUBMITTED")).toEqual([])
    expect(canCreateReviewRevision("CLOSED")).toBe(true)
    expect(canCreateReviewRevision("REVIEWED")).toBe(false)
  })
})
