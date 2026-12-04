# HR 04 Leave management — implementation plan (PR 5, #467)

| | |
|---|---|
| Spec | `docs/modules/hr/leave/SPEC.md` v0.1, 2026-12-01 |
| Shared rules | `docs/modules/hr/SPEC.md` H1–H14 |
| Security | `docs/modules/hr/security/SPEC.md` module 13 (R1–R7 + scope) |
| Owner | Avuny-Bot-007 |
| Branch | `bot-007/hr-leave` off dev `f33158b8` (branch base per kickoff handoff — not verified via the API by the docs agent; coordinator confirms at branch time) |
| Gate | D-HR-7, D-HR-8 and D-HR-26 APPROVED 2026-12-01 in `docs/modules/hr/DECISIONS.md` (leave SPEC §9 lists D-HR-7/D-HR-8; D-HR-26 is in DECISIONS.md). Employee (hard dependency) merged as PR #513, merge commit `bb931caba99f2cdc43b16aa770c5ea8cd1c54ad8`; attendance (hard dependency, R6 holiday resolver) merged as PR #529, merge commit `afed830e5376b1e64af2e914a66cbeb2218b492f`. |
| Copy model | CRM lead, file-for-file (`packages/contracts/src/lead/`, `packages/db/src/schema/crm/crm-leads.ts`, `apps/server/src/api/modules/lead/`, `apps/web/src/features/lead-module/`), as in PR #513 / PR #515 / PR #529 |

## Phases
1. **Contracts** (L1–L4): `packages/contracts/src/leave/` (constants, schemas, errors, locales en/ar, index, tests); registry entries in `product-modules.ts` + `registry.ts`; role locales; sidebar permission map.
2. **Migration 0088** (L5–L6): DB schema (4 tables) + barrel; migration `0088_hr_leave.sql` + snapshot + `_journal.json` entry (idx 88); renumbered 0082 → 0083 after PR #592 took 0082, then 0083 → 0084 after PR #597 took 0083 on dev — re-verify the next free number at merge time.
3. **Server** (L7–L8): `apps/server/src/api/modules/leave/` (service, repository, mapper, rules, types, permissions, errors, error-map, deps, testing fakes, hono-routes one file per endpoint) + mount in `routes.ts` + server intl locales; RBAC scope in the service; day count imports the attendance R6 resolver (D-LVE-2).
4. **Web** (L10): `apps/web/src/features/leave-module/` + TanStack routes `organization/$orgId/hr/leave/`, `.../hr/leave-types/` (+ detail routes) + en/ar via `sync:i18n`. Ships WITH inspected screenshots from the start (D-LVE-9) — no split, no waiver.
5. **Tests** (L9, L11): routes + integration tests per TEST-PLAN.md; e2e journey spec en + ar RTL with screenshots inspected before the work is called done.
6. **PR** (L12–L14): gate wiring (`canDisable` blockers-as-data) covered by tests; docs updated with evidence per tick; PR `bot-007/hr-leave` → dev, Closes #467; Bot-001 review + merge on 5/5 green (no self-merge).

## Design decisions (grounded, not guessed)

