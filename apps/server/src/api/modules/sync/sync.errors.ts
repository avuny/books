import { SyncErrorCode } from "@avuny/contracts/sync"
import type { ErrorMeta } from "@avuny/utils"

export { SyncErrorCode }

/**
 * HTTP metadata for every Sync domain error. Statuses follow the
 * contracts error-table convention: 404 not found, 409 conflict /
 * in-flight, 422 validation / expired / not writable, 403 disabled,
 * 410 checkpoint expired (Google Calendar / Microsoft Graph delta
 * contract — the client must bootstrap from scratch).
 */
export const syncErrorsHttpMap = {
  SYNC_IDEMPOTENCY_CONFLICT: {
    statusCode: 422,
    responseMessage: "This sync entry was already applied with different content",
  },
  SYNC_IDEMPOTENCY_IN_FLIGHT: {
    statusCode: 409,
    responseMessage: "This sync entry is already being processed",
  },
  SYNC_VERSION_CONFLICT: {
    statusCode: 409,
    responseMessage: "This record changed on the server since your phone last synced",
  },
  SYNC_ENTITY_NOT_WRITABLE: {
    statusCode: 422,
    responseMessage: "This record is read-only offline and cannot be changed from the phone",
  },
  SYNC_ENTITY_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "The synced record could not be found",
  },
  SYNC_UNSUPPORTED_ENTITY: {
    statusCode: 422,
    responseMessage: "This type of record cannot be synced yet",
  },
  SYNC_UNSUPPORTED_SCHEMA_VERSION: {
    statusCode: 422,
    responseMessage: "This app version speaks an outdated sync protocol. Update the app to sync.",
  },
  SYNC_CHECKPOINT_EXPIRED: {
    statusCode: 410,
    responseMessage: "Your sync checkpoint expired. A full resync is required.",
  },
  SYNC_CHECKPOINT_INVALID: {
    statusCode: 422,
    responseMessage: "The sync checkpoint is invalid",
  },
  SYNC_PAYMENT_EXPIRED: {
    statusCode: 422,
    responseMessage:
      "This pending payment expired (72 hours after capture) and was not posted",
  },
  SYNC_CAPTURE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Sync capture not found",
  },
  SYNC_VALIDATION_FAILED: {
    statusCode: 422,
    responseMessage: "The change failed server re-validation and was not applied",
  },
  SYNC_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Sync is disabled for this organization",
  },
} as const satisfies Record<SyncErrorCode, ErrorMeta>
