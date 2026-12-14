import type { LeadStatus } from "../types.js"

/** Which lifecycle actions the UI may offer for a lead in this status. */
export interface AllowedLeadActions {
  canQualify: boolean
  canDisqualify: boolean
  canConvert: boolean
  canReopen: boolean
}

/**
 * Pure mirror of the server lifecycle (SPEC §3.1; qualify widened to NEW or
 * CONTACTED, LP2 decision — there is no `markContacted` endpoint in v1).
 * The server still enforces every transition; this only decides what the
 * UI offers.
 */
export function allowedLeadActions(status: LeadStatus): AllowedLeadActions {
  return {
    canQualify: status === "NEW" || status === "CONTACTED",
    canDisqualify:
      status === "NEW" ||
      status === "CONTACTED" ||
      status === "QUALIFIED",
    canConvert: status === "QUALIFIED",
    canReopen: status === "DISQUALIFIED",
  }
}
