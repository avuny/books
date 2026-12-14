import { sql } from "drizzle-orm"
import {
    check,
    date,
    index,
    integer,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    REPORT_SNAPSHOT_ENTRY_COUNT_MIN,
    REPORT_SNAPSHOT_STATUSES,
    REPORT_SNAPSHOT_VERSION_MIN,
} from "@avuny/contracts/reports"
import { pk, softDelete, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    REPORT_SNAPSHOT_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_REPORT_SNAPSHOTS: one captured month-end headcount version for
 * an organization (HR 14, #476, D-REP-2).
 *
 * Flow: Manual capture for a month writes a new version (version =
 * previous max + 1 for that org + month); history is append-only and
 * never edited, so headcount at a past month end matches the latest
 * snapshot version even after employees change (AC1). Snapshot
 * history never blocks disabling hr_reports (D-REP-14).
 *
 * Integrity:
 *  - ux_hr_report_snapshot_org_id (org_id, id) is the composite FK
 *    target for snapshot entries.
 *  - ux_hr_report_snapshot_org_month_version (org_id, month, version)
 *    is unique: one row per capture version of a month.
 *  - month is the first day of the captured month, a date in the
 *    organization time zone; ck_hr_report_snapshot_month_start keeps
 *    it a month start.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC section 3), not a pgEnum; CAPTURED is the only state in v1.
 *  - entry_count is the number of entry rows written with this
 *    version (service-maintained, checked nonnegative).
 *  - captured_at is when the capture ran; created_by is the user who
 *    captured it (a plain uuid, no FK).
 *  - Indexes cover the snapshot list (org_id, month) and the latest
 *    version lookup (org_id, month, version via the unique above).
 *
 * Not expressible here:
 *  - Version allocation (max + 1) is service-enforced inside the
 *    capture transaction; the unique constraint is the backstop.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrReportSnapshots = pgTable(
    "hr_report_snapshots",
    {
        id: pk(),
        orgId: orgRef(),
        month: date("month").notNull(),
        version: integer("version").notNull(),
        status: text("status").notNull().default("CAPTURED"),
        entryCount: integer("entry_count").notNull().default(0),
        capturedAt: timestamptz("captured_at").notNull().defaultNow(),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_report_snapshot_org_id").on(t.orgId, t.id),
        unique("ux_hr_report_snapshot_org_month_version").on(
            t.orgId,
            t.month,
            t.version
        ),
        index("ix_hr_report_snapshot_org_month").on(t.orgId, t.month),
        check(
            "ck_hr_report_snapshot_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_report_snapshot_version",
            sql`${t.version} >= ${sql.raw(String(REPORT_SNAPSHOT_VERSION_MIN))}`
        ),
        check(
            "ck_hr_report_snapshot_entry_count",
            sql`${t.entryCount} >= ${sql.raw(String(REPORT_SNAPSHOT_ENTRY_COUNT_MIN))}`
        ),
        check(
            "ck_hr_report_snapshot_month_start",
            sql`extract(day from ${t.month}) = 1`
        ),
    ]
)
export type HrReportSnapshot = typeof hrReportSnapshots.$inferSelect
export type NewHrReportSnapshot = typeof hrReportSnapshots.$inferInsert
