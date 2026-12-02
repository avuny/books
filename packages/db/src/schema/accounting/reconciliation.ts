import { foreignKey, index, integer, pgEnum, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import { RECONCILIATION_CHECKS, RECONCILIATION_STATES } from "@avuny/contracts/accounting"
import { pk, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

export const reconciliationStateEnum = pgEnum("reconciliation_state", RECONCILIATION_STATES)
export const reconciliationCheckEnum = pgEnum("reconciliation_check", RECONCILIATION_CHECKS)

/**
 * RECONCILIATION_RUNS: one audit of a subject (for example an import job). Append only: a new check adds a run,
 * an old run is never edited, so the history stays for auditing. Nothing here changes stock or the books.
 */
export const reconciliationRuns = pgTable(
  "reconciliation_runs",
  {
    id: pk(),
    orgId: orgRef(),
    subjectType: text("subject_type").notNull(),
    subjectId: uuid("subject_id").notNull(),
    kind: text("kind").notNull(),
    status: reconciliationStateEnum("status").notNull(),
    checkedBy: uuid("checked_by"),
    checkedAt: timestamptz("checked_at").notNull().defaultNow(),
    rowsChecked: integer("rows_checked").notNull().default(0),
    passedCount: integer("passed_count").notNull().default(0),
    mismatchCount: integer("mismatch_count").notNull().default(0),
    notVerifiedCount: integer("not_verified_count").notNull().default(0),
  },
  (t) => [
    unique("ux_reconciliation_run_org_id").on(t.orgId, t.id),
    index("ix_reconciliation_run_subject").on(t.orgId, t.subjectType, t.subjectId, t.checkedAt)],
)

/** RECONCILIATION_LINES: the facts of a run, per item and warehouse or location. Passed lines are kept only up to a cap. */
export const reconciliationLines = pgTable(
  "reconciliation_lines",
  {
    id: pk(),
    orgId: orgRef(),
    runId: uuid("run_id").notNull(),
    check: reconciliationCheckEnum("check").notNull(),
    state: reconciliationStateEnum("state").notNull(),
    rowNo: integer("row_no"),
    itemId: uuid("item_id"),
    warehouseId: uuid("warehouse_id"),
    locationId: uuid("location_id"),
    expected: text("expected"),
    posted: text("posted"),
    reason: text("reason"),
  },
  (t) => [
    index("ix_reconciliation_line_run").on(t.orgId, t.runId),
    foreignKey({
      name: "fk_reconciliation_line_run",
      columns: [t.orgId, t.runId],
      foreignColumns: [reconciliationRuns.orgId, reconciliationRuns.id],
    }).onDelete("cascade"),
  ],
)
