import type {
  AttendanceCorrectionStatus,
  AttendanceRecordStatus,
  AttendanceStatus,
} from "../types.js"

/** Which actions the UI may offer for an attendance record in this status. */
export interface AllowedAttendanceRecordActions {
  /** OPEN → clock out and close the record. */
  canClockOut: boolean
  /** CLOSED → request a correction (R3). */
  canRequestCorrection: boolean
}

/**
 * Pure mirror of the server lifecycle: OPEN → CLOSED → CORRECTED
 * (only through an approved correction). The server still enforces
 * every transition; this only decides what the UI offers.
 */
export function allowedAttendanceRecordActions(
  status: AttendanceRecordStatus,
): AllowedAttendanceRecordActions {
  switch (status) {
    case "OPEN":
      return { canClockOut: true, canRequestCorrection: false }
    case "CLOSED":
      return { canClockOut: false, canRequestCorrection: true }
    case "CORRECTED":
      return { canClockOut: false, canRequestCorrection: false }
  }
}

/** Which actions the UI may offer for a correction in this status. */
export interface AllowedAttendanceCorrectionActions {
  /** PENDING → approve or reject (never your own request, H12). */
  canDecide: boolean
}

export function allowedAttendanceCorrectionActions(
  status: AttendanceCorrectionStatus,
): AllowedAttendanceCorrectionActions {
  switch (status) {
    case "PENDING":
      return { canDecide: true }
    case "APPROVED":
    case "REJECTED":
      return { canDecide: false }
  }
}

/** Which actions the UI may offer for a shift / calendar / holiday / rule in this status. */
export interface AllowedAttendanceResourceActions {
  /** INACTIVE → ACTIVE, via `update` with a status field. */
  canActivate: boolean
  /** ACTIVE → INACTIVE, via `update` with a status field. */
  canSuspend: boolean
  /** Profile fields may be edited in either status. */
  canEdit: boolean
  /**
   * Delete is offered in either status; the server refuses deleting a
   * record that is still referenced (a shift assigned to employees, a
   * calendar that still has holidays) and the item can instead be
   * marked INACTIVE.
   */
  canDelete: boolean
}

/**
 * Pure mirror of the server lifecycle: ACTIVE ↔ INACTIVE only. The
 * server still enforces every transition; this only decides what the
 * UI offers.
 */
export function allowedAttendanceResourceActions(
  status: AttendanceStatus,
): AllowedAttendanceResourceActions {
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

/** Status values the update forms offer. */
export function allowedAttendanceStatusOptions(
  _status: AttendanceStatus,
): AttendanceStatus[] {
  return ["ACTIVE", "INACTIVE"]
}
