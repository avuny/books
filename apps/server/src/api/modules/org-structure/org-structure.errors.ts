import { OrgStructureErrorCode } from "@avuny/contracts/org-structure"
import { TranslationErrorCode } from "@avuny/contracts/translations"
import type { ErrorMeta } from "@avuny/utils"

export { OrgStructureErrorCode }

/**
 * HTTP metadata for every org-structure domain error. Statuses follow
 * the lead precedent (lead.errors.ts): not-found 404, conflicts 409,
 * invalid band 422, module disabled 403.
 */
export const orgStructureErrorsHttpMap = {
  HR_DEPARTMENT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Department not found",
  },
  HR_DEPARTMENT_PARENT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "The parent department could not be found in this organization",
  },
  HR_DEPARTMENT_HEAD_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "The department head could not be found in this organization",
  },
  HR_DEPARTMENT_CYCLE: {
    statusCode: 409,
    responseMessage:
      "The parent department would create a reporting cycle",
  },
  HR_DEPARTMENT_REFERENCED: {
    statusCode: 409,
    responseMessage:
      "This department is still referenced and cannot be deleted",
  },
  HR_DEPARTMENT_CODE_CONFLICT: {
    statusCode: 409,
    responseMessage:
      "A department with this code already exists in this organization",
  },
  HR_DEPARTMENT_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "HR is disabled for this organization",
  },
  HR_POSITION_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Position not found",
  },
  HR_POSITION_DEPARTMENT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "The department could not be found in this organization",
  },
  HR_POSITION_GRADE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "The grade could not be found in this organization",
  },
  HR_POSITION_REFERENCED: {
    statusCode: 409,
    responseMessage:
      "This position is still held by employees and cannot be deleted",
  },
  HR_POSITION_CODE_CONFLICT: {
    statusCode: 409,
    responseMessage:
      "A position with this code already exists in this organization",
  },
  HR_POSITION_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "HR is disabled for this organization",
  },
  HR_BRANCH_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Branch not found",
  },
  HR_BRANCH_CODE_CONFLICT: {
    statusCode: 409,
    responseMessage:
      "A branch with this code already exists in this organization",
  },
  HR_BRANCH_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "HR is disabled for this organization",
  },
  HR_GRADE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Grade not found",
  },
  HR_GRADE_REFERENCED: {
    statusCode: 409,
    responseMessage:
      "This grade is still used by positions and cannot be deleted",
  },
  HR_GRADE_CODE_CONFLICT: {
    statusCode: 409,
    responseMessage:
      "A grade with this code already exists in this organization",
  },
  HR_GRADE_INVALID_BAND: {
    statusCode: 422,
    responseMessage: "The salary band minimum must not be above the maximum",
  },
  HR_GRADE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "HR is disabled for this organization",
  },
} as const satisfies Record<OrgStructureErrorCode, ErrorMeta>

/**
 * Translation write refusals (#1946 pilot): every one is a 422 and
 * nothing is written, so the stored map keeps its previous value.
 */
export const translationErrorsHttpMap = {
  TRANSLATION_MAP_INVALID: {
    statusCode: 422,
    responseMessage: "The name translations are not valid",
  },
  TRANSLATION_LOCALE_UNSUPPORTED: {
    statusCode: 422,
    responseMessage: "That locale is not enabled for this field",
  },
  TRANSLATION_VALUE_INVALID: {
    statusCode: 422,
    responseMessage: "A name translation value is not valid",
  },
  TRANSLATION_BASE_LOCALE_INVALID: {
    statusCode: 422,
    responseMessage: "The base locale belongs in the base name field",
  },
} as const satisfies Record<TranslationErrorCode, ErrorMeta>
