import { z } from "@avuny/zod";
export declare const ImportJobStatusSchema: z.ZodEnum<{
    CANCELLED: "CANCELLED";
    UPLOADED: "UPLOADED";
    ANALYZED: "ANALYZED";
    MAPPED: "MAPPED";
    VALIDATING: "VALIDATING";
    READY: "READY";
    PROCESSING: "PROCESSING";
    PAUSED: "PAUSED";
    COMPLETED: "COMPLETED";
    COMPLETED_WITH_ERRORS: "COMPLETED_WITH_ERRORS";
    FAILED: "FAILED";
    EXPIRED: "EXPIRED";
}>;
export declare const ImportModeSchema: z.ZodEnum<{
    CREATE_ONLY: "CREATE_ONLY";
    UPDATE_ONLY: "UPDATE_ONLY";
    UPSERT: "UPSERT";
}>;
export declare const ImportErrorPolicySchema: z.ZodEnum<{
    SKIP_INVALID: "SKIP_INVALID";
    STOP_ON_ERROR: "STOP_ON_ERROR";
}>;
export declare const ImportSourceSystemSchema: z.ZodEnum<{
    generic: "generic";
    quickbooks: "quickbooks";
    zoho: "zoho";
    odoo: "odoo";
}>;
export declare const DataExchangeOrgParamSchema: z.ZodObject<{
    orgId: z.ZodString;
}, z.core.$strip>;
export declare const DataExchangeJobIdParamSchema: z.ZodObject<{
    orgId: z.ZodString;
    jobId: z.ZodString;
}, z.core.$strip>;
export declare const ListImportJobsQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    status: z.ZodOptional<z.ZodEnum<{
        CANCELLED: "CANCELLED";
        UPLOADED: "UPLOADED";
        ANALYZED: "ANALYZED";
        MAPPED: "MAPPED";
        VALIDATING: "VALIDATING";
        READY: "READY";
        PROCESSING: "PROCESSING";
        PAUSED: "PAUSED";
        COMPLETED: "COMPLETED";
        COMPLETED_WITH_ERRORS: "COMPLETED_WITH_ERRORS";
        FAILED: "FAILED";
        EXPIRED: "EXPIRED";
    }>>;
    entity: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type ListImportJobsQuery = z.infer<typeof ListImportJobsQuerySchema>;
