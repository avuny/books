import { sql } from "drizzle-orm"
import {
    check,
    date,
    index,
    numeric,
    pgTable,
    text,
    unique,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core"
import {
    LEAVE_ADJUSTMENT_REASON_MAX_LENGTH,
    LEAVE_ADJUSTMENT_REASON_MIN_LENGTH,
    LEAVE_IDEMPOTENCY_KEY_MAX_LENGTH,
    LEAVE_LEDGER_ENTRY_TYPES,
    LEAVE_LEDGER_PERIOD_MAX_LENGTH,
} from "@avuny/contracts/leave"
import { lengthBetween, pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const kindList = sql.raw(
    LEAVE_LEDGER_ENTRY_TYPES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_LEAVE_LEDGER: append-only balance ledger for leave (HR 04,
 * #467). The balance is the sum of the rows, never a stored editable
 * number (SPEC §4 R1).
 *
 * Flow: Rows are written only by the leave service — ACCRUAL rows by
 * the R6 accrual job, USAGE rows when a request is approved,
 * ADJUSTMENT rows for manual corrections, EXPIRY rows when
 * entitlement lapses, CARRY_OVER rows when a balance moves into the
 * next period. Rows are never updated and never deleted: there is no
 * `deleted_at` on this table, and a correction is a new row with a
 * reason (H8). The liability journal (D-HR-26) is NOT posted in v1;
 * this ledger is report-only for accounting.
 *
 * Integrity:
 *  - ux_hr_leave_ledger_org_id (org_id, id) is the composite FK
 *    target for future HR children of a ledger row.
 *  - employee_id is a SOFT reference to hr_employees.id and
 *    leave_type_id a SOFT reference to hr_leave_types.id: plain
 *    uuids with NO foreign key. The owning service validates that
 *    both exist in the same organization (D-EMP-1).
 *  - kind is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - days is SIGNED numeric(10, 2) — exact decimal, never a float —
 *    and Drizzle returns it as a string, so the server mapper converts
 *    it to integer half-day units (contracts DTOs are half-units:
 *    days = halfUnits / 2, exact at 2dp). ACCRUAL and CARRY_OVER rows
 *    are positive, USAGE and EXPIRY rows are negative, ADJUSTMENT rows
 *    are either sign; a zero row is refused by the CHECK. Balance =
 *    SUM(days) per (org_id, employee_id, leave_type_id).
 *  - effective_date is the business date the row applies to
 *    (YYYY-MM-DD, H3): the accrual period's first day for ACCRUAL
 *    rows, the request's start date for USAGE rows, the caller-supplied
 *    date for ADJUSTMENT rows. It is the contracts DTO's
 *    `effectiveDate`, which the list query filters on.
 *  - idempotency_key is the R6 dedupe key: the accrual job uses one
 *    deterministic key per (employee, leave type, period), so a
 *    re-run produces no duplicate rows (SPEC §4 R6, AC4). It is
 *    nullable — only accrual rows carry one — and the unique index
 *    below is partial (WHERE idempotency_key IS NOT NULL), so rows
 *    without a key never collide.
 *  - period is the accrual period the row belongs to (for example
 *    "2026-12"); it is text, not a date, and is part of the accrual
 *    dedupe key. It is nullable — only accrual rows carry one — and
 *    the contracts DTO exposes it as `period: string | null`.
 *  - reason is required on every row: every balance change is
 *    explainable (SPEC §1).
 *  - There is no `deleted_at` on this table: rows are never updated
 *    and never deleted (H8); the contracts DTO's `deletedAt` is
 *    therefore always null.
 *  - Indexes cover the balance lookup (org_id, employee_id,
 *    leave_type_id) and the list ordering (org_id, created_at).
 *
 * Not expressible here:
 *  - No statutory figure appears here or in any test used as truth
 *    (D-HR-8): accrual and entitlement figures are DRAFT data until
 *    verified.
 *  - Overlap and insufficient-balance refusals (SPEC §8 AC2) and the
 *    self-approval ban (AC3) are service-enforced.
 *  - Disabling the HR module never touches ledger rows.
 */
export const hrLeaveLedger = pgTable(
    "hr_leave_ledger",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        leaveTypeId: uuid("leave_type_id").notNull(),
        kind: text("kind").notNull(),
        days: numeric("days", {
            precision: 10,
            scale: 2,
        }).notNull(),
        reason: text("reason").notNull(),
        effectiveDate: date("effective_date").notNull(),
        period: text("period"),
        requestId: uuid("request_id"),
        idempotencyKey: text("idempotency_key"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_hr_leave_ledger_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_hr_leave_ledger_org_idempotency_key")
            .on(t.orgId, t.idempotencyKey)
            .where(sql`${t.idempotencyKey} IS NOT NULL`),
        index("ix_hr_leave_ledger_org_employee_type").on(
            t.orgId,
            t.employeeId,
            t.leaveTypeId
        ),
        index("ix_hr_leave_ledger_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_leave_ledger_kind",
            sql`${t.kind} IN (${kindList})`
        ),
        check(
            "ck_hr_leave_ledger_days_nonzero",
            sql`${t.days} <> 0`
        ),
        check(
            "ck_hr_leave_ledger_reason_len",
            lengthBetween(
                t.reason,
                LEAVE_ADJUSTMENT_REASON_MIN_LENGTH,
                LEAVE_ADJUSTMENT_REASON_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_leave_ledger_period_len",
            lengthBetween(t.period, 1, LEAVE_LEDGER_PERIOD_MAX_LENGTH)
        ),
        check(
            "ck_hr_leave_ledger_idempotency_key_len",
            lengthBetween(
                t.idempotencyKey,
                1,
                LEAVE_IDEMPOTENCY_KEY_MAX_LENGTH
            )
        ),
    ]
)
export type HrLeaveLedger = typeof hrLeaveLedger.$inferSelect
export type NewHrLeaveLedger = typeof hrLeaveLedger.$inferInsert
