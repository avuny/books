import { sql } from "drizzle-orm"
import { check, date, index, integer, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    GOAL_PROGRESS_MAX,
    GOAL_PROGRESS_MIN,
    GOAL_STATUSES,
    GOAL_TARGET_MAX_LENGTH,
    GOAL_TITLE_MAX_LENGTH,
    GOAL_WEIGHT_BPS_MAX,
    GOAL_WEIGHT_BPS_MIN,
} from "@avuny/contracts/performance"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    GOAL_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_GOALS: one record per employee goal (HR 10, #474).
 *
 * Flow: Created by HR or the manager as DRAFT, then ACTIVE while the
 * employee works on it, COMPLETED or CANCELLED at the end. Status
 * moves through PATCH (D-PERF-17); there is no goal lifecycle
 * endpoint. `weight_bps` is an integer in basis points (0–10000, R1);
 * the employee's goals in one cycle must sum to 10000 bps before a
 * review in that cycle can close. `progress` is an integer percent
 * (0–100). Never hard-deleted in normal flows (soft delete); only a
 * DRAFT goal can be deleted (service-enforced).
 *
 * Integrity:
 *  - ux_hr_goal_org_id (org_id, id) is the composite FK target for
 *    future HR children of a goal row.
 *  - cycle_id is a SOFT reference to hr_review_cycles.id: a plain
 *    uuid with NO foreign key (D-PERF-5, D-REC-1). Goals with no cycle
 *    are personal drafts and count toward no close. The owning service
 *    validates that a supplied cycle exists in the same organization.
 *  - employee_id is a SOFT reference to hr_employees.id: a plain uuid
 *    with NO foreign key (D-EMP-1). The owning service validates that
 *    the employee exists in the same organization.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - created_by is the user who created the goal (a plain uuid,
 *    no FK).
 *  - Indexes cover the goal list (org_id, employee_id), the cycle
 *    close sum (org_id, cycle_id) and the status list (org_id, status).
 *
 * Not expressible here:
 *  - The R1 weight sum (10000 bps per employee per cycle) is
 *    service-enforced at review close.
 *  - The delete-while-not-DRAFT refusal is service-enforced.
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrGoals = pgTable(
    "hr_goals",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        cycleId: uuid("cycle_id"),
        title: text("title").notNull(),
        target: text("target"),
        weightBps: integer("weight_bps").notNull().default(0),
        dueDate: date("due_date"),
        progress: integer("progress").notNull().default(0),
        status: text("status").notNull().default("DRAFT"),
        createdBy: uuid("created_by").notNull(),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_goal_org_id").on(t.orgId, t.id),
        index("ix_hr_goal_org_employee").on(t.orgId, t.employeeId),
        index("ix_hr_goal_org_cycle").on(t.orgId, t.cycleId),
        index("ix_hr_goal_org_status").on(t.orgId, t.status),
        check(
            "ck_hr_goal_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_goal_title_len",
            lengthBetween(t.title, 1, GOAL_TITLE_MAX_LENGTH)
        ),
        check(
            "ck_hr_goal_target_len",
            lengthBetween(t.target, 0, GOAL_TARGET_MAX_LENGTH)
        ),
        check(
            "ck_hr_goal_weight_bps",
            sql`${t.weightBps} BETWEEN ${sql.raw(String(GOAL_WEIGHT_BPS_MIN))} AND ${sql.raw(String(GOAL_WEIGHT_BPS_MAX))}`
        ),
        check(
            "ck_hr_goal_progress",
            sql`${t.progress} BETWEEN ${sql.raw(String(GOAL_PROGRESS_MIN))} AND ${sql.raw(String(GOAL_PROGRESS_MAX))}`
        ),
    ]
)
export type HrGoal = typeof hrGoals.$inferSelect
export type NewHrGoal = typeof hrGoals.$inferInsert
