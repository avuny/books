# PROGRESS — HR 07 Employee expenses, advances and loans

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-12-01 |
| Last updated | 2026-12-05 |
| Current phase | Phase 3 — Web done (this PR); PR to dev next |
| Tasks done | 12 / 14 |
| Gates passed | 0 / 2 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> **EXP-13 / EXP-14** — Web is written (feature, routes, i18n, 7 e2e journeys, zero test.fixme); coordinator opens the PR to dev. Bot-001 runs the TanStack route generator + `pnpm api:generate` on fresh dev, reviews and merges. Screenshots are PENDING human inspection (en/ar, light/dark, desktop/mobile) — the Playwright report artifacts are the record. Nothing is green until CI says so.

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 1 | Contracts + migration | 5 / 5 | contracts build + locale parity | done (unverified locally — API-only env, CI is the proof) |
| 2 | Server (service, routes, int tests) | 5 / 5 | service unit tests + test:int green | done (unverified locally — API-only env, CI is the proof) |
| 3 | Web (feature, routes, e2e) | 2 / 4 | vitest + e2e green, screenshots inspected | in progress — feature + routes + e2e written, CI + screenshot inspection pending |

## Tasks
### Phase 1 — Contracts + migration (this PR, branch bot-007/hr-expenses)
| ID | Task | Done when | Status |
|---|---|---|---|
| EXP-01 | Contracts: constants, errors, schemas, locales en/ar | `packages/contracts/src/expenses/` mirrors leave; 36 HR_EXPENSE_* codes; 253 leaf keys, en/ar parity | [x] |
| EXP-02 | Registry: hr_expense_claim / hr_advance / hr_loan / hr_expense_category | MODULES entries added; three keys moved out of hr_expenses plannedModules; role labels en/ar; sidebar permission-map lines; module-deps override | [x] |
| EXP-03 | Accounting contract addition: six expense event variants + templates + mapping keys | PostBusinessEventSchema + buildPostingTemplate exhaustive; EMPLOYEE_ADVANCES / EMPLOYEE_LOANS / EXPENSE_CLAIMS_PAYABLE in ACCOUNT_MAPPING_KEYS, default chart + mappings; posting-templates tests updated | [x] |
| EXP-04 | Attachments: hr_expense_claim target | ATTACHMENT_TARGET_TYPES + ATTACHMENT_TARGETS entry; receipts via target_type + target_id, no bytes in HR tables | [x] |
| EXP-05 | DB schema + migration 0094 | Six tables in packages/db/src/schema/hr/; 0094_hr_expenses.sql + journal idx 94, when 1796483427208 (above dev 0093_sales_return 1796477368317); no frozen migration touched | [x] |

