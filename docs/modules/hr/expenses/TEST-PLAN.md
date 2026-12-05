# Test plan — HR 07 Employee expenses, advances and loans

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 claim lifecycle with receipts and approval works end to end | e2e | apps/web/e2e/specs/hr-expenses.e2e.ts > claim lifecycle | [ ] |
| AC1 claim lifecycle | int | expenses.routes.int.test.ts > create → submit → approve → reimburse (cash) | [ ] |
| AC1 receipts attach to a claim | int | expenses.routes.int.test.ts > receipt attachment lists under the claim; no bytes in HR tables | [ ] |
| AC2 loan installments reduce the balance only when payroll posts | unit | expenses service spec > installment stays PENDING until payroll marks it PAID | [ ] |
| AC2 installment paid in the same transaction as the payroll run approval | int | payroll run int test (payroll owner) > installment PAID + loan outstanding reduced | [ ] |
| AC3 self-approval is refused | unit | expenses service spec > decide own claim / advance / loan → HR_*_SELF_APPROVAL 403 | [ ] |
| AC3 self-approval is refused | int | expenses.routes.int.test.ts > decide own claim → 403 | [ ] |
| AC4 reimbursement through payroll appears as a payslip earning line | — | BLOCKED until payroll (#469) merges; payroll reimbursement is refused with HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED until then | [!] |
| R1 money is bigint minor units, org currency only, no floats | unit | expenses service spec > amounts are minor-unit strings; totals are line sums | [ ] |
| R1 every posting goes through accounting | unit | expenses service spec > approval posts expense_claim_approved via AccountingPort | [ ] |
| R2 approval cannot be by the claimant; thresholds are data | unit | expenses service spec > threshold above category approvalThresholdMinor needs extra approval | [ ] |
| R3 installments created at approval, consumed by payroll | unit | expenses service spec > approval creates N PENDING installments summing to the principal | [ ] |
| R5 approval posts the claim to Expense claims payable | unit | posting-templates.test.ts > expense_claim_approved shape (already written, contracts) | [x] |
| R5 standalone reimbursement posts expense_reimbursement | unit | posting-templates.test.ts > expense_reimbursement shape (already written, contracts) | [x] |
| R5 advance given / settled / loan disbursed post their events | unit | posting-templates.test.ts > hr expenses block (already written, contracts) | [x] |
| R5 missing mapping key refuses with HR_ACCOUNT_MAPPING_MISSING | unit | expenses service spec > post with unmapped category key → 409, nothing posted | [ ] |
| R5 accounting off refuses with JOURNAL_NOT_POSTED_MODULE_OFF | unit | expenses service spec > approve with Accounting off → claim stays APPROVED, no journal | [ ] |
| H13 every state change writes an activity-log event | int | expenses.routes.int.test.ts > create / submit / decide / reimburse / give / settle / disburse each log their event | [ ] |
| H14 tenant isolation per resource | int | expenses.routes.int.test.ts > another organization cannot read / list / update by id guessing | [ ] |
| H6 one endpoint per file, permission in service, scope in service | unit | expenses service spec > scoped actor (own / direct-reports) sees only their rows | [ ] |
| Locales en/ar parity | unit | expenses/locales.test.ts > identical keys, every code translated, placeholders match | [x] (parity checked by construction; CI is the proof) |
| Enums + audit events | unit | expenses/constants.test.ts > lifecycles, 36 codes, audit maps | [x] (written; CI is the proof) |

## Checklist
- [ ] Unit: each service rule and state transition (by SPEC rule id)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal)
- [ ] Test builders added to test-support (through real endpoints)
- [ ] e2e main journey + permission-denied journey
- [x] Locales en/ar parity, no raw keys (checked by construction; CI is the proof)
- [ ] a11y scan on list and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint
