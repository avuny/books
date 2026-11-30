/** Import job lifecycle (R11, import.md section 10). PAUSED: permission revoked or repeated chunk errors. EXPIRED: abandoned. */
export declare const IMPORT_JOB_STATUSES: readonly ["UPLOADED", "ANALYZED", "MAPPED", "VALIDATING", "READY", "PROCESSING", "PAUSED", "COMPLETED", "COMPLETED_WITH_ERRORS", "FAILED", "CANCELLED", "EXPIRED"];
export type ImportJobStatus = (typeof IMPORT_JOB_STATUSES)[number];
/** Final states: the job never changes again except retention cleanup. */
export declare const IMPORT_JOB_FINAL_STATUSES: readonly ["COMPLETED", "COMPLETED_WITH_ERRORS", "FAILED", "CANCELLED", "EXPIRED"];
/** Allowed transitions (import.md section 10). Anything else is IMPORT_INVALID_STATE. */
export declare const IMPORT_JOB_TRANSITIONS: Readonly<Record<ImportJobStatus, readonly ImportJobStatus[]>>;
export declare const IMPORT_MODES: readonly ["CREATE_ONLY", "UPDATE_ONLY", "UPSERT"];
export type ImportMode = (typeof IMPORT_MODES)[number];
export declare const IMPORT_ERROR_POLICIES: readonly ["SKIP_INVALID", "STOP_ON_ERROR"];
export type ImportErrorPolicy = (typeof IMPORT_ERROR_POLICIES)[number];
export declare const IMPORT_SOURCE_SYSTEMS: readonly ["generic", "quickbooks", "zoho", "odoo"];
export type ImportSourceSystem = (typeof IMPORT_SOURCE_SYSTEMS)[number];
export declare const IMPORT_ROW_ACTIONS: readonly ["CREATE", "UPDATE", "SKIP", "UNCHANGED", "REJECT"];
export type ImportRowAction = (typeof IMPORT_ROW_ACTIONS)[number];
export declare const IMPORT_ROW_STATUSES: readonly ["PENDING", "CLAIMED", "DONE", "FAILED", "RETRY", "SKIPPED"];
export type ImportRowStatus = (typeof IMPORT_ROW_STATUSES)[number];
export declare const EXPORT_JOB_STATUSES: readonly ["QUEUED", "GENERATING", "READY", "FAILED", "CANCELLED", "EXPIRED"];
export type ExportJobStatus = (typeof EXPORT_JOB_STATUSES)[number];
export declare const EXPORT_FORMATS: readonly ["csv", "xlsx", "json"];
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export declare const MAPPING_TEMPLATE_KINDS: readonly ["IMPORT", "EXPORT"];
export type MappingTemplateKind = (typeof MAPPING_TEMPLATE_KINDS)[number];
export declare const MAPPING_TEMPLATE_VISIBILITIES: readonly ["PRIVATE", "ORG"];
export type MappingTemplateVisibility = (typeof MAPPING_TEMPLATE_VISIBILITIES)[number];
export declare const EXPORT_FILE_OWNER_KINDS: readonly ["EXPORT", "IMPORT_REPORT"];
export declare const EXPORT_FILE_KINDS: readonly ["data", "rejected", "results", "warnings", "manifest"];
/** Limits (security.md section 3). The server decides; the browser only mirrors them. */
export declare const DATA_EXCHANGE_LIMITS: {
    readonly rowsPerPage: 500;
    readonly totalRows: 5000;
    readonly columns: 200;
    readonly cellLength: 10000;
    readonly requestBodyBytes: number;
    readonly openJobsPerOrg: 3;
    readonly concurrentExportsPerUser: 1;
    readonly fileNameMaxLength: 120;
    readonly externalIdMaxLength: 200;
    readonly exportChunkBytes: number;
    readonly retentionDaysJob: 90;
    readonly retentionDaysRows: 7;
};
/** A job in PROCESSING with no advance for this long is shown as stalled. */
export declare const IMPORT_STALLED_AFTER_MS: number;
/** A claimed row whose lease ran out is reclaimable. */
export declare const IMPORT_ROW_LEASE_SECONDS = 120;
export declare const IMPORT_CHUNK_TARGET_CALLS = 40;
export declare const IMPORT_CHUNK_MAX_ROWS = 100;
export declare const DATA_EXCHANGE_DEFAULT_PAGE_SIZE = 20;
export declare const DATA_EXCHANGE_MAX_PAGE_SIZE = 100;
/** Activity events are logged by the registry as `<module>.imported` / `<module>.exported`. */
export declare const DATA_EXCHANGE_PERMISSION_ACTIONS: readonly ["import", "export"];
//# sourceMappingURL=constants.d.ts.map