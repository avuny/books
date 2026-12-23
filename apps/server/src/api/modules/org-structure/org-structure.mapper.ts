import type {
  HrBranch,
  HrDepartment,
  HrGrade,
  HrPosition,
} from "@avuny/db"
import type {
  BranchDto,
  BranchListItemDto,
  DepartmentDto,
  DepartmentListItemDto,
  GradeDto,
  GradeListItemDto,
  OrgStructureStatus,
  PositionDto,
  PositionListItemDto,
} from "@avuny/contracts/org-structure"

/**
 * D-ORG-10 / SPEC R3 — the salary band is sensitive (H7): a grade DTO
 * carries the band only for callers WITH `read_sensitive:hr-grade`;
 * without it the band reads as null (employee birthDate precedent —
 * a null, not a masked string, because the field is a number).
 * Masked values never round-trip back into a write: the service never
 * accepts a masked value as input.
 */
export function toDepartmentDto(row: HrDepartment): DepartmentDto {
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    status: row.status as OrgStructureStatus,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    nameTranslations: row.nameTranslations ?? {},
    parentId: row.parentId,
    headEmployeeId: row.headEmployeeId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

/** Departments carry no sensitive fields, so the list item is the DTO. */
export function toDepartmentListItemDto(
  row: HrDepartment
): DepartmentListItemDto {
  return toDepartmentDto(row)
}

/**
 * R3 — vacancyCount is headcount_planned minus ACTIVE holders, floored
 * at 0; null when no headcount is planned. headcountExceeded is the
 * R3 warning (advice only, never a block).
 */
export function toPositionDto(
  row: HrPosition,
  vacancy: { vacancyCount: number | null; headcountExceeded: boolean }
): PositionDto {
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    status: row.status as OrgStructureStatus,
    titleEn: row.titleEn,
    titleAr: row.titleAr,
    departmentId: row.departmentId,
    gradeId: row.gradeId,
    headcountPlanned: row.headcountPlanned,
    vacancyCount: vacancy.vacancyCount,
    headcountExceeded: vacancy.headcountExceeded,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

export function toPositionListItemDto(
  row: HrPosition,
  vacancy: { vacancyCount: number | null; headcountExceeded: boolean }
): PositionListItemDto {
  return toPositionDto(row, vacancy)
}

export function toBranchDto(row: HrBranch): BranchDto {
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    status: row.status as OrgStructureStatus,
    name: row.name,
    address: row.address,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

/** Branches carry no sensitive fields, so the list item is the DTO. */
export function toBranchListItemDto(row: HrBranch): BranchListItemDto {
  return toBranchDto(row)
}

export function toGradeDto(row: HrGrade, includeSensitive: boolean): GradeDto {
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    status: row.status as OrgStructureStatus,
    name: row.name,
    rank: row.rank,
    salaryBandMin: includeSensitive ? row.salaryBandMin : null,
    salaryBandMax: includeSensitive ? row.salaryBandMax : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

/**
 * List rows NEVER carry sensitive fields (SPEC R3 / H7): the salary
 * band is omitted entirely, for every caller — even one holding
 * `read_sensitive:hr-grade`.
 */
export function toGradeListItemDto(row: HrGrade): GradeListItemDto {
  const { salaryBandMin: _salaryBandMin, salaryBandMax: _salaryBandMax, ...dto } =
    toGradeDto(row, false)
  return dto
}
