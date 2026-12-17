import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { OrgStructureStatus } from "../types.js"
import type { OrgStructureFormValidationStrings } from "./org-structure-form-validation.js"

/** Localized strings for an org-structure create/update form. */
export type OrgResourceFormCopy = {
  title: string
  description: string
  /** Client-supplied code (backend `Create*Schema` requires it). */
  code: FieldCopy
  /** Omitted on create; on update offers ACTIVE / INACTIVE. */
  status?: FieldCopy & {
    options: { value: OrgStructureStatus; label: string }[]
  }
  /** Lock label shown in place of a sensitive value the caller may not read. */
  maskedLabel: string
  submitLabel: string
  submittingLabel: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: OrgStructureFormValidationStrings
}

/** Bilingual name (departments and positions keep nameEn/nameAr). */
export type BilingualNameFormCopy = OrgResourceFormCopy & {
  nameEn: FieldCopy
  nameAr: FieldCopy
}

export type DepartmentFormCopy = BilingualNameFormCopy & {
  parent: FieldCopy
  headEmployee: FieldCopy
}

export type PositionFormCopy = BilingualNameFormCopy & {
  titleEn: FieldCopy
  titleAr: FieldCopy
  department: FieldCopy
  grade: FieldCopy
  headcountPlanned: FieldCopy
}

export type BranchFormCopy = OrgResourceFormCopy & {
  /** Single name (backend `BranchDto.name`). */
  name: FieldCopy
  address: FieldCopy
}

export type GradeFormCopy = OrgResourceFormCopy & {
  /** Single name (backend `GradeDto.name`). */
  name: FieldCopy
  rank: FieldCopy
  salaryBandMin: FieldCopy
  salaryBandMax: FieldCopy
  /** Note under the salary band (minor units, sensitive). */
  salaryNote: string
}
