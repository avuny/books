import { relations } from "drizzle-orm"
import { hrEmployeeBankAccounts } from "./hr-employee-bank-accounts.js"
import { hrEmployeeContracts } from "./hr-employee-contracts.js"
import { hrEmployeeEmergencyContacts } from "./hr-employee-emergency-contacts.js"
import { hrEmployeeJobHistory } from "./hr-employee-job-history.js"
import { hrEmployees } from "./hr-employees.js"
import { hrExpenseClaimLines } from "./hr-expense-claim-lines.js"
import { hrExpenseClaims } from "./hr-expense-claims.js"
import { hrLoanInstallments } from "./hr-loan-installments.js"
import { hrLoans } from "./hr-loans.js"

// hr_employees owns its four child tables. The children reference the
// employee through the composite key (org_id, employee_id) ->
// hr_employees (org_id, id), which is unique via
// ux_hr_employee_org_id. These are query-time relations only: there is
// intentionally NO database FK on any employee_id column — the links
// are soft references (D-EMP-1), validated by the service — and
// drizzle relations() never creates a FK. department_id / position_id /
// branch_id / manager_id / user_id / party_id are soft references too,
// so there is intentionally no relation to org-structure tables, users,
// or parties here.
export const hrEmployeesRelations = relations(hrEmployees, ({ many }) => ({
    contracts: many(hrEmployeeContracts),
    jobHistory: many(hrEmployeeJobHistory),
    emergencyContacts: many(hrEmployeeEmergencyContacts),
    bankAccounts: many(hrEmployeeBankAccounts),
}))

export const hrEmployeeContractsRelations = relations(
    hrEmployeeContracts,
    ({ one }) => ({
        employee: one(hrEmployees, {
            fields: [hrEmployeeContracts.orgId, hrEmployeeContracts.employeeId],
            references: [hrEmployees.orgId, hrEmployees.id],
        }),
    })
)

export const hrEmployeeJobHistoryRelations = relations(
    hrEmployeeJobHistory,
    ({ one }) => ({
        employee: one(hrEmployees, {
            fields: [hrEmployeeJobHistory.orgId, hrEmployeeJobHistory.employeeId],
            references: [hrEmployees.orgId, hrEmployees.id],
        }),
    })
)

export const hrEmployeeEmergencyContactsRelations = relations(
    hrEmployeeEmergencyContacts,
    ({ one }) => ({
        employee: one(hrEmployees, {
            fields: [
                hrEmployeeEmergencyContacts.orgId,
                hrEmployeeEmergencyContacts.employeeId,
            ],
            references: [hrEmployees.orgId, hrEmployees.id],
        }),
    })
)

export const hrEmployeeBankAccountsRelations = relations(
    hrEmployeeBankAccounts,
    ({ one }) => ({
        employee: one(hrEmployees, {
            fields: [
                hrEmployeeBankAccounts.orgId,
                hrEmployeeBankAccounts.employeeId,
            ],
            references: [hrEmployees.orgId, hrEmployees.id],
        }),
    })
)

// hr_expense_claims owns its lines, and hr_loans owns its installments.
// The children reference the parent through the composite key
// (org_id, parent_id) -> parent (org_id, id), which is unique via
// ux_hr_expense_claim_org_id / ux_hr_loan_org_id. These are
// query-time relations only: there is intentionally NO database FK on
// any claim_id / loan_id column — the links are soft references
// (D-EMP-1), validated by the service — and drizzle relations()
// never creates a FK.
export const hrExpenseClaimsRelations = relations(hrExpenseClaims, ({ many }) => ({
    lines: many(hrExpenseClaimLines),
}))

export const hrExpenseClaimLinesRelations = relations(
    hrExpenseClaimLines,
    ({ one }) => ({
        claim: one(hrExpenseClaims, {
            fields: [hrExpenseClaimLines.orgId, hrExpenseClaimLines.claimId],
            references: [hrExpenseClaims.orgId, hrExpenseClaims.id],
        }),
    })
)

export const hrLoansRelations = relations(hrLoans, ({ many }) => ({
    installments: many(hrLoanInstallments),
}))

export const hrLoanInstallmentsRelations = relations(
    hrLoanInstallments,
    ({ one }) => ({
        loan: one(hrLoans, {
            fields: [hrLoanInstallments.orgId, hrLoanInstallments.loanId],
            references: [hrLoans.orgId, hrLoans.id],
        }),
    })
)
