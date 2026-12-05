# PROGRESS — HR 07 Employee expenses, advances and loans

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-12-01 |
| Last updated | 2026-12-05 |
| Current phase | Phase 1 — Contracts + migration (this PR); server + web follow |
| Tasks done | 5 / 14 |
| Gates passed | 0 / 2 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> **EXP-06** — Server agent: build the expenses service + routes on these contracts (see IMPLEMENTATION-PLAN.md §2); then the web agent builds the feature. Coordinator opens the PR after server + web land.

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 1 | Contracts + migration | 5 / 5 | contracts build + locale parity | done (unverified locally — API-only env, CI is the proof) |
| 2 | Server (service, routes, int tests) | 0 / 5 | service unit tests + test:int green | not started |
| 3 | Web (feature, routes, e2e) | 0 / 4 | vitest + e2e green, screenshots inspected | not started |

## Tasks
### Phase 1 — Contracts + migration (this PR, branch bot-007/hr-expenses)
| ID | Task | Done when | Status |
|---|---|---|---|
| EXP-01 | Contracts: constants, errors, schemas, locales en/ar | `packages/contracts/src/expenses/` mirrors leave; 36 HR_EXPENSE_* codes; 253 leaf keys, en/ar parity | [x] |
| EXP-02 | Registry: hr_expense_claim / hr_advance / hr_loan / hr_expense_category | MODULES entries added; three keys moved out of hr_expenses plannedModules; role labels en/ar; sidebar permission-map lines; module-deps override | [x] |
| EXP-03 | Accounting contract addition: six expense event variants + templates + mapping keys | PostBusinessEventSchema + buildPostingTemplate exhaustive; EMPLOYEE_ADVANCES / EMPLOYEE_LOANS / EXPENSE_CLAIMS_PAYABLE in ACCOUNT_MAPPING_KEYS, default chart + mappings; posting-templates tests updated | [x] |
| EXP-04 | Attachments: hr_expense_claim target | ATTACHMENT_TARGET_TYPES + ATTACHMENT_TARGETS entry; receipts via target_type + target_id, no bytes in HR tables | [x] |
| EXP-05 | DB schema + migration 0089 | Six tables in packages/db/src/schema/hr/; 0089_hr_expenses.sql + journal idx 89, when strictly increasing; no frozen migration touched | [x] |