### Phase 2 — Server (next agent)
| ID | Task | Done when | Status |
|---|---|---|---|
| EXP-06 | Service: claims, advances, loans, categories | Service returns Result; permission before module gate on writes (D-EMP-5 deviation, flagged); scope in service; money bigint minor units; no HR journals, no tax logic | [x] |
| EXP-07 | Posting via AccountingPort in the same tx as the status change | Approval posts expense_claim_approved; reimbursement posts expense_reimbursement (PAYROLL refused until #469); give/settle/disburse post their events; unmapped key refuses HR_ACCOUNT_MAPPING_MISSING; Accounting off surfaces JOURNAL_NOT_POSTED_MODULE_OFF | [x] |
| EXP-08 | Routes: one file per endpoint + hono-routes/index.ts + mount | operationIds camelCase, unique; errorMaps list only the codes the endpoint can raise; client regenerated (Bot-001 to run the generator on fresh dev) | [x] |
| EXP-09 | Tests: service specs + routes int tests | Every SPEC rule / state transition unit-tested by rule id; int test covers every route and every reachable error code (401, 403, tenant isolation, 422, audit entry) | [x] |
| EXP-10 | Test support: enableHrExpenses + e2e arrange | enableHrExpenses(orgId) in factories.ts + test-support script; no new HTTP endpoint (Bot-001 decision) | [x] |

**Phase 2 evidence (2026-12-05, server agent; local typecheck / tests NOT run — API-only env, CI is the proof):**
- EXP-06 — `apps/server/src/api/modules/expenses/expenses.service.ts` (~2970 lines, 35 methods), `expenses.repository.ts`, `expenses.mapper.ts`, `expenses.rules.ts`, `expenses.types.ts`, `expenses.permissions.ts`, `expenses.errors.ts`, `expenses.error-map.ts`, `deps.ts`, `testing.ts`, `index.ts`. Permission before module gate on writes; reads never gated (H11); scope `own` / `direct-reports` / `all` in the service with `read_all:*` bypass and the zero-UUID sentinel for a scoped actor with no linked employee row; money bigint minor units, DTO strings; totals/balances service-derived.
- EXP-07 — Status written first, then `AccountingPort.postBusinessEvent` in the same tx (Neon has no real tx — a failed post leaves a recoverable APPROVED document, never a journal with no approved document). Six events posted; multi-category approval posts one event per distinct mapping key with composite source id `${claimId}:${key}` and `sourceRef` = claim id (D-EXP-7, accounting owner to confirm). Category null mapping key → `GENERAL_EXPENSES`. `ACCOUNT_MAPPING_MISSING` → `HR_ACCOUNT_MAPPING_MISSING` (409); duplicate source → success; period closed → 409 surfaced. Accounting off → `JOURNAL_NOT_POSTED_MODULE_OFF` (403), document keeps its new state. PAYROLL reimbursement refused 409 (AC4 blocked until #469).
- EXP-08 — 34 route files under `apps/server/src/api/modules/expenses/hono-routes/` + `_shared.ts` + `module-routes.types.ts` + `index.ts`; mounted at `/expenses` in `apps/server/src/api/routes.ts`; `expenses` namespace registered in `apps/server/src/api/intl/i18next.ts` with server intl `apps/server/src/api/intl/locales/expenses/{en,ar}.json` (36 contracts codes + `JOURNAL_NOT_POSTED_MODULE_OFF` + `JOURNAL_ENTRY_PERIOD_CLOSED` + `ROLE_PERMISSION_DENIED`, 39 keys each). Action responses are `{ claim }` / `{ advance }` / `{ loan }` wrappers (decide/cancel/reimburse/give/settle/recover/disburse); 8 wrapper response schemas added to contracts (`Cancel/ReimburseExpenseClaimResponseSchema`, `Cancel/Give/Settle/RecoverExpenseAdvanceResponseSchema`, `Cancel/DisburseExpenseLoanResponseSchema`) plus `RecoverExpenseAdvanceSchema`. Error maps list only the codes each endpoint can raise (verified per service method).
- EXP-09 — `__tests__/expenses.rules.spec.ts` (9 describes: sums, safe-integer guard, balances, threshold, month-end clamp, installment schedules incl. 100/3 → 33,33,34 and 101/3 → 34,34,33, TZ fallback) and `__tests__/expenses.service.spec.ts` (~1270 lines: D-EMP-5, module gate, categories, claim/advance/loan lifecycles, per-key posting, accounting-off/unmapped/duplicate/period-closed, PAYROLL refusal, settle/recover, installment payoff → REPAID, balances, scope incl. no-employee-row AC4, canDisable, cancel). `expenses.routes.int.test.ts` (~1270 lines): 401 on all 34 routes, 403 outsider on all routes, tenant isolation by id guessing, module-off writes blocked + reads open + re-enable, categories + options cursor pagination, claim/advance/loan lifecycles with journal assertions, list filters, self-approval / decide-twice / PAYROLL refusal, accounting-off approve, balances sums, H7 PII matrix, all-scope list.
- EXP-10 — `enableHrExpenses` / `disableHrExpenses`, `enableAccounting` / `disableAccounting`, `enableAccountingForPosting` (enable + idempotent `initializeChartOfAccounts` in a tx) in `apps/server/src/api/test-support/factories.ts`; `enable-hr-modules.ts` now enables `hr_core`, `hr_attendance`, `hr_leave`, `hr_expenses`, `accounting` and verifies all five. No new HTTP endpoint.

### Phase 3 — Web (after server)
| ID | Task | Done when | Status |
|---|---|---|---|
| EXP-11 | Feature apps/web/src/features/expenses-module/ | types → expenses-api.ts → lib → components → forms → list → details → barrels; `@/api` imported only in expenses-api.ts | [x] |
| EXP-12 | Routes /hr/expenses + /hr/loans + i18n namespace | createFileRoute strings match file locations; `expenses` namespace registered in i18n/resources.ts | [x] |
| EXP-13 | e2e: main journey + permission-denied journey | hr-expenses.e2e.ts: org → enable modules → employee → category → claim → second account approves; screenshots inspected en/ar, light/dark, desktop/mobile | [~] |
| EXP-14 | DoD: typecheck, lint, tests, screenshots, CHANGELOG | AGENTS.md §6 fully ticked; CHANGELOG Unreleased entry; PR to dev, Bot-001 reviews/merges | [~] |

**Phase 3 evidence (2026-12-05, web agent; local typecheck / tests NOT run — API-only env, CI is the proof):**
- EXP-11 — `apps/web/src/features/expenses-module/` (108 files): `types.ts` (contracts re-exports, statuses, scopes, abilities), `expenses-api.ts` (all 34 operations, normalizers, `useExpenseAbilities`, `useExpenseCategoryOptions` via the shared `useCursorOptions`, `useInvalidateExpenses`) + `expenses-api.test.ts` (normalizer pass-through tests), `lib/` (money helpers in integer minor units, permissions, allowed-action transitions, labels, preview), `components/` (one status badge, `kind` prop), `forms/` (claim with `LineItems` + live total, advance, loan, category incl. status picker on update only, decide, payout CASH/BANK only, settle-advance, update-dialog wrappers), `list/` (claim/advance/loan/category columns + list + mobile card, status tabs, search, pagination, row actions gated by abilities + allowed actions), `details/` (claim overview/lines/receipts via `AttachmentsPanel` target `hr_expense_claim`, advance overview, loan overview/schedule), `approvals/` (submitted-claims inbox), `balances/` (employee statement, no adjust dialog), `my-claims/`, `expenses-page.tsx` (claims | myClaims | approvals | categories | balances), `loans-page.tsx` (advances | loans | approvals), barrels. `@/api` imported only in `expenses-api.ts` (46 imports verified: 44 in the hand-written client/model files, 2 generated hooks the leave module already relies on). All 34 `@/api` operation hooks verified present in `apps/web/src/api/expenses.ts` + `apps/web/src/api/model/expenses.ts` (Orval v7.17.0 format, hand-written, force-added despite `/src/api/*` gitignore — `apps/web/src/api/index.ts` is correctly absent from the branch, generated in CI).
- EXP-12 — 5 thin `createFileRoute` files under `apps/web/src/routes/organization/$orgId/hr/` (`expenses/index`, `expenses/$expenseClaimId`, `loans/index`, `loans/$expenseLoanId`, `loans/advances/$expenseAdvanceId`); `routeTree.gen.ts` NOT hand-edited — Bot-001 to run the TanStack generator on fresh dev (leave/attendance precedent). `expenses` namespace registered in `apps/web/src/i18n/resources.ts` + `i18n.ts`; contracts locales gained 279 UI keys each (531 leaf keys per locale, en/ar parity + placeholder match verified by script, zero missing keys against the feature's `t()` calls).
- EXP-13 — `apps/web/e2e/specs/hr-expenses.e2e.ts` (7 tests, ZERO test.fixme): claim lifecycle with receipt → submit → approve → reimburse CASH → balances clear; self-approval refused (dialog shows the server refusal, status stays SUBMITTED); advance give/settle-partial/recover; loan disburse + schedule 333.33/333.33/333.34; balances statement; layout variants (narrow / Arabic RTL / dark / Arabic-RTL-mobile-dark) with axe wcag2a+wcag2aa on list + create dialog + claim detail and per-variant screenshots; viewer permission-denied journey (no create/approve/reject/reimburse buttons). `e2e/support/hr-modules.ts` doc comment only — the server script already enables `hr_core`, `hr_attendance`, `hr_leave`, `hr_expenses`, `accounting` and verifies all five. Screenshots land as Playwright report artifacts (`playwright-report-{1,2}`, 7-day retention); inspection stays PENDING until a human inspects them — never claimed inspected.
- EXP-14 — CHANGELOG `[Unreleased] ### Added` entry added in this docs commit. Typecheck, lint, vitest, e2e and screenshots are pending CI; the PR is not opened — the coordinator opens it after server + web land.

## Decision log
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| D-HR-14 | Loan interest: none in v1 | APPROVED 2026-12-01 (DECISIONS.md) — SPEC §9 still lists it OPEN; SPEC is stale, not edited | Khaled via WhatsApp 19:37, 2026-12-01 |
| D-HR-15 | Expense categories and thresholds: seeded empty, organization sets them | APPROVED 2026-12-01 (DECISIONS.md) — SPEC §9 still lists it OPEN; SPEC is stale, not edited | Khaled via WhatsApp 19:37, 2026-12-01 |
| D-EXP-1 | No delete action for claims / advances / loans (leave D-LVE-1 precedent: cancel instead, decided records stay as history) | Open — recommended answer: no delete; confirm with Bot-001 at review | — |
| D-EXP-2 | No dedicated give / settle / recover / disburse registry actions; those transitions log `<resource>.updated` (leave D-LVE-8 precedent) | Open — recommended answer: keep `updated`; add dedicated actions only if Bot-001 wants them separately grantable | — |
| D-EXP-3 | Standalone employee_advance_recovered event: added as specified (Dr cash-bank / Cr EMPLOYEE_ADVANCES); recovery through payroll stays inside the payroll journal. Implemented: `POST /advances/{expenseAdvanceId}/recover` + `RecoverExpenseAdvanceSchema` (method + paymentAccountId, mirrors give) | Open — accounting owner to confirm a standalone recovery event is wanted; if rejected, delete the route + schema and recovery stays payroll-only | — |
| D-EXP-5 | Retry for a failed posting: an APPROVED document whose posting failed (accounting off / unmapped key) has no retry mechanism in v1 — no repost endpoint | Open — recommended answer: dedicated retry endpoint in a follow-up once the accounting owner confirms the retry UX; until then the state is visible via reconciliation / employee statement. Consequence recorded: a reimburse after a failed approval posting debits a payable that was never credited | — |
| D-EXP-6 | Approval thresholds are stored data only: `exceedsApprovalThreshold` is recorded as `thresholdExceeded` in the approval audit metadata, never a service gate — no second-approver mechanism exists in v1 | Open — recommended answer: extra-approval chain is rules-engine #468 work | — |
| D-EXP-7 | Multi-category claims post one event per distinct mapping key with composite source id `${claimId}:${key}` and `sourceRef` = claim id, so each category-group journal is idempotent on its own key | Open — recommended answer: accounting owner confirms composite source ids; alternative is constraining claims to a single category (product decision). Also: `JOURNAL_NOT_POSTED_MODULE_OFF` needs centralising in `AccountingErrorCode` by the accounting owner | — |
| D-EXP-8 | Claim currency is not validated against the org currency; no error code exists | Open — recommended answer: dedicated code + check once the currency module lands / Bot-002 | — |
| D-EXP-4 | hr_expense_category registry entry added although not in plannedModules (leave policy precedent: categories need their own permissions + audit events) | Open — Bot-001 to confirm at review | — |

## Deviations
- D-EMP-5 deviation (carried, not re-decided): permission before module gate on writes, per the employee precedent and leave. The server agent must follow it and flag it in the PR body for Bot-001.
- D-EMP-3 / D-HR-21: sensitive-read audit logging still OPEN with Khaled; `read_sensitive` access currently lacks the activity-log event the hard rules call for.
- Route generator cannot run in this API-only environment: the contracts `src/index.ts` and `package.json` `./expenses` export were hand-edited (generated files). Bot-001 to verify by running the contracts build / generators on fresh dev. The Drizzle snapshot `meta/0090_snapshot.json` was NOT hand-written; Bot-001 to regenerate with drizzle-kit on fresh dev.
- Dev moved while this branch was built: branch base is afc182a5; dev head is now 27091e25 (checked 2026-12-05). Migration 0089 is still free (journal tail still idx 88 at branch time and at check time); re-check the number again right before merge and renumber if another PR takes 0089 first.
- Server deviation (recover route): the IMPLEMENTATION-PLAN had recovery payroll-only; the task instruction added `POST /advances/{expenseAdvanceId}/recover` + `RecoverExpenseAdvanceSchema` in contracts (D-EXP-3, accounting owner to confirm).
- Server deviation (action responses): cancel / reimburse / give / settle / recover / disburse return `{ claim }` / `{ advance }` / `{ loan }` wrappers, not bare DTOs — the Decide* pattern, applied to every action for one uniform shape. 8 wrapper response schemas were added to `packages/contracts/src/expenses/schemas.ts` for them (no contracts wrapper schemas existed); the payroll seams `markLoanInstallmentPaid` / `markAdvanceRecovered` return bare DTOs (unrouted, payroll #469 calls them directly).
- Contracts locale wart: `HR_ACCOUNT_MAPPING_MISSING` carries a `{key}` placeholder, which `handleResult` cannot fill (it passes no interpolation variables) — the server error-map message is plain and the service `msg` names the key, so the user never sees the literal placeholder. Flagged for Bot-001 / contracts agent.
- Branch maintenance 2026-12-05: `dev` moved to `25cfe693` while the server was built; merged `dev` into `bot-007/hr-expenses` (new head `bb43d829757bb0b74d20609681fe777f5738b625`, only `.github/workflows/tests.yml` differed — Bot-001's Unit-job widening). Migration 0089 still free (journal 90 entries, tail 0089_hr_expenses).
- Renumber 2026-12-05: PR #751 took migration 0089 on dev (`0089_assembly_cost_type_expense_account`, dev `e3a8445f`); expenses migration renumbered 0089 → 0090 (`0090_hr_expenses.sql`, journal idx 90, same `when` 1796436648533) when dev was merged into the branch. No frozen migration touched.
- Renumber 2026-12-05: dev took 0090 (`0090_business_applications`) and 0091 (`0091_app_catalog_snapshots`); expenses migration renumbered 0090 → 0092 (journal idx 92, same `when`) when dev was merged into the branch. Per Bot-001 (#479 comment 7437156061) #794 takes 0092, so renumbered 0092 → 0093 (`0093_hr_expenses.sql`, journal idx 93, `when` bumped to 1796477594028 to stay above dev's `0092_ba_version_snapshot_pin` 1796469063938). No frozen migration touched.
- Renumber 2026-12-05: dev took 0093 (`0093_sales_return`, PR #802, dev `bfa20ab7`); expenses migration renumbered 0093 → 0094 (`0094_hr_expenses.sql`, journal idx 94, `when` 1796483427208 above 0093's 1796477368317) when dev was merged into the branch (merge commit `4efabede`). Per Bot-001 (#754 comment 7439815767) and Khaled (#788 comment 7439900232). Migration contents unchanged (same blob `8aae4f57`). 10 files changed on both sides hand-merged (dev sales-return additions + branch expenses additions, disjoint regions). No frozen migration touched.
- Web deviation (2026-12-05): the API client (`apps/web/src/api/expenses.ts` + `apps/web/src/api/model/expenses.ts`) is hand-written in Orval format and force-added despite the `/src/api/*` gitignore, because the Orval codegen cannot run in this API-only environment; CI regenerates `apps/web/src/api/index.ts` and codegen wins if it differs. `routeTree.gen.ts` was NOT hand-edited — Bot-001 to run the TanStack route generator on fresh dev. No local typecheck / test run of any web file — CI is the proof.
- Web build branch check (2026-12-05): branch head `ebbe8d6c` at the time, 18 ahead / 0 behind dev (`bf8d84b3`), merge base = dev head — no merge needed. A retroactive commit (`9878abc1`, the API client) landed after `ebbe8d6c`; branch head is now `61390c84`.

## Open questions
- (a) Reimbursement through payroll is refused: the service refuses PAYROLL reimbursement with HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED until payroll (#469) merges (implemented + tested, unit + int). AC4 (reimbursement appears as a payslip earning line) cannot be proven until #469 merges — recorded as an open item, not guessed.
- (b) Expenses SPEC §9 still lists D-HR-14 / D-HR-15 as OPEN though DECISIONS.md shows both APPROVED 2026-12-01. The SPEC is stale; do not edit the SPEC's decision table without Bot-001.
- (c) #468 rules engine is blocked (hard dependency payroll #469 not merged, blocked by D-18 statutory signer), so #470 started as the next unblocked backlog item. #470 does not depend on #468.
- (d) The `hr_expenses` softDependsOn `accounting` reason already names JOURNAL_NOT_POSTED_MODULE_OFF; the server agent must surface accounting's code unchanged when Accounting is off, never invent an HR accounting-off code.
- (e) Installment amounts: equal installments derived at approval, rounding half up on the final minor unit (H2), last installment taking the remainder. The payroll run marks an installment PAID in the same transaction as its approval (SPEC §4 R3) — payroll's side, not HR's.
- (f) D-EXP-5 retry posting: see decision log — no repost endpoint in v1; an APPROVED document with a failed posting stays APPROVED with no journal until a follow-up retry endpoint lands.
- (g) D-EXP-7 composite source ids: see decision log — accounting owner to confirm `${claimId}:${key}` source ids for multi-category approvals.
- (h) D-EXP-8 currency: see decision log — claim currency is not validated against the org currency in v1.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-05 | EXP-01–EXP-05 | GitHub API helper only (no clone, no build, no test run): branch bot-007/hr-expenses created off dev afc182a51cd37a0aa183105893495b4886854d51, verified; 4 commits (see below) | Branch verified; contracts + registry + accounting + DB files committed. Local typecheck / tests NOT run (API-only environment) — CI is the proof; do not claim green until CI says so. |
| 2026-12-05 | EXP-01 | Locale parity checked by construction (gen-locales.py): 253 leaf keys, en == ar, placeholders match, single-brace only; all 36 ExpenseErrorCodes translated in both locales | Parity OK (script output, not CI) |
| 2026-12-05 | EXP-05 | Migration cross-check: all 53 ck_/ux_/ix_ names in 0094_hr_expenses.sql appear in the Drizzle files; all 6 tables present; journal prefix identical + idx 94 appended (when 1796483427208 > 1796477368317) | Cross-check OK (script output, not CI) |
| 2026-12-05 | Round 10 | Bot-001 review (comment 7438961401) + follow-up (7439815767) + Khaled owner checkpoint (#788 comment 7439900232): rebase onto dev bfa20ab7 (merge 4efabede); FK doc contradiction fixed (ux_hr_expense_claim_org_id now documented as the unique target the SOFT claim_id reference resolves against by convention — no FK; same correction on ux_hr_expense_claim_line_org_id); 3 tenant-isolation int tests added for the soft references (claim line → foreign category, claim → foreign employee, installments sub-resource → foreign loan); e2e status waits made exact (substring form also matched the static 'Given at' / 'Disbursed at' field labels, so the waits passed without any refetch) and the 15s receipt wait dropped (the API poll is the server proof) | Written; CI is the proof (not run locally) |

| 2026-12-05 | EXP-06–EXP-10 | Local consistency checks only (no clone, no build, no test run): route sweep over all 34 route files — every schema name exists in contracts, every error code exists in the error maps, every service method exists (0 issues); service file braces/parens/brackets balanced; int-test table names verified against the Drizzle files | Sweep OK. Local typecheck / tests NOT run (API-only environment) — CI is the proof; do not claim green until CI says so. |
| 2026-12-05 | EXP-08 | Server intl built from the contracts locale errors block (36 codes) + 3 server-only codes = 39 keys en + ar, key sets equal | Parity OK (script output, not CI) |
| 2026-12-05 | EXP-10 | `enableAccountingForPosting` verified against accounting.service.ts: `initializeChartOfAccounts(orgId, tx)` exists (~line 290), idempotent, skips existing accounts; `accounting` is a product module (product-modules.ts line 214), so the `module.accounting` override works | Verified by reading the branch (helper only) |
| 2026-12-05 | EXP-11 | Feature built mirroring leave-module shapes; all 46 `@/api` imports in `expenses-api.ts` resolved (44 in the hand-written client/model files, 2 generated hooks leave already relies on); branch-vs-staging audit caught 9 uncommitted files (API client/model, types, lib) — landed retroactively as `9878abc1` | Audit OK; all 108 staging files now on the branch. Local typecheck / tests NOT run (API-only env) — CI is the proof |
| 2026-12-05 | EXP-12 | Routes + i18n: 5 thin route files; `expenses` namespace in `resources.ts` + `i18n.ts`; contracts locales 531 leaf keys each, en/ar parity + placeholder match verified by script, zero missing keys against the feature's `t()` calls | Parity OK (script output, not CI); `routeTree.gen.ts` untouched — Bot-001 to run the generator |
| 2026-12-05 | EXP-13 | e2e spec written: 7 tests, ZERO test.fixme; 8 unused API helpers removed after review; status-badge assertions use `.first()` (badge renders twice on details views); `hr-modules.ts` doc comment only (server script already enables all five modules) | Written; CI is the proof. Screenshots PENDING human inspection |
| 2026-12-05 | EXP-14 | CHANGELOG `[Unreleased] ### Added` entry for HR expenses web UI (this docs commit); typecheck/lint/vitest/e2e pending CI; PR not opened | CHANGELOG done; CI + Bot-001 review/merge pending |

### Commits (branch bot-007/hr-expenses)
- `c2a7a972ebef797822f38d95554bf1182631a432` feat(contracts): HR expenses contracts — claims, advances, loans, categories
- `cd69a2384c9e330bcc6047ed795b1298214d17d0` feat(contracts): register hr_expense_claim, hr_advance, hr_loan, hr_expense_category
- `80deef446892d48b02f8795c24f659c7cbe548a0` feat(contracts): accounting expense events, mapping keys and templates
- `2f223ea8312c5d36565689242cd28e618ca92f90` feat(db): HR expenses schema, migration 0089, claim attachment target
- `56eed3f2a67130c0df88e84d83bc16d761fc6973` feat(contracts): cancel schemas for advances and loans
- `bb43d829757bb0b74d20609681fe777f5738b625` Merge dev (27091e25) into bot-007/hr-expenses
- `f5a91d77e8b5d35a47580ba7c71d04b6e9d2a130` Merge dev (bf8d84b3) into bot-007/hr-expenses
- `54e133070d8523329b24f3dac911eb9bfe6ff856` feat(hr): expenses service foundation — types, permissions, errors
- `98bce2b1491aa5ad37b9b355329a355262e09366` feat(hr): expenses rules, repository and mapper
- `feb0b0b78f93d150a76f648dd6bd09bb8cf86ec3` feat(hr): expenses service — claims, advances, loans, categories
- `163ae36ce19267ab33d704c20b3fe196e9a811cc` feat(contracts): recover advance schema and action response wrappers
- `daf79f8a53c5a9bffdc543235292a81be57af967` feat(hr): expenses routes, server intl and mount
- `4dccdc78a9b589ae9ea3c1dcaf694124aac0d5b5` test(hr): expenses rules and service specs
- `6a8512a69da8cb8156137c62bcbd514e4853ca15` test(hr): expenses routes integration test and test support
- `9878abc193660274b0b94aa4eed5c7d92af2837e` feat(hr): expenses API client, feature types and lib (9 files — landed after ebbe8d6c, retroactive commit 1)
- `0c1795ac` feat(hr): expenses web API layer, status badge and forms (55 files)
- `6c7af24f` feat(hr): expenses lists, details, pages and routes (39 files)
- `0f9c3ac1` fix(hr): expenses category form carries a status picker on update (5 files)
- `ebbe8d6c52b98f06cd51ca2f47cbb65e9ed895a0` feat(hr): expenses i18n namespace, locales and receipts wiring (10 files)
- `61390c840706c9845c076c17a626c4d136717df6` test(hr): hr-expenses e2e journeys (spec + hr-modules.ts doc touch)
- (docs commit for this PROGRESS + TEST-PLAN + CHANGELOG update follows below; PR not opened — coordinator opens it after server + web land)
