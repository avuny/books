import type { ErrorMeta } from "@avuny/utils"
import type { DataExchangeErrorCode } from "@avuny/contracts"

export const dataExchangeErrorsHttpMap = {
  DATA_EXCHANGE_FORBIDDEN: { statusCode: 403, responseMessage: "You do not have access to import or export this data" },
  DATA_EXCHANGE_JOB_NOT_FOUND: { statusCode: 404, responseMessage: "Job not found" },
  IMPORT_INVALID_STATE: { statusCode: 409, responseMessage: "This action is not allowed in the job's current state" },
  IMPORT_VALIDATION_STALE: { statusCode: 409, responseMessage: "Validate again before starting" },
  IMPORT_LOCKED: { statusCode: 409, responseMessage: "Another import for this data is already running" },
  IMPORT_TOO_MANY_OPEN_JOBS: { statusCode: 409, responseMessage: "Too many open import jobs" },
  IMPORT_FILE_TOO_LARGE: { statusCode: 413, responseMessage: "The file is over the size limit" },
  IMPORT_FILE_EMPTY: { statusCode: 422, responseMessage: "The file has no rows" },
  IMPORT_FILE_UNREADABLE: { statusCode: 422, responseMessage: "The file could not be read" },
  IMPORT_ENTITY_UNSUPPORTED: { statusCode: 400, responseMessage: "This type of data cannot be imported yet" },
  IMPORT_MODE_UNSUPPORTED: { statusCode: 400, responseMessage: "Existing records of this type cannot be updated by import" },
  IMPORT_MAPPING_INVALID: { statusCode: 422, responseMessage: "The mapping is not valid" },
  IMPORT_PERMISSION_REVOKED: { statusCode: 403, responseMessage: "Your permission changed, so the import was paused" },
  IMPORT_CONFIRMATION_REQUIRED: { statusCode: 422, responseMessage: "Type the confirmation phrase to post" },
  IMPORT_POST_REJECTED: { statusCode: 422, responseMessage: "The books rejected the opening balances" },
  EXPORT_ENTITY_UNSUPPORTED: { statusCode: 400, responseMessage: "This type of data cannot be exported yet" },
  EXPORT_TOO_MANY_JOBS: { statusCode: 409, responseMessage: "Too many exports are running" },
  EXPORT_INVALID_STATE: { statusCode: 409, responseMessage: "This action is not allowed in the export's current state" },
  EXPORT_TOO_LARGE: { statusCode: 413, responseMessage: "The export is over the size limit" },
  EXPORT_RELATION_LIMIT: { statusCode: 422, responseMessage: "Too many related records for this export" },
  EXPORT_EXPIRED: { statusCode: 410, responseMessage: "The export file has expired" },
  EXPORT_NOT_READY: { statusCode: 409, responseMessage: "The export file is not ready yet" },
  TEMPLATE_NOT_FOUND: { statusCode: 404, responseMessage: "Template not found" },
  TEMPLATE_NAME_TAKEN: { statusCode: 409, responseMessage: "A template with this name already exists" },
  TEMPLATE_FORBIDDEN: { statusCode: 403, responseMessage: "Only the owner can change this template" },
  TEMPLATE_INVALID: { statusCode: 422, responseMessage: "The template definition is not valid" },
  EXPORT_FIELD_FORBIDDEN: { statusCode: 403, responseMessage: "You do not have access to one of the selected fields" },
} as const satisfies Record<DataExchangeErrorCode, ErrorMeta>

/**
 * The entitlement code the service returns when the suite that owns an entity is off for the
 * organization. It is the same code and status the route group gate returns, not a data-exchange code.
 */
export const moduleNotEnabledHttp = {
  MODULE_NOT_ENABLED: { statusCode: 403, responseMessage: "This module is not enabled for this organization." },
} as const satisfies Record<string, ErrorMeta>
