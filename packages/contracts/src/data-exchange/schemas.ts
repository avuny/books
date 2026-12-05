import { z } from "@avuny/zod"
import {
  DATA_EXCHANGE_DEFAULT_PAGE_SIZE,
  DATA_EXCHANGE_LIMITS,
  DATA_EXCHANGE_MAX_PAGE_SIZE,
  EXPORT_JOB_STATUSES,
  IMPORT_ERROR_POLICIES,
  IMPORT_JOB_STATUSES,
  IMPORT_MODES,
  IMPORT_SOURCE_SYSTEMS,
  MAPPING_TEMPLATE_KINDS,
  MAPPING_TEMPLATE_VISIBILITIES,
} from "./constants.js"
import { MAPPING_ISSUE_CODES, MappingDefinitionSchema } from "./mapping/index.js"
import { ReconciliationRunSchema } from "../accounting/reconciliation.js"

export const ImportJobStatusSchema = z.enum(IMPORT_JOB_STATUSES)
export const ImportModeSchema = z.enum(IMPORT_MODES)
export const ImportErrorPolicySchema = z.enum(IMPORT_ERROR_POLICIES)
export const ImportSourceSystemSchema = z.enum(IMPORT_SOURCE_SYSTEMS)

export const DataExchangeOrgParamSchema = z.object({ orgId: z.string().uuid() })

export const DataExchangeJobIdParamSchema = z.object({
  orgId: z.string().uuid(),
  jobId: z.string().uuid(),
})

export const ListImportJobsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(DATA_EXCHANGE_MAX_PAGE_SIZE)
    .default(DATA_EXCHANGE_DEFAULT_PAGE_SIZE),
  status: ImportJobStatusSchema.optional(),
  entity: z.string().trim().min(1).max(60).optional(),
  /** Created at or after this instant. */
  createdFrom: z.string().datetime().optional(),
  /** Created at or before this instant. */
  createdTo: z.string().datetime().optional(),
})
export type ListImportJobsQuery = z.infer<typeof ListImportJobsQuerySchema>

/** Counters shown on the job screens. */
export const ImportJobCountersSchema = z.object({
  totalRows: z.number().int(),
  validRows: z.number().int(),
  invalidRows: z.number().int(),
  createdCount: z.number().int(),
  updatedCount: z.number().int(),
  unchangedCount: z.number().int(),
  skippedCount: z.number().int(),
  failedCount: z.number().int(),
  warningCount: z.number().int(),
})

export const ImportJobDtoSchema = ImportJobCountersSchema.extend({
  id: z.string().uuid(),
  entity: z.string(),
  status: ImportJobStatusSchema,
  mode: ImportModeSchema,
  errorPolicy: ImportErrorPolicySchema,
  sourceSystem: ImportSourceSystemSchema,
  fileName: z.string().nullable(),
  fileSize: z.number().int().nullable(),
  createdBy: z.string().uuid(),
  mappingVersion: z.number().int(),
  validatedMappingVersion: z.number().int(),
  lastErrorCode: z.string().nullable(),
  /** PROCESSING with no advance for 5 minutes. */
  stalled: z.boolean(),
  lastAdvanceAt: z.string().datetime().nullable(),
  startedAt: z.string().datetime().nullable(),
  finishedAt: z.string().datetime().nullable(),
  expiresAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  /** Set on the single job read only: notes about the job result that need a look, e.g. a reconciliation mismatch. */
  warnings: z
    .array(z.object({ code: z.string(), severity: z.enum(["warning", "info"]), params: z.record(z.string(), z.unknown()).optional() }))
    .optional(),
})
export type ImportJobDto = z.infer<typeof ImportJobDtoSchema>

