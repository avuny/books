import { sql } from "drizzle-orm"
import { check, date, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    EMPLOYEE_CODE_MAX_LENGTH,
    EMPLOYEE_FIRST_NAME_MAX_LENGTH,
    EMPLOYEE_LAST_NAME_MAX_LENGTH,
    EMPLOYEE_STATUSES,
} from "@avuny/contracts/employee"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

const statusList = sql.raw(
    EMPLOYEE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * HR_EMPLOYEES: one record per person who works for the organization.
 *
 * Flow: Created DRAFT from the Employees page (or API); moves
 * DRAFT -> ACTIVE -> SUSPENDED -> ACTIVE, or to TERMINATED through the
 * terminate endpoint only (never back to DRAFT). ON_LEAVE is a valid
 * status value but the employee service never sets it — the leave module
 * owns it (#467). Never hard-deleted in normal flows (soft delete);
 * delete is rejected unless the employee is DRAFT with no history.
 *
 * Integrity:
 *  - ux_hr_employee_org_id (org_id, id) is the composite FK target for
 *    the HR child tables (contracts, job history, emergency contacts,
 *    bank accounts).
 *  - ux_hr_employee_org_code (org_id, code) enforces R1: the code is
 *    generated per organization and is never reused or edited.
 *  - status is text + a CHECK built from the contracts constants
 *    (SPEC §3), not a pgEnum.
 *  - department_id / position_id / branch_id are SOFT references: plain
 *    uuids with NO foreign key. The org-structure tables
 *    (hr_department, hr_position, hr_branch) do not exist yet (#465);
 *    the service validates them once they land (D-EMP-1).
 *  - manager_id is a SOFT self-reference: a plain uuid with NO foreign
 *    key into hr_employees. A cycle is a service-layer error
 *    (SPEC R5), checked inside the write transaction, never a DB failure.
 *  - user_id is a SOFT reference to an organization member: a plain uuid
 *    with NO foreign key. One employee links to at most one member and
 *    one member to at most one employee per organization (SPEC R4);
 *    enforced by the service.
 *  - party_id is a SOFT reference: a plain uuid with NO foreign key
 *    into Party tables. Set only when the employee is also paid as a
 *    vendor; the service validates it through the PartyPort
 *    (assertActiveRole, "VENDOR"). A missing or inactive Party is a
 *    service-layer error, never a DB failure.
 *  - national_id / birth_date are sensitive (D-EMP-2, D-HR-3): stored as
 *    plain text, masked and restricted by the service, never logged.
 *    No field-encryption helper exists in the repo; no crypto is built
 *    here.
 *  - Indexes cover the list filters: (org_id, status),
 *    (org_id, created_at).
 *
 * Not expressible here:
 *  - The code is generated per organization by the service and never
 *    reused, even after a soft delete (SPEC R1).
 *  - The allowed status transitions (D-EMP-6) and the terminate-only
 *    path to TERMINATED (D-EMP-4) are service-enforced.
 *  - The manager cycle check (SPEC R5) runs in the service inside the
 *    write transaction.
 *  - The one-employee-per-member rule (SPEC R4) is service-enforced.
 *  - Every change to position, department, manager, status or
 *    compensation-relevant contract terms writes a job-history row in
 *    the same transaction (SPEC R6).
 *  - Sensitive fields are returned only to callers with
 *    read_sensitive:employee and are masked otherwise (SPEC R3).
 *  - Disabling the HR module never sets deleted_at.
 */
export const hrEmployees = pgTable(
    "hr_employees",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        status: text("status").notNull().default("DRAFT"),
        firstNameEn: text("first_name_en").notNull(),
        lastNameEn: text("last_name_en").notNull(),
        firstNameAr: text("first_name_ar").notNull(),
        lastNameAr: text("last_name_ar").notNull(),
        nationalId: text("national_id"),
        birthDate: date("birth_date"),
        hireDate: date("hire_date").notNull(),
        terminationDate: date("termination_date"),
        departmentId: uuid("department_id"),
        positionId: uuid("position_id"),
        branchId: uuid("branch_id"),
        managerId: uuid("manager_id"),
        userId: uuid("user_id"),
        partyId: uuid("party_id"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_employee_org_id").on(t.orgId, t.id),
        unique("ux_hr_employee_org_code").on(t.orgId, t.code),
        index("ix_hr_employee_org_status").on(t.orgId, t.status),
        index("ix_hr_employee_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_hr_employee_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_hr_employee_code_len",
            lengthBetween(t.code, 1, EMPLOYEE_CODE_MAX_LENGTH)
        ),
        check(
            "ck_hr_employee_first_name_en_len",
            lengthBetween(
                t.firstNameEn,
                1,
                EMPLOYEE_FIRST_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_employee_last_name_en_len",
            lengthBetween(
                t.lastNameEn,
                1,
                EMPLOYEE_LAST_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_employee_first_name_ar_len",
            lengthBetween(
                t.firstNameAr,
                1,
                EMPLOYEE_FIRST_NAME_MAX_LENGTH
            )
        ),
        check(
            "ck_hr_employee_last_name_ar_len",
            lengthBetween(
                t.lastNameAr,
                1,
                EMPLOYEE_LAST_NAME_MAX_LENGTH
            )
        ),
    ]
)
export type HrEmployee = typeof hrEmployees.$inferSelect
export type NewHrEmployee = typeof hrEmployees.$inferInsert
