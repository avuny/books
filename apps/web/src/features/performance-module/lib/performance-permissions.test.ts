import { describe, expect, it } from "vitest"
import {
  parsePermissionKey,
  type PermissionKey,
  type PermissionSnapshot,
} from "@avuny/contracts"

import { derivePerformanceAbilities } from "./performance-permissions.js"

/**
 * Build a snapshot from "action:resource" keys. parsePermissionKey turns
 * the hyphenated route key into the catalog-typed tokens (snake_case
 * resource) the snapshot stores, so the statements are a valid
 * PermissionSnapshot with no cast (recruitment/onboarding precedent).
 */
function snapshot(keys: readonly PermissionKey[]): PermissionSnapshot {
  return {
    isOwner: false,
    statements: keys.map((key) => {
      const { action, resource } = parsePermissionKey(key)
      return { effect: "allow" as const, resource, action, resourceId: "*" }
    }),
  }
}

describe("derivePerformanceAbilities", () => {
  it("derives every performance ability from the snapshot", () => {
    const abilities = derivePerformanceAbilities(
      snapshot([
        "list:hr-goal",
        "create:hr-review-cycle",
        "update:hr-review-cycle",
        "close:hr-review",
        "read_all:hr-review",
      ]),
    )
    expect(abilities.canListGoals).toBe(true)
    expect(abilities.canCreateGoal).toBe(false)
    expect(abilities.canCreateReviewCycle).toBe(true)
    // Templates are nested under cycles: list checks list:hr-review-cycle
    // and create/update/delete check update:hr-review-cycle (D-PERF-1).
    expect(abilities.canListReviewTemplates).toBe(false)
    expect(abilities.canCreateReviewTemplate).toBe(true)
    expect(abilities.canUpdateReviewTemplate).toBe(true)
    expect(abilities.canDeleteReviewTemplate).toBe(true)
    // Feedback requests are nested under reviews the same way.
    expect(abilities.canListFeedbackRequests).toBe(false)
    expect(abilities.canCreateFeedbackRequest).toBe(false)
    expect(abilities.canCloseReview).toBe(true)
    expect(abilities.canReadAllReviews).toBe(true)
    expect(abilities.canUpdateReview).toBe(false)
  })

  it("derives nested-row abilities from the parent keys", () => {
    const abilities = derivePerformanceAbilities(
      snapshot(["list:hr-review-cycle", "update:hr-review", "list:hr-review"]),
    )
    expect(abilities.canListReviewTemplates).toBe(true)
    expect(abilities.canCreateReviewTemplate).toBe(false)
    expect(abilities.canListFeedbackRequests).toBe(true)
    expect(abilities.canCreateFeedbackRequest).toBe(true)
    expect(abilities.canDeleteFeedbackRequest).toBe(true)
  })

  it("denies everything on an empty snapshot", () => {
    const abilities = derivePerformanceAbilities(snapshot([]))
    expect(Object.values(abilities).every((v) => v === false)).toBe(true)
  })
})
