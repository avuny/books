import { UnitErrorCode } from "@avuny/contracts"
import type { ErrorMeta } from "@avuny/utils"

export { UnitErrorCode }

export const unitErrorsHttpMap = {
  UNIT_NOT_FOUND: { statusCode: 404, responseMessage: "Unit not found" },
  UNIT_FORBIDDEN: { statusCode: 403, responseMessage: "You do not have access to this unit" },
  UNIT_NAME_TAKEN: { statusCode: 409, responseMessage: "A unit with this name already exists" },
  UNIT_SYMBOL_TAKEN: { statusCode: 409, responseMessage: "A unit with this symbol already exists" },
  UNIT_SYSTEM_IMMUTABLE: { statusCode: 400, responseMessage: "System units cannot be modified or deleted" },
  UNIT_IN_USE: { statusCode: 409, responseMessage: "This unit is used and cannot be deleted" },
  UNIT_TYPE_IMMUTABLE: { statusCode: 422, responseMessage: "Unit measurement type cannot be changed" },
} as const satisfies Record<UnitErrorCode, ErrorMeta>

/**
 * The shared translation denials this module can return (#2071), declared here rather
 * than imported from the org-structure module: the module dependency graph is enforced
 * by `module-deps.test.ts`, and `unit -> org-structure` is not an edge the domain has.
 * Four constants are cheaper than a false edge in that graph, and the wording is the
 * unit's own.
 */
export const unitTranslationErrorsHttpMap = {
  TRANSLATION_MAP_INVALID: { statusCode: 422, responseMessage: "The name translations are not valid" },
  TRANSLATION_LOCALE_UNSUPPORTED: {
    statusCode: 422,
    responseMessage: "That locale is not enabled for this field",
  },
  TRANSLATION_VALUE_INVALID: { statusCode: 422, responseMessage: "A name translation value is not valid" },
  TRANSLATION_BASE_LOCALE_INVALID: {
    statusCode: 422,
    responseMessage: "The base language cannot be stored as a translation",
  },
} as const
