import { z } from "@avuny/zod"
import { TranslationMapSchema, TranslationWriteMapSchema } from "../translations/schemas.js"
import {
  ORG_CHART_MAX_DEPTH,
  ORG_STRUCTURE_ADDRESS_MAX_LENGTH,
  ORG_STRUCTURE_BAND_MIN,
  ORG_STRUCTURE_CODE_MAX_LENGTH,
  ORG_STRUCTURE_CODE_MIN_LENGTH,
  ORG_STRUCTURE_DEFAULT_PAGE,
  ORG_STRUCTURE_DEFAULT_PAGE_SIZE,
  ORG_STRUCTURE_GRADE_RANK_MIN,
  ORG_STRUCTURE_HEADCOUNT_MIN,
  ORG_STRUCTURE_MAX_PAGE_SIZE,
  ORG_STRUCTURE_NAME_MAX_LENGTH,
  ORG_STRUCTURE_NAME_MIN_LENGTH,
  ORG_STRUCTURE_OPTION_DEFAULT_LIMIT,
  ORG_STRUCTURE_OPTION_MAX_LIMIT,
  ORG_STRUCTURE_SEARCH_MAX_LENGTH,
  ORG_STRUCTURE_STATUSES,
  ORG_STRUCTURE_TITLE_MAX_LENGTH,
  ORG_STRUCTURE_TITLE_MIN_LENGTH,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const OrgStructureStatusSchema = z.enum(ORG_STRUCTURE_STATUSES)

const OrgStructureCodeSchema = z
  .string()
  .trim()
  .min(ORG_STRUCTURE_CODE_MIN_LENGTH)
  .max(ORG_STRUCTURE_CODE_MAX_LENGTH)

const OrgStructureNameSchema = z
  .string()
  .trim()
  .min(ORG_STRUCTURE_NAME_MIN_LENGTH)
  .max(ORG_STRUCTURE_NAME_MAX_LENGTH)

const OrgStructureTitleSchema = z
  .string()
  .trim()
  .min(ORG_STRUCTURE_TITLE_MIN_LENGTH)
  .max(ORG_STRUCTURE_TITLE_MAX_LENGTH)

/** Salary band bound in minor units (bigint in the DB, H7 sensitive). */
const SalaryBandBoundSchema = z
  .number()
  .int()
  .min(ORG_STRUCTURE_BAND_MIN)

const ListQueryBase = {
  page: z.coerce.number().int().min(1).default(ORG_STRUCTURE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ORG_STRUCTURE_MAX_PAGE_SIZE)
    .default(ORG_STRUCTURE_DEFAULT_PAGE_SIZE),
  status: OrgStructureStatusSchema.optional(),
  // No `.transform()` here: a transform after `.optional()` makes the
  // key REQUIRED in the inferred output type, which breaks direct
  // service callers that omit it (employee precedent). Empty strings
  // are normalized downstream: the service passes `query.search ||
  // undefined` and the repository treats a falsy search as no filter.
  search: z.string().trim().max(ORG_STRUCTURE_SEARCH_MAX_LENGTH).optional(),
}

const OptionsQueryBase = {
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(ORG_STRUCTURE_OPTION_MAX_LIMIT)
    .default(ORG_STRUCTURE_OPTION_DEFAULT_LIMIT),
  cursor: z.string().optional(),
  search: z.string().trim().max(ORG_STRUCTURE_SEARCH_MAX_LENGTH).optional(),
}

/* ================= department ================= */

/**
 * CreateDepartmentSchema — POST body (SPEC §3).
 * The code is client-supplied, unique per organization (R: duplicate
 * codes are refused with HR_DEPARTMENT_CODE_CONFLICT, 409). Initial
 * status is always ACTIVE, set by the service, never by the client:
 * org-structure has no DRAFT status. `parentId` / `headEmployeeId`
 * are soft references (plain uuid, no FK — D-EMP-1): the parent must
 * exist in this organization and must not create a cycle (R1); the
 * head must be an employee of this organization when supplied.
 */
export const CreateDepartmentSchema = z.object({
  code: OrgStructureCodeSchema,
  nameEn: OrgStructureNameSchema,
  nameAr: OrgStructureNameSchema,
  /**
   * Translations of the name keyed by locale (#1946 pilot). `en` inside the map
   * means the English base, which is `nameEn`; the server validates the map with
   * the shared `validateTranslationWrite` helper and merges it atomically.
   */
  nameTranslations: TranslationWriteMapSchema.optional(),
  parentId: z.string().uuid().nullish(),
  headEmployeeId: z.string().uuid().nullish(),
})
export type CreateDepartmentInput = z.infer<typeof CreateDepartmentSchema>

/**
 * UpdateDepartmentSchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 * `status` moves ACTIVE <-> INACTIVE only (the enum has no other value);
 * INACTIVE is how a referenced department is retired instead of deleted (R2).
 */
export const UpdateDepartmentSchema = z
  .object({
    code: OrgStructureCodeSchema.optional(),
    nameEn: OrgStructureNameSchema.optional(),
    nameAr: OrgStructureNameSchema.optional(),
    nameTranslations: TranslationWriteMapSchema.optional(),
    parentId: z.string().uuid().nullable().optional(),
    headEmployeeId: z.string().uuid().nullable().optional(),
    status: OrgStructureStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateDepartmentInput = z.infer<typeof UpdateDepartmentSchema>

export const DepartmentParamSchema = z.object({
  departmentId: z.string().uuid(),
})
export type DepartmentParam = z.infer<typeof DepartmentParamSchema>

export const DepartmentOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  parentId: z.string().uuid().optional(),
})
export type DepartmentOffsetListQuery = z.infer<
  typeof DepartmentOffsetListQuerySchema
>

/** Cursor-paginated `{ id, name }` options for reusable selectors (lead pattern). */
export const DepartmentOptionsSchema = z.object({ ...OptionsQueryBase })
export type DepartmentOptionsQuery = z.infer<typeof DepartmentOptionsSchema>

export const DepartmentOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type DepartmentOptionCursor = z.infer<typeof DepartmentOptionCursorSchema>

/** `DepartmentOptionDto` is the cursor row (employee precedent). */
export const DepartmentOptionDtoSchema = DepartmentOptionCursorSchema
export type DepartmentOptionDto = z.infer<typeof DepartmentOptionDtoSchema>

export const DepartmentDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  code: z
    .string()
    .min(ORG_STRUCTURE_CODE_MIN_LENGTH)
    .max(ORG_STRUCTURE_CODE_MAX_LENGTH),
  status: OrgStructureStatusSchema,
  nameEn: z.string(),
  nameAr: z.string(),
  /**
   * The stored translation map (#1946 pilot). Always present on a row because the
   * column is notNull with a default; a reader resolves through it with
   * `resolveTranslation`, and `nameAr` stays as the legacy mirror.
   */
  nameTranslations: TranslationMapSchema,
  parentId: z.string().uuid().nullable(),
  headEmployeeId: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type DepartmentDto = z.infer<typeof DepartmentDtoSchema>

/** Departments carry no sensitive fields, so the list item is the DTO. */
export const DepartmentListItemDtoSchema = DepartmentDtoSchema
export type DepartmentListItemDto = z.infer<typeof DepartmentListItemDtoSchema>

export const DepartmentOffsetListResponseSchema = z.object({
  items: z.array(DepartmentListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type DepartmentOffsetListResponse = z.infer<
  typeof DepartmentOffsetListResponseSchema
>

export const DeleteDepartmentResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteDepartmentResponse = z.infer<
  typeof DeleteDepartmentResponseSchema
>

/* ================= position ================= */

/**
 * CreatePositionSchema — POST body (SPEC §3).
 * `departmentId` / `gradeId` are soft references (plain uuid, no FK):
 * when supplied they must exist in this organization
 * (HR_POSITION_DEPARTMENT_NOT_FOUND / HR_POSITION_GRADE_NOT_FOUND,
 * 404). `headcountPlanned` is advice only (R3): exceeding it warns,
 * never blocks. Initial status is always ACTIVE, set by the service.
 */
export const CreatePositionSchema = z.object({
  code: OrgStructureCodeSchema,
  titleEn: OrgStructureTitleSchema,
  titleAr: OrgStructureTitleSchema,
  departmentId: z.string().uuid().nullish(),
  gradeId: z.string().uuid().nullish(),
  headcountPlanned: z.number().int().min(ORG_STRUCTURE_HEADCOUNT_MIN).nullish(),
})
export type CreatePositionInput = z.infer<typeof CreatePositionSchema>

export const UpdatePositionSchema = z
  .object({
    code: OrgStructureCodeSchema.optional(),
    titleEn: OrgStructureTitleSchema.optional(),
    titleAr: OrgStructureTitleSchema.optional(),
    departmentId: z.string().uuid().nullable().optional(),
    gradeId: z.string().uuid().nullable().optional(),
    headcountPlanned: z
      .number()
      .int()
      .min(ORG_STRUCTURE_HEADCOUNT_MIN)
      .nullable()
      .optional(),
    status: OrgStructureStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdatePositionInput = z.infer<typeof UpdatePositionSchema>

export const PositionParamSchema = z.object({
  positionId: z.string().uuid(),
})
export type PositionParam = z.infer<typeof PositionParamSchema>

export const PositionOffsetListQuerySchema = z.object({
  ...ListQueryBase,
  departmentId: z.string().uuid().optional(),
  gradeId: z.string().uuid().optional(),
})
export type PositionOffsetListQuery = z.infer<
  typeof PositionOffsetListQuerySchema
>

export const PositionOptionsSchema = z.object({ ...OptionsQueryBase })
export type PositionOptionsQuery = z.infer<typeof PositionOptionsSchema>

export const PositionOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type PositionOptionCursor = z.infer<typeof PositionOptionCursorSchema>

/** `PositionOptionDto` is the cursor row (employee precedent). */
export const PositionOptionDtoSchema = PositionOptionCursorSchema
export type PositionOptionDto = z.infer<typeof PositionOptionDtoSchema>

/**
 * Position DTO. `vacancyCount` is headcount_planned minus ACTIVE
 * employees holding the position, floored at 0 — null when no headcount
 * is planned. `headcountExceeded` (R3) is true when ACTIVE holders
 * exceed the plan: a warning, never a block.
 */
export const PositionDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  code: z
    .string()
    .min(ORG_STRUCTURE_CODE_MIN_LENGTH)
    .max(ORG_STRUCTURE_CODE_MAX_LENGTH),
  status: OrgStructureStatusSchema,
  titleEn: z.string(),
  titleAr: z.string(),
  departmentId: z.string().uuid().nullable(),
  gradeId: z.string().uuid().nullable(),
  headcountPlanned: z.number().int().nullable(),
  vacancyCount: z.number().int().nullable(),
  headcountExceeded: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type PositionDto = z.infer<typeof PositionDtoSchema>

export const PositionListItemDtoSchema = PositionDtoSchema
export type PositionListItemDto = z.infer<typeof PositionListItemDtoSchema>

export const PositionOffsetListResponseSchema = z.object({
  items: z.array(PositionListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type PositionOffsetListResponse = z.infer<
  typeof PositionOffsetListResponseSchema
>

export const DeletePositionResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeletePositionResponse = z.infer<
  typeof DeletePositionResponseSchema
>

/* ================= branch ================= */

/**
 * CreateBranchSchema — POST body (SPEC §3, D-HR-4: HR-only work units,
 * they do not replace warehouses). Initial status is always ACTIVE,
 * set by the service.
 */
export const CreateBranchSchema = z.object({
  code: OrgStructureCodeSchema,
  name: OrgStructureNameSchema,
  address: z
    .string()
    .trim()
    .max(ORG_STRUCTURE_ADDRESS_MAX_LENGTH)
    .nullish(),
})
export type CreateBranchInput = z.infer<typeof CreateBranchSchema>

export const UpdateBranchSchema = z
  .object({
    code: OrgStructureCodeSchema.optional(),
    name: OrgStructureNameSchema.optional(),
    address: z
      .string()
      .trim()
      .max(ORG_STRUCTURE_ADDRESS_MAX_LENGTH)
      .nullable()
      .optional(),
    status: OrgStructureStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateBranchInput = z.infer<typeof UpdateBranchSchema>

export const BranchParamSchema = z.object({
  branchId: z.string().uuid(),
})
export type BranchParam = z.infer<typeof BranchParamSchema>

export const BranchOffsetListQuerySchema = z.object({ ...ListQueryBase })
export type BranchOffsetListQuery = z.infer<typeof BranchOffsetListQuerySchema>

export const BranchOptionsSchema = z.object({ ...OptionsQueryBase })
export type BranchOptionsQuery = z.infer<typeof BranchOptionsSchema>

export const BranchOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type BranchOptionCursor = z.infer<typeof BranchOptionCursorSchema>

/** `BranchOptionDto` is the cursor row (employee precedent). */
export const BranchOptionDtoSchema = BranchOptionCursorSchema
export type BranchOptionDto = z.infer<typeof BranchOptionDtoSchema>

export const BranchDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  code: z
    .string()
    .min(ORG_STRUCTURE_CODE_MIN_LENGTH)
    .max(ORG_STRUCTURE_CODE_MAX_LENGTH),
  status: OrgStructureStatusSchema,
  name: z.string(),
  address: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type BranchDto = z.infer<typeof BranchDtoSchema>

/** Branches carry no sensitive fields, so the list item is the DTO. */
export const BranchListItemDtoSchema = BranchDtoSchema
export type BranchListItemDto = z.infer<typeof BranchListItemDtoSchema>

export const BranchOffsetListResponseSchema = z.object({
  items: z.array(BranchListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type BranchOffsetListResponse = z.infer<
  typeof BranchOffsetListResponseSchema
>

export const DeleteBranchResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteBranchResponse = z.infer<typeof DeleteBranchResponseSchema>

/* ================= grade ================= */

/**
 * CreateGradeSchema — POST body (SPEC §3).
 * The salary band (min/max, minor units) is optional and SENSITIVE
 * (H7 / D-ORG-10): never in lists, null on read without
 * `read_sensitive:hr_grade`, never in logs or activity metadata.
 * A band min above its max is refused (HR_GRADE_INVALID_BAND, 422):
 * the schema rejects it here and the service rejects it for direct
 * callers (employee terminate-reason precedent). `rank` orders grades
 * within the organization (1 = first).
 */
export const CreateGradeSchema = z
  .object({
    code: OrgStructureCodeSchema,
    name: OrgStructureNameSchema,
    rank: z.number().int().min(ORG_STRUCTURE_GRADE_RANK_MIN),
    salaryBandMin: SalaryBandBoundSchema.nullish(),
    salaryBandMax: SalaryBandBoundSchema.nullish(),
  })
  .refine(
    (v) =>
      v.salaryBandMin == null ||
      v.salaryBandMax == null ||
      v.salaryBandMin <= v.salaryBandMax,
    { message: "Salary band min must not be above salary band max" }
  )
export type CreateGradeInput = z.infer<typeof CreateGradeSchema>

export const UpdateGradeSchema = z
  .object({
    code: OrgStructureCodeSchema.optional(),
    name: OrgStructureNameSchema.optional(),
    rank: z.number().int().min(ORG_STRUCTURE_GRADE_RANK_MIN).optional(),
    salaryBandMin: SalaryBandBoundSchema.nullable().optional(),
    salaryBandMax: SalaryBandBoundSchema.nullable().optional(),
    status: OrgStructureStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateGradeInput = z.infer<typeof UpdateGradeSchema>

export const GradeParamSchema = z.object({
  gradeId: z.string().uuid(),
})
export type GradeParam = z.infer<typeof GradeParamSchema>

export const GradeOffsetListQuerySchema = z.object({ ...ListQueryBase })
export type GradeOffsetListQuery = z.infer<typeof GradeOffsetListQuerySchema>

export const GradeOptionsSchema = z.object({ ...OptionsQueryBase })
export type GradeOptionsQuery = z.infer<typeof GradeOptionsSchema>

export const GradeOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type GradeOptionCursor = z.infer<typeof GradeOptionCursorSchema>

/** `GradeOptionDto` is the cursor row (employee precedent). */
export const GradeOptionDtoSchema = GradeOptionCursorSchema
export type GradeOptionDto = z.infer<typeof GradeOptionDtoSchema>

export const GradeDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  code: z
    .string()
    .min(ORG_STRUCTURE_CODE_MIN_LENGTH)
    .max(ORG_STRUCTURE_CODE_MAX_LENGTH),
  status: OrgStructureStatusSchema,
  name: z.string(),
  rank: z.number().int(),
  // Sensitive (H7 / D-ORG-10): null unless the caller holds
  // `read_sensitive:hr_grade`; never in lists, logs or audit metadata.
  salaryBandMin: z.number().int().nullable(),
  salaryBandMax: z.number().int().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type GradeDto = z.infer<typeof GradeDtoSchema>

/**
 * List rows never carry sensitive fields (H7): the salary band is
 * omitted entirely, not merely nulled.
 */
export const GradeListItemDtoSchema = GradeDtoSchema.omit({
  salaryBandMin: true,
  salaryBandMax: true,
})
export type GradeListItemDto = z.infer<typeof GradeListItemDtoSchema>

export const GradeOffsetListResponseSchema = z.object({
  items: z.array(GradeListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type GradeOffsetListResponse = z.infer<
  typeof GradeOffsetListResponseSchema
>

export const DeleteGradeResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteGradeResponse = z.infer<typeof DeleteGradeResponseSchema>

/* ================= org chart ================= */

/**
 * One employee node in the chart (SPEC §4 R4, AC4). Only employees
 * the caller may see are present (scope-filtered by the service);
 * no sensitive fields are ever carried — the node has no national id,
 * birth date or compensation data at all.
 *
 * The interface is written out by hand because the schema is
 * recursive: `z.lazy` refers back to the schema itself, so TypeScript
 * cannot infer the type and needs the explicit `z.ZodType` annotation.
 */
export interface OrgChartEmployeeNode {
  id: string
  code: string
  name: string
  positionId: string | null
  positionTitle: string | null
  managerId: string | null
  reports: OrgChartEmployeeNode[]
}

export const OrgChartEmployeeNodeSchema: z.ZodType<OrgChartEmployeeNode> = z
  .object({
    id: z.string().uuid(),
    code: z.string(),
    name: z.string(),
    positionId: z.string().uuid().nullable(),
    positionTitle: z.string().nullable(),
    managerId: z.string().uuid().nullable(),
    reports: z.array(z.lazy(() => OrgChartEmployeeNodeSchema)),
  })
  // Recursive schema: register it as a named OpenAPI component so the
  // spec generator emits a `$ref` instead of inlining it forever
  // (zod-to-openapi recurses into `z.lazy` and overflows the stack).
  // The ref id is the string first argument — `ref` is not a valid
  // key of the metadata object.
  .openapi("OrgChartEmployeeNode")

/**
 * One department node. `headEmployee` is null when the department
 * has no head or the head is outside the caller's scope. `employees`
 * are the visible employees of this department arranged by
 * `manager_id` (a report whose manager sits in another department, or
 * outside the caller's scope, is a root of this department's list).
 * `children` are the sub-departments, one level deeper.
 *
 * Recursive like the employee node above, so the interface is written
 * out by hand and the schema carries an explicit `z.ZodType`
 * annotation (TypeScript cannot infer a recursive schema's type).
 */
export interface OrgChartDepartmentNode {
  id: string
  code: string
  nameEn: string
  nameAr: string
  headEmployee: { id: string; name: string } | null
  children: OrgChartDepartmentNode[]
  employees: OrgChartEmployeeNode[]
}

export const OrgChartDepartmentNodeSchema: z.ZodType<OrgChartDepartmentNode> = z
  .object({
    id: z.string().uuid(),
    code: z.string(),
    nameEn: z.string(),
    nameAr: z.string(),
    headEmployee: z
      .object({ id: z.string().uuid(), name: z.string() })
      .nullable(),
    children: z.array(z.lazy(() => OrgChartDepartmentNodeSchema)),
    employees: z.array(OrgChartEmployeeNodeSchema),
  })
  // Recursive schema: named OpenAPI component, see the employee node
  // above — without the ref the spec generator recurses forever.
  .openapi("OrgChartDepartmentNode")

/**
 * Org chart response (SPEC §4 R4). `depth` is the deepest department
 * level returned, `depthCap` is ORG_CHART_MAX_DEPTH (10), and
 * `truncated` is true when deeper departments exist beyond the cap.
 * `unassignedEmployees` are the visible employees with no department,
 * arranged by `manager_id` the same way.
 */
export const OrgChartResponseSchema = z.object({
  departments: z.array(OrgChartDepartmentNodeSchema),
  unassignedEmployees: z.array(OrgChartEmployeeNodeSchema),
  depth: z.number().int(),
  depthCap: z.literal(ORG_CHART_MAX_DEPTH),
  truncated: z.boolean(),
})
export type OrgChartResponse = z.infer<typeof OrgChartResponseSchema>
