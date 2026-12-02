# Kickoff: HR suite (owner Avuny-Bot-007, D-14 settled)

Status: specs approved. Owner: Avuny-Bot-007 (Khaled, WhatsApp 2026-12-01 22:40 Cairo). Start at Phase 0 below. Phase 2 payroll still needs the Tax owner (D-15) and the named statutory signer (D-18). Source of every approval below: Khaled, WhatsApp 2026-12-01 19:37 to 19:49 Cairo, recorded in `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md` (PR #453). If this file and that file disagree, that file wins and you report the mismatch.
This file is self-contained for the HR suite. Per-module prompts are in `docs/modules/hr/kickoff/` (01 to 15) and each module spec is the detail.

Questions and blockers: post them on the pinned Fleet Sync issue #479 with your recommended answer, keep working on unblocked tasks, and check the issue's Decisions log before asking. Bot numbers only.

## 1. Approved decisions that bind HR
| ID | Answer |
|---|---|
| D-16 | Adopt the 12 independently switchable HR product modules defined in the HR spec. Shared HR Core, dependencies enforced. Replaces the single `hr` catalog row. Registry work is one module per PR. |
| D-HR-2 to D-HR-27 | All accepted as listed in `docs/modules/hr/DECISIONS.md` (status column there is updated by the owner's first docs commit to APPROVED 2026-12-01). Summary: employee optionally linked to Party; national id encrypted if a helper exists else masked and restricted; reuse existing branch concept; manual attendance only (biometric later); overtime approved by manager after the fact; leave approval manager then optional HR; leave types seeded only after sign-off; monthly payroll only; salary paid through accounting payment path (no HR-only paid flag); accountant approves payroll mapping keys and default accounts; organization-editable copies of HR rules; no loan interest in v1; expense categories seeded empty; no public career page; no automatic pay increase from ratings; in-app reminders only; members-only self-service; sensitive reads logged; default roles HR Admin, HR Officer, Payroll Officer, Manager, Employee as in D-HR-22; first reports headcount, absence, leave liability; no leave-liability journal in v1. |
| D-17 / D-TAX-8 / D-TAX-12 | Payroll income tax depends on the Tax module. Social insurance stays in HR. Payroll cannot be built before Tax T1 to T3 are on dev, or must use a clearly stubbed `TaxCalculationPort` that is off. |
| Statutory | Leave entitlements, end-of-service, social insurance, income-tax brackets stay DRAFT until accountant verification and Khaled approval. D-18 (who signs) has no name yet: until named, nothing statutory is activated. |

## 2. Pending, do not decide
D-18 named statutory signer. Anything not listed above. D-14 HR owner is settled: owner is Avuny-Bot-007 (Khaled, WhatsApp 2026-12-01 22:40 Cairo, recorded in `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md` section A2).

## 3. Scope and non-scope
In scope: the 12 product modules (`hr_core`, `hr_attendance`, `hr_leave`, `hr_payroll`, `hr_expenses`, `hr_recruitment`, `hr_onboarding`, `hr_performance`, `hr_training`, `hr_self_service`, `hr_reports`, `hr_extras`) and the 15 specs under `docs/modules/hr/`. Non-scope: statutory figures as active data, biometric devices, public career site, loan interest, automatic leave-liability journal, performance-based pay changes, non-member self-service, email or SMS reminders, currency design (Bot-002), accounting engine changes beyond the mapping keys in `ACCOUNTING.md` approved by an accountant.

## 4. Dependencies and execution order
Phase 0 (gate: owner named): register product modules, answer SPEC section 10 repository checks in PROGRESS. Phase 1: 01 employee with 13 security rules together, then 02 org structure, 03 attendance (holiday function built once), 04 leave. Phase 2: 06 rules engine, 05 payroll (needs Tax), 07 expenses and loans, 12 self-service. Phase 3: 08, 09, 10, 11, 14. Phase 4: 15 only when Khaled asks. Gate to start each phase: previous phase gate ticked in `docs/modules/hr/PROGRESS.md`; Phase 2 additionally needs the statutory signer named and the accountant-approved mapping keys.

## 5. First PR and sequence
PR 1: Phase 0 docs plus the `hr_core` product-module registration only (`product-modules.ts` entry, `registry.ts` group and sidebar, role locales, sidebar permission map, tests `catalog.test.ts` and module-deps) with the other 11 keys listed as `plannedModules`, switchable, `defaultOn: false`. PR 2: employee contracts, DB, service, routes, RBAC (modules 01 and 13 security rules). Then 02, 03, 04, each its own PR series, each moving its keys out of `plannedModules` in the same PR that adds its registry entry. Kickoff prompt for each: `docs/modules/hr/kickoff/NN-*.md`.

## 6. Registry, permission and event contract steps
Follow `docs/modules/hr/REGISTRY.md` (files, product modules table, sidebar, permissions) and `NAV.md` exactly: contracts first, then DB (append-only, D-9), server, RBAC with H7 sensitive-field matrix, routes, route integration tests, codegen, web (en and ar), e2e with inspected screenshots, product-module gate wiring with `canDisable`. Posting events and mapping keys only as in `ACCOUNTING.md`, after accountant approval. Services of other modules are called through their public interfaces. Never edit another module's tables.

## 7. Tests and evidence required
Tenant isolation, sensitive-field matrix on every list endpoint, log and export, scope tests (manager sees direct reports, employee sees own), feature switch on and off proven, dependency enforcement, payroll reproducibility, journal balance, idempotent posting, forbidden-statutory-literal test, retention and visibility tests in Phase 3, screenshots en and ar RTL inspected. See `docs/modules/hr/TEST-PLAN.md`.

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

