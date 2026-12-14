import { z } from "@avuny/zod"

import type {
  CreateBranchInput,
  CreateDepartmentInput,
  CreateGradeInput,
  CreatePositionInput,
  DepartmentDto,
  GradeDto,
  OrgStructureStatus,
  PositionDto,
  UpdateBranchInput,
  UpdateDepartmentInput,
  UpdateGradeInput,
  UpdatePositionInput,
  BranchDto,
} from "../types.js"

// Bounds mirror the contract limits (the contracts package is the source
// of truth; these literals must be replaced by the
// `@avuny/contracts/org-structure` constants when they land — see the
// open question in the PR body). Text inputs are always strings, and a
// blank optional field means "not set" (sent as null, or omitted for the
// status and the id links).
const CODE_MIN_LENGTH = 1
const CODE_MAX_LENGTH = 32
const NAME_MIN_LENGTH = 1
const NAME_MAX_LENGTH = 150
const ADDRESS_MAX_LENGTH = 500
const RANK_MIN = 1
const RANK_MAX = 100
const HEADCOUNT_MIN = 0
const HEADCOUNT_MAX = 10000
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Blank → null; a non-blank value must be a uuid. */
const optionalUuid = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .pipe(z.string().regex(UUID_PATTERN, "Invalid id").nullable())

/** Blank → null; a non-blank value must be a non-negative integer. */
const optionalMinorMoney = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : Number(value)))
  .pipe(z.number().int().min(0).nullable())

/**
 * A required integer the form holds as text: blank or non-numeric is a
 * validation error, never 0.
 */
const requiredInt = (min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? Number.NaN : Number(value)))
    .pipe(z.number().int().min(min).max(max))

/** An optional integer the form holds as text: blank means "not set". */
const optionalInt = (min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : Number(value)))
    .pipe(z.number().int().min(min).max(max).nullable())

/** A status the UI may set: ACTIVE / INACTIVE. Blank means "unchanged". */
const optionalStatus = z
  .union([z.enum(["ACTIVE", "INACTIVE"]), z.literal("")])
  .optional()
  .transform((value) =>
    value === "" || value === undefined ? undefined : value,
  )

/** Client-supplied code (backend `Create*Schema` requires it). */
const code = z.string().trim().min(CODE_MIN_LENGTH).max(CODE_MAX_LENGTH)

const bilingualName = {
  nameEn: z.string().trim().min(NAME_MIN_LENGTH).max(NAME_MAX_LENGTH),
  nameAr: z.string().trim().min(NAME_MIN_LENGTH).max(NAME_MAX_LENGTH),
}

const singleName = {
  name: z.string().trim().min(NAME_MIN_LENGTH).max(NAME_MAX_LENGTH),
}

const bilingualTitle = {
  titleEn: z.string().trim().min(NAME_MIN_LENGTH).max(NAME_MAX_LENGTH),
  titleAr: z.string().trim().min(NAME_MIN_LENGTH).max(NAME_MAX_LENGTH),
}

/* -------------------------------- department ------------------------------- */

export const CreateDepartmentFormSchema = z.object({
  code,
  ...bilingualName,
  parentId: optionalUuid,
  headEmployeeId: optionalUuid,
})

export const UpdateDepartmentFormSchema = CreateDepartmentFormSchema.extend({
  status: optionalStatus,
})

export type DepartmentFormInput = z.input<typeof UpdateDepartmentFormSchema>
export type DepartmentFormValues = z.output<typeof UpdateDepartmentFormSchema>

export function toCreateDepartmentInput(
  values: DepartmentFormValues,
): CreateDepartmentInput {
  const { status: _status, ...create } = values
  return create
}

export function toUpdateDepartmentInput(
  values: DepartmentFormValues,
): UpdateDepartmentInput {
  return values
}

export function getCreateDepartmentDefaults(): DepartmentFormInput {
  return { code: "", nameEn: "", nameAr: "", parentId: "", headEmployeeId: "" }
}

export function getUpdateDepartmentDefaults(
  department: DepartmentDto,
): DepartmentFormInput {
  return {
    code: department.code,
    nameEn: department.nameEn,
    nameAr: department.nameAr ?? "",
    parentId: department.parentId ?? "",
    headEmployeeId: department.headEmployeeId ?? "",
    status: department.status,
  }
}

/* -------------------------------- position --------------------------------- */

