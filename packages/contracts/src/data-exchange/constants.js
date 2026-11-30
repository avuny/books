/** Import job lifecycle (R11, import.md section 10). PAUSED: permission revoked or repeated chunk errors. EXPIRED: abandoned. */
export const IMPORT_JOB_STATUSES = [
    "UPLOADED",
    "ANALYZED",
    "MAPPED",
    "VALIDATING",
    "READY",
    "PROCESSING",
    "PAUSED",
    "COMPLETED",
    "COMPLETED_WITH_ERRORS",
    "FAILED",
    "CANCELLED",
    "EXPIRED",
];
/** Final states: the job never changes again except retention cleanup. */
export const IMPORT_JOB_FINAL_STATUSES = [
    "COMPLETED",
    "COMPLETED_WITH_ERRORS",
    "FAILED",
    "CANCELLED",
    "EXPIRED",
];
/** Allowed transitions (import.md section 10). Anything else is IMPORT_INVALID_STATE. */
export const IMPORT_JOB_TRANSITIONS = {
    UPLOADED: ["ANALYZED", "CANCELLED", "EXPIRED", "FAILED"],
    ANALYZED: ["MAPPED", "CANCELLED", "EXPIRED"],
    MAPPED: ["MAPPED", "VALIDATING", "CANCELLED", "EXPIRED"],
    VALIDATING: ["READY", "MAPPED", "CANCELLED", "FAILED", "PAUSED"],
    READY: ["MAPPED", "VALIDATING", "PROCESSING", "CANCELLED", "EXPIRED"],
    PROCESSING: ["COMPLETED", "COMPLETED_WITH_ERRORS", "FAILED", "PAUSED", "CANCELLED"],
    PAUSED: ["PROCESSING", "CANCELLED", "FAILED"],
    COMPLETED: [],
    COMPLETED_WITH_ERRORS: ["PROCESSING"],
    FAILED: ["PROCESSING"],
    CANCELLED: [],
    EXPIRED: [],
};
export const IMPORT_MODES = ["CREATE_ONLY", "UPDATE_ONLY", "UPSERT"];
export const IMPORT_ERROR_POLICIES = ["SKIP_INVALID", "STOP_ON_ERROR"];
export const IMPORT_SOURCE_SYSTEMS = ["generic", "quickbooks", "zoho", "odoo"];
export const IMPORT_ROW_ACTIONS = ["CREATE", "UPDATE", "SKIP", "UNCHANGED", "REJECT"];
export const IMPORT_ROW_STATUSES = [
    "PENDING",
    "CLAIMED",
    "DONE",
    "FAILED",
    "RETRY",
    "SKIPPED",
];
export const EXPORT_JOB_STATUSES = [
    "QUEUED",
    "GENERATING",
    "READY",
    "FAILED",
    "CANCELLED",
    "EXPIRED",
];
export const EXPORT_FORMATS = ["csv", "xlsx", "json"];
export const MAPPING_TEMPLATE_KINDS = ["IMPORT", "EXPORT"];
export const MAPPING_TEMPLATE_VISIBILITIES = ["PRIVATE", "ORG"];
export const EXPORT_FILE_OWNER_KINDS = ["EXPORT", "IMPORT_REPORT"];
export const EXPORT_FILE_KINDS = ["data", "rejected", "results", "warnings", "manifest"];
/** Limits (security.md section 3). The server decides; the browser only mirrors them. */
export const DATA_EXCHANGE_LIMITS = {
    rowsPerPage: 500,
    totalRows: 5_000,
    columns: 200,
    cellLength: 10_000,
    requestBodyBytes: 6 * 1024 * 1024,
    openJobsPerOrg: 3,
    concurrentExportsPerUser: 1,
    fileNameMaxLength: 120,
    externalIdMaxLength: 200,
    exportChunkBytes: 256 * 1024,
    retentionDaysJob: 90,
    retentionDaysRows: 7,
};
/** A job in PROCESSING with no advance for this long is shown as stalled. */
export const IMPORT_STALLED_AFTER_MS = 5 * 60 * 1000;
/** A claimed row whose lease ran out is reclaimable. */
export const IMPORT_ROW_LEASE_SECONDS = 120;
export const IMPORT_CHUNK_TARGET_CALLS = 40;
export const IMPORT_CHUNK_MAX_ROWS = 100;
export const DATA_EXCHANGE_DEFAULT_PAGE_SIZE = 20;
export const DATA_EXCHANGE_MAX_PAGE_SIZE = 100;
/** Activity events are logged by the registry as `<module>.imported` / `<module>.exported`. */
export const DATA_EXCHANGE_PERMISSION_ACTIONS = ["import", "export"];