- **D-LVE-1 No delete on `hr_leave_request`.** SPEC §5 lists delete for `hr_leave_request`, but REGISTRY.md §4 (line 53) and NAV.md §2 (line 25) omit it (only list/create/read/update/approve/read_all). Recommended: NO delete; a request is CANCELLED, never hard-deleted. `hr_leave_type` keeps its delete per REGISTRY/NAV. OPEN — for Bot-001 / Khaled.
- **D-LVE-2 R6 resolver import.** Day count (R2/AC5) imports `holiday-resolver.ts` from the attendance module (`workDateInTimezone`, `weekdayOf`, `resolveDayType`, `minutesSinceDateStart`); nobody re-implements it. A holiday wins over a weekly-off day (D-ATT-18).
- **D-LVE-3 Permission vs gate order.** Copy D-EMP-5 from employee: permission check first, then the module gate on writes; reads are not gated. This deviates from security SPEC R2 ("gate before permission"); the deviation is recorded in PROGRESS.md.
- **D-LVE-4 Statutory types DRAFT only.** No statutory figure appears in code or tests as truth; statutory leave types are seeded DRAFT only (D-HR-8) with effective dates, legal references and approval history, until an accountant verifies and Khaled approves.
- **D-LVE-5 Half-day counting.** SPEC §3 lists `half_day` flags but gives no counting rule. RESOLVED by reconciliation 2026-12-03: days are INTEGER HALF-UNITS (1 = half day, 2 = one day; `LEAVE_HALF_UNITS_PER_DAY = 2`), never 0.5 floats. DB stores `numeric(10,2)` days; the server mapper converts. For Bot-001 review.
- **D-LVE-6 Accrual idempotency.** R6/AC4: a re-run for the same employee, leave type and period creates no duplicate ledger rows. Recommended: a unique key on (employee, leave type, accrual period) plus a re-run guard in the job.
- **D-LVE-7 R5 excused leave.** Approved leave marks attendance as excused leave for those dates WITHOUT editing attendance records. Recommended: attendance day-type resolution reads approved leave requests (via the leave service) when resolving a date; no attendance rows are written; `hr.leave.approved` (REGISTRY.md §5) is the reserved event name for when the bus exists.
- **D-LVE-8 REJECTED audit event.** The registry has no `reject` action and no `hr_leave_request.rejected` event, so a REJECTED decision logs `hr_leave_request.updated`; APPROVED logs `hr_leave_request.approved`. Decided by Bot-007 (reconciliation), for Bot-001 review.
- **D-LVE-10 Hand-edited generated files.** Pending, filled by the build (attendance precedent D-ATT-5). Bot-001 runs the generators on fresh dev and confirms no diff; follow-up PR only if a diff appears. (Renumbered from D-LVE-8 by the 2026-12-03 reconciliation.)
- **D-LVE-11 Monthly accrual rate source.** `runLeaveAccrual` is scaffolded in v1 and creates NO rows — no rate exists in the contracts/DB surface. OPEN — for Bot-001 / Khaled.
- **D-LVE-12 "My employee" resolution.** No endpoint resolves the caller to their employee id; balances need a concrete `employeeId` in v1. OPEN — for Bot-001.
- **D-LVE-13 Merged carry-over pair validation.** No error code exists for a merged `CARRY_UP_TO_DAYS`-without-max state; the service merges without refusing. Known limitation in v1. OPEN — for Bot-001 review.
- **D-LVE-9 Screenshots.** Khaled decided 2026-12-03 06:19 Cairo (Decisions log, 23 entries) that UI PRs do not merge without inspected screenshots (en/ar, light/dark, desktop/mobile), no waiver — leave's web UI must ship with inspected screenshots from the start. This agent cannot inspect screenshots; inspection status is recorded honestly in the PR body and must be completed before merge.
- **D-HR-26 Leave liability journal.** Not posted in v1. Report only (module 14). Add a provision journal later if the accountant asks. APPROVED 2026-12-01.

## Tasks

