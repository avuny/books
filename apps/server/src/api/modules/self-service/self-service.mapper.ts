import type { HrEmployee, HrProfileChangeRequest } from "@avuny/db"
import type {
  MeEmployeeSummaryDto,
  ProfileChangeRequestDto,
  ProfileChangeRequestStatus,
} from "@avuny/contracts/self-service"

/**
 * Self-service DTO mappers (HR 12, #471). Drizzle `date()` columns are
 * plain YYYY-MM-DD strings, never Date objects: pass them through,
 * never call toISOString() on them. Timestamps convert with
 * toISOString(); nulls stay null. DTOs carry employee ids plus the
 * resolved display names (`requestedByName` / `decidedByName`, #835) —
 * never employee PII (H7): no nationalId / birthDate anywhere.
 *
 * A profile-change proposal for `nationalId` / `birthDate` is
 * sensitive (H7, D-SEC-5/G2): the mapper masks `proposedValue` to
 * null unless the service passes `includeSensitive` (the requester
 * viewing their own proposal, or a non-requester holding
 * `read_sensitive:employee` whose disclosure was audited).
 *
 * The home employee summary carries NO sensitive fields at all
 * (D-EMP-3): `MeEmployeeSummaryDto` is the employee DTO minus
 * `nationalId` / `birthDate` (contracts `schemas.ts`), omitted
 * entirely, for every caller. The full profile read goes through the
 * employee service's `get`, which masks nationalId/birthDate without
 * `read_sensitive:employee` (employee mapper precedent); this module
 * never unmasks them.
 */
/**
 * Display names for a change request, resolved by the service from
 * the member link (never stored, never from the client). Null when
 * the member has no linked employee.
 */
export type ProfileChangeRequestNames = {
  requestedByName: string | null
  decidedByName: string | null
}

export function toProfileChangeRequestDto(
  row: HrProfileChangeRequest,
  names: ProfileChangeRequestNames,
  includeSensitive: boolean
): ProfileChangeRequestDto {
  const sensitiveField = row.field === "nationalId" || row.field === "birthDate"
  return {
    id: row.id,
    orgId: row.orgId,
    employeeId: row.employeeId,
    field: row.field as ProfileChangeRequestDto["field"],
    proposedValue:
      sensitiveField && !includeSensitive ? null : row.proposedValue,
    requestedBy: row.requestedBy,
    requestedByName: names.requestedByName,
    status: row.status as ProfileChangeRequestStatus,
    decidedBy: row.decidedBy,
    decidedByName: names.decidedByName,
    decisionNote: row.decisionNote,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    // The table has no `deleted_at` column (append-only history, H8);
    // the contracts DTO still carries the field, always null here.
    deletedAt: null,
  }
}

export function toMeEmployeeSummaryDto(row: HrEmployee): MeEmployeeSummaryDto {
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    status: row.status as MeEmployeeSummaryDto["status"],
    firstNameEn: row.firstNameEn,
    lastNameEn: row.lastNameEn,
    firstNameAr: row.firstNameAr,
    lastNameAr: row.lastNameAr,
    hireDate: row.hireDate,
    terminationDate: row.terminationDate,
    departmentId: row.departmentId,
    positionId: row.positionId,
    branchId: row.branchId,
    managerId: row.managerId,
    userId: row.userId,
    partyId: row.partyId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}