export const ImportJobListResponseSchema = z.object({
  items: z.array(ImportJobDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})

/** Registry of importable and exportable entities, filtered by the caller's permissions. */
export type ImportJobListResponse = z.infer<typeof ImportJobListResponseSchema>

export const DataExchangeEntityDtoSchema = z.object({
  key: z.string(),
  label: z.object({ en: z.string(), ar: z.string() }),
  canImport: z.boolean(),
  canExport: z.boolean(),
  /** Destination fields for the mapping step. Empty until the entity has a descriptor. */
  fields: z.array(
    z.object({
      key: z.string(),
      label: z.object({ en: z.string(), ar: z.string() }),
      required: z.boolean(),
      importable: z.boolean(),
      exportable: z.boolean().optional(),
      type: z.enum(["text", "integer", "decimal", "date", "boolean", "enum", "ref"]),
      money: z.enum(["amount", "rate"]).optional(),
    })
  ),
})
export type DataExchangeEntityDto = z.infer<typeof DataExchangeEntityDtoSchema>

export const ListDataExchangeEntitiesResponseSchema = z.object({
  items: z.array(DataExchangeEntityDtoSchema),
})
export type ListDataExchangeEntitiesResponse = z.infer<typeof ListDataExchangeEntitiesResponseSchema>

// ---------------------------------------------------------------------------
// Phase 2: parse, upload and staging
// ---------------------------------------------------------------------------

export const IMPORT_FILE_FORMATS = ["csv", "xlsx", "json"] as const
export type ImportFileFormat = (typeof IMPORT_FILE_FORMATS)[number]

/** What the browser decided while reading the file. Stored on the job, never secret. */
export const ParseSettingsSchema = z.object({
  format: z.enum(IMPORT_FILE_FORMATS),
  /** Text encoding used to decode CSV (utf-8, windows-1256, ...). Ignored for XLSX. */
  encoding: z.string().trim().min(1).max(30).default("utf-8"),
  /** One character; a tab is "\t". CSV only. */
  delimiter: z.string().min(1).max(1).default(","),
  quote: z.string().min(1).max(1).default('"'),
  /** 1-based row of the header in the source file. */
  headerRow: z.number().int().min(1).max(1000).default(1),
  /** XLSX sheet name. */
  sheet: z.string().trim().min(1).max(100).optional(),
})
export type ParseSettings = z.infer<typeof ParseSettingsSchema>

export const CreateImportJobBodySchema = z.object({
  entity: z.string().trim().min(1).max(60),
  fileName: z.string().trim().min(1).max(DATA_EXCHANGE_LIMITS.fileNameMaxLength),
  fileSize: z.number().int().min(0).max(DATA_EXCHANGE_LIMITS.requestBodyBytes * 10),
  fileSha256: z.string().regex(/^[a-f0-9]{64}$/),
  parseSettings: ParseSettingsSchema,
  sourceSystem: ImportSourceSystemSchema.default("generic"),
  /** What to do with a row that matches an existing record. Create-only unless the user picks otherwise. */
  mode: ImportModeSchema.default("CREATE_ONLY"),
})
export type CreateImportJobBody = z.infer<typeof CreateImportJobBodySchema>

export const CreateImportJobHeadersSchema = z.object({
  "idempotency-key": z.string().trim().min(8).max(100).optional(),
})

const CellSchema = z.string().max(DATA_EXCHANGE_LIMITS.cellLength)

export const AppendImportRowsBodySchema = z.object({
  /** Sent with the first page only. */
  headers: z.array(CellSchema).min(1).max(DATA_EXCHANGE_LIMITS.columns).optional(),
  rows: z
    .array(z.array(CellSchema).max(DATA_EXCHANGE_LIMITS.columns))
    .max(DATA_EXCHANGE_LIMITS.rowsPerPage),
  /** 1-based number of the first data row in `rows`. Re-sending a page is safe. */
  startRowNo: z.number().int().min(1).max(DATA_EXCHANGE_LIMITS.totalRows),
  /** Last page: the job moves to ANALYZED. */
  done: z.boolean().default(false),
})
export type AppendImportRowsBody = z.infer<typeof AppendImportRowsBodySchema>

export const AppendImportRowsResponseSchema = z.object({
  /** Rows of this page that were new. 0 when the page was already stored. */
  received: z.number().int(),
  total: z.number().int(),
  status: ImportJobStatusSchema,
})
export type AppendImportRowsResponse = z.infer<typeof AppendImportRowsResponseSchema>

export const IMPORT_COLUMN_TYPES = ["empty", "integer", "decimal", "date", "boolean", "text"] as const
export type ImportColumnType = (typeof IMPORT_COLUMN_TYPES)[number]

export const IMPORT_ANALYSIS_WARNING_CODES = [
  "IMPORT_HEADER_DUPLICATE",
  "IMPORT_HEADER_EMPTY",
  "IMPORT_COLUMN_EMPTY",
  "IMPORT_ROW_SHORT",
  "IMPORT_ROW_LONG",
] as const
export type ImportAnalysisWarningCode = (typeof IMPORT_ANALYSIS_WARNING_CODES)[number]

export const ImportAnalysisSchema = z.object({
  headers: z.array(z.string()),
  totalRows: z.number().int(),
  /** Inference only proposes (R23). Based on up to 200 non-empty cells per column. */
  columns: z.array(
    z.object({
      index: z.number().int(),
      name: z.string(),
      type: z.enum(IMPORT_COLUMN_TYPES),
      nonEmpty: z.number().int(),
      samples: z.array(z.string()),
    })
  ),
  sampleRows: z.array(z.array(z.string())),
  warnings: z.array(
    z.object({
      code: z.enum(IMPORT_ANALYSIS_WARNING_CODES),
      columns: z.array(z.number().int()).optional(),
      count: z.number().int().optional(),
    })
  ),
})
export type ImportAnalysis = z.infer<typeof ImportAnalysisSchema>

export const STOCK_RECONCILIATION_STATUSES = ["MATCH", "MISMATCH", "NOTHING_TO_COMPARE"] as const
export const STOCK_RECONCILIATION_MISMATCH_FIELDS = ["NOT_POSTED", "QUANTITY", "VALUE", "UNREADABLE_FILE_VALUE"] as const

/**
 * Opening stock import: what the file asked for against what the books posted (import.md section 8).
 * Amounts are minor-unit strings. Quantity is compared only for rows entered in the base unit.
 */
export const StockReconciliationSchema = z.object({
  status: z.enum(STOCK_RECONCILIATION_STATUSES),
  rowsChecked: z.number().int(),
  rowsMatched: z.number().int(),
  fileValueMinor: z.string(),
  postedValueMinor: z.string(),
  quantityComparedRows: z.number().int(),
  quantityNotComparedRows: z.number().int(),
  fileQuantityCompared: z.string(),
  postedQuantityCompared: z.string(),
  mismatchCount: z.number().int(),
  mismatchesListed: z.number().int(),
  mismatches: z.array(
    z.object({
      rowNo: z.number().int(),
      field: z.enum(STOCK_RECONCILIATION_MISMATCH_FIELDS),
      expected: z.string().nullable(),
      posted: z.string().nullable(),
    })
  ),
})
export type StockReconciliation = z.infer<typeof StockReconciliationSchema>

/**
 * Stock on hand report (migration package reconciliation, interoperability.md section 5): the books
 * side, per item per location. Read only; nothing posts. Quantities are in the item's base unit,
 * amounts are minor-unit strings.
 */
export const StockOnHandQuerySchema = z.object({
  warehouseId: z.string().uuid().optional(),
})
export type StockOnHandQuery = z.infer<typeof StockOnHandQuerySchema>

export const StockOnHandRowSchema = z.object({
  itemId: z.string(),
  itemName: z.string().nullable(),
  sku: z.string().nullable(),
  method: z.enum(["fifo", "weighted_average"]),
  warehouseId: z.string(),
  locationId: z.string(),
  /** On hand in the item's base unit. */
  qtyOnHand: z.string(),
  /**
   * Minor units per base unit, up to 6 decimals. FIFO: exact layer ratio at the location. Weighted
   * average: the organization pool ratio. Null when nothing is on hand (or no pool exists).
   */
  unitCostMinor: z.string().nullable(),
  /**
   * FIFO: exact remaining layer value at the location. Weighted average: quantity times the pool
   * unit cost, rounded to a whole minor unit, so the row values can differ from the exact pool
   * total by rounding.
   */
  valueMinor: z.string(),
})
export type StockOnHandRow = z.infer<typeof StockOnHandRowSchema>

export const StockOnHandReportSchema = z.object({
  generatedAt: z.string(),
  rows: z.array(StockOnHandRowSchema),
  /**
   * Exact books total (FIFO layer value plus weighted average pool value). Only computed for the
   * unfiltered report: weighted average pools are organization wide, so a warehouse filter cannot
   * split them exactly, and the total is null then.
   */
  totalValueMinor: z.string().nullable(),
})
export type StockOnHandReport = z.infer<typeof StockOnHandReportSchema>

// ---------------------------------------------------------------------------
// Phase 3: mapping
// ---------------------------------------------------------------------------

/**
 * The wire body is a plain JSON object: the mapping schema is recursive (conditions, nested sources) and
 * the OpenAPI generator cannot describe that. The server parses it with MappingDefinitionSchema.
 */
export const SaveImportMappingBodySchema = z.record(z.string(), z.unknown())
export type SaveImportMappingBody = z.infer<typeof SaveImportMappingBodySchema>

export const SuggestImportMappingBodySchema = z.object({
  profileKey: z.string().trim().min(1).max(60).optional(),
})

export const SuggestImportMappingResponseSchema = z.object({
  /** One suggested column per destination. The wizard turns a confirmed pick into a mapping rule. */
  rules: z.array(
    z.object({
      target: z.string(),
      column: z.string(),
      confidence: z.number(),
      confirmed: z.boolean(),
      tied: z.boolean(),
    })
  ),
  /** Columns no destination matched. */
  unmatchedHeaders: z.array(z.string()),
  /** Required destinations still without a column. */
  missingRequired: z.array(z.string()),
})
export type SuggestImportMappingResponse = z.infer<typeof SuggestImportMappingResponseSchema>

export const ImportMappingIssueSchema = z.object({
  code: z.enum(MAPPING_ISSUE_CODES),
  target: z.string().optional(),
  column: z.string().optional(),
})

/** `saved` is false when the mapping has issues; nothing is stored then and the issues say why. */
export const SaveImportMappingResponseSchema = z.object({
  saved: z.boolean(),
  issues: z.array(ImportMappingIssueSchema),
  job: ImportJobDtoSchema,
})
export type SaveImportMappingResponse = z.infer<typeof SaveImportMappingResponseSchema>

/** Validation runs in chunks: repeat with the returned cursor until it is null (then the job is READY). */
export const ValidateImportBodySchema = z.object({
  cursor: z.number().int().min(0).optional(),
})
export type ValidateImportBody = z.infer<typeof ValidateImportBodySchema>

export const ValidateImportResponseSchema = z.object({
  cursor: z.number().int().min(0).nullable(),
  job: ImportJobDtoSchema,
})
export type ValidateImportResponse = z.infer<typeof ValidateImportResponseSchema>

export const ImportJobActionResponseSchema = z.object({ job: ImportJobDtoSchema })
export type ImportJobActionResponse = z.infer<typeof ImportJobActionResponseSchema>

/** One executed chunk. Call again while `remaining` is above zero. */
export const AdvanceImportResponseSchema = z.object({
  processed: z.number().int().min(0),
  remaining: z.number().int().min(0),
  job: ImportJobDtoSchema,
})
export type AdvanceImportResponse = z.infer<typeof AdvanceImportResponseSchema>

export const ImportPreviewResponseSchema = z.object({
  actions: z.record(z.string(), z.number().int()),
  issueCounts: z.record(z.string(), z.number().int()),
  samples: z.array(
    z.object({
      rowNo: z.number().int(),
      action: z.string().nullable(),
      input: z.record(z.string(), z.unknown()),
      issues: z.array(z.object({ field: z.string().nullable(), code: z.string(), severity: z.string() })),
    })
  ),
  stale: z.boolean(),
  job: ImportJobDtoSchema,
})
export type ImportPreviewResponse = z.infer<typeof ImportPreviewResponseSchema>

/** The phrase a person types to post opening balances. Posting is one journal entry and cannot be undone by import. */
export const OPENING_BALANCES_CONFIRMATION = "POST OPENING BALANCES"

export const OpeningBalancesPreviewSchema = z.object({
  rowCount: z.number().int(),
  /** Minor units, as strings. */
  totalDebit: z.string(),
  totalCredit: z.string(),
  /** The balancing line on Opening Balance Equity: which side it falls on and how much. */
  equitySide: z.enum(["DEBIT", "CREDIT", "NONE"]),
  equityAmount: z.string(),
  confirmationPhrase: z.string(),
  /** True when the job is validated, current and free of invalid rows. */
  ready: z.boolean(),
  blockers: z.array(z.string()),
})
export type OpeningBalancesPreview = z.infer<typeof OpeningBalancesPreviewSchema>

export const PostOpeningBalancesImportBodySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  confirmation: z.string().max(100),
})
export type PostOpeningBalancesImportBody = z.infer<typeof PostOpeningBalancesImportBodySchema>

