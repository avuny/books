import { z } from "@avuny/zod"

import type { OrgStructureFormValidationStrings } from "./org-structure-form-validation.js"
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
const optionalUuid = (validation: OrgStructureFormValidationStrings) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .pipe(z.string().regex(UUID_PATTERN, validation.invalidId).nullable())

/** Blank → null; a non-blank value must be a non-negative integer. */
const optionalMinorMoney = (validation: OrgStructureFormValidationStrings) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : Number(value)))
    .pipe(
      z
        .number({ error: validation.invalidNumber })
        .int({ error: validation.notInteger })
        .min(0, { error: validation.numberTooSmall })
        .nullable()
    )

/**
 * A required integer the form holds as text: blank or non-numeric is a
 * validation error, never 0.
 */
const requiredInt = (
  validation: OrgStructureFormValidationStrings,
  min: number,
  max: number,
  tooSmall: string,
  tooBig: string
) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? Number.NaN : Number(value)))
    .pipe(
      z
        .number({ error: validation.invalidNumber })
        .int({ error: validation.notInteger })
        .min(min, { error: tooSmall })
        .max(max, { error: tooBig })
    )

/** An optional integer the form holds as text: blank means "not set". */
const optionalInt = (
  validation: OrgStructureFormValidationStrings,
  min: number,
  max: number,
  tooSmall: string,
  tooBig: string
) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : Number(value)))
    .pipe(
      z
        .number({ error: validation.invalidNumber })
        .int({ error: validation.notInteger })
        .min(min, { error: tooSmall })
        .max(max, { error: tooBig })
        .nullable()
    )

/** A status the UI may set: ACTIVE / INACTIVE. Blank means "unchanged". */
const optionalStatus = (validation: OrgStructureFormValidationStrings) =>
  z
    .union([z.enum(["ACTIVE", "INACTIVE"]), z.literal("")], {
      error: validation.statusInvalid,
    })
    .optional()
    .transform((value) =>
      value === "" || value === undefined ? undefined : value
    )

/** Client-supplied code (backend `Create*Schema` requires it). */
const code = (validation: OrgStructureFormValidationStrings) =>
  z
    .string()
    .trim()
    .min(CODE_MIN_LENGTH, { error: validation.textRequired })
    .max(CODE_MAX_LENGTH, { error: validation.codeTooLong })

const nameText = (validation: OrgStructureFormValidationStrings) =>
  z
    .string()
    .trim()
    .min(NAME_MIN_LENGTH, { error: validation.textRequired })
    .max(NAME_MAX_LENGTH, { error: validation.nameTooLong })

const bilingualName = (validation: OrgStructureFormValidationStrings) => ({
  nameEn: nameText(validation),
  nameAr: nameText(validation),
})

const singleName = (validation: OrgStructureFormValidationStrings) => ({
  name: nameText(validation),
})

const bilingualTitle = (validation: OrgStructureFormValidationStrings) => ({
  titleEn: nameText(validation),
  titleAr: nameText(validation),
})

/* -------------------------------- department ------------------------------- */

export function createDepartmentFormSchema(
  validation: OrgStructureFormValidationStrings
) {
  return z.object({
    code: code(validation),
    ...bilingualName(validation),
    parentId: optionalUuid(validation),
    headEmployeeId: optionalUuid(validation),
  })
}

export function updateDepartmentFormSchema(
  validation: OrgStructureFormValidationStrings
) {
  return createDepartmentFormSchema(validation).extend({
    status: optionalStatus(validation),
  })
}

export type DepartmentFormInput = z.input<
  ReturnType<typeof updateDepartmentFormSchema>
>
export type DepartmentFormValues = z.output<
  ReturnType<typeof updateDepartmentFormSchema>
>

/**
 * The Arabic name the form holds, sent as the write map the API accepts as well as the legacy
 * field (#2077). The server mirrors a legacy-only `nameAr` into the map's `ar` entry, so sending
 * both keeps the two agreeing by construction instead of relying on that mirror - and it is the
 * agreement rule, not the mirror, that a caller gets wrong first.
 */
const arabicNameTranslations = (
  nameAr: string
): { nameTranslations?: Record<string, string> } => {
  const ar = nameAr.trim()
  return ar ? { nameTranslations: { ar } } : {}
}

