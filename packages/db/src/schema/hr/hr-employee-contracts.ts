import { check, date, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import { EMPLOYEE_CONTRACT_TYPE_MAX_LENGTH } from "@avuny/contracts/employee"
import { lengthBetween, pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_EMPLOYEE_CONTRACTS: effective-dated employment terms for an
 * employee (SPEC §3). A change never updates a row in place — it adds
 * a new row (SPEC §3; the current terms are the row with the latest
 * start_date at or before the date in question).
 *
 * Integrity:
 *  - ux_hr_employee_contract_org_id (org_id, id) is the composite FK
 *    target for future HR children of a contract row.
 *  - employee_id is a SOFT reference to hr_employees.id: a plain uuid
 *    with NO foreign key. The owning service validates that the
 *    employee exists in the same organization; a missing employee is a
 *    service-layer error, never a DB failure (D-EMP-1).
 *  - work_schedule_id is a SOFT reference: a plain uuid with NO foreign
 *    key. No work-schedule table exists yet; the service validates it
 *    once one lands.
 *  - type is plain text with a length CHECK only. The SPEC names the
 *    column "type" but does not enumerate its values, so no value CHECK
 *    is built here — see the open question in build/db/MANIFEST.md.
 *    Do not invent an enum: the values must come from a Khaled
 *    decision and land in the contracts constants first.
 *  - No softDelete: contract rows are history and are never deleted.
 *    The end_date closes a contract; a new row supersedes it.
 *
 * Not expressible here:
 *  - Append-only: no route updates or deletes a contract row (AC5
 *    analogue; enforced in the service).
 *  - Every change to compensation-relevant contract terms writes a
 *    job-history row in the same transaction (SPEC R6).
 *  - At most one open contract per employee at a time (no overlapping
 *    date ranges) is service-enforced.
 */
export const hrEmployeeContracts = pgTable(
    "hr_employee_contracts",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        type: text("type").notNull(),
        startDate: date("start_date").notNull(),
        endDate: date("end_date"),
        probationEndDate: date("probation_end_date"),
        workScheduleId: uuid("work_schedule_id"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_hr_employee_contract_org_id").on(t.orgId, t.id),
        index("ix_hr_employee_contract_org_employee_start").on(
            t.orgId,
            t.employeeId,
            t.startDate
        ),
        check(
            "ck_hr_employee_contract_type_len",
            lengthBetween(t.type, 1, EMPLOYEE_CONTRACT_TYPE_MAX_LENGTH)
        ),
    ]
)
export type HrEmployeeContract = typeof hrEmployeeContracts.$inferSelect
export type NewHrEmployeeContract = typeof hrEmployeeContracts.$inferInsert
