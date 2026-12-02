import type { OrgStructureStatus } from "../types.js"

/** Which actions the UI may offer for an org-structure record in this status. */
export interface AllowedOrgStructureActions {
  /** INACTIVE → ACTIVE, via `update` with a status field. */
  canActivate: boolean
  /** ACTIVE → INACTIVE, via `update` with a status field. */
  canSuspend: boolean
  /** Profile fields may be edited in either status. */
  canEdit: boolean
  /**
   * Delete is offered in either status; the server refuses deleting a
   * record referenced by an employee (SPEC R2 / AC3) and the item can
   * instead be marked INACTIVE.
   */
  canDelete: boolean
}

/**
 * Pure mirror of the server lifecycle: ACTIVE ↔ INACTIVE only. The
 * server still enforces every transition; this only decides what the
 * UI offers.
 */
export function allowedOrgStructureActions(
  status: OrgStructureStatus,
): AllowedOrgStructureActions {
  switch (status) {
    case "ACTIVE":
      return {
        canActivate: false,
        canSuspend: true,
        canEdit: true,
        canDelete: true,
      }
    case "INACTIVE":
      return {
        canActivate: true,
        canSuspend: false,
        canEdit: true,
        canDelete: true,
      }
  }
}

/** Status values the update form may offer. */
export function allowedOrgStatusOptions(
  _status: OrgStructureStatus,
): OrgStructureStatus[] {
  return ["ACTIVE", "INACTIVE"]
}