### Phase 2 — Server (next agent)
| ID | Task | Done when | Status |
|---|---|---|---|
| EXP-06 | Service: claims, advances, loans, categories | Service returns Result; permission before module gate on writes (D-EMP-5 deviation, flagged); scope in service; money bigint minor units; no HR journals, no tax logic | [ ] |
| EXP-07 | Posting via AccountingPort in the same tx as the status change | Approval posts expense_claim_approved; reimbursement posts expense_reimbursement (PAYROLL refused until #469); give/settle/disburse post their events; unmapped key refuses HR_ACCOUNT_MAPPING_MISSING; Accounting off surfaces JOURNAL_NOT_POSTED_MODULE_OFF | [ ] |
| EXP-08 | Routes: one file per endpoint + hono-routes/index.ts + mount | operationIds camelCase, unique; errorMaps list only the codes the endpoint can raise; client regenerated (Bot-001 to run the generator on fresh dev) | [ ] |
| EXP-09 | Tests: service specs + routes int tests | Every SPEC rule / state transition unit-tested by rule id; int test covers every route and every reachable error code (401, 403, tenant isolation, 422, audit entry) | [ ] |
| EXP-10 | Test support: enableHrExpenses + e2e arrange | enableHrExpenses(orgId) in factories.ts + test-support script; no new HTTP endpoint (Bot-001 decision) | [ ] |

### Phase 3 — Web (after server)
| ID | Task | Done when | Status |
|---|---|---|---|
| EXP-11 | Feature apps/web/src/features/expenses-module/ | types → expenses-api.ts → lib → components → forms → list → details → barrels; `@/api` imported only in expenses-api.ts | [ ] |
| EXP-12 | Routes /hr/expenses + /hr/loans + i18n namespace | createFileRoute strings match file locations; `expenses` namespace registered in i18n/resources.ts | [ ] |
| EXP-13 | e2e: main journey + permission-denied journey | hr-expenses.e2e.ts: org → enable modules → employee → category → claim → second account approves; screenshots inspected en/ar, light/dark, desktop/mobile | [ ] |
| EXP-14 | DoD: typecheck, lint, tests, screenshots, CHANGELOG | AGENTS.md §6 fully ticked; CHANGELOG Unreleased entry; PR to dev, Bot-001 reviews/merges | [ ] |

## Decision log
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| D-HR-14 | Loan interest: none in v1 | APPROVED 2026-12-01 (DECISIONS.md) — SPEC §9 still lists it OPEN; SPEC is stale, not edited | Khaled via WhatsApp 19:37, 2026-12-01 |
| D-HR-15 | Expense categories and thresholds: seeded empty, organization sets them | APPROVED 2026-12-01 (DECISIONS.md) — SPEC §9 still lists it OPEN; SPEC is stale, not edited | Khaled via WhatsApp 19:37, 2026-12-01 |
| D-EXP-1 | No delete action for claims / advances / loans (leave D-LVE-1 precedent: cancel instead, decided records stay as history) | Open — recommended answer: no delete; confirm with Bot-001 at review | — |
| D-EXP-2 | No dedicated give / settle / recover / disburse registry actions; those transitions log `<resource>.updated` (leave D-LVE-8 precedent) | Open — recommended answer: keep `updated`; add dedicated actions only if Bot-001 wants them separately grantable | — |
| D-EXP-3 | Standalone employee_advance_recovered event: added as specified (Dr cash-bank / Cr EMPLOYEE_ADVANCES); recovery through payroll stays inside the payroll journal | Open — accounting owner to confirm a standalone recovery event is wanted | — |
| D-EXP-4 | hr_expense_category registry entry added although not in plannedModules (leave policy precedent: categories need their own permissions + audit events) | Open — Bot-001 to confirm at review | — |

## Deviations
- D-EMP-5 deviation (carried, not re-decided): permission before module gate on writes, per the employee precedent and leave. The server agent must follow it and flag it in the PR body for Bot-001.
- D-EMP-3 / D-HR-21: sensitive-read audit logging still OPEN with Khaled; `read_sensitive` access currently lacks the activity-log event the hard rules call for.
- Route generator cannot run in this API-only environment: the contracts `src/index.ts` and `package.json` `./expenses` export were hand-edited (generated files). Bot-001 to verify by running the contracts build / generators on fresh dev. The Drizzle snapshot `meta/0089_snapshot.json` was NOT hand-written; Bot-001 to regenerate with drizzle-kit on fresh dev.
- Dev moved while this branch was built: branch base is afc182a5; dev head is now 27091e25 (checked 2026-12-05). Migration 0089 is still free (journal tail still idx 88 at branch time and at check time); re-check the number again right before merge and renumber if another PR takes 0089 first.

## Open questions
- (a) Reimbursement through payroll is stubbed: the service must refuse PAYROLL reimbursement with HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED until payroll (#469) merges. AC4 (reimbursement appears as a payslip earning line) cannot be proven until #469 merges — recorded as an open item, not guessed.
- (b) Expenses SPEC §9 still lists D-HR-14 / D-HR-15 as OPEN though DECISIONS.md shows both APPROVED 2026-12-01. The SPEC is stale; do not edit the SPEC's decision table without Bot-001.
- (c) #468 rules engine is blocked (hard dependency payroll #469 not merged, blocked by D-18 statutory signer), so #470 started as the next unblocked backlog item. #470 does not depend on #468.
- (d) The `hr_expenses` softDependsOn `accounting` reason already names JOURNAL_NOT_POSTED_MODULE_OFF; the server agent must surface accounting's code unchanged when Accounting is off, never invent an HR accounting-off code.
- (e) Installment amounts: equal installments derived at approval, rounding half up on the final minor unit (H2), last installment taking the remainder. The payroll run marks an installment PAID in the same transaction as its approval (SPEC §4 R3) — payroll's side, not HR's.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-05 | EXP-01–EXP-05 | GitHub API helper only (no clone, no build, no test run): branch bot-007/hr-expenses created off dev afc182a51cd37a0aa183105893495b4886854d51, verified; 4 commits (see below) | Branch verified; contracts + registry + accounting + DB files committed. Local typecheck / tests NOT run (API-only environment) — CI is the proof; do not claim green until CI says so. |
| 2026-12-05 | EXP-01 | Locale parity checked by construction (gen-locales.py): 253 leaf keys, en == ar, placeholders match, single-brace only; all 36 ExpenseErrorCodes translated in both locales | Parity OK (script output, not CI) |
| 2026-12-05 | EXP-05 | Migration cross-check: all 53 ck_/ux_/ix_ names in 0089_hr_expenses.sql appear in the Drizzle files; all 6 tables present; journal prefix identical + idx 89 appended (when 1796436648533 > 1796338100739) | Cross-check OK (script output, not CI) |

### Commits (branch bot-007/hr-expenses)
- `c2a7a972ebef797822f38d95554bf1182631a432` feat(contracts): HR expenses contracts — claims, advances, loans, categories
- `cd69a2384c9e330bcc6047ed795b1298214d17d0` feat(contracts): register hr_expense_claim, hr_advance, hr_loan, hr_expense_category
- `80deef446892d48b02f8795c24f659c7cbe548a0` feat(contracts): accounting expense events, mapping keys and templates
- `2f223ea8312c5d36565689242cd28e618ca92f90` feat(db): HR expenses schema, migration 0089, claim attachment target
- `56eed3f2a67130c0df88e84d83bc16d761fc6973` feat(contracts): cancel schemas for advances and loans
- (docs commit follows; PR not opened — coordinator opens it after server + web land)
