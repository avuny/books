import type { PermissionKey } from "@avuny/contracts"

/**
 * Performance permission keys (HR 10, #474). Resource parts are kebab-case,
 * like leave ("list:hr-leave-request") and recruitment
 * ("list:hr-job-opening"); the registry resources are hr_goal /
 * hr_review / hr_review_cycle (REGISTRY.md §4, NAV.md rows 20-21).
 * NAV.md and REGISTRY.md write the keys with underscores
 * (`list:hr_review`); the code precedent wins (D-REC-3).
 *
 * Keys (D-PERF-14): goals are list + CRUD; reviews are list + CRUD +
 * `read_all` + grantable `close` (purchase_order precedent), and keep
 * `delete` (D-PERF-2: SPEC §5 wins over REGISTRY.md §4 — delete is
 * allowed only while the review is not CLOSED and its cycle is not
 * CLOSED); cycles are list + CRUD + grantable `close`. There is no
 * `read_sensitive` for performance: R4 visibility is a scope rule
 * applied in the service (module 13), not a masking rule.
 *
 * Review templates and feedback requests have no registry resource
 * and no separate permission surface (D-PERF-1, D-ONB-8 analogue):
 * their endpoints check the parent resource's key — templates check
 * the cycle key, feedback requests check the review key. The
 * feedback respond flow (PATCH carrying the response) is authorised
 * by respondent identity, not by a permission key (D-PERF-6: only
 * the respondent submits); see review.service.ts.
 */
export const PERFORMANCE_PERMISSIONS = {
  GOAL_LIST: "list:hr-goal",
  GOAL_CREATE: "create:hr-goal",
  GOAL_READ: "read:hr-goal",
  GOAL_UPDATE: "update:hr-goal",
  GOAL_DELETE: "delete:hr-goal",
  REVIEW_LIST: "list:hr-review",
  REVIEW_CREATE: "create:hr-review",
  REVIEW_READ: "read:hr-review",
  REVIEW_UPDATE: "update:hr-review",
  REVIEW_DELETE: "delete:hr-review",
  REVIEW_READ_ALL: "read_all:hr-review",
  REVIEW_CLOSE: "close:hr-review",
  CYCLE_LIST: "list:hr-review-cycle",
  CYCLE_CREATE: "create:hr-review-cycle",
  CYCLE_READ: "read:hr-review-cycle",
  CYCLE_UPDATE: "update:hr-review-cycle",
  CYCLE_DELETE: "delete:hr-review-cycle",
  CYCLE_CLOSE: "close:hr-review-cycle",
} as const satisfies Record<string, PermissionKey>
