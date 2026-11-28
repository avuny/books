import { z } from "@avuny/zod"
import {
  DATA_EXCHANGE_DEFAULT_PAGE_SIZE,
  DATA_EXCHANGE_MAX_PAGE_SIZE,
  IMPORT_ERROR_POLICIES,
  IMPORT_JOB_STATUSES,
  IMPORT_MODES,
  IMPORT_SOURCE_SYSTEMS,
} from "./constants.js"

export const ImportJobStatusSchema = z.enum(IMPORT_JOB_STATUSES)
export const ImportModeSchema = z.enum(IMPORT_MODES)
export const ImportErrorPolicySchema = z.enum(IMPORT_ERROR_POLICIES)
export const ImportSourceSystemSchema = z.enum(IMPORT_SOURCE_SYSTEMS)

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
})
export type DataExchangeEntityDto = z.infer<typeof DataExchangeEntityDtoSchema>

export const ListDataExchangeEntitiesResponseSchema = z.object({
  items: z.array(DataExchangeEntityDtoSchema),
})
export type ListDataExchangeEntitiesResponse = z.infer<typeof ListDataExchangeEntitiesResponseSchema>
