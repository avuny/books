# Test plan — HR 07 Employee expenses, advances and loans

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 claim lifecycle with receipts and approval works end to end | e2e | apps/web/e2e/specs/hr-expenses.e2e.ts > claim lifecycle with receipt | [x] (written; CI is the proof) |
| AC1 claim lifecycle | int | expenses.routes.int.test.ts > runs the full claim lifecycle and posts the journals | [x] (written; CI is the proof) |
| AC1 receipts attach to a claim | e2e | apps/web/e2e/specs/hr-expenses.e2e.ts > claim lifecycle with receipt (uploads a .txt receipt via AttachmentsPanel, target `hr_expense_claim`, and asserts it lists under the claim; no bytes in HR tables) | [x] (written; CI is the proof) |
| AC1 receipts attach to a claim | int | expenses.routes.int.test.ts > receipt attachment lists under the claim; no bytes in HR tables | [ ] (not written at int level — covered at e2e above via the attachments module, target `hr_expense_claim`) |
| AC2 loan installments reduce the balance only when payroll posts | unit | expenses service spec > marks installments paid from payroll and flips the loan to REPAID when all are paid (AC2); refuses to mark an installment paid before the loan is disbursed | [x] (written; CI is the proof) |
| AC2 installment paid in the same transaction as the payroll run approval | int | payroll run int test (payroll owner) > installment PAID + loan outstanding reduced | [ ] |
| AC3 self-approval is refused | unit | expenses service spec > refuses self-approval (H12, 403) | [x] (written; CI is the proof) |
| AC3 self-approval is refused | int | expenses.routes.int.test.ts > refuses self-approval, a second decision and payroll reimbursement | [x] (written; CI is the proof) |
| AC3 self-approval is refused | e2e | apps/web/e2e/specs/hr-expenses.e2e.ts > self-approval refused (owner approves own claim in the UI; server refusal shown in the decide dialog; status stays SUBMITTED) | [x] (written; CI is the proof) |
| AC1 advance give / settle / recover works end to end | e2e | apps/web/e2e/specs/hr-expenses.e2e.ts > advance lifecycle (create → submit → approve → give → settle partial 200 of 500 → recover) | [x] (written; CI is the proof) |
| AC1 loan disburse + schedule works end to end | e2e | apps/web/e2e/specs/hr-expenses.e2e.ts > loan lifecycle (1000.00, 3 installments → disburse → schedule 333.33/333.33/333.34) | [x] (written; CI is the proof) |
| AC1 balances statement shows open figures | e2e | apps/web/e2e/specs/hr-expenses.e2e.ts > balances statement (DRAFT claim 125.50 shows as open claims; other three figures 0) | [x] (written; CI is the proof) |
| AC1 viewer sees no write actions | e2e | apps/web/e2e/specs/hr-expenses.e2e.ts > viewer (list visible, no create button, no approve/reject/reimburse buttons on detail) | [x] (written; CI is the proof) |
| AC4 reimbursement through payroll appears as a payslip earning line | — | BLOCKED until payroll (#469) merges; payroll reimbursement is refused with HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED until then | [!] |
| R1 money is bigint minor units, org currency only, no floats | unit | expenses.rules.spec.ts > sumAmountsMinor / minorToNumber; expenses service spec > creates a DRAFT claim whose total is the sum of its lines | [x] (written; CI is the proof) |
| R1 every posting goes through accounting | unit | expenses service spec > approves a multi-category claim with one posting per mapping key (D-EXP-7); disburses / gives / settles / recovers post their events | [x] (written; CI is the proof) |
| R2 approval cannot be by the claimant; thresholds are data | unit | expenses service spec > refuses self-approval (H12, 403); records a breached approval threshold in the audit metadata but does not refuse (D-EXP-6) | [x] (written; CI is the proof) |
| R3 installments created at approval, consumed by payroll | unit | expenses service spec > creates equal installments at approval, last taking the remainder | [x] (written; CI is the proof) |
| R5 approval posts the claim to Expense claims payable | unit | posting-templates.test.ts > expense_claim_approved shape (already written, contracts) | [x] |
| R5 standalone reimbursement posts expense_reimbursement | unit | posting-templates.test.ts > expense_reimbursement shape (already written, contracts) | [x] |
| R5 advance given / settled / loan disbursed post their events | unit | posting-templates.test.ts > hr expenses block (already written, contracts) | [x] |
| R5 missing mapping key refuses with HR_ACCOUNT_MAPPING_MISSING | unit | expenses service spec > keeps the claim APPROVED on an unmapped key, surfacing HR_ACCOUNT_MAPPING_MISSING (409) | [x] (written; CI is the proof) |
| R5 accounting off refuses with JOURNAL_NOT_POSTED_MODULE_OFF | unit | expenses service spec > keeps the claim APPROVED when accounting is off, surfacing JOURNAL_NOT_POSTED_MODULE_OFF (403); int > keeps the claim APPROVED when accounting is off | [x] (written; CI is the proof) |
| H13 every state change writes an activity-log event | int | expenses.routes.int.test.ts > runs the full claim lifecycle and posts the journals (asserts hr_expense_claim.approved + .reimbursed in organizationActivityLogs); unit spec asserts created / approved / updated / deleted events per resource | [x] (written; CI is the proof) |
| H14 tenant isolation per resource | int | expenses.routes.int.test.ts > returns 404 when another organization guesses an id (tenant isolation); rejects a user outside the organization on every read and write; refuses a claim line whose category belongs to another organization (HR_EXPENSE_CLAIM_CATEGORY_NOT_FOUND); refuses a claim whose employee belongs to another organization (HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND); never serves installments for a loan from another organization (HR_LOAN_NOT_FOUND) — the three soft-reference paths from Bot-001's review (#754 comment 7438961401) | [x] (written; CI is the proof) |
| H6 one endpoint per file, permission in service, scope in service | unit | expenses service spec > scope (D-EMP-8): own lists only their own claims, no-employee-row sees nothing (AC4), direct-reports sees own + reports, read_all bypasses the resolver | [x] (written; CI is the proof) |
| Locales en/ar parity | unit | expenses/locales.test.ts > identical keys, every code translated, placeholders match | [x] (parity checked by construction; CI is the proof) |
| Enums + audit events | unit | expenses/constants.test.ts > lifecycles, 36 codes, audit maps | [x] (written; CI is the proof) |

## Checklist
- [x] Unit: each service rule and state transition (by SPEC rule id) — rules spec + service spec written; CI is the proof
- [x] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry — int test written; CI is the proof
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal) — idempotent repost covered in the unit spec (duplicate source → success); reversal / concurrency / reconciliation not covered in v1
- [x] Test builders added to test-support (through real endpoints) — enableHrExpenses / enableAccountingForPosting in factories.ts, used by the int test; enable-hr-modules.ts extended to five modules
- [x] e2e main journey + permission-denied journey — hr-expenses.e2e.ts: 7 tests (claim + receipt, self-approval refusal, advance, loan, balances, layout, viewer), zero test.fixme; CI is the proof
- [x] Locales en/ar parity, no raw keys (checked by construction; CI is the proof)
- [x] a11y scan on list and form — axe wcag2a+wcag2aa in the e2e layout test (list, create dialog, claim detail, across narrow / Arabic RTL / dark / Arabic-RTL-mobile-dark); CI is the proof
- [x] Regression tests for bugs found during build — tenant-isolation int tests for the three soft references (Bot-001 review); e2e status waits made exact (substring form matched static labels); CI is the proof; explicit detail refetch after each action dialog succeeds (round 11 — the detail did not refetch after give/disburse while the API polls passed)
- [ ] codegen clean, typecheck, lint
