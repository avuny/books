import type { HrEmployee } from "@avuny/db"
import type {
  EmployeeDto,
  EmployeeListItemDto,
  EmployeeStatus,
} from "@avuny/contracts/employee"

/**
 * D-EMP-3 / SPEC R3 — masking for callers WITHOUT `read_sensitive:employee`.
 * The national id keeps only its last 4 characters visible; the birth
 * date is withheld entirely (null). Masked values never round-trip back
 * into a write: the service never accepts a masked value as input.
 */
export function maskNationalId(value: string | null): string | null {
  if (value === null) return null
  if (value.length <= 4) return "•".repeat(value.length)
  return "•".repeat(value.length - 4) + value.slice(-4)
}

export function toEmployeeDto(
  row: HrEmployee,
  includeSensitive: boolean
): EmployeeDto {
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    status: row.status as EmployeeStatus,
    firstNameEn: row.firstNameEn,
    lastNameEn: row.lastNameEn,
    firstNameAr: row.firstNameAr,
    lastNameAr: row.lastNameAr,
    // Drizzle `date()` columns are plain YYYY-MM-DD strings, never
    // Date objects: pass them through, never call toISOString() on
    // them. (createdAt/updatedAt/deletedAt are timestamps, so they
    // stay Date -> toISOString() below.) There is no termination
    // reason on the DTO: hr_employees has no reason column (SPEC §3);
    // the terminate reason lives on the hr_employee_job_history row.
    nationalId: includeSensitive ? row.nationalId : maskNationalId(row.nationalId),
    birthDate: includeSensitive ? row.birthDate : null,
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

/**
 * List rows NEVER carry sensitive fields (SPEC R3 / H7): `nationalId`
 * and `birthDate` are omitted entirely, for every caller — even one
 * holding `read_sensitive:employee`.
 */
export function toEmployeeListItemDto(row: HrEmployee): EmployeeListItemDto {
  const { nationalId: _nationalId, birthDate: _birthDate, ...dto } =
    toEmployeeDto(row, false)
  return dto
}
