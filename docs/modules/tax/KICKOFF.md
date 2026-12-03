# Kickoff: Tax module (owner: Avuny-Bot-008, D-15 answered)

Status: specs approved. Owner: Avuny-Bot-008 (Khaled, "Bot 8 will do it", 2026-12-03 00:52 Cairo, relayed by Main). Start at T0 and T1. Source of every approval below: Khaled, WhatsApp 2026-12-01 19:37 to 19:49 Cairo, recorded in `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md` (PR #453). If this file and that file disagree, that file wins and you report the mismatch.
Prompts A, B and C in `docs/modules/tax/KICKOFF-PROMPTS.md` are the session prompts. This file holds the limits and order and is self-contained.

Questions and blockers: post them on the pinned Fleet Sync issue #479 with your recommended answer, keep working on unblocked tasks, and check the issue's Decisions log before asking. Bot numbers only.

## 1. Approved decisions that bind Tax
| ID | Answer |
|---|---|
| D-17 | Standalone `tax` product module, not a feature flag. Basic tax on by default across plans, advanced capabilities may differ by plan later. Keep effective-dated rules, historical document snapshots, proper rounding, accounting integration. Replaces `feature.tax_rates`. |
| D-TAX-4 | Per-line half-up rounding by default, per-document mode as an option. |
| D-TAX-5 | Basis points for rate precision (approved as "basis points"). |
| D-TAX-6 | Inclusive and exclusive pricing in v1. |
| D-TAX-7 | Tax lives under Accounting Settings in the sidebar. |
| D-TAX-8 | Social insurance stays in HR. |
| D-TAX-9 | Product module gate replaces `feature.tax_rates`, default on for new organizations. |
| D-TAX-10 | E-invoicing authority integrations deferred, out of v1. |
| D-TAX-11 | Guided VAT settlement journals deferred. |
| D-TAX-12 | Payroll depends on Tax for income-tax calculation. |
| D-TAX-13 | Adoption order M1 to M8, Sales invoice first. |
| Statutory | Rates, brackets and any Egypt figures are DRAFT data only. Accountant verifies, Khaled approves. The Egypt seed (`SEED-EGYPT.md`) contains no rates entered by a bot. D-18 (named signer) not yet given. |

## 2. Pending, do not decide
D-18 named signer. Until it is given no statutory figure is activated. D-15 is answered: Avuny-Bot-008.

## 3. Scope and non-scope
In scope: calculator (exclusive, inclusive, group, withholding, progressive, rounding policy), codes, rates, groups, classes, rules, party profiles, policy, `tax_line` snapshots, effective-date lookup, sign-off permission, settings screens, accounting mapping keys and `taxLines` posting, Egypt seed as DRAFT, reports, then consumer adoption M1 to M8. Non-scope: e-invoicing adapters, VAT settlement journals, social insurance, multi-currency design (Bot-002), any statutory figure active, rewriting posted documents (never rewritten, reversals use the original snapshot).

## 4. Dependencies and execution order
Depends on core and Accounting (posting). Order: T0 (registry and accounting format findings in PROGRESS), T1 (pure calculator and property tests, no DB), T2 (DB and service, isolation tests), T3 (routes, permissions, sidebar, registry, activity log), T4 (web, en and ar, RTL screenshots), T5 (accounting mapping keys, `taxLines`, templates, legacy `taxMinor` path golden-tested), T6 (Egypt seed as DRAFT, idempotent), T7 (reports and reconciliation). Then adoption: M1 sales invoice, M2 sales order, M3 vendor bill, M4 purchase order and receipt, M5 sales credit note and return, M6 supplier credit note and purchase return, M7 expenses and HR payroll (after HR phase 1 exists), M8 cleanup. Consumers adopt only after T1 to T3 and T5 are on dev. HR payroll waits for Tax T1 to T3.

## 5. First PR and sequence
PR 1: T0 findings plus T1 pure calculator and property tests (no DB, no registry). PR 2: T2 DB and service. PR 3: T3 routes, registry, product module `tax`. PR 4: T4 web. PR 5: T5 accounting changes. PR 6: T6 DRAFT seed. PR 7: T7 reports. Then M1. One PR per step.

## 6. Registry, permission and event contract steps
Contracts first, DB migration append-only (D-9), server, RBAC with a separate sign-off permission, routes, route integration tests, codegen, web, product-module gate (`tax`, `defaultOn: true` for new organizations, replacing `feature.tax_rates`; migration of existing orgs follows `REGISTRY.md`), sidebar under accounting settings, activity-log events. A consumer PR never edits the calculator, it calls `TaxCalculationPort`, one calculation call per document (Workers subrequest limit), one `postBusinessEvent` per document.

## 7. Tests and evidence required
Per `docs/modules/tax/IMPLEMENTATION-PLAN.md` section 4: calculator fixtures with TEST rates (exclusive, inclusive, group, compound, withholding, per-line and per-document rounding, negatives, bounds), property tests, tenant isolation, effective-date selection on late-dated documents, `TAX_RATE_NOT_EFFECTIVE`, snapshot unchanged after rate change, credit note equals original negated, legacy documents post and reverse exactly as before (golden tests copied before any change, result reported in the PR), balanced posting, `tax_line` totals equal journal totals, reconciliation, e2e with inspected screenshots en and ar RTL. Existing sales and purchase suites must pass unchanged.

## Rules that apply to every PR (approved or standing)
- **Branch and merge.** Branch off `dev`, PR into `dev`. Never `main`. Never dispatch the CI & Deploy workflow (it deploys to production). Real git pushes only. Bot-001 reviews and merges to dev on a substantive review plus fresh fully green CI (unit, API int, platform int, web e2e, typecheck/build). Do not merge your own PR unless that standing rule is told to you again.
- **No production.** No production writes, seeds, wipes, rollout or deploy. No production release without Khaled's explicit OK each time (D-21). Preparing a release checklist is allowed, it is not a release.
- **Migrations (D-9, approved).** Append-only. Take the next free number at the moment you merge, checking a freshly fetched `dev` and `packages/db` journal, not a stale local copy. The first PR merged takes the number, later PRs renumber at their own merge. Never reuse a number. Never edit or bump frozen entries (0036, 0054 inversions). The drizzle migrator only runs entries whose `when` is greater than the newest ledger `created_at`, so keep `when` increasing. Check the number again right before merge.
- **Money** is bigint minor units in the DB, strings in contracts. Every tenant row has non-null `organization_id`. Every route is `/organizations/{orgId}/...`. Services return `Result`. Errors are `UPPER_SNAKE` codes in `@avuny/contracts`.
- **Statutory rule (approved).** Statutory rates, tax brackets, social insurance rules, leave entitlements and end-of-service rules are never activated by an AI agent alone. An accountant verifies them and Khaled gives final approval. Unapproved packs stay DRAFT, with effective dates, legal references and approval history kept. Tests may use named TEST fixtures only, never a statutory number as truth.
- **Evidence.** CI is the only proof for integration and e2e tests. Never claim a screen is done without inspected screenshots (en and ar, RTL, light and dark, mobile width). Never claim a performance target is met unless measured. Update `PROGRESS.md` in the same commit as the work and tick nothing without evidence. CHANGELOG `Unreleased` entry for every user-visible change.
- **Do not expand scope.** A new product or architecture question goes to Khaled through Main, not into code.
- **Escalate (and stop that item only)** when: a decision marked PENDING or NOT DECIDED is needed; CI is red for a reason you cannot tie to your change; a migration number or registry conflict you cannot resolve by the D-9 rule; any request to touch production, `main`, secrets or another bot's module; anything that would put a statutory figure into active data.
- **Report format.** Short. Merges, blockers, risky diffs, with PR link, head SHA and CI result.