/** Counters shown on the job screens. */
export declare const ImportJobCountersSchema: z.ZodObject<{
    totalRows: z.ZodNumber;
    validRows: z.ZodNumber;
    invalidRows: z.ZodNumber;
    createdCount: z.ZodNumber;
    updatedCount: z.ZodNumber;
    unchangedCount: z.ZodNumber;
    skippedCount: z.ZodNumber;
    failedCount: z.ZodNumber;
    warningCount: z.ZodNumber;
}, z.core.$strip>;
export declare const ImportJobDtoSchema: z.ZodObject<{
    totalRows: z.ZodNumber;
    validRows: z.ZodNumber;
    invalidRows: z.ZodNumber;
    createdCount: z.ZodNumber;
    updatedCount: z.ZodNumber;
    unchangedCount: z.ZodNumber;
    skippedCount: z.ZodNumber;
    failedCount: z.ZodNumber;
    warningCount: z.ZodNumber;
    id: z.ZodString;
    entity: z.ZodString;
    status: z.ZodEnum<{
        CANCELLED: "CANCELLED";
        UPLOADED: "UPLOADED";
        ANALYZED: "ANALYZED";
        MAPPED: "MAPPED";
        VALIDATING: "VALIDATING";
        READY: "READY";
        PROCESSING: "PROCESSING";
        PAUSED: "PAUSED";
        COMPLETED: "COMPLETED";
        COMPLETED_WITH_ERRORS: "COMPLETED_WITH_ERRORS";
        FAILED: "FAILED";
        EXPIRED: "EXPIRED";
    }>;
    mode: z.ZodEnum<{
        CREATE_ONLY: "CREATE_ONLY";
        UPDATE_ONLY: "UPDATE_ONLY";
        UPSERT: "UPSERT";
    }>;
    errorPolicy: z.ZodEnum<{
        SKIP_INVALID: "SKIP_INVALID";
        STOP_ON_ERROR: "STOP_ON_ERROR";
    }>;
    sourceSystem: z.ZodEnum<{
        generic: "generic";
        quickbooks: "quickbooks";
        zoho: "zoho";
        odoo: "odoo";
    }>;
    fileName: z.ZodNullable<z.ZodString>;
    fileSize: z.ZodNullable<z.ZodNumber>;
    createdBy: z.ZodString;
    mappingVersion: z.ZodNumber;
    validatedMappingVersion: z.ZodNumber;
    lastErrorCode: z.ZodNullable<z.ZodString>;
    stalled: z.ZodBoolean;
    lastAdvanceAt: z.ZodNullable<z.ZodString>;
    startedAt: z.ZodNullable<z.ZodString>;
    finishedAt: z.ZodNullable<z.ZodString>;
    expiresAt: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type ImportJobDto = z.infer<typeof ImportJobDtoSchema>;
export declare const ImportJobListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        totalRows: z.ZodNumber;
        validRows: z.ZodNumber;
        invalidRows: z.ZodNumber;
        createdCount: z.ZodNumber;
        updatedCount: z.ZodNumber;
        unchangedCount: z.ZodNumber;
        skippedCount: z.ZodNumber;
        failedCount: z.ZodNumber;
        warningCount: z.ZodNumber;
        id: z.ZodString;
        entity: z.ZodString;
        status: z.ZodEnum<{
            CANCELLED: "CANCELLED";
            UPLOADED: "UPLOADED";
            ANALYZED: "ANALYZED";
            MAPPED: "MAPPED";
            VALIDATING: "VALIDATING";
            READY: "READY";
            PROCESSING: "PROCESSING";
            PAUSED: "PAUSED";
            COMPLETED: "COMPLETED";
            COMPLETED_WITH_ERRORS: "COMPLETED_WITH_ERRORS";
            FAILED: "FAILED";
            EXPIRED: "EXPIRED";
        }>;
        mode: z.ZodEnum<{
            CREATE_ONLY: "CREATE_ONLY";
            UPDATE_ONLY: "UPDATE_ONLY";
            UPSERT: "UPSERT";
        }>;
        errorPolicy: z.ZodEnum<{
            SKIP_INVALID: "SKIP_INVALID";
            STOP_ON_ERROR: "STOP_ON_ERROR";
        }>;
        sourceSystem: z.ZodEnum<{
            generic: "generic";
            quickbooks: "quickbooks";
            zoho: "zoho";
            odoo: "odoo";
        }>;
        fileName: z.ZodNullable<z.ZodString>;
        fileSize: z.ZodNullable<z.ZodNumber>;
        createdBy: z.ZodString;
        mappingVersion: z.ZodNumber;
        validatedMappingVersion: z.ZodNumber;
        lastErrorCode: z.ZodNullable<z.ZodString>;
        stalled: z.ZodBoolean;
        lastAdvanceAt: z.ZodNullable<z.ZodString>;
        startedAt: z.ZodNullable<z.ZodString>;
        finishedAt: z.ZodNullable<z.ZodString>;
        expiresAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
/** Registry of importable and exportable entities, filtered by the caller's permissions. */
export type ImportJobListResponse = z.infer<typeof ImportJobListResponseSchema>;
export declare const DataExchangeEntityDtoSchema: z.ZodObject<{
    key: z.ZodString;
    label: z.ZodObject<{
        en: z.ZodString;
        ar: z.ZodString;
    }, z.core.$strip>;
    canImport: z.ZodBoolean;
    canExport: z.ZodBoolean;
    fields: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        label: z.ZodObject<{
            en: z.ZodString;
            ar: z.ZodString;
        }, z.core.$strip>;
        required: z.ZodBoolean;
        importable: z.ZodBoolean;
        exportable: z.ZodOptional<z.ZodBoolean>;
        type: z.ZodEnum<{
            boolean: "boolean";
            date: "date";
            enum: "enum";
            integer: "integer";
            text: "text";
            decimal: "decimal";
            ref: "ref";
        }>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type DataExchangeEntityDto = z.infer<typeof DataExchangeEntityDtoSchema>;
export declare const ListDataExchangeEntitiesResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        label: z.ZodObject<{
            en: z.ZodString;
            ar: z.ZodString;
        }, z.core.$strip>;
        canImport: z.ZodBoolean;
        canExport: z.ZodBoolean;
        fields: z.ZodArray<z.ZodObject<{
            key: z.ZodString;
            label: z.ZodObject<{
                en: z.ZodString;
                ar: z.ZodString;
            }, z.core.$strip>;
            required: z.ZodBoolean;
            importable: z.ZodBoolean;
            exportable: z.ZodOptional<z.ZodBoolean>;
            type: z.ZodEnum<{
                boolean: "boolean";
                date: "date";
                enum: "enum";
                integer: "integer";
                text: "text";
                decimal: "decimal";
                ref: "ref";
            }>;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ListDataExchangeEntitiesResponse = z.infer<typeof ListDataExchangeEntitiesResponseSchema>;
export declare const IMPORT_FILE_FORMATS: readonly ["csv", "xlsx", "json"];
export type ImportFileFormat = (typeof IMPORT_FILE_FORMATS)[number];
/** What the browser decided while reading the file. Stored on the job, never secret. */
export declare const ParseSettingsSchema: z.ZodObject<{
    format: z.ZodEnum<{
        json: "json";
        csv: "csv";
        xlsx: "xlsx";
    }>;
    encoding: z.ZodDefault<z.ZodString>;
    delimiter: z.ZodDefault<z.ZodString>;
    quote: z.ZodDefault<z.ZodString>;
    headerRow: z.ZodDefault<z.ZodNumber>;
    sheet: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type ParseSettings = z.infer<typeof ParseSettingsSchema>;
export declare const CreateImportJobBodySchema: z.ZodObject<{
    entity: z.ZodString;
    fileName: z.ZodString;
    fileSize: z.ZodNumber;
    fileSha256: z.ZodString;
    parseSettings: z.ZodObject<{
        format: z.ZodEnum<{
            json: "json";
            csv: "csv";
            xlsx: "xlsx";
        }>;
        encoding: z.ZodDefault<z.ZodString>;
        delimiter: z.ZodDefault<z.ZodString>;
        quote: z.ZodDefault<z.ZodString>;
        headerRow: z.ZodDefault<z.ZodNumber>;
        sheet: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    sourceSystem: z.ZodDefault<z.ZodEnum<{
        generic: "generic";
        quickbooks: "quickbooks";
        zoho: "zoho";
        odoo: "odoo";
    }>>;
}, z.core.$strip>;
export type CreateImportJobBody = z.infer<typeof CreateImportJobBodySchema>;
export declare const CreateImportJobHeadersSchema: z.ZodObject<{
    "idempotency-key": z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const AppendImportRowsBodySchema: z.ZodObject<{
    headers: z.ZodOptional<z.ZodArray<z.ZodString>>;
    rows: z.ZodArray<z.ZodArray<z.ZodString>>;
    startRowNo: z.ZodNumber;
    done: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export type AppendImportRowsBody = z.infer<typeof AppendImportRowsBodySchema>;
export declare const AppendImportRowsResponseSchema: z.ZodObject<{
    received: z.ZodNumber;
    total: z.ZodNumber;
    status: z.ZodEnum<{
        CANCELLED: "CANCELLED";
        UPLOADED: "UPLOADED";
        ANALYZED: "ANALYZED";
        MAPPED: "MAPPED";
        VALIDATING: "VALIDATING";
        READY: "READY";
        PROCESSING: "PROCESSING";
        PAUSED: "PAUSED";
        COMPLETED: "COMPLETED";
        COMPLETED_WITH_ERRORS: "COMPLETED_WITH_ERRORS";
        FAILED: "FAILED";
        EXPIRED: "EXPIRED";
    }>;
}, z.core.$strip>;
export type AppendImportRowsResponse = z.infer<typeof AppendImportRowsResponseSchema>;
export declare const IMPORT_COLUMN_TYPES: readonly ["empty", "integer", "decimal", "date", "boolean", "text"];
export type ImportColumnType = (typeof IMPORT_COLUMN_TYPES)[number];
export declare const IMPORT_ANALYSIS_WARNING_CODES: readonly ["IMPORT_HEADER_DUPLICATE", "IMPORT_HEADER_EMPTY", "IMPORT_COLUMN_EMPTY", "IMPORT_ROW_SHORT", "IMPORT_ROW_LONG"];
export type ImportAnalysisWarningCode = (typeof IMPORT_ANALYSIS_WARNING_CODES)[number];
export declare const ImportAnalysisSchema: z.ZodObject<{
    headers: z.ZodArray<z.ZodString>;
    totalRows: z.ZodNumber;
    columns: z.ZodArray<z.ZodObject<{
        index: z.ZodNumber;
        name: z.ZodString;
        type: z.ZodEnum<{
            boolean: "boolean";
            empty: "empty";
            date: "date";
            integer: "integer";
            text: "text";
            decimal: "decimal";
        }>;
        nonEmpty: z.ZodNumber;
        samples: z.ZodArray<z.ZodString>;
    }, z.core.$strip>>;
    sampleRows: z.ZodArray<z.ZodArray<z.ZodString>>;
    warnings: z.ZodArray<z.ZodObject<{
        code: z.ZodEnum<{
            IMPORT_HEADER_DUPLICATE: "IMPORT_HEADER_DUPLICATE";
            IMPORT_HEADER_EMPTY: "IMPORT_HEADER_EMPTY";
            IMPORT_COLUMN_EMPTY: "IMPORT_COLUMN_EMPTY";
            IMPORT_ROW_SHORT: "IMPORT_ROW_SHORT";
            IMPORT_ROW_LONG: "IMPORT_ROW_LONG";
        }>;
        columns: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
        count: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ImportAnalysis = z.infer<typeof ImportAnalysisSchema>;
/**
 * The wire body is a plain JSON object: the mapping schema is recursive (conditions, nested sources) and
 * the OpenAPI generator cannot describe that. The server parses it with MappingDefinitionSchema.
 */
export declare const SaveImportMappingBodySchema: z.ZodRecord<z.ZodString, z.ZodUnknown>;
export type SaveImportMappingBody = z.infer<typeof SaveImportMappingBodySchema>;
export declare const SuggestImportMappingBodySchema: z.ZodObject<{
    profileKey: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const SuggestImportMappingResponseSchema: z.ZodObject<{
    rules: z.ZodArray<z.ZodObject<{
        target: z.ZodString;
        column: z.ZodString;
        confidence: z.ZodNumber;
        confirmed: z.ZodBoolean;
        tied: z.ZodBoolean;
    }, z.core.$strip>>;
    unmatchedHeaders: z.ZodArray<z.ZodString>;
    missingRequired: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
export type SuggestImportMappingResponse = z.infer<typeof SuggestImportMappingResponseSchema>;
export declare const ImportMappingIssueSchema: z.ZodObject<{
    code: z.ZodEnum<{
        IMPORT_MAP_TARGET_UNKNOWN: "IMPORT_MAP_TARGET_UNKNOWN";
        IMPORT_MAP_TARGET_PROTECTED: "IMPORT_MAP_TARGET_PROTECTED";
        IMPORT_MAP_DUPLICATE_TARGET: "IMPORT_MAP_DUPLICATE_TARGET";
        IMPORT_MAP_REQUIRED_MISSING: "IMPORT_MAP_REQUIRED_MISSING";
        IMPORT_MAP_UNCONFIRMED: "IMPORT_MAP_UNCONFIRMED";
        IMPORT_MAP_REF_ON_NON_REF: "IMPORT_MAP_REF_ON_NON_REF";
        IMPORT_MAP_UPDATE_FIELD: "IMPORT_MAP_UPDATE_FIELD";
        IMPORT_MAP_VALUE_MAP_MISSING: "IMPORT_MAP_VALUE_MAP_MISSING";
        IMPORT_MAP_COLUMN_UNKNOWN: "IMPORT_MAP_COLUMN_UNKNOWN";
    }>;
    target: z.ZodOptional<z.ZodString>;
    column: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
/** `saved` is false when the mapping has issues; nothing is stored then and the issues say why. */
export declare const SaveImportMappingResponseSchema: z.ZodObject<{
    saved: z.ZodBoolean;
    issues: z.ZodArray<z.ZodObject<{
        code: z.ZodEnum<{
            IMPORT_MAP_TARGET_UNKNOWN: "IMPORT_MAP_TARGET_UNKNOWN";
            IMPORT_MAP_TARGET_PROTECTED: "IMPORT_MAP_TARGET_PROTECTED";
            IMPORT_MAP_DUPLICATE_TARGET: "IMPORT_MAP_DUPLICATE_TARGET";
            IMPORT_MAP_REQUIRED_MISSING: "IMPORT_MAP_REQUIRED_MISSING";
            IMPORT_MAP_UNCONFIRMED: "IMPORT_MAP_UNCONFIRMED";
            IMPORT_MAP_REF_ON_NON_REF: "IMPORT_MAP_REF_ON_NON_REF";
            IMPORT_MAP_UPDATE_FIELD: "IMPORT_MAP_UPDATE_FIELD";
            IMPORT_MAP_VALUE_MAP_MISSING: "IMPORT_MAP_VALUE_MAP_MISSING";
            IMPORT_MAP_COLUMN_UNKNOWN: "IMPORT_MAP_COLUMN_UNKNOWN";
        }>;
        target: z.ZodOptional<z.ZodString>;
        column: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    job: z.ZodObject<{
        totalRows: z.ZodNumber;
        validRows: z.ZodNumber;
        invalidRows: z.ZodNumber;
        createdCount: z.ZodNumber;
        updatedCount: z.ZodNumber;
        unchangedCount: z.ZodNumber;
        skippedCount: z.ZodNumber;
        failedCount: z.ZodNumber;
        warningCount: z.ZodNumber;
        id: z.ZodString;
        entity: z.ZodString;
        status: z.ZodEnum<{
            CANCELLED: "CANCELLED";
            UPLOADED: "UPLOADED";
            ANALYZED: "ANALYZED";
            MAPPED: "MAPPED";
            VALIDATING: "VALIDATING";
            READY: "READY";
            PROCESSING: "PROCESSING";
            PAUSED: "PAUSED";
            COMPLETED: "COMPLETED";
            COMPLETED_WITH_ERRORS: "COMPLETED_WITH_ERRORS";
            FAILED: "FAILED";
            EXPIRED: "EXPIRED";
        }>;
        mode: z.ZodEnum<{
            CREATE_ONLY: "CREATE_ONLY";
            UPDATE_ONLY: "UPDATE_ONLY";
            UPSERT: "UPSERT";
        }>;
        errorPolicy: z.ZodEnum<{
            SKIP_INVALID: "SKIP_INVALID";
            STOP_ON_ERROR: "STOP_ON_ERROR";
        }>;
        sourceSystem: z.ZodEnum<{
            generic: "generic";
            quickbooks: "quickbooks";
            zoho: "zoho";
            odoo: "odoo";
        }>;
        fileName: z.ZodNullable<z.ZodString>;
        fileSize: z.ZodNullable<z.ZodNumber>;
        createdBy: z.ZodString;
        mappingVersion: z.ZodNumber;
        validatedMappingVersion: z.ZodNumber;
        lastErrorCode: z.ZodNullable<z.ZodString>;
        stalled: z.ZodBoolean;
        lastAdvanceAt: z.ZodNullable<z.ZodString>;
        startedAt: z.ZodNullable<z.ZodString>;
        finishedAt: z.ZodNullable<z.ZodString>;
        expiresAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>;
}, z.core.$strip>;
export type SaveImportMappingResponse = z.infer<typeof SaveImportMappingResponseSchema>;
/** Validation runs in chunks: repeat with the returned cursor until it is null (then the job is READY). */
export declare const ValidateImportBodySchema: z.ZodObject<{
    cursor: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export type ValidateImportBody = z.infer<typeof ValidateImportBodySchema>;
export declare const ValidateImportResponseSchema: z.ZodObject<{
    cursor: z.ZodNullable<z.ZodNumber>;
    job: z.ZodObject<{
        totalRows: z.ZodNumber;
        validRows: z.ZodNumber;
        invalidRows: z.ZodNumber;
        createdCount: z.ZodNumber;
        updatedCount: z.ZodNumber;
        unchangedCount: z.ZodNumber;
        skippedCount: z.ZodNumber;
        failedCount: z.ZodNumber;
        warningCount: z.ZodNumber;
        id: z.ZodString;
        entity: z.ZodString;
        status: z.ZodEnum<{
            CANCELLED: "CANCELLED";
            UPLOADED: "UPLOADED";
            ANALYZED: "ANALYZED";
            MAPPED: "MAPPED";
            VALIDATING: "VALIDATING";
            READY: "READY";
            PROCESSING: "PROCESSING";
            PAUSED: "PAUSED";
            COMPLETED: "COMPLETED";
            COMPLETED_WITH_ERRORS: "COMPLETED_WITH_ERRORS";
            FAILED: "FAILED";
            EXPIRED: "EXPIRED";
        }>;
        mode: z.ZodEnum<{
            CREATE_ONLY: "CREATE_ONLY";
            UPDATE_ONLY: "UPDATE_ONLY";
            UPSERT: "UPSERT";
        }>;
        errorPolicy: z.ZodEnum<{
            SKIP_INVALID: "SKIP_INVALID";
            STOP_ON_ERROR: "STOP_ON_ERROR";
        }>;
        sourceSystem: z.ZodEnum<{
            generic: "generic";
            quickbooks: "quickbooks";
            zoho: "zoho";
            odoo: "odoo";
        }>;
        fileName: z.ZodNullable<z.ZodString>;
        fileSize: z.ZodNullable<z.ZodNumber>;
        createdBy: z.ZodString;
        mappingVersion: z.ZodNumber;
        validatedMappingVersion: z.ZodNumber;
        lastErrorCode: z.ZodNullable<z.ZodString>;
        stalled: z.ZodBoolean;
        lastAdvanceAt: z.ZodNullable<z.ZodString>;
        startedAt: z.ZodNullable<z.ZodString>;
        finishedAt: z.ZodNullable<z.ZodString>;
        expiresAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>;
}, z.core.$strip>;
export type ValidateImportResponse = z.infer<typeof ValidateImportResponseSchema>;
export declare const ImportJobActionResponseSchema: z.ZodObject<{
    job: z.ZodObject<{
        totalRows: z.ZodNumber;
        validRows: z.ZodNumber;
        invalidRows: z.ZodNumber;
        createdCount: z.ZodNumber;
        updatedCount: z.ZodNumber;
        unchangedCount: z.ZodNumber;
        skippedCount: z.ZodNumber;
        failedCount: z.ZodNumber;
        warningCount: z.ZodNumber;
        id: z.ZodString;
        entity: z.ZodString;
        status: z.ZodEnum<{
            CANCELLED: "CANCELLED";
            UPLOADED: "UPLOADED";
            ANALYZED: "ANALYZED";
            MAPPED: "MAPPED";
            VALIDATING: "VALIDATING";
            READY: "READY";
            PROCESSING: "PROCESSING";
            PAUSED: "PAUSED";
            COMPLETED: "COMPLETED";
            COMPLETED_WITH_ERRORS: "COMPLETED_WITH_ERRORS";
            FAILED: "FAILED";
            EXPIRED: "EXPIRED";
        }>;
        mode: z.ZodEnum<{
            CREATE_ONLY: "CREATE_ONLY";
            UPDATE_ONLY: "UPDATE_ONLY";
            UPSERT: "UPSERT";
        }>;
        errorPolicy: z.ZodEnum<{
            SKIP_INVALID: "SKIP_INVALID";
            STOP_ON_ERROR: "STOP_ON_ERROR";
        }>;
        sourceSystem: z.ZodEnum<{
            generic: "generic";
            quickbooks: "quickbooks";
            zoho: "zoho";
            odoo: "odoo";
        }>;
        fileName: z.ZodNullable<z.ZodString>;
        fileSize: z.ZodNullable<z.ZodNumber>;
        createdBy: z.ZodString;
        mappingVersion: z.ZodNumber;
        validatedMappingVersion: z.ZodNumber;
        lastErrorCode: z.ZodNullable<z.ZodString>;
        stalled: z.ZodBoolean;
        lastAdvanceAt: z.ZodNullable<z.ZodString>;
        startedAt: z.ZodNullable<z.ZodString>;
        finishedAt: z.ZodNullable<z.ZodString>;
        expiresAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>;
}, z.core.$strip>;
export type ImportJobActionResponse = z.infer<typeof ImportJobActionResponseSchema>;
/** One executed chunk. Call again while `remaining` is above zero. */
export declare const AdvanceImportResponseSchema: z.ZodObject<{
    processed: z.ZodNumber;
    remaining: z.ZodNumber;
    job: z.ZodObject<{
        totalRows: z.ZodNumber;
        validRows: z.ZodNumber;
        invalidRows: z.ZodNumber;
        createdCount: z.ZodNumber;
        updatedCount: z.ZodNumber;
        unchangedCount: z.ZodNumber;
        skippedCount: z.ZodNumber;
        failedCount: z.ZodNumber;
        warningCount: z.ZodNumber;
        id: z.ZodString;
        entity: z.ZodString;
        status: z.ZodEnum<{
            CANCELLED: "CANCELLED";
            UPLOADED: "UPLOADED";
            ANALYZED: "ANALYZED";
            MAPPED: "MAPPED";
            VALIDATING: "VALIDATING";
            READY: "READY";
            PROCESSING: "PROCESSING";
            PAUSED: "PAUSED";
            COMPLETED: "COMPLETED";
            COMPLETED_WITH_ERRORS: "COMPLETED_WITH_ERRORS";
            FAILED: "FAILED";
            EXPIRED: "EXPIRED";
        }>;
        mode: z.ZodEnum<{
            CREATE_ONLY: "CREATE_ONLY";
            UPDATE_ONLY: "UPDATE_ONLY";
            UPSERT: "UPSERT";
        }>;
        errorPolicy: z.ZodEnum<{
            SKIP_INVALID: "SKIP_INVALID";
            STOP_ON_ERROR: "STOP_ON_ERROR";
        }>;
        sourceSystem: z.ZodEnum<{
            generic: "generic";
            quickbooks: "quickbooks";
            zoho: "zoho";
            odoo: "odoo";
        }>;
        fileName: z.ZodNullable<z.ZodString>;
        fileSize: z.ZodNullable<z.ZodNumber>;
        createdBy: z.ZodString;
        mappingVersion: z.ZodNumber;
        validatedMappingVersion: z.ZodNumber;
        lastErrorCode: z.ZodNullable<z.ZodString>;
        stalled: z.ZodBoolean;
        lastAdvanceAt: z.ZodNullable<z.ZodString>;
        startedAt: z.ZodNullable<z.ZodString>;
        finishedAt: z.ZodNullable<z.ZodString>;
        expiresAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>;
}, z.core.$strip>;
export type AdvanceImportResponse = z.infer<typeof AdvanceImportResponseSchema>;
export declare const ImportPreviewResponseSchema: z.ZodObject<{
    actions: z.ZodRecord<z.ZodString, z.ZodNumber>;
    issueCounts: z.ZodRecord<z.ZodString, z.ZodNumber>;
    samples: z.ZodArray<z.ZodObject<{
        rowNo: z.ZodNumber;
        action: z.ZodNullable<z.ZodString>;
        input: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        issues: z.ZodArray<z.ZodObject<{
            field: z.ZodNullable<z.ZodString>;
            code: z.ZodString;
            severity: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
    stale: z.ZodBoolean;
    job: z.ZodObject<{
        totalRows: z.ZodNumber;
        validRows: z.ZodNumber;
        invalidRows: z.ZodNumber;
        createdCount: z.ZodNumber;
        updatedCount: z.ZodNumber;
        unchangedCount: z.ZodNumber;
        skippedCount: z.ZodNumber;
        failedCount: z.ZodNumber;
        warningCount: z.ZodNumber;
        id: z.ZodString;
        entity: z.ZodString;
        status: z.ZodEnum<{
            CANCELLED: "CANCELLED";
            UPLOADED: "UPLOADED";
            ANALYZED: "ANALYZED";
            MAPPED: "MAPPED";
            VALIDATING: "VALIDATING";
            READY: "READY";
            PROCESSING: "PROCESSING";
            PAUSED: "PAUSED";
            COMPLETED: "COMPLETED";
            COMPLETED_WITH_ERRORS: "COMPLETED_WITH_ERRORS";
            FAILED: "FAILED";
            EXPIRED: "EXPIRED";
        }>;
        mode: z.ZodEnum<{
            CREATE_ONLY: "CREATE_ONLY";
            UPDATE_ONLY: "UPDATE_ONLY";
            UPSERT: "UPSERT";
        }>;
        errorPolicy: z.ZodEnum<{
            SKIP_INVALID: "SKIP_INVALID";
            STOP_ON_ERROR: "STOP_ON_ERROR";
        }>;
        sourceSystem: z.ZodEnum<{
            generic: "generic";
            quickbooks: "quickbooks";
            zoho: "zoho";
            odoo: "odoo";
        }>;
        fileName: z.ZodNullable<z.ZodString>;
        fileSize: z.ZodNullable<z.ZodNumber>;
        createdBy: z.ZodString;
        mappingVersion: z.ZodNumber;
        validatedMappingVersion: z.ZodNumber;
        lastErrorCode: z.ZodNullable<z.ZodString>;
        stalled: z.ZodBoolean;
        lastAdvanceAt: z.ZodNullable<z.ZodString>;
        startedAt: z.ZodNullable<z.ZodString>;
        finishedAt: z.ZodNullable<z.ZodString>;
        expiresAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>;
}, z.core.$strip>;
export type ImportPreviewResponse = z.infer<typeof ImportPreviewResponseSchema>;
/** The phrase a person types to post opening balances. Posting is one journal entry and cannot be undone by import. */
export declare const OPENING_BALANCES_CONFIRMATION = "POST OPENING BALANCES";
export declare const OpeningBalancesPreviewSchema: z.ZodObject<{
    rowCount: z.ZodNumber;
    totalDebit: z.ZodString;
    totalCredit: z.ZodString;
    equitySide: z.ZodEnum<{
        DEBIT: "DEBIT";
        CREDIT: "CREDIT";
        NONE: "NONE";
    }>;
    equityAmount: z.ZodString;
    confirmationPhrase: z.ZodString;
    ready: z.ZodBoolean;
    blockers: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
export type OpeningBalancesPreview = z.infer<typeof OpeningBalancesPreviewSchema>;
export declare const PostOpeningBalancesImportBodySchema: z.ZodObject<{
    date: z.ZodString;
    confirmation: z.ZodString;
}, z.core.$strip>;
export type PostOpeningBalancesImportBody = z.infer<typeof PostOpeningBalancesImportBodySchema>;
export declare const OpeningBalancesPostResponseSchema: z.ZodObject<{
    journalEntryId: z.ZodString;
    job: z.ZodObject<{
        totalRows: z.ZodNumber;
        validRows: z.ZodNumber;
        invalidRows: z.ZodNumber;
        createdCount: z.ZodNumber;
        updatedCount: z.ZodNumber;
        unchangedCount: z.ZodNumber;
        skippedCount: z.ZodNumber;
        failedCount: z.ZodNumber;
        warningCount: z.ZodNumber;
        id: z.ZodString;
        entity: z.ZodString;
        status: z.ZodEnum<{
            CANCELLED: "CANCELLED";
            UPLOADED: "UPLOADED";
            ANALYZED: "ANALYZED";
            MAPPED: "MAPPED";
            VALIDATING: "VALIDATING";
            READY: "READY";
            PROCESSING: "PROCESSING";
            PAUSED: "PAUSED";
            COMPLETED: "COMPLETED";
            COMPLETED_WITH_ERRORS: "COMPLETED_WITH_ERRORS";
            FAILED: "FAILED";
            EXPIRED: "EXPIRED";
        }>;
        mode: z.ZodEnum<{
            CREATE_ONLY: "CREATE_ONLY";
            UPDATE_ONLY: "UPDATE_ONLY";
            UPSERT: "UPSERT";
        }>;
        errorPolicy: z.ZodEnum<{
            SKIP_INVALID: "SKIP_INVALID";
            STOP_ON_ERROR: "STOP_ON_ERROR";
        }>;
        sourceSystem: z.ZodEnum<{
            generic: "generic";
            quickbooks: "quickbooks";
            zoho: "zoho";
            odoo: "odoo";
        }>;
        fileName: z.ZodNullable<z.ZodString>;
        fileSize: z.ZodNullable<z.ZodNumber>;
        createdBy: z.ZodString;
        mappingVersion: z.ZodNumber;
        validatedMappingVersion: z.ZodNumber;
        lastErrorCode: z.ZodNullable<z.ZodString>;
        stalled: z.ZodBoolean;
        lastAdvanceAt: z.ZodNullable<z.ZodString>;
        startedAt: z.ZodNullable<z.ZodString>;
        finishedAt: z.ZodNullable<z.ZodString>;
        expiresAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>;
}, z.core.$strip>;
export declare const ImportRejectedReportSchema: z.ZodObject<{
    fileName: z.ZodString;
    rowCount: z.ZodNumber;
    csv: z.ZodString;
}, z.core.$strip>;
export type ImportRejectedReport = z.infer<typeof ImportRejectedReportSchema>;
export declare const ExportSyncBodySchema: z.ZodObject<{
    entity: z.ZodString;
    format: z.ZodDefault<z.ZodEnum<{
        json: "json";
        csv: "csv";
        xlsx: "xlsx";
    }>>;
    fields: z.ZodDefault<z.ZodArray<z.ZodString>>;
    includeInactive: z.ZodDefault<z.ZodBoolean>;
    csv: z.ZodDefault<z.ZodObject<{
        delimiter: z.ZodDefault<z.ZodEnum<{
            comma: "comma";
            semicolon: "semicolon";
            tab: "tab";
        }>>;
        bom: z.ZodDefault<z.ZodBoolean>;
        lineEnding: z.ZodDefault<z.ZodEnum<{
            crlf: "crlf";
            lf: "lf";
        }>>;
        quoteAll: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ExportSyncBody = z.infer<typeof ExportSyncBodySchema>;
export declare const ExportSyncResponseSchema: z.ZodObject<{
    fileName: z.ZodString;
    contentType: z.ZodString;
    rowCount: z.ZodNumber;
    encoding: z.ZodEnum<{
        utf8: "utf8";
        base64: "base64";
    }>;
    content: z.ZodString;
}, z.core.$strip>;
export type ExportSyncResponse = z.infer<typeof ExportSyncResponseSchema>;
export declare const ExportJobStatusSchema: z.ZodEnum<{
    CANCELLED: "CANCELLED";
    READY: "READY";
    FAILED: "FAILED";
    EXPIRED: "EXPIRED";
    QUEUED: "QUEUED";
    GENERATING: "GENERATING";
}>;
export declare const ExportJobDtoSchema: z.ZodObject<{
    id: z.ZodString;
    entity: z.ZodString;
    format: z.ZodEnum<{
        json: "json";
        csv: "csv";
        xlsx: "xlsx";
    }>;
    status: z.ZodEnum<{
        CANCELLED: "CANCELLED";
        READY: "READY";
        FAILED: "FAILED";
        EXPIRED: "EXPIRED";
        QUEUED: "QUEUED";
        GENERATING: "GENERATING";
    }>;
    rowCount: z.ZodNumber;
    fileName: z.ZodNullable<z.ZodString>;
    fileSize: z.ZodNullable<z.ZodNumber>;
    sha256: z.ZodNullable<z.ZodString>;
    errorCode: z.ZodNullable<z.ZodString>;
    createdBy: z.ZodString;
    createdAt: z.ZodString;
    startedAt: z.ZodNullable<z.ZodString>;
    finishedAt: z.ZodNullable<z.ZodString>;
    expiresAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type ExportJobDto = z.infer<typeof ExportJobDtoSchema>;
export declare const ExportJobListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        entity: z.ZodString;
        format: z.ZodEnum<{
            json: "json";
            csv: "csv";
            xlsx: "xlsx";
        }>;
        status: z.ZodEnum<{
            CANCELLED: "CANCELLED";
            READY: "READY";
            FAILED: "FAILED";
            EXPIRED: "EXPIRED";
            QUEUED: "QUEUED";
            GENERATING: "GENERATING";
        }>;
        rowCount: z.ZodNumber;
        fileName: z.ZodNullable<z.ZodString>;
        fileSize: z.ZodNullable<z.ZodNumber>;
        sha256: z.ZodNullable<z.ZodString>;
        errorCode: z.ZodNullable<z.ZodString>;
        createdBy: z.ZodString;
        createdAt: z.ZodString;
        startedAt: z.ZodNullable<z.ZodString>;
        finishedAt: z.ZodNullable<z.ZodString>;
        expiresAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type ExportJobListResponse = z.infer<typeof ExportJobListResponseSchema>;
export declare const AdvanceExportResponseSchema: z.ZodObject<{
    job: z.ZodObject<{
        id: z.ZodString;
        entity: z.ZodString;
        format: z.ZodEnum<{
            json: "json";
            csv: "csv";
            xlsx: "xlsx";
        }>;
        status: z.ZodEnum<{
            CANCELLED: "CANCELLED";
            READY: "READY";
            FAILED: "FAILED";
            EXPIRED: "EXPIRED";
            QUEUED: "QUEUED";
            GENERATING: "GENERATING";
        }>;
        rowCount: z.ZodNumber;
        fileName: z.ZodNullable<z.ZodString>;
        fileSize: z.ZodNullable<z.ZodNumber>;
        sha256: z.ZodNullable<z.ZodString>;
        errorCode: z.ZodNullable<z.ZodString>;
        createdBy: z.ZodString;
        createdAt: z.ZodString;
        startedAt: z.ZodNullable<z.ZodString>;
        finishedAt: z.ZodNullable<z.ZodString>;
        expiresAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>;
    done: z.ZodBoolean;
}, z.core.$strip>;
export type AdvanceExportResponse = z.infer<typeof AdvanceExportResponseSchema>;
export declare const MappingTemplateIdParamSchema: z.ZodObject<{
    orgId: z.ZodString;
    templateId: z.ZodString;
}, z.core.$strip>;
export declare const MappingTemplateDtoSchema: z.ZodObject<{
    id: z.ZodString;
    kind: z.ZodEnum<{
        IMPORT: "IMPORT";
        EXPORT: "EXPORT";
    }>;
    entity: z.ZodString;
    name: z.ZodString;
    sourceSystem: z.ZodNullable<z.ZodString>;
    visibility: z.ZodEnum<{
        PRIVATE: "PRIVATE";
        ORG: "ORG";
    }>;
    ownerId: z.ZodString;
    version: z.ZodNumber;
    archived: z.ZodBoolean;
    headerFingerprint: z.ZodNullable<z.ZodString>;
    definition: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type MappingTemplateDto = z.infer<typeof MappingTemplateDtoSchema>;
export declare const CreateMappingTemplateBodySchema: z.ZodObject<{
    kind: z.ZodEnum<{
        IMPORT: "IMPORT";
        EXPORT: "EXPORT";
    }>;
    entity: z.ZodString;
    name: z.ZodString;
    visibility: z.ZodDefault<z.ZodEnum<{
        PRIVATE: "PRIVATE";
        ORG: "ORG";
    }>>;
    sourceSystem: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    definition: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    headers: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strip>;
export type CreateMappingTemplateBody = z.infer<typeof CreateMappingTemplateBodySchema>;
export declare const UpdateMappingTemplateBodySchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    visibility: z.ZodOptional<z.ZodEnum<{
        PRIVATE: "PRIVATE";
        ORG: "ORG";
    }>>;
    definition: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    headers: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strip>;
export type UpdateMappingTemplateBody = z.infer<typeof UpdateMappingTemplateBodySchema>;
export declare const ListMappingTemplatesQuerySchema: z.ZodObject<{
    kind: z.ZodOptional<z.ZodEnum<{
        IMPORT: "IMPORT";
        EXPORT: "EXPORT";
    }>>;
    entity: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const MatchMappingTemplatesBodySchema: z.ZodObject<{
    kind: z.ZodDefault<z.ZodEnum<{
        IMPORT: "IMPORT";
        EXPORT: "EXPORT";
    }>>;
    entity: z.ZodString;
    headers: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
export declare const MappingTemplateListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        kind: z.ZodEnum<{
            IMPORT: "IMPORT";
            EXPORT: "EXPORT";
        }>;
        entity: z.ZodString;
        name: z.ZodString;
        sourceSystem: z.ZodNullable<z.ZodString>;
        visibility: z.ZodEnum<{
            PRIVATE: "PRIVATE";
            ORG: "ORG";
        }>;
        ownerId: z.ZodString;
        version: z.ZodNumber;
        archived: z.ZodBoolean;
        headerFingerprint: z.ZodNullable<z.ZodString>;
        definition: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type MappingTemplateListResponse = z.infer<typeof MappingTemplateListResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map