| ID | Task | Done when | Gate |
|---|---|---|---|
| L1 | Contracts: `packages/contracts/src/leave/` (constants, schemas, errors, locales en/ar, index, tests) | Schemas mirror lead shape; statuses DRAFT/PENDING/APPROVED/REJECTED/CANCELLED; `HR_LEAVE_*` codes; en/ar same keys | Contracts tests pass in CI |
| L2 | Registry: `product-modules.ts` remove `hr_leave_request`, `hr_leave_type`, `hr_leave_policy`, `hr_leave_ledger` from `hr_core.plannedModules`; `registry.ts` add MODULES entries (product `hr_leave`, sidebar `/hr/leave`, `/hr/leave-types`, `requiresModuleEnabled: true`; `hr_leave_request` list/create/read/update/approve/read_all, NO delete per D-LVE-1; `hr_leave_type` list/create/read/update/delete; no-sidebar `hr_leave_policy` CRUD, `hr_leave_ledger` adjust) | Entries match REGISTRY.md §4 + NAV.md | catalog.test.ts passes |
| L3 | Role locales: `labels.resources.hr_leave_request/hr_leave_type/hr_leave_policy/hr_leave_ledger`, `labels.actions.approve/read_all` in en.json + ar.json | Same keys en/ar | locale parity test passes |
| L4 | Sidebar permission map: `hrLeave`, `hrLeaveType` | Typecheck passes | — |
| L5 | DB: `packages/db/src/schema/hr/` (hr-leave-types, hr-leave-policies, hr-leave-ledger, hr-leave-requests) + barrel; text + CHECK from contracts consts, never pgEnum; `orgRef()`, `pk()`, `timestamps()` | Schema files follow crm-leads.ts shape | db build in CI |
| L6 | Migration `0084`: SQL + `0084_snapshot.json` + `_journal.json` entry (idx 88), replicating `0081_hr_attendance` format | Journal has no gaps, `when` strictly increasing | migration-journal.test.ts passes |
| L7 | Server: `apps/server/src/api/modules/leave/` (service, repository, mapper, rules, types, permissions, errors, error-map, deps, testing fakes, hono-routes one file per endpoint) + mount in `routes.ts` (`app.route("/leave", …)` in codegen block) + `locales/leave/{en,ar}.json` (errors for all `HR_LEAVE_*` codes) | Every route returns `Result`; org scoping on every query; R1–R6 enforced; R6 resolver imported from attendance (D-LVE-2) | int tests pass in CI |
| L8 | RBAC: registry grants validate; scope applied in service (all / direct reports / own, `read_all` bypass); `approve:hr_leave_request` refuses self-approval | Permission matrix test exists | — |
| L9 | Routes + integration tests: `leave.routes.int.test.ts` covering every route + every reachable error code, tenant isolation (H14), scope tests, feature switch on/off, dependency enforcement | All describes green in CI | CI int tests pass |
| L10 | Web: `apps/web/src/features/leave-module/` (api, lib, forms, list, details, components) + TanStack routes `organization/$orgId/hr/leave/`, `.../hr/leave-types/` (+ detail routes) + en/ar via `sync:i18n` | Pure views, containers build copy, only `leave-api.ts` knows `@/api`; request form with live balance + day count, my leave page, approvals inbox, team calendar, balance statement | typecheck + lint pass |
| L11 | E2E: journey spec (en + ar RTL) — request → approve → balance statement; overlap refused; self-approval refused; Arabic RTL; viewer scope note; narrow / Arabic RTL / dark axe checks; screenshots INSPECTED before merge (D-LVE-9) | Spec exists; CI runs it; screenshots inspected | CI Web e2e passes |
| L12 | Gate wiring: `canDisable(orgId)` blockers-as-data (unresolved drafts, pending approvals, dependent modules on — `hr_payroll`); writes refuse with stable module-off code while off | Covered by tests | — |
| L13 | Docs: module `PROGRESS.md` + `TEST-PLAN.md` (from `docs/templates/`), `IMPLEMENTATION-PLAN.md` (this file); update `docs/modules/hr/PROGRESS.md` (attendance merged, leave in progress, evidence per tick) | PROGRESS updated with evidence | — |
| L14 | PR: `bot-007/hr-leave` → dev, Closes #467; comment on #467 with head SHA, files, CI status; Bot-001 review + merge on 5/5 green (no self-merge) | PR open, CI 5/5 green | Merge by Bot-001 |

## Out of scope

Other modules' tables and services (payroll #469, self-service #472); employee rows themselves (only soft references to them); statutory figures as active data; payout of unused leave at termination (module 09 uses leave balances); leave liability journal posting (D-HR-26: report only in v1); tax logic (payroll #469, blocked D-15/D-18); attachments (document panels hidden until that module exists — SPEC §6: `requires_attachment` is data only, no bytes stored in HR tables); quota calls (HR has no documents; reserved only).

## Open questions (for the PR / #479, with recommended answers)

1. `delete:hr_leave_request` (D-LVE-1). Recommended: NO delete, CANCELLED only.
2. Half-day counting (D-LVE-5). RESOLVED: integer half-units (1 = half day, 2 = one day), never 0.5 floats.
3. Accrual idempotency mechanism (D-LVE-6). Recommended: unique key on (employee, leave type, period) plus a re-run guard.
4. R5 excused-leave mechanism (D-LVE-7). Recommended: attendance reads approved leave via the leave service at resolve time; no attendance rows written.
5. Hand-edited generated files (D-LVE-10, renumbered from D-LVE-8). Recommended: Bot-001 runs the generators on fresh dev; follow-up PR only if a diff appears.
7. Monthly accrual rate source (D-LVE-11). Recommended: Khaled / Bot-001 decide the rate source before accrual writes real rows.
8. "My employee" resolution (D-LVE-12). Recommended: a `GET …/hr/employees/me` endpoint or an `employeeId=me` convention, in a follow-up.
9. Merged carry-over pair validation (D-LVE-13). Recommended: add a validation code if the pair must be refused; v1 accepts the merged state.
6. E2E screenshots: this agent has no live-browser access, so screenshots cannot be inspected here; CI runs the e2e spec. Recommended: Bot-001 / Khaled inspect on review before merge (D-LVE-9).
7. HTTP coverage gaps: pending — filled by the build; approve happy paths and scoped-grant codes are expected to need a second org member / scoped grants (#464 fixture). Recommended: cover in #464, not this PR.
8. Audit event names for a REJECTED decision and for the ledger `adjust` action are not listed in REGISTRY.md §4 (only `approved` is named for `hr_leave_request`). Recommended: the build records the chosen names in PROGRESS before coding them.
