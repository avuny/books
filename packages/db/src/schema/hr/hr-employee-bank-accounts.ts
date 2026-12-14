import { index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import { pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * HR_EMPLOYEE_BANK_ACCOUNTS: bank accounts for an employee (SPEC §3).
 * Bank data is sensitive (D-EMP-2, SPEC R3): stored as plain text,
 * masked and restricted by the service, never logged. No
 * field-encryption helper exists in the repo; no crypto is built here.
 * An account belongs to exactly one employee; accounts are
 * soft-deleted, never hard-deleted, in normal flows.
 *
 * Integrity:
 *  - ux_hr_employee_bank_account_org_id (org_id, id) is the composite
 *    FK target for future HR children of a bank-account row.
 *  - employee_id is a SOFT reference to hr_employees.id: a plain uuid
 *    with NO foreign key. The owning service validates that the
 *    employee exists in the same organization; a missing employee is a
 *    service-layer error, never a DB failure (D-EMP-1).
 *
 * Not expressible here:
 *  - Bank data is returned only to callers with
 *    read_sensitive:employee and is masked otherwise (SPEC R3); the
 *    account number never appears in logs or activity-log metadata.
 *  - Which account is the salary account (if several exist) is
 *    service-enforced; no such column exists in v1.
 */
export const hrEmployeeBankAccounts = pgTable(
    "hr_employee_bank_accounts",
    {
        id: pk(),
        orgId: orgRef(),
        employeeId: uuid("employee_id").notNull(),
        bankName: text("bank_name").notNull(),
        accountNumber: text("account_number").notNull(),
        iban: text("iban"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_hr_employee_bank_account_org_id").on(t.orgId, t.id),
        index("ix_hr_employee_bank_account_org_employee").on(
            t.orgId,
            t.employeeId
        ),
    ]
)
export type HrEmployeeBankAccount =
    typeof hrEmployeeBankAccounts.$inferSelect
export type NewHrEmployeeBankAccount =
    typeof hrEmployeeBankAccounts.$inferInsert
