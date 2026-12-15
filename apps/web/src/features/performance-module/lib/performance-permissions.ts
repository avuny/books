import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { PerformanceAbilities } from "../types.js"

/**
 * Pure permission derivation for the performance UI. Hiding is cosmetic
 * only; the server enforces every performance permission. Keys are
 * hyphenated (D-REC-3, D-PERF-14). Templates are nested rows under
 * cycles (D-PERF-1): template list checks `list:hr-review-cycle` and
 * template create/update/delete check `update:hr-review-cycle`, the
 * parent's key (onboarding nested-row precedent). Feedback requests are
 * nested rows under reviews the same way: list checks
 * `list:hr-review`, create/delete check `update:hr-review`. Responding
 * is respondent-gated server-side (D-PERF-6), not a permission key.
 */
export function derivePerformanceAbilities(
  snapshot: PermissionSnapshot,
): PerformanceAbilities {
  const canUpdateReviewCycle = hasPermission(
    snapshot,
    "update:hr-review-cycle",
  )
  const canUpdateReview = hasPermission(snapshot, "update:hr-review")
  return {
    canListGoals: hasPermission(snapshot, "list:hr-goal"),
    canCreateGoal: hasPermission(snapshot, "create:hr-goal"),
    canReadGoal: hasPermission(snapshot, "read:hr-goal"),
    canUpdateGoal: hasPermission(snapshot, "update:hr-goal"),
    canDeleteGoal: hasPermission(snapshot, "delete:hr-goal"),
    canListReviewCycles: hasPermission(snapshot, "list:hr-review-cycle"),
    canCreateReviewCycle: hasPermission(
      snapshot,
      "create:hr-review-cycle",
    ),
    canReadReviewCycle: hasPermission(snapshot, "read:hr-review-cycle"),
    canUpdateReviewCycle,
    canDeleteReviewCycle: hasPermission(
      snapshot,
      "delete:hr-review-cycle",
    ),
    canCloseReviewCycle: hasPermission(snapshot, "close:hr-review-cycle"),
    canListReviewTemplates: hasPermission(
      snapshot,
      "list:hr-review-cycle",
    ),
    canCreateReviewTemplate: canUpdateReviewCycle,
    canUpdateReviewTemplate: canUpdateReviewCycle,
    canDeleteReviewTemplate: canUpdateReviewCycle,
    canListReviews: hasPermission(snapshot, "list:hr-review"),
    canCreateReview: hasPermission(snapshot, "create:hr-review"),
    canReadReview: hasPermission(snapshot, "read:hr-review"),
    canUpdateReview,
    canDeleteReview: hasPermission(snapshot, "delete:hr-review"),
    canCloseReview: hasPermission(snapshot, "close:hr-review"),
    canReadAllReviews: hasPermission(snapshot, "read_all:hr-review"),
    canListFeedbackRequests: hasPermission(snapshot, "list:hr-review"),
    canCreateFeedbackRequest: canUpdateReview,
    canDeleteFeedbackRequest: canUpdateReview,
  }
}
