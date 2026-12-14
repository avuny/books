import { sql } from "drizzle-orm"
import {
    check,
    index,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import { REPORT_SNAPSHOT_ENTRY_STATUSES } from "@avuny/contracts/reports"
import { pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    REPORT_SNAPSHOT_ENTRY_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_REPORT_SNAPSHOT_ENTRIES: one counted employee inside one
 * headcount snapshot version (HR 14, #476, D-REP-2).
 *
 * Flow: Written only by snapshot capture, one row per counted
 * employee (ACTIVE / ON_LEAVE / SUSPENDED, D-REP-8), freezing the
 * employee's department, HR branch (work unit, not an operational
 * branch, OD-3), manager and status at capture time. Entries are
 * immutable history: later employee changes never rewrite them, and
 * a re-capture writes a new snapshot version with its own entries.
 * No sensitive fields are stored (no national id, birth date, bank
 * data or compensation, H7).
 *
 * Integrity:
 *  - ux_hr_report_snapshot_entry_org_id (org_id, id) is the composite
 *    FK target for future children of an entry row.
 *  - ux_hr_report_snapshot_entry_snapshot_employee (snapshot_id,
 *    employee_id) is unique: an employee appears at most once per
 *    snapshot version.
 *  - snapshot_id, employee_id, department_id, branch_id and
 *    manager_id are SOFT references: plain uuids with NO foreign keys
 *    (D-EMP-1, D-REC-1). The owning service validates same-org
 *    existence at capture; only org_id carries a database FK.
 *  - status is text + a CHECK built from the contracts constants
 *    (counted statuses only), not a pgEnum.
 *  - created_by is the user who captured the snapshot (a plain uuid,
 *    no FK).
 *  - Indexes cover the snapshot read (org_id, snapshot_id), the
 *    department/branch breakdowns (org_id, snapshot_id,
 *    department_id / branch_id) and the employee history view
 *    (org_id, employee_id).
 *
 * Not expressible here:
 *  - Entry immutability is service-enforced (no update/delete path).
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrReportSnapshotEntries = pgTable(
    "hr_report_snapshot_entries",
    {
        id: pk(),
        orgId: orgRef(),
        snapshotId: uuid("snapshot_id").notNull(),
        employeeId: uuid("employee_id").notNull(),
        departmentId: uuid("department_id"),
        branchId: uuid("branch_id"),
        managerId: uuid("manager_id"),
        status: text("status").notNull(),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_report_snapshot_entry_org_id").on(t.orgId, t.id),
        unique("ux_hr_report_snapshot_entry_snapshot_employee").on(
            t.snapshotId,
            t.employeeId
        ),
        index("ix_hr_report_snapshot_entry_org_snapshot").on(
            t.orgId,
            t.snapshotId
        ),
        index("ix_hr_report_snapshot_entry_org_snapshot_department").on(
            t.orgId,
            t.snapshotId,
            t.departmentId
        ),
        index("ix_hr_report_snapshot_entry_org_snapshot_branch").on(
            t.orgId,
            t.snapshotId,
            t.branchId
        ),
        index("ix_hr_report_snapshot_entry_org_employee").on(
            t.orgId,
            t.employeeId
        ),
        check(
            "ck_hr_report_snapshot_entry_status",
            sql`${t.status} IN (${statusList})`
        ),
    ]
)
export type HrReportSnapshotEntry =
    typeof hrReportSnapshotEntries.$inferSelect
export type NewHrReportSnapshotEntry =
    typeof hrReportSnapshotEntries.$inferInsert