export const OpeningBalancesPostResponseSchema = z.object({ journalEntryId: z.string(), job: ImportJobDtoSchema })

export const ImportRejectedReportSchema = z.object({
  fileName: z.string(),
  rowCount: z.number().int().min(0),
  csv: z.string(),
})
export type ImportRejectedReport = z.infer<typeof ImportRejectedReportSchema>

export const ExportSyncBodySchema = z.object({
  entity: z.string().min(1).max(60),
  format: z.enum(["csv", "json", "xlsx"]).default("csv"),
  /** Target field keys, in file order. Empty means every field of the entity. */
  fields: z.array(z.string().min(1).max(60)).max(200).default([]),
  includeInactive: z.boolean().default(false),
  csv: z
    .object({
      delimiter: z.enum(["comma", "semicolon", "tab"]).default("comma"),
      bom: z.boolean().default(true),
      lineEnding: z.enum(["crlf", "lf"]).default("crlf"),
      quoteAll: z.boolean().default(false),
    })
    .default({ delimiter: "comma", bom: true, lineEnding: "crlf", quoteAll: false }),
})
export type ExportSyncBody = z.infer<typeof ExportSyncBodySchema>

export const ExportSyncResponseSchema = z.object({
  fileName: z.string(),
  contentType: z.string(),
  rowCount: z.number().int().min(0),
  /** Text for CSV and JSON, base64 for XLSX. */
  encoding: z.enum(["utf8", "base64"]),
  content: z.string(),
})
export type ExportSyncResponse = z.infer<typeof ExportSyncResponseSchema>