export const CreatePositionFormSchema = z.object({
  code,
  ...bilingualTitle,
  // Backend: departmentId / headcountPlanned are nullish — a position
  // may have no department and no planned headcount.
  departmentId: optionalUuid,
  gradeId: optionalUuid,
  headcountPlanned: optionalInt(HEADCOUNT_MIN, HEADCOUNT_MAX),
})

export const UpdatePositionFormSchema = CreatePositionFormSchema.extend({
  status: optionalStatus,
})

export type PositionFormInput = z.input<typeof UpdatePositionFormSchema>
export type PositionFormValues = z.output<typeof UpdatePositionFormSchema>

export function toCreatePositionInput(
  values: PositionFormValues,
): CreatePositionInput {
  const { status: _status, ...create } = values
  return create
}

export function toUpdatePositionInput(
  values: PositionFormValues,
): UpdatePositionInput {
  return values
}

export function getCreatePositionDefaults(): PositionFormInput {
  return {
    code: "",
    titleEn: "",
    titleAr: "",
    departmentId: "",
    gradeId: "",
    headcountPlanned: "1",
  }
}

export function getUpdatePositionDefaults(
  position: PositionDto,
): PositionFormInput {
  return {
    code: position.code,
    titleEn: position.titleEn,
    titleAr: position.titleAr ?? "",
    departmentId: position.departmentId ?? "",
    gradeId: position.gradeId ?? "",
    headcountPlanned:
      position.headcountPlanned == null
        ? ""
        : String(position.headcountPlanned),
    status: position.status,
  }
}

/* --------------------------------- branch ---------------------------------- */

export const CreateBranchFormSchema = z.object({
  code,
  ...singleName,
  address: z
    .string()
    .trim()
    .max(ADDRESS_MAX_LENGTH)
    .transform((value) => (value === "" ? null : value)),
})

export const UpdateBranchFormSchema = CreateBranchFormSchema.extend({
  status: optionalStatus,
})

export type BranchFormInput = z.input<typeof UpdateBranchFormSchema>
export type BranchFormValues = z.output<typeof UpdateBranchFormSchema>

export function toCreateBranchInput(
  values: BranchFormValues,
): CreateBranchInput {
  const { status: _status, ...create } = values
  return create
}

export function toUpdateBranchInput(
  values: BranchFormValues,
): UpdateBranchInput {
  return values
}

export function getCreateBranchDefaults(): BranchFormInput {
  return { code: "", name: "", address: "" }
}

export function getUpdateBranchDefaults(branch: BranchDto): BranchFormInput {
  return {
    code: branch.code,
    name: branch.name,
    address: branch.address ?? "",
    status: branch.status,
  }
}

/* ---------------------------------- grade ---------------------------------- */

const gradeBand = z
  .object({
    salaryBandMin: optionalMinorMoney,
    salaryBandMax: optionalMinorMoney,
  })
  .refine(
    (band) =>
      band.salaryBandMin == null ||
      band.salaryBandMax == null ||
      band.salaryBandMax >= band.salaryBandMin,
    { message: "Invalid salary band" },
  )

export const CreateGradeFormSchema = z
  .object({
    code,
    ...singleName,
    rank: requiredInt(RANK_MIN, RANK_MAX),
  })
  .and(gradeBand)

export const UpdateGradeFormSchema = CreateGradeFormSchema.and(
  z.object({ status: optionalStatus }),
)

export type GradeFormInput = z.input<typeof UpdateGradeFormSchema>
export type GradeFormValues = z.output<typeof UpdateGradeFormSchema>

export function toCreateGradeInput(values: GradeFormValues): CreateGradeInput {
  const { status: _status, ...create } = values
  return create
}

export function toUpdateGradeInput(values: GradeFormValues): UpdateGradeInput {
  return values
}

export function getCreateGradeDefaults(): GradeFormInput {
  return {
    code: "",
    name: "",
    rank: "1",
    salaryBandMin: "",
    salaryBandMax: "",
  }
}

export function getUpdateGradeDefaults(grade: GradeDto): GradeFormInput {
  return {
    code: grade.code,
    name: grade.name,
    rank: String(grade.rank),
    salaryBandMin:
      grade.salaryBandMin == null ? "" : String(grade.salaryBandMin),
    salaryBandMax:
      grade.salaryBandMax == null ? "" : String(grade.salaryBandMax),
    status: grade.status,
  }
}

/** Status values the update forms offer. */
export type OrgFormStatus = OrgStructureStatus
