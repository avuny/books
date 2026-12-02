# HR money goes through accounting

Status: Proposed, docs only. Rule H2a in [`SPEC.md`](SPEC.md): every movement of money in HR is posted through the accounting module. HR has no ledger, no account numbers in code, and no balance of money of its own. Amounts are bigint minor units in the organization currency (one currency, no conversion in v1).

## 1. How accounting is used (verified on dev, 2026-12-01)
Source: `apps/server/src/api/modules/accounting/SPEC.md` and `accounting.service.ts`, `packages/contracts/src/accounting/constants.ts`.
- A business operation never names an account. It names a mapping key (`ACCOUNT_MAPPING_KEYS`) and the organization decides which account plays that role (`updateMapping`).
- Business operations post through `postBusinessEvent(actorId, orgId, event, tx?)`. The posting templates are pure (`buildPostingTemplate` in contracts, exhaustive over `PostBusinessEventInput`) and name mapping keys only. A zero line is dropped, and a template with no lines left is refused. Each event has a `source_type` and a source id used as the idempotency key. A reversed source cannot be posted again under the same id.
- Reversal is `reverseJournalEntry`. Periods can be closed (`closePeriod`); posting into a closed period is refused by accounting, and HR surfaces that code.
- Existing mapping keys HR can reuse: `SALARIES` (expense), `CASH`, `BANK`, `GENERAL_EXPENSES`, `SUPPLIER_ADVANCES`. Everything else below is new.
- Accounting can be switched off. HR then refuses to post with the stable code the other modules use (`JOURNAL_NOT_POSTED_MODULE_OFF` pattern) and the HR document stays in its approved state. It never posts later by itself without a deliberate retry.

## 2. New mapping keys and default accounts (proposal, needs the accountant: D-HR-11)
`ACCOUNT_MAPPING_KEYS` is append only (it backs the `account_mapping_key` enum). Adding keys needs an enum migration, new `DEFAULT_ACCOUNTS` rows and `DEFAULT_ACCOUNT_MAPPINGS` rows, and a backfill rule for existing organizations. Chosen backfill rule: no silent account creation. For an existing organization the keys stay unmapped until an admin maps them, and any HR posting that needs an unmapped key is refused with `HR_ACCOUNT_MAPPING_MISSING` naming the key. New organizations get the defaults at chart initialization.

| New mapping key | Role | Type |
|---|---|---|
| `SALARIES_PAYABLE` | Net pay owed to employees | liability |
| `SOCIAL_INSURANCE_PAYABLE` | Employee and employer insurance contributions owed to the authority | liability |
| `INCOME_TAX_PAYABLE_EMPLOYEES` | Tax withheld from employees and owed to the authority | liability |
| `OTHER_PAYROLL_DEDUCTIONS_PAYABLE` | Other withheld amounts (union, garnishment) owed to third parties | liability |
| `EMPLOYER_CONTRIBUTIONS_EXPENSE` | Employer share of statutory contributions | expense |
| `EMPLOYEE_ADVANCES` | Cash advances and custody given to employees | asset |
| `EMPLOYEE_LOANS` | Loans given to employees | asset |
| `EXPENSE_CLAIMS_PAYABLE` | Approved claims not yet reimbursed | liability |

`SALARIES` stays the default expense account for earnings. A salary structure component can map to another expense mapping key (for example `GENERAL_EXPENSES`) but never to a raw account id.

## 3. Posting templates per module
Every template is a new member of `PostBusinessEventInput` with a pure template in contracts and a test in `accounting.postings.spec.ts` style. Amounts below are totals for the document. Each source id is the HR document id (plus a chunk number when a run is posted in bounded chunks, so each journal has its own idempotency key).