export function toCreateDepartmentInput(
  // The create schema has no status, the update schema does; both reach this mapper.
  values: DepartmentFormValues | Omit<DepartmentFormValues, "status">
): CreateDepartmentInput {
  const { status: _status, ...create } = values as DepartmentFormValues
  return { ...create, ...arabicNameTranslations(create.nameAr) }
}

export function toUpdateDepartmentInput(
  values: DepartmentFormValues
): UpdateDepartmentInput {
  return { ...values, ...arabicNameTranslations(values.nameAr) }
}

export function getCreateDepartmentDefaults(): DepartmentFormInput {
  return { code: "", nameEn: "", nameAr: "", parentId: "", headEmployeeId: "" }
}

export function getUpdateDepartmentDefaults(
  department: DepartmentDto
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

export function createPositionFormSchema(
  validation: OrgStructureFormValidationStrings
) {
  return z.object({
    code: code(validation),
    ...bilingualTitle(validation),
    // Backend: departmentId / headcountPlanned are nullish — a position
    // may have no department and no planned headcount.
    departmentId: optionalUuid(validation),
    gradeId: optionalUuid(validation),
    headcountPlanned: optionalInt(
      validation,
      HEADCOUNT_MIN,
      HEADCOUNT_MAX,
      validation.numberTooSmall,
      validation.headcountTooBig
    ),
  })
}

export function updatePositionFormSchema(
  validation: OrgStructureFormValidationStrings
) {
  return createPositionFormSchema(validation).extend({
    status: optionalStatus(validation),
  })
}

export type PositionFormInput = z.input<
  ReturnType<typeof updatePositionFormSchema>
>
export type PositionFormValues = z.output<
  ReturnType<typeof updatePositionFormSchema>
>

export function toCreatePositionInput(
  values: PositionFormValues
): CreatePositionInput {
  const { status: _status, ...create } = values
  return create
}

export function toUpdatePositionInput(
  values: PositionFormValues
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
  position: PositionDto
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

export function createBranchFormSchema(
  validation: OrgStructureFormValidationStrings
) {
  return z.object({
    code: code(validation),
    ...singleName(validation),
    address: z
      .string()
      .trim()
      .max(ADDRESS_MAX_LENGTH, { error: validation.addressTooLong })
      .transform((value) => (value === "" ? null : value)),
  })
}

export function updateBranchFormSchema(
  validation: OrgStructureFormValidationStrings
) {
  return createBranchFormSchema(validation).extend({
    status: optionalStatus(validation),
  })
}

export type BranchFormInput = z.input<ReturnType<typeof updateBranchFormSchema>>
export type BranchFormValues = z.output<
  ReturnType<typeof updateBranchFormSchema>
>

export function toCreateBranchInput(
  values: BranchFormValues
): CreateBranchInput {
  const { status: _status, ...create } = values
  return create
}

export function toUpdateBranchInput(
  values: BranchFormValues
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

const gradeBand = (validation: OrgStructureFormValidationStrings) =>
  z
    .object({
      salaryBandMin: optionalMinorMoney(validation),
      salaryBandMax: optionalMinorMoney(validation),
    })
    .refine(
      (band) =>
        band.salaryBandMin == null ||
        band.salaryBandMax == null ||
        band.salaryBandMax >= band.salaryBandMin,
      // A field path, or the error attaches to the root and renders
      // nowhere in the form.
      { message: validation.salaryBandInvalid, path: ["salaryBandMax"] }
    )

export function createGradeFormSchema(
  validation: OrgStructureFormValidationStrings
) {
  return z
    .object({
      code: code(validation),
      ...singleName(validation),
      rank: requiredInt(
        validation,
        RANK_MIN,
        RANK_MAX,
        validation.rankTooSmall,
        validation.rankTooBig
      ),
    })
    .and(gradeBand(validation))
}

export function updateGradeFormSchema(
  validation: OrgStructureFormValidationStrings
) {
  return createGradeFormSchema(validation).and(
    z.object({ status: optionalStatus(validation) })
  )
}

export type GradeFormInput = z.input<ReturnType<typeof updateGradeFormSchema>>
export type GradeFormValues = z.output<ReturnType<typeof updateGradeFormSchema>>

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
