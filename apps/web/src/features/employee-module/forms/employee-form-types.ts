import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { EmployeeStatus } from "../types.js"

/** Localized strings for the employee create/update form. */
export type EmployeeFormCopy = {
  title: string
  description: string
  firstNameEn: FieldCopy
  lastNameEn: FieldCopy
  firstNameAr: FieldCopy
  lastNameAr: FieldCopy
  manager: FieldCopy
  email: FieldCopy
  phone: FieldCopy
  nationalId: FieldCopy
  birthDate: FieldCopy
  hireDate: FieldCopy
  departmentId: FieldCopy
  positionId: FieldCopy
  branchId: FieldCopy
  /**
   * Omitted on create, and on update when the employee's status offers no
   * UI transition (ON_LEAVE, TERMINATED) — then the form hides the field.
   */
  status?: FieldCopy & {
    options: { value: Extract<EmployeeStatus, "ACTIVE" | "SUSPENDED">; label: string }[]
  }
  /** Lock label shown in place of a sensitive value the caller may not read. */
  maskedLabel: string
  submitLabel: string
  submittingLabel: string
}