### 3.1 Payroll run approved (`source_type` `payroll_run`, module hr_payroll)
| Debit | Credit |
|---|---|
| `SALARIES` (or each component's expense key): gross earnings | `SALARIES_PAYABLE`: net pay |
| `EMPLOYER_CONTRIBUTIONS_EXPENSE`: employer share | `SOCIAL_INSURANCE_PAYABLE`: employee plus employer share |
| `EXPENSE_CLAIMS_PAYABLE`: claims reimbursed in this run | `INCOME_TAX_PAYABLE_EMPLOYEES`: tax withheld |
| | `OTHER_PAYROLL_DEDUCTIONS_PAYABLE`: other withholdings |
| | `EMPLOYEE_LOANS`: installments recovered |
| | `EMPLOYEE_ADVANCES`: advances recovered |

Net pay equals gross earnings plus reimbursed claims minus every deduction. The journal must balance. The run totals and the journal totals are compared before posting and a mismatch stops the post.

### 3.2 Salary payment (`payroll_payment`)
Debit `SALARIES_PAYABLE`, credit `CASH` or `BANK` (the payment account chosen by the user, through the accounting payment path used by `supplier_payment`). One event per payment batch. There is no HR-only paid flag; "paid" is derived from the payment events.

### 3.3 Remittance of withheld amounts (`payroll_remittance`)
Debit `SOCIAL_INSURANCE_PAYABLE`, `INCOME_TAX_PAYABLE_EMPLOYEES` or `OTHER_PAYROLL_DEDUCTIONS_PAYABLE`, credit `CASH` or `BANK`. Posted from a payroll screen action, not from HR calculations.

### 3.4 Expenses, advances and loans (module hr_expenses)
| Event (`source_type`) | Debit | Credit |
|---|---|---|
| `expense_claim_approved` | Expense account of the category (category maps to a mapping key, default `GENERAL_EXPENSES`) | `EXPENSE_CLAIMS_PAYABLE` |
| `expense_reimbursement` (standalone) | `EXPENSE_CLAIMS_PAYABLE` | `CASH` or `BANK` |
| Reimbursement through payroll | inside the payroll journal (3.1) | inside the payroll journal (3.1) |
| `employee_advance_given` | `EMPLOYEE_ADVANCES` | `CASH` or `BANK` |
| `employee_advance_settled` by expenses | Expense account of the category | `EMPLOYEE_ADVANCES` |
| `employee_advance_recovered` through payroll | inside the payroll journal (3.1) | inside the payroll journal (3.1) |
| `employee_loan_disbursed` | `EMPLOYEE_LOANS` | `CASH` or `BANK` |
| Loan installment through payroll | inside the payroll journal (3.1) | inside the payroll journal (3.1) |
No interest in v1 (D-HR-14).

### 3.5 Payroll reversal
A reversed run calls `reverseJournalEntry` on its journal. The HR run becomes REVERSED in the same transaction. The corrected run is a new run with a new id. Loans, advances and claims touched by the run return to their prior status in the same transaction.

### 3.6 Final settlement (`final_settlement`, module hr_onboarding)
Same shape as 3.1: debit `SALARIES` (salary to date, leave payout, other earnings), credit `SALARIES_PAYABLE` (net), recoveries credit `EMPLOYEE_ADVANCES` and `EMPLOYEE_LOANS`, withholdings credit the payable keys. Amounts that cannot be recovered stay on the asset account. Writing them off is a manual journal by accounting outside HR, never an automatic HR step.

### 3.7 Not posted in v1
Leave liability provision (D-HR-26), end-of-service provision, bonus accruals. They appear in reports only.

## 4. Rules
- **A1** HR never inserts into accounting tables and never calls the accounting repository. It calls the accounting service through the `HrPostingPort`.
- **A2** Posting uses the same transaction as the HR status change it belongs to, or an outbox record executed after commit when the platform provides one. The status and the journal must never disagree.
- **A3** Idempotent by source type and source id. A retry after a timeout posts nothing twice.
- **A4** Bulk posting runs in bounded chunks. Each chunk is its own journal with its own key and the run records every chunk id. A run is POSTED only when all chunks are posted.
- **A5** Closed accounting periods refuse the post and HR shows the accounting code. HR never changes the posting date silently.
- **A6** Posting date is the payroll period end date or the document date in the organization time zone, chosen per template, never UTC.
- **A7** Journal descriptions contain no personal data beyond an employee code and a run reference. No salary of a named person appears in a journal description.
- **A8** Sensitive amounts stay in HR. A journal line carries totals per mapping key, not one line per employee, unless the organization sets per-employee posting (a later option).

## 5. Reconciliation
Accounting is the balance. HR keeps schedules and documents. Each of these reports compares them and shows differences as data:
- Open loan balances in HR equal the `EMPLOYEE_LOANS` ledger balance.
- Open advances in HR equal the `EMPLOYEE_ADVANCES` ledger balance.
- Approved unreimbursed claims equal the `EXPENSE_CLAIMS_PAYABLE` balance.
- Net pay of unpaid runs equals the `SALARIES_PAYABLE` balance.
- Withheld amounts not remitted equal the three payable balances.
A nightly check per organization writes failures to the activity log (see `docs/FEATURE-TRACKING.md` section 4, business invariants).

## 6. Tests
- Pure template tests per event: balanced, zero lines dropped, correct mapping keys.
- Run totals equal journal totals for a fixture with TEST rates.
- Idempotent repost after a simulated timeout creates no second journal.
- Reversal restores loans, advances and claims.
- Missing mapping key refuses with `HR_ACCOUNT_MAPPING_MISSING` and posts nothing.
- Accounting off refuses with the module-off code and leaves the run APPROVED.
- Reconciliation reports match after a full cycle.

## 7. Work outside HR that this needs
A PR to the accounting module (contracts constants, default accounts, mappings, templates, spec, tests) before HR payroll can post. It belongs to the accounting module owner or to the HR owner under their review. Not started. Decision D-HR-11.
