import type {
  BranchDto,
  BranchListItemDto,
  BranchOffsetListResponse,
  BranchOptionDto,
  CreateBranchInput,
  CreateDepartmentInput,
  CreateGradeInput,
  CreatePositionInput,
  DeleteBranchResponse,
  DeleteDepartmentResponse,
  DeleteGradeResponse,
  DeletePositionResponse,
  DepartmentDto,
  DepartmentListItemDto,
  DepartmentOffsetListResponse,
  DepartmentOptionDto,
  GradeDto,
  GradeListItemDto,
  GradeOffsetListResponse,
  GradeOptionDto,
  OrgChartDepartmentNode,
  OrgChartEmployeeNode,
  OrgChartResponse,
  OrgStructureStatus,
  PositionDto,
  PositionListItemDto,
  PositionOffsetListResponse,
  PositionOptionDto,
  UpdateBranchInput,
  UpdateDepartmentInput,
  UpdateGradeInput,
  UpdatePositionInput,
} from "@avuny/contracts/org-structure"
import { ORG_STRUCTURE_STATUSES } from "@avuny/contracts/org-structure"

export type {
  BranchDto,
  BranchListItemDto,
  BranchOffsetListResponse,
  BranchOptionDto,
  CreateBranchInput,
  CreateDepartmentInput,
  CreateGradeInput,
  CreatePositionInput,
  DeleteBranchResponse,
  DeleteDepartmentResponse,
  DeleteGradeResponse,
  DeletePositionResponse,
  DepartmentDto,
  DepartmentListItemDto,
  DepartmentOffsetListResponse,
  DepartmentOptionDto,
  GradeDto,
  GradeListItemDto,
  GradeOffsetListResponse,
  GradeOptionDto,
  OrgChartDepartmentNode,
  OrgChartEmployeeNode,
  OrgChartResponse,
  OrgStructureStatus,
  PositionDto,
  PositionListItemDto,
  PositionOffsetListResponse,
  PositionOptionDto,
  UpdateBranchInput,
  UpdateDepartmentInput,
  UpdateGradeInput,
  UpdatePositionInput,
}
export { ORG_STRUCTURE_STATUSES }

// Contract surface, aligned to the backend (`@avuny/contracts/
// org-structure` schemas.ts, 2026-12-02 — the backend is the authority;
// if a name or field differs there, this file is the single place to
// align — the web never redefines a shape):
// - DepartmentDto: id, orgId, code, status, nameEn (string),
//   nameAr (string, never null), parentId (string | null),
//   headEmployeeId (string | null), createdAt, updatedAt,
//   deletedAt (string | null). DepartmentListItemDto is the same shape.
// - PositionDto: id, orgId, code, status, titleEn, titleAr (both
//   string, never null), departmentId (string | null), gradeId
//   (string | null), headcountPlanned (number | null),
//   vacancyCount (number | null: planned minus ACTIVE holders,
//   floored at 0, null when nothing is planned),
//   headcountExceeded (boolean: ACTIVE holders exceed the plan),
//   createdAt, updatedAt, deletedAt. PositionListItemDto is the same
//   shape — there is no `activeEmployeeCount` anywhere.
// - BranchDto: id, orgId, code, status, name (a single string, not
//   nameEn/nameAr), address (string | null), createdAt, updatedAt,
//   deletedAt.
// - GradeDto: id, orgId, code, status, name (a single string),
//   rank (number), salaryBandMin / salaryBandMax (minor units,
//   number | null — sensitive), createdAt, updatedAt, deletedAt.
//   GradeListItemDto omits salaryBandMin and salaryBandMax entirely.
// - OrgChartResponse (the raw response, not the ApiEnvelope):
//   departments (OrgChartDepartmentNode[]), unassignedEmployees
//   (OrgChartEmployeeNode[]), depth (number), depthCap (10),
//   truncated (boolean). OrgChartDepartmentNode: id, code, nameEn,
//   nameAr, headEmployee ({ id, name } | null), children
//   (OrgChartDepartmentNode[]), employees (OrgChartEmployeeNode[]).
//   OrgChartEmployeeNode: id, code, name, positionId (string | null),
//   positionTitle (string | null), managerId (string | null),
//   reports (OrgChartEmployeeNode[]).
// - OrgStructureStatus is "ACTIVE" | "INACTIVE" only.
// - Codes are client-supplied and required on every create input
//   (unlike employees, whose code is server-generated).

// UI-only types live here, never in the contracts.

/** List tab scope: every record, or one status. */
export type OrgStructureScope = "all" | OrgStructureStatus

/**
 * What the signed-in user may do with one org-structure resource; used
 * ONLY to show/hide UI. `canReadSensitive` is meaningful for grades
 * (salary band) and false for the other resources.
 */
export interface ResourceAbilities {
  canList: boolean
  canCreate: boolean
  canRead: boolean
  canUpdate: boolean
  canDelete: boolean
  canReadSensitive: boolean
}

/** Abilities for all four resources, keyed by resource. */
export interface OrgStructureAbilities {
  department: ResourceAbilities
  position: ResourceAbilities
  branch: ResourceAbilities
  grade: ResourceAbilities
}
