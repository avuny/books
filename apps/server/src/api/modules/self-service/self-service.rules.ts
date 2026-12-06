import {
  SELF_SERVICE_PROFILE_CHANGE_FIELDS,
  SELF_SERVICE_PROPOSED_VALUE_MAX_LENGTH,
  SelfServiceErrorCode,
  type ProfileChangeField,
  type ProfileChangeRequestDecision,
  type ProfileChangeRequestStatus,
} from "@avuny/contracts/self-service"
import type { HrProfileChangeRequest } from "@avuny/db"
import type { SelfServiceCode } from "./self-service.types.js"

/**
 * Pure self-service rules (HR 12, #471). No repository, no clock, no I/O:
 * the service resolves the inputs and this file only decides, so it is
 * unit-testable without a repository (leave.rules.ts / expenses.rules.ts
 * precedent).
 *
 * Field allow-list (SPEC §3: "for fields employees may request but not
 * edit"): the employee may request a correction to their own names and
 * to the two sensitive identity fields they cannot edit themselves
 * (national id, birth date — the correction itself is HR-approved, and
 * the proposed value never reaches a log). Everything else — code,
 * status, hire/termination dates, department, position, branch,
 * manager, user/party links, pay — is HR-managed and is not
 * requestable in v1. The allow-list is `SELF_SERVICE_PROFILE_CHANGE_FIELDS`
 * from contracts (open question D-SS-6: the list is a proposal for
 * Bot-001 / Khaled to confirm).
 *
 * RECONCILED (Bot-007, 2026-12-05): contracts defines NO
 * `*_INVALID_FIELD` error code — the field enum is enforced at the
 * route by `CreateProfileChangeRequestSchema` (a bad field is 422
 * `VALIDATION_ERROR` from the validation hook before the service ever
 * runs). This file's backstop therefore maps a disallowed field (or a
 * bad proposed value) that somehow reaches the service to
 * `HR_SELF_FORBIDDEN`: the member is not permitted to request a
 * change to that field. It is a backstop only, never the HTTP path.
 */

export type ProfileChangeRequestValidation =
  | { ok: true; value: { field: ProfileChangeField; proposedValue: string } }
  | { ok: false; error: SelfServiceCode; msg: string }

export function isAllowedProfileChangeField(
  field: string
): field is ProfileChangeField {
  return (SELF_SERVICE_PROFILE_CHANGE_FIELDS as readonly string[]).includes(field)
}

/**
 * Validate a create payload before anything is stored. The contracts
 * schema already enforces the field enum and the value length; this
 * rule is the service-side backstop (same check, no I/O) so the unit
 * spec can pin the refusal without a schema round-trip. A proposed
 * value is always a non-empty string in v1: contracts
 * `CreateProfileChangeRequestSchema` requires `proposedValue: string`
 * (min 1), so `null` (requesting a field be cleared) is refused here
 * too — there is no clear-a-field flow in v1.
 */
export function validateProfileChangeRequest(input: {
  field: string
  proposedValue: string | null | undefined
}): ProfileChangeRequestValidation {
  if (!isAllowedProfileChangeField(input.field)) {
    return {
      ok: false,
      error: SelfServiceErrorCode.HR_SELF_FORBIDDEN,
      msg: "This profile field cannot be changed by request",
    }
  }
  const proposedValue = input.proposedValue
  if (
    proposedValue === undefined ||
    proposedValue === null ||
    proposedValue.trim().length === 0 ||
    proposedValue.length > SELF_SERVICE_PROPOSED_VALUE_MAX_LENGTH
  ) {
    return {
      ok: false,
      error: SelfServiceErrorCode.HR_SELF_FORBIDDEN,
      msg: "The proposed value must be between 1 and 500 characters",
    }
  }
  return {
    ok: true,
    value: {
      field: input.field,
      proposedValue: proposedValue.trim(),
    },
  }
}

export type DecideCheck =
  | { ok: true; value: { decision: ProfileChangeRequestDecision } }
  | { ok: false; error: SelfServiceCode; msg: string }

/**
 * Decide gate (H12 + single-decision rule). Order matters: a request
 * that is already decided answers ALREADY_DECIDED even to its own
 * requester (existence of the decision is not the leak — the requester
 * owns the request); a DRAFT row answers INVALID_STATE; only then is
 * the self-decision refusal reached.
 */
export function canDecideProfileChangeRequest(
  row: HrProfileChangeRequest,
  actorId: string,
  decision: ProfileChangeRequestDecision
): DecideCheck {
  if (row.status === "APPROVED" || row.status === "REJECTED") {
    return {
      ok: false,
      error:
        SelfServiceErrorCode.HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED,
      msg: "This profile change request has already been decided",
    }
  }
  if (row.status !== "PENDING") {
    return {
      ok: false,
      error:
        SelfServiceErrorCode.HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE,
      msg: "This profile change request cannot change state in this way",
    }
  }
  if (row.requestedBy === actorId) {
    return {
      ok: false,
      error: SelfServiceErrorCode.HR_SELF_SELF_DECISION,
      msg: "You cannot decide your own profile change request",
    }
  }
  return { ok: true, value: { decision } }
}

/** Statuses in which a request still blocks disabling the module. */
export function isUnresolvedProfileChangeRequest(
  status: ProfileChangeRequestStatus
): boolean {
  return status === "DRAFT" || status === "PENDING"
}

export const selfServiceRules = {
  isAllowedProfileChangeField,
  validateProfileChangeRequest,
  canDecideProfileChangeRequest,
  isUnresolvedProfileChangeRequest,
}

export type SelfServiceRules = typeof selfServiceRules
