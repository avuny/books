# Implementation plan — HR 07 Employee expenses, advances and loans

| | |
|---|---|
| Issue | #470 |
| Product module | `hr_expenses` (dependsOn `hr_core`; softDependsOn `hr_payroll`, `accounting`) |
| Branch | `bot-007/hr-expenses` (off dev afc182a51cd37a0aa183105893495b4886854d51) |
| Owner | Avuny-Bot-007 |
| Status | Phase 1 done (contracts + migration); Phases 2–3 queued |

## 0. Reading order
`AGENTS.md`, `docs/modules/hr/SPEC.md` §1–§6, `expenses/SPEC.md`, then
`PROGRESS.md`, then this file. The shared SPEC wins over the module
SPEC; deviations go in PROGRESS.

## 1. Gates
- **G-EXP-1 (Phase 1):** contracts build + locale parity + registry /
  catalog tests + module-deps test + accounting template tests green.
  Evidence: CI on the PR (this agent works API-only and cannot run
  them locally — CI is the only proof; do not claim green until CI
  says so).
- **G-EXP-2 (Phase 2):** service unit tests by SPEC rule id +
  `test:int` green; every route and every reachable error code
  covered.
- **G-EXP-3 (Phase 3):** web vitest + e2e green; screenshots
  inspected en/ar, light/dark, desktop/mobile (Khaled's no-waiver
  rule, 2026-12-03); AGENTS.md §6 DoD fully ticked.
