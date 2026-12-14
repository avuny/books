import { sql } from "drizzle-orm"
import {
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import {
  IMPORT_ERROR_POLICIES,
  IMPORT_JOB_STATUSES,
  IMPORT_MODES,
  IMPORT_SOURCE_SYSTEMS,
} from "@avuny/contracts/data-exchange"
import { pk, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"

export const importJobStatusEnum = pgEnum("import_job_status", IMPORT_JOB_STATUSES)
export const importModeEnum = pgEnum("import_mode", IMPORT_MODES)
export const importErrorPolicyEnum = pgEnum("import_error_policy", IMPORT_ERROR_POLICIES)
export const importSourceSystemEnum = pgEnum("import_source_system", IMPORT_SOURCE_SYSTEMS)

/**
 * IMPORT_JOBS: one import run (R11). Staged rows live in import_rows.
 *
 *  - Tenant: every read is by (org_id, id); a job of another organization is "not found".
 *  - R12: at most one PROCESSING job per (org_id, lock_key). lock_key is the entity or its lock group.
 *  - Idempotency: (org_id, idempotency_key) is unique when set.
 *  - `mapping` holds the MappingDefinition used. It never holds secrets (R39).
 *  - Retention: 90 days after the final state; staged rows go after 7 days.
 */
export const importJobs = pgTable(
  "import_jobs",
  {
    id: pk(),
    orgId: orgRef(),
    /** Descriptor key (for example "item") or "package". */
    entity: text("entity").notNull(),
    parentJobId: uuid("parent_job_id"),
    status: importJobStatusEnum("status").notNull().default("UPLOADED"),
    mode: importModeEnum("mode").notNull().default("CREATE_ONLY"),
    errorPolicy: importErrorPolicyEnum("error_policy").notNull().default("SKIP_INVALID"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    sourceSystem: importSourceSystemEnum("source_system").notNull().default("generic"),
    profileKey: text("profile_key"),
    profileVersion: text("profile_version"),
    templateId: uuid("template_id"),
    templateVersion: integer("template_version"),
    /** Sanitized: no path separators or control characters, at most 120 characters. Metadata only. */
    fileName: text("file_name"),
    fileSize: integer("file_size"),
    fileSha256: text("file_sha256"),
    parseSettings: jsonb("parse_settings").$type<Record<string, unknown>>().notNull().default({}),
    mapping: jsonb("mapping").$type<Record<string, unknown>>(),
    mappingVersion: integer("mapping_version").notNull().default(0),
    validatedMappingVersion: integer("validated_mapping_version").notNull().default(0),
    referenceMaps: jsonb("reference_maps").$type<Record<string, unknown>>(),
    options: jsonb("options").$type<Record<string, unknown>>().notNull().default({}),
    lockKey: text("lock_key").notNull(),
    idempotencyKey: text("idempotency_key"),

    totalRows: integer("total_rows").notNull().default(0),
    validRows: integer("valid_rows").notNull().default(0),
    invalidRows: integer("invalid_rows").notNull().default(0),
    createdCount: integer("created_count").notNull().default(0),
    updatedCount: integer("updated_count").notNull().default(0),
    unchangedCount: integer("unchanged_count").notNull().default(0),
    skippedCount: integer("skipped_count").notNull().default(0),
    failedCount: integer("failed_count").notNull().default(0),
    warningCount: integer("warning_count").notNull().default(0),

    lastAdvanceAt: timestamptz("last_advance_at"),
    errorCount: integer("error_count").notNull().default(0),
    lastErrorCode: text("last_error_code"),
    startedAt: timestamptz("started_at"),
    finishedAt: timestamptz("finished_at"),
    expiresAt: timestamptz("expires_at"),
    cancelledBy: uuid("cancelled_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [
    unique("ux_import_job_org_id").on(t.orgId, t.id),
    uniqueIndex("ux_import_job_org_idempotency")
      .on(t.orgId, t.idempotencyKey)
      .where(sql`${t.idempotencyKey} is not null`),
    // R12: one executing job per (org, lock key). The state machine relies on this index.
    uniqueIndex("ux_import_job_org_lock_processing")
      .on(t.orgId, t.lockKey)
      .where(sql`${t.status} = 'PROCESSING'`),
    index("ix_import_job_org_creator").on(t.orgId, t.createdBy, t.createdAt.desc()),
    index("ix_import_job_org_status").on(t.orgId, t.status),
    check("ck_import_job_validated_version", sql`${t.validatedMappingVersion} <= ${t.mappingVersion}`),
    check(
      "ck_import_job_counts",
      sql`${t.totalRows} >= 0 and ${t.validRows} >= 0 and ${t.invalidRows} >= 0 and ${t.createdCount} >= 0 and ${t.updatedCount} >= 0 and ${t.unchangedCount} >= 0 and ${t.skippedCount} >= 0 and ${t.failedCount} >= 0 and ${t.warningCount} >= 0 and ${t.errorCount} >= 0`
    ),
  ]
)

export type ImportJob = typeof importJobs.$inferSelect
export type NewImportJob = typeof importJobs.$inferInsert
export type ImportJobStatusValue = (typeof importJobStatusEnum.enumValues)[number]
