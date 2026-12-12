import { describe, expect, it } from "vitest"

import {
  goalStatusOptions,
  reviewCycleStatusOptions,
  reviewStatusOptions,
} from "../lib/performance-transitions.js"
import {
  getUpdateGoalDefaults,
  toUpdateGoalInput,
} from "./goal-form-schema.js"
import {
  getUpdateReviewCycleDefaults,
  toUpdateReviewCycleInput,
} from "./review-cycle-form-schema.js"
import {
  getUpdateReviewDefaults,
  toUpdateReviewInput,
} from "./review-form-schema.js"

/**
 * #1352: the cycle/review/goal edit dialogs opened Status on the
 * "Select a status" placeholder because the update defaults dropped
 * the record's current status and the select only offered transition
 * targets. The defaults now carry the current status, the options
 * list it first, and an untouched save still sends no status.
 */
describe("performance edit-dialog status defaults (#1352)", () => {
  it("goal defaults carry the current status; untouched save sends none", () => {
    const defaults = getUpdateGoalDefaults({
      cycleId: null,
      title: "Ship it",
      target: null,
      weightBps: 5000,
      dueDate: null,
      progress: 10,
      status: "ACTIVE",
    })
    expect(defaults.status).toBe("ACTIVE")
    expect(
      toUpdateGoalInput({ status: "ACTIVE" }, "ACTIVE").status,
    ).toBeUndefined()
    expect(
      toUpdateGoalInput({ status: "COMPLETED" }, "ACTIVE").status,
    ).toBe("COMPLETED")
    expect(goalStatusOptions("DRAFT")).toEqual([
      "DRAFT",
      "ACTIVE",
      "CANCELLED",
    ])
    expect(goalStatusOptions("ACTIVE")).toEqual([
      "ACTIVE",
      "COMPLETED",
      "CANCELLED",
    ])
  })

  it("cycle defaults carry the current status; untouched save sends none", () => {
    const defaults = getUpdateReviewCycleDefaults({
      name: "2026 H1",
      periodStart: "2026-01-01",
      periodEnd: "2026-06-30",
      templateId: null,
      status: "OPEN",
    })
    expect(defaults.status).toBe("OPEN")
    expect(
      toUpdateReviewCycleInput({ status: "OPEN" }, "OPEN").status,
    ).toBeUndefined()
    expect(
      toUpdateReviewCycleInput({ status: "OPEN" }, "DRAFT").status,
    ).toBe("OPEN")
    expect(reviewCycleStatusOptions("DRAFT")).toEqual(["DRAFT", "OPEN"])
    expect(reviewCycleStatusOptions("OPEN")).toEqual(["OPEN"])
  })

  it("review defaults carry the current status; untouched save sends none", () => {
    const defaults = getUpdateReviewDefaults({
      selfSections: [],
      managerSections: [],
      finalRating: null,
      status: "SUBMITTED",
    })
    expect(defaults.status).toBe("SUBMITTED")
    const sections = { selfSections: [], managerSections: [] }
    expect(
      toUpdateReviewInput({ ...sections, status: "SUBMITTED" }, "SUBMITTED")
        .status,
    ).toBeUndefined()
    expect(
      toUpdateReviewInput({ ...sections, status: "REVIEWED" }, "SUBMITTED")
        .status,
    ).toBe("REVIEWED")
    expect(reviewStatusOptions("DRAFT")).toEqual(["DRAFT", "IN_PROGRESS"])
    expect(reviewStatusOptions("REVIEWED")).toEqual(["REVIEWED"])
  })
})
