import type { EmployeeStatus } from "../types.js"

/** Which actions the UI may offer for an employee in this status. */
export interface AllowedEmployeeActions {
  /** DRAFT → ACTIVE or SUSPENDED → ACTIVE, via `update` with a status field (D-EMP-6). */
  canActivate: boolean
  /** ACTIVE → SUSPENDED, via `update` with a status field (D-EMP-6). */
  canSuspend: boolean
  /** ACTIVE / SUSPENDED → TERMINATED, via the terminate endpoint (D-EMP-4). */
  canTerminate: boolean
  /** Profile fields may be edited (never for TERMINATED — it is terminal). */
  canEdit: boolean
  /** Delete is DRAFT-only with no history; the server enforces the history part. */
  canDelete: boolean
}

/**
 * Pure mirror of the server lifecycle (D-EMP-6, D-EMP-7): DRAFT→ACTIVE,
 * ACTIVE→SUSPENDED, SUSPENDED→ACTIVE, ACTIVE/SUSPENDED→TERMINATED.
 * ON_LEAVE is never set from the employee UI (the leave module owns it,
 * #467) and no transition out of it is offered here; TERMINATED is terminal.
 * The server still enforces every transition; this only decides what the
 * UI offers.
 */
export function allowedEmployeeActions(
  status: EmployeeStatus,
): AllowedEmployeeActions {
  switch (status) {
    case "DRAFT":
      return {
        canActivate: true,
        canSuspend: false,
        canTerminate: false,
        canEdit: true,
        canDelete: true,
      }
    case "ACTIVE":
      return {
        canActivate: false,
        canSuspend: true,
        canTerminate: true,
        canEdit: true,
        canDelete: false,
      }
    case "SUSPENDED":
      return {
        canActivate: true,
        canSuspend: false,
        canTerminate: true,
        canEdit: true,
        canDelete: false,
      }
    case "ON_LEAVE":
      return {
        canActivate: false,
        canSuspend: false,
        canTerminate: false,
        canEdit: true,
        canDelete: false,
      }
    case "TERMINATED":
      return {
        canActivate: false,
        canSuspend: false,
        canTerminate: false,
        canEdit: false,
        canDelete: false,
      }
  }
}

/**
 * Status values the update form may offer for an employee in this status.
 * Empty means the form hides the status field entirely (ON_LEAVE,
 * TERMINATED). TERMINATED is never offered — only the terminate endpoint
 * sets it. DRAFT is never offered — nothing goes back to DRAFT.
 */
export function allowedStatusOptions(
  status: EmployeeStatus,
): ("ACTIVE" | "SUSPENDED")[] {
  switch (status) {
    case "DRAFT":
      return ["ACTIVE"]
    case "ACTIVE":
    case "SUSPENDED":
      return ["ACTIVE", "SUSPENDED"]
    case "ON_LEAVE":
    case "TERMINATED":
      return []
  }
}
