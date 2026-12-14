import { SelfServiceErrorCode } from "@avuny/contracts/self-service"
import type { ErrorMeta } from "@avuny/utils"

export { SelfServiceErrorCode }

/**
 * HTTP metadata for every self-service domain error. Statuses follow the
 * contracts comment in `packages/contracts/src/self-service/errors.ts`
 * (contracts is the authority): not-found 404, scope / module-disabled /
 * self-decision denials 403, conflicts 409. There is no 422 domain code:
 * semantically unusable input is refused by the contracts zod schemas
 * at the route (422 `VALIDATION_ERROR` from the validation hook), and
 * the service backstop for a bypassed boundary maps to
 * `HR_SELF_FORBIDDEN` (see `self-service.rules.ts`). Every code in `SelfServiceErrorCode` has an entry here — the
 * `satisfies` enforces it — even the ones the service never raises, so
 * a route can list them without a missing-key failure. The
 * `responseMessage` values match the contracts locale English strings
 * (the intl translation wins at runtime; this is the fallback).
 *
 * Delegated failures keep the owning module's code and message: the
 * error map (`self-service.error-map.ts`) spreads the leave,
 * attendance, expenses and employee http maps unchanged, so a leave
 * overlap or an already-checked-in clock-in surfaces with the owning
 * module's wording, not a self-service paraphrase.
 */
export const selfServiceErrorsHttpMap = {
  HR_SELF_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Employee self-service is disabled for this organization.",
  },
  HR_SELF_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this self-service action.",
  },
  HR_SELF_EMPLOYEE_NOT_LINKED: {
    statusCode: 404,
    responseMessage:
      "No employee is linked to your account in this organization.",
  },
  HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Profile change request not found.",
  },
  HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE: {
    statusCode: 409,
    responseMessage:
      "This profile change request cannot change state in this way.",
  },
  HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED: {
    statusCode: 409,
    responseMessage: "This profile change request has already been decided.",
  },
  HR_SELF_SELF_DECISION: {
    statusCode: 403,
    responseMessage: "You cannot decide your own profile change request.",
  },
} as const satisfies Record<SelfServiceErrorCode, ErrorMeta>
