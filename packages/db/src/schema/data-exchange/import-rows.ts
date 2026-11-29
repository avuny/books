import { sql } from "drizzle-orm"
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core"
import { IMPORT_ROW_ACTIONS, IMPORT_ROW_STATUSES } from "@avuny/contracts/data-exchange"
import { pk, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { importJobs } from "./import-jobs.js"

export const importRowActionEnum = pgEnum("import_row_action", IMPORT_ROW_ACTIONS)
export const importRowStatusEnum = pgEnum("import_row_status", IMPORT_ROW_STATUSES)

/**
 * IMPORT_ROWS: staged rows, one per source row (or per source document after grouping:
 * row_no is its first row, row_nos all of them). Rows hold personal data, so they are
 * deleted by job in batches 7 days after the job ends.
 *
 * Claim: rows in PENDING or RETRY are claimed with FOR UPDATE SKIP LOCKED and a lease
 * (locked_until). A CLAIMED row whose lease expired is reclaimable.
 */
export const importRows = pgTable(
  "import_rows",
  {
    id: pk(),
    orgId: orgRef("cascade"),
    jobId: uuid("job_id").notNull(),
    rowNo: integer("row_no").notNull(),
    rowNos: integer("row_nos").array(),
    source: jsonb("source").$type<Record<string, unknown>>().notNull(),
    input: jsonb("input").$type<Record<string, unknown>>(),
    action: importRowActionEnum("action"),
    status: importRowStatusEnum("status").notNull().default("PENDING"),
    match: jsonb("match").$type<Record<string, unknown>>(),
    issues: jsonb("issues")
      .$type<{ field: string | null; code: string; severity: string; params?: Record<string, unknown> }[]>()
      .notNull()
      .default([]),
    attempt: integer("attempt").notNull().default(0),
    lockedUntil: timestamptz("locked_until"),
    resultEntity: text("result_entity"),
    resultId: uuid("result_id"),
    resultNumber: text("result_number"),
    traceId: text("trace_id"),
    executedAt: timestamptz("executed_at"),
  },
  (t) => [
    foreignKey({
      name: "fk_import_row_job",
      columns: [t.orgId, t.jobId],
      foreignColumns: [importJobs.orgId, importJobs.id],
    }).onDelete("cascade"),
    unique("ux_import_row_job_no").on(t.jobId, t.rowNo),
    index("ix_import_row_claim").on(t.jobId, t.status, t.rowNo),
    check("ck_import_row_attempt", sql`${t.attempt} >= 0`),
    check("ck_import_row_no", sql`${t.rowNo} >= 1`),
  ]
)

export type ImportRow = typeof importRows.$inferSelect
export type NewImportRow = typeof importRows.$inferInsert