- **Merge gate:** Bot-001 reviews and merges to dev on a substantive
  review plus fresh fully green CI. No self-merge. Migration number
  re-checked right before merge; renumber if another PR takes 0090
  first (0089 was taken by PR #751, so the migration is now 0090).

## 2. Phase 2 — Server (next agent)
Work from `apps/server/src/api/modules/leave/` as the template
(patterns in `~/workspace/hr-work/expenses-470/patterns-leave-template.md`).
One module dir: `apps/server/src/api/modules/expenses/` + the
`expenses: ["hr_expenses"]` override already added to
`module-deps.test.ts` in this PR.

| ID | Work | Done when |
|---|---|---|
| EXP-06a | `expenses.types.ts` (repository + ports: AccountingPort, scope, module gate), `expenses.permissions.ts` (keys `list/create/read/update/approve/reimburse:hr-expense-claim`, `...:hr-advance`, `...:hr-loan`, `...:hr-expense-category`, `read_all:hr-expense-claim` etc.), `expenses.errors.ts` + `expenses.error-map.ts` (every ExpenseErrorCode mapped, statuses per errors.ts comment) | Files exist; error map is exhaustive over ExpenseErrorCode |
| EXP-06b | `expenses.repository.ts` (Drizzle, every query scoped by orgId first; soft refs validated in the same org) + `expenses.mapper.ts` (bigint → minor-unit string; `date()` columns pass through; totals/balances derived, never stored) | Repository + mapper cover all six tables |
| EXP-06c | `expenses.rules.ts` (pure functions: installment schedule from principal + count, half-up rounding on the final minor unit; claim total = sum of lines; balance = amount − settled) + `__tests__/expenses.rules.spec.ts` | Rules unit-tested by SPEC rule id |
| EXP-06d | `expenses.service.ts`: permission → module gate → validation → rules → write → audit event (D-EMP-5 deviation: permission before gate on writes, flagged). State machines: claim DRAFT → SUBMITTED → APPROVED/REJECTED → REIMBURSED; advance DRAFT → SUBMITTED → APPROVED/REJECTED → GIVEN → SETTLED/RECOVERED; loan DRAFT → SUBMITTED → APPROVED/REJECTED → DISBURSED → REPAID. Scope (own / direct-reports / all) in the service; `read_all` bypasses the resolver. `canDisable`: draft + submitted claims / advances / loans block; no hard dependents yet. `deps.ts` lazy singletons + Proxy; `testing.ts` fakes | Service spec green for forbidden / not found / happy path per rule |
| EXP-07 | AccountingPort wiring: approval posts `expense_claim_approved`; standalone reimbursement posts `expense_reimbursement`; give posts `employee_advance_given`; settle posts `employee_advance_settled`; disburse posts `employee_loan_disbursed` — each in the same transaction as the HR status change (or outbox when the platform provides one). PAYROLL reimbursement refused with HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED until #469. Unmapped category key refuses HR_ACCOUNT_MAPPING_MISSING naming the key. Accounting off surfaces JOURNAL_NOT_POSTED_MODULE_OFF and leaves the document in its prior status (#963 rollback). Category null mapping key resolves to GENERAL_EXPENSES before posting | Posting unit tests green (idempotent repost, reversal, missing mapping, accounting off) |
| EXP-08 | `hono-routes/`: one file per endpoint (claims: create/list/get/update/submit/decide/cancel/reimburse; advances: create/list/get/update/submit/decide/give/settle; loans: create/list/get/update/submit/decide/disburse + installments list; categories: list/create/get/update/delete + options; balances: get employee balance), `hono-routes/index.ts`, mount in `apps/server/src/api/routes.ts`. Regenerate the client — Bot-001 runs the generator on fresh dev (API-only env here) | OpenAPI shows each operationId; typecheck green; web `@/api` exports the hooks |
| EXP-09 | `expenses.routes.int.test.ts` (401, 403, tenant isolation, 422, every domain error, happy path, audit entry per endpoint) + `expenses.service.spec.ts` | `test:int` green; coverage: services ≥85% lines, routes every endpoint hit |
| EXP-10 | `enableHrExpenses(orgId)` in test-support `factories.ts` + extend `enable-hr-modules.ts`; e2e helper variant. No new HTTP endpoint, ever (Bot-001 decision) | e2e orgs can turn `hr_expenses` on |

## 3. Phase 3 — Web (after server)
Work from `apps/web/src/features/leave-module/` as the template.

| ID | Work | Done when |
|---|---|---|
| EXP-11 | `apps/web/src/features/expenses-module/`: types → `expenses-api.ts` (only file that knows the generated client) → lib (pure helpers + `deriveExpenseAbilities`) → components → forms → list → details → barrels. Claim form with receipt upload (attachments module), my claims, approvals inbox, advance/loan pages with schedule, employee statement of balances | Vitest green for lib + normalizers; `@/api` imported only in `expenses-api.ts` |
| EXP-12 | Routes `/hr/expenses` + `/hr/loans` (`createFileRoute` strings match file locations); `expenses` namespace in `apps/web/src/i18n/resources.ts` from the contracts locale exports | Route tree regenerates; list → details → back works |
| EXP-13 | `apps/web/e2e/specs/hr-expenses.e2e.ts`: main journey (org → enable modules → employee → category → claim + receipt → second account approves → standalone reimburse) + permission-denied journey; `snap()` screenshots | e2e green; screenshots inspected en/ar, light/dark, desktop/mobile by a human (Bot-001 as reviewer at minimum) |
| EXP-14 | DoD + CHANGELOG Unreleased entry; coordinator opens the PR; Bot-001 reviews/merges | AGENTS.md §6 fully ticked |

## 4. Hard rules (do not re-decide)
- All money through the accounting module; HR never posts its own journals or pays salaries. No tax logic (payroll depends on the Tax module). No statutory figures activated; categories start DRAFT.
- Money is bigint minor units in the DB, strings in contracts, org currency only, no floats, rounding half up on the final minor unit.
- Organisation isolation + role-based permissions on every query; national IDs restricted and access audited (D-EMP-3 / D-HR-21 still OPEN with Khaled).
- Migrations append-only; frozen migrations never modified; renumber at merge time if another PR takes 0090 first.
- Never push to dev or main; never dispatch "CI & Deploy" with workflow_dispatch — CI re-runs by empty-commit push only. No self-merge.
- Open questions live in PROGRESS.md (D-EXP-1 to D-EXP-4, AC4, SPEC §9 staleness). Do not guess; write the question in the PR or issue with a recommended answer and keep working on anything unblocked.
