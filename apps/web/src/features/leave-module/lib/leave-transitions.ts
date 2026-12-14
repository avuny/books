import type { LeaveRequestStatus } from "../types.js"

/** Which actions the UI may offer for a leave request in this status. */
export interface AllowedLeaveRequestActions {
  /** DRAFT only, via `submitLeaveRequest` (checks overlap + balance). */
  canSubmit: boolean
  /** DRAFT only, via `update`. */
  canEdit: boolean
  /** DRAFT / PENDING, via the cancel endpoint. */
  canCancel: boolean
  /** PENDING only, via `decideLeaveRequest` (D-HR-7: manager, then HR). */
  canApprove: boolean
  /** PENDING only, via `decideLeaveRequest` with REJECTED (a note is optional). */
  canReject: boolean
  /**
   * Never true: there is no leave-request delete (D-LVE-1 — cancel
   * instead). Kept in the shape so call sites read `canDelete` and
   * offer nothing; the server has no delete endpoint.
   */
  canDelete: false
}

/**
 * Pure mirror of the server lifecycle (SPEC §3: DRAFT, PENDING, APPROVED,
 * REJECTED, CANCELLED). APPROVED, REJECTED and CANCELLED are terminal —
 * nothing moves out of them. The server still enforces every transition;
 * this only decides what the UI offers.
 */
export function allowedLeaveRequestActions(
  status: LeaveRequestStatus,
): AllowedLeaveRequestActions {
  switch (status) {
    case "DRAFT":
      return {
        canSubmit: true,
        canEdit: true,
        canCancel: true,
        canApprove: false,
        canReject: false,
        canDelete: false,
      }
    case "PENDING":
      return {
        canSubmit: false,
        canEdit: false,
        canCancel: true,
        canApprove: true,
        canReject: true,
        canDelete: false,
      }
    case "APPROVED":
    case "REJECTED":
    case "CANCELLED":
      return {
        canSubmit: false,
        canEdit: false,
        canCancel: false,
        canApprove: false,
        canReject: false,
        canDelete: false,
      }
  }
}
