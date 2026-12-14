import { LeaveErrorCode } from "@avuny/contracts/leave"
import type { ErrorMeta } from "@avuny/utils"

export { LeaveErrorCode }

/**
 * HTTP metadata for every Leave domain error. Statuses follow the
 * contracts comment in `packages/contracts/src/leave/errors.ts`
 * (contracts is the authority): not-found 404, scope / module-disabled
 * / self-approval denials 403, conflicts 409 (including insufficient
 * balance and invalid state), semantically unusable input 422. Every
 * code in `LeaveErrorCode` has an entry here — the `satisfies`
 * enforces it — even the ones the service never raises (ledger
 * not-found, policy referenced, invalid half-day), so a route can
 * list them without a missing-key failure.
 *
 * Reconciled 2026-12-03 (Bot-007): the server's draft codes were
 * mapped onto the contracts codes — HR_LEAVE_NOT_FOUND /
 * HR_LEAVE_FORBIDDEN / HR_LEAVE_MODULE_DISABLED /
 * HR_LEAVE_REQUEST_TYPE_NOT_FOUND / HR_LEAVE_REQUEST_NOT_APPROVER /
 * HR_LEAVE_REQUEST_NOT_EDITABLE / NOT_CANCELLABLE / NOT_PENDING /
 * HR_LEAVE_REQUEST_NO_WORKING_DAYS no longer exist. The per-call-site
 * mapping is: not-found → the specific resource *_NOT_FOUND;
 * NOT_APPROVER → HR_LEAVE_REQUEST_FORBIDDEN; MODULE_DISABLED → the
 * per-resource *_MODULE_DISABLED; NOT_EDITABLE / NOT_CANCELLABLE /
 * NOT_PENDING → HR_LEAVE_REQUEST_INVALID_STATE; NO_WORKING_DAYS →
 * HR_LEAVE_REQUEST_INVALID_DATE_RANGE.
 */
export const leaveErrorsHttpMap = {
  HR_LEAVE_REQUEST_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Leave request not found",
  },
  HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found",
  },
  HR_LEAVE_REQUEST_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this leave action",
  },
  HR_LEAVE_REQUEST_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Leave requests are disabled for this organization",
  },
  HR_LEAVE_REQUEST_OVERLAP: {
    statusCode: 409,
    responseMessage:
      "This request overlaps an approved leave request for the employee",
  },
  HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE: {
    statusCode: 409,
    responseMessage: "The leave balance is not enough for this request",
  },
  HR_LEAVE_REQUEST_SELF_APPROVAL: {
    statusCode: 403,
    responseMessage: "You cannot approve your own leave request",
  },
  HR_LEAVE_REQUEST_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This leave request cannot change in its current state",
  },
  HR_LEAVE_REQUEST_ALREADY_DECIDED: {
    statusCode: 409,
    responseMessage: "This leave request has already been decided",
  },
  HR_LEAVE_REQUEST_INVALID_DATE_RANGE: {
    statusCode: 422,
    responseMessage: "The end date must be on or after the start date",
  },
  HR_LEAVE_REQUEST_INVALID_HALF_DAY: {
    statusCode: 422,
    responseMessage: "Half-day flags apply only to a single-day request",
  },
  HR_LEAVE_TYPE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Leave type not found",
  },
  HR_LEAVE_TYPE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Leave types are disabled for this organization",
  },
  HR_LEAVE_TYPE_CODE_CONFLICT: {
    statusCode: 409,
    responseMessage: "A leave type with this code already exists",
  },
  HR_LEAVE_TYPE_REFERENCED: {
    statusCode: 409,
    responseMessage:
      "This leave type is still used by policies, requests or ledger entries",
  },
  HR_LEAVE_POLICY_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Leave policy not found",
  },
  HR_LEAVE_POLICY_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Leave policies are disabled for this organization",
  },
  HR_LEAVE_POLICY_OVERLAP: {
    statusCode: 409,
    responseMessage:
      "A leave policy already covers this leave type and scope for these dates",
  },
  HR_LEAVE_POLICY_REFERENCED: {
    statusCode: 409,
    responseMessage: "This policy is still in use and cannot be deleted",
  },
  HR_LEAVE_LEDGER_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Leave ledger entry not found",
  },
  HR_LEAVE_LEDGER_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Leave balances are disabled for this organization",
  },
  HR_LEAVE_LEDGER_ACCRUAL_DUPLICATE: {
    statusCode: 409,
    responseMessage:
      "This accrual has already been recorded for this employee and period",
  },
  HR_LEAVE_LEDGER_INVALID_ADJUSTMENT: {
    statusCode: 422,
    responseMessage: "A ledger adjustment must move the balance",
  },
  HR_LEAVE_ACCRUAL_INVALID_PERIOD: {
    statusCode: 422,
    responseMessage: "The accrual period must be YYYY-MM",
  },
} as const satisfies Record<LeaveErrorCode, ErrorMeta>