export const ExportJobStatusSchema = z.enum(EXPORT_JOB_STATUSES)

export const ListExportJobsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(DATA_EXCHANGE_MAX_PAGE_SIZE)
    .default(DATA_EXCHANGE_DEFAULT_PAGE_SIZE),
  status: ExportJobStatusSchema.optional(),
  entity: z.string().trim().min(1).max(60).optional(),
  /** Created at or after this instant. */
  createdFrom: z.string().datetime().optional(),
  /** Created at or before this instant. */
  createdTo: z.string().datetime().optional(),
})
export type ListExportJobsQuery = z.infer<typeof ListExportJobsQuerySchema>


export const ExportJobDtoSchema = z.object({
  id: z.string().uuid(),
  entity: z.string(),
  format: z.enum(["csv", "json", "xlsx"]),
  status: ExportJobStatusSchema,
  rowCount: z.number().int(),
  fileName: z.string().nullable(),
  fileSize: z.number().int().nullable(),
  sha256: z.string().nullable(),
  errorCode: z.string().nullable(),
  createdBy: z.string().uuid(),
  createdAt: z.string(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
})
export type ExportJobDto = z.infer<typeof ExportJobDtoSchema>

export const ExportJobListResponseSchema = z.object({
  items: z.array(ExportJobDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ExportJobListResponse = z.infer<typeof ExportJobListResponseSchema>

export const AdvanceExportResponseSchema = z.object({ job: ExportJobDtoSchema, done: z.boolean() })
export type AdvanceExportResponse = z.infer<typeof AdvanceExportResponseSchema>

// ---------------------------------------------------------------------------
// Phase 6: mapping templates
// ---------------------------------------------------------------------------

export const MappingTemplateIdParamSchema = z.object({
  orgId: z.string().uuid(),
  templateId: z.string().uuid(),
})

const TemplateDefinitionSchema = z.record(z.string(), z.unknown())
const TemplateHeadersSchema = z.array(z.string().max(200)).max(200)

export const MappingTemplateDtoSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(MAPPING_TEMPLATE_KINDS),
  entity: z.string(),
  name: z.string(),
  sourceSystem: z.string().nullable(),
  visibility: z.enum(MAPPING_TEMPLATE_VISIBILITIES),
  ownerId: z.string().uuid(),
  version: z.number().int(),
  archived: z.boolean(),
  headerFingerprint: z.string().nullable(),
  definition: TemplateDefinitionSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type MappingTemplateDto = z.infer<typeof MappingTemplateDtoSchema>

export const CreateMappingTemplateBodySchema = z.object({
  kind: z.enum(MAPPING_TEMPLATE_KINDS),
  entity: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(120),
  visibility: z.enum(MAPPING_TEMPLATE_VISIBILITIES).default("PRIVATE"),
  sourceSystem: z.string().max(40).nullable().optional(),
  definition: TemplateDefinitionSchema,
  /** Source file headers. Stored as a fingerprint so the template is found again for a file with the same columns. */
  headers: TemplateHeadersSchema.optional(),
})
export type CreateMappingTemplateBody = z.infer<typeof CreateMappingTemplateBodySchema>

export const UpdateMappingTemplateBodySchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  visibility: z.enum(MAPPING_TEMPLATE_VISIBILITIES).optional(),
  definition: TemplateDefinitionSchema.optional(),
  headers: TemplateHeadersSchema.optional(),
})
export type UpdateMappingTemplateBody = z.infer<typeof UpdateMappingTemplateBodySchema>

export const ListMappingTemplatesQuerySchema = z.object({
  kind: z.enum(MAPPING_TEMPLATE_KINDS).optional(),
  entity: z.string().optional(),
})

export const MatchMappingTemplatesBodySchema = z.object({
  kind: z.enum(MAPPING_TEMPLATE_KINDS).default("IMPORT"),
  entity: z.string().min(1).max(60),
  headers: TemplateHeadersSchema.min(1),
})

export const MappingTemplateListResponseSchema = z.object({ items: z.array(MappingTemplateDtoSchema) })
export type MappingTemplateListResponse = z.infer<typeof MappingTemplateListResponseSchema>

export const PackagePlanResponseSchema = z.object({
  scope: z.string(),
  /** In dependency order. `csv` is null for an entity the caller may not import. */
  entities: z.array(
    z.object({
      entity: z.string(),
      rowCount: z.number().int(),
      omittedCount: z.number().int(),
      missingRelations: z.number().int(),
      allowed: z.boolean(),
      csv: z.string().nullable(),
    })
  ),
})
export type PackagePlanResponse = z.infer<typeof PackagePlanResponseSchema>

/** Same keys as PACKAGE_SCOPES on the server (a server test keeps them equal). */
export const PACKAGE_SCOPE_KEYS = ["MASTER_DATA", "MASTER_AND_OPENING", "FULL"] as const

export const ExportPackageBodySchema = z.object({ scope: z.enum(PACKAGE_SCOPE_KEYS).default("MASTER_DATA") })
export type ExportPackageBody = z.infer<typeof ExportPackageBodySchema>

export const ExportPackageResponseSchema = z.object({
  fileName: z.string(),
  contentType: z.string(),
  encoding: z.literal("base64"),
  content: z.string(),
  /** Entities in the package, in dependency order. */
  entities: z.array(z.object({ entity: z.string(), rowCount: z.number().int().min(0) })),
  /** Entities of the scope that are not in the package, and why. Never silent. */
  skipped: z.array(z.object({ entity: z.string(), reason: z.enum(["NOT_ALLOWED", "NOT_SUPPORTED"]) })),
})
export type ExportPackageResponse = z.infer<typeof ExportPackageResponseSchema>

export const DataExchangeDiagnosticsResponseSchema = z.object({
  /** Null when the caller holds no import key. */
  imports: z.object({ byStatus: z.record(z.string(), z.number().int()), stalled: z.number().int() }).nullable(),
  /** Null when the caller holds no export key. */
  exports: z.object({ byStatus: z.record(z.string(), z.number().int()) }).nullable(),
  /** Limits in force, so support can read them next to the counts. */
  limits: z.object({ openImportJobs: z.number().int(), activeExportJobs: z.number().int(), importRetentionDays: z.number().int(), stalledAfterMinutes: z.number().int() }),
})
export type DataExchangeDiagnosticsResponse = z.infer<typeof DataExchangeDiagnosticsResponseSchema>

/** Persisted reconciliation of an import job (accounting/reconciliation.ts). `run` is null until a check was run. */
export const ImportReconciliationResponseSchema = z.object({ run: ReconciliationRunSchema.nullable() })
export type ImportReconciliationResponse = z.infer<typeof ImportReconciliationResponseSchema>
