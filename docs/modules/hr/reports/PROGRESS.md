# PROGRESS — HR reports (HR 14)

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) |
| Last updated | 2026-12-11 |
| Current phase | R2 web + e2e staged (reports hub, route, dashboard HR cards, e2e journeys); R1 + R2 server core on branch; routes/int tests are the following stage |
| Tasks done | R1 + R2 server core on branch; R2 web staged; R2 e2e staged; R2 routes/int tests and R3 PR/CI/review not started |
| Gates passed | Gate verified (below); no CI or screenshot evidence yet |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Gate
- D-HR-23 (first reports: headcount, absence, leave liability) and D-HR-2..27 are APPROVED 2026-12-01 in `docs/modules/hr/DECISIONS.md`; the SPEC header/§9 "proposed" wording is stale and is not re-asked.
- Hard dependency employee (`hr_core`) merged; Phase 3 predecessors #472 recruitment, #473 onboarding, #474 performance and #475 training are merged (training PR #1363, merge commit `eec22159` = dev head at branch creation).
- Payroll (#469) is not merged (blocked by D-18), so payroll cost is a gated shell in this PR (D-REP-1/4); no salary figures are invented and no statutory figure is activated.
- Branch `bot-007/hr-reports` off dev `eec22159927444da4e1cb6c017d61cc13fcfb0fb`. Starting comment #476 7621801309; design package #476 7621925890 (D-REP-1..16 defaults, building unless rotation objects).

## Next action
> **R2 routes + int tests** — `hono-routes/` (one file per endpoint, fixed operationIds getHrReportCatalog, getHrHeadcountReport, getHrTurnoverReport, getHrAbsenceReport, getHrLeaveLiabilityReport, getHrPayrollCostReport, getHrCertificatesReport, captureHrReportSnapshot, listHrReportSnapshots, exportHrReport), the `reportsRoutes` barrel export + routes.ts codegen import/mount, `reports.int.test.ts`, and routeTree regeneration (agent-001/010), per [`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md). R2 web and e2e are staged only: no repo tests, typecheck, CI or screenshots have run for them yet, and the e2e journeys are written, not executed.

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| R1 | Contracts, registry, dashboard contracts, schema, docs | contracts + wiring + registry + widgets + 2-table schema/migration + docs | locale parity, SQL ↔ snapshot cross-check, journal diff only the new entry | [~] staged, script-verified only |
| R2 | Server, web, dashboard handlers/cards, e2e | server core + routes + int tests, web feature + route, widget handlers/cards, e2e journeys | int + e2e green on exact head, inspected en/ar screenshots | [~] server core on branch; web + e2e staged; routes/int not started |
| R3 | PR, CI, review, merge | PR to dev, CI green, independent review record, merge by agent-001, evidence line on #476 | definition of done | [ ] not started |

## Tasks
### R1 — Contracts, registry, schema, migration
| ID | Task | Done when | Status |
|---|---|---|---|
| R1-1 | Contracts `packages/contracts/src/reports/` | constants (6 report keys, bounds, statuses), 13 `HR_REPORT_*` error codes, schemas for catalog, each report, snapshot capture/list and export param/query, locales en/ar + parity/error tests | [~] staged |
| R1-2 | Contracts wiring | `src/index.ts` export, `package.json` `./reports` export | [~] staged |
| R1-3 | Registry | `hr_report` entry (product `hr_reports`, sidebar hr/chart-column/`/hr/reports`, `requiresModuleEnabled`, per-report read actions + create/export/read_sensitive), `plannedModules` removed, soft dependencies hr_attendance/hr_leave/hr_training with reasons, modes `people.reports`, app-catalog destination, role labels en/ar, sidebar permission map `hrReport` | [~] staged |
| R1-4 | Dashboard contracts | widget ids `hr_headcount`/`hr_absence`/`hr_leave_liability`, KPI entries (product `hr_reports`, plain read + matching per-report key), dashboard locales en/ar, app-catalog widget details | [~] staged |
| R1-5 | DB schema + migration | `hr_report_snapshots` + `hr_report_snapshot_entries`, schema index + relations, migration 0114 (PROVISIONAL — agent-001 allocates at merge) + snapshot transform + journal idx 114 | [~] staged |
| R1-6 | Docs | this file, TEST-PLAN, IMPLEMENTATION-PLAN; HR PROGRESS/REGISTRY/NAV/CHANGELOG updated | [~] staged |

### R2 — Server core (on branch; routes/int tests follow)
| ID | Task | Done when | Status |
|---|---|---|---|
| R2-S1 | Reports module core | types/ports, permissions, pure rules, service (catalog, headcount, turnover, absence, leave liability, payroll-cost gated shell, certificates, snapshot capture/list, CSV export data, dashboard widget data), snapshot repository (own tables only), canDisable + module facts, deps, testing fakes, errors/error-map, barrel without a placeholder routes export | [~] staged |
| R2-S2 | Owning-repository aggregates | employee headcount/movement/turnover/summaries/direct-reports, org-structure department/branch labels, attendance absence inputs, leave approved ranges + grouped liability balances (computeBalance semantics), training slim expiring list; reports never queries foreign tables (AC4) and never calls permission-checked owning list services | [~] staged |
| R2-S3 | Gate/facts/classification/dashboard | module-gate `reports: ["hr_reports"]`, MODULE_FACTS `hr_reports`, module-deps DIR_PRODUCT_OVERRIDES `reports`, dashboard `dashboard.hr.ts` handlers + deps wiring (exact widget data shapes, envelope scope partial when narrowed, source-off failure distinct from zero) | [~] staged |
| R2-S4 | Server intl + test support | `intl/locales/reports/{en,ar}.json` for all 13 error codes (generated i18next.ts/.d.ts untouched, D-PERF-15); `enableHrReports`/`disableHrReports` factories + enable-hr-modules entry | [~] staged |
| R2-S5 | Unit/spec tests | `reports.rules.spec.ts` + `reports.service.spec.ts` over fakes, written not executed | [~] staged |

### R2 — Web (staged)
| ID | Task | Done when | Status |
|---|---|---|---|
| R2-W1 | Web feature `reports-module` | catalog-driven selector (locked/unavailable from catalog), period/as-of/department/HR-branch filters (org-structure options endpoints) + certificates withinDays, table/chart toggle with accessible bars, summary, empty/loading/error/unavailable/locked states, snapshot capture/list, CSV export download with refusal surfaced, cosmetic permission abilities, en/ar `reports` namespace, RTL logical utilities, keyboard operable, dark/light semantic tokens | [~] staged |
| R2-W2 | Generated-client stand-in + route + i18n | `apps/web/src/api/model/reports.ts` (NOTE header, 10 fixed operationIds), thin route `/organization/$orgId/hr/reports/`, `reports` namespace in web i18n resources/ns list; routeTree NOT staged (generator, agent-001/010) | [~] staged |
| R2-W3 | Dashboard HR cards | `hr_headcount`/`hr_absence`/`hr_leave_liability` data schemas, HR KPI card distinguishing loading/failure/real zero + partial scope, dashboard-page classification + icons | [~] staged |

### R2 — E2E (staged; written, not executed)
| ID | Task | Done when | Status |
|---|---|---|---|
| R2-E1 | E2E journeys `apps/web/e2e/specs/hr-reports.e2e.ts` | AC1 catalog/headcount movement/snapshot past month end/filters/chart/CSV export, report set (turnover, absence/lateness, leave liability days, certificates expiring + mandatory gap), AC2 payroll locked without sensitive leg and source-unavailable with it (no figures), AC3 widgets value/real-zero/failure (partial scope not seedable until #464), module gate off/on, Viewer plain-read locked hub, scope-404 `test.fixme` naming #464; en + ar screenshot pair per criterion via testInfo attach, named `reports-<criterion>-<org>-<language>-light-desktop` | [~] staged |
| R2-E2 | E2E wiring | `enableHrReports` in `apps/web/e2e/support/hr-modules.ts` (hr_core + hr_attendance + hr_leave + hr_training + hr_reports via the guarded server script), e2e shard-plan placeholder 33.0, `NOT_CAPTURED` exemption for `/organization/$orgId/hr/reports` with the journey-screenshot reason | [~] staged |

## Decision log
D-REP-1..16 are proposals implemented as defaults pending rotation review (design package #476 comment 7621925890), same precedent as D-REC/D-ONB/D-PERF/D-TRN.

| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| D-REP-1 | Ship the six SPEC §5 keys; headcount/turnover/absence/leave-liability/certificates return data, `payroll_cost` is a gated shell until #469 (permission checks first, then `HR_REPORT_SOURCE_UNAVAILABLE`) | proposal, building | — |
| D-REP-2 | `hr_report_snapshots` + entries (employee/department/branch/manager/status, no sensitive fields); manual capture creates a new version; past month-end reads the latest version; history never blocks disabling | proposal, building | — |
| D-REP-3 | Registry `hr_report`: plain `read` (hub/sidebar, no data), per-report `read_*`, `create` (snapshot capture), `export`, interim `read_sensitive`; hyphenated keys; Viewer keeps plain read only | proposal, building | — |
| D-REP-4 | Payroll cost needs `read_payroll_cost:hr-report` AND `read_sensitive:hr-report` until payroll lands, when the sensitive leg moves to payroll's own key (AC2) | proposal, building | — |
| D-REP-5 | Scope own/direct-reports/all applied in the service to every aggregate and snapshot entry; live resolver defaults to all pending #464, own/direct legs fake-covered, e2e scope-404 `test.fixme` naming #464 | proposal, building | — |
| D-REP-6 | AC4 via narrow ports; port implementations use owning-module repositories, adding small read-only aggregate methods there; no permission-checked owning list services for aggregation | proposal, building | — |
| D-REP-7 | Soft dependencies hr_attendance/hr_leave/hr_training encoded with reasons; catalog marks a report unavailable when its source is off, endpoint refuses `HR_REPORT_SOURCE_MODULE_DISABLED`; headcount/turnover use hr_core | proposal, building | — |
| D-REP-8 | Headcount counted statuses ACTIVE/ON_LEAVE/SUSPENDED; movement by hire/termination date; filters period/as-of, department, HR branch (work unit, not operational branch), status breakdown | proposal, building | — |
| D-REP-9 | Turnover = terminations / average opening-closing counted headcount, exact basis points + numerator/denominator; zero denominator returns null rate | proposal, building | — |
| D-REP-10 | Absence: expected employee-days from shift assignments on working days excluding active-calendar holidays; absent = no record and no approved leave; approved-leave days separate; lateness aggregates `late_minutes > 0`; absence period ≤ 92 days | proposal, building | — |
| D-REP-11 | Leave liability: positive balances only, by leave type and department, exact days/half-units from the ledger; no money, no journal (D-HR-26) | proposal, building | — |
| D-REP-12 | Certificates: training org-timezone boundary rule; mandatory gap denominator is active employees; report permission only | proposal, building | — |
| D-REP-13 | Widgets `hr_headcount`, `hr_absence`, `hr_leave_liability` (KPI, product `hr_reports`, plain read + matching per-report key); loading/failure/real-zero distinct (AC3); scope-narrowed data reports partial scope; no money widget | proposal, building | — |
| D-REP-14 | Route gate `reports: ["hr_reports"]`; while off, sidebar/destination/widgets disappear and report routes refuse; `canDisableReports` always allows, registered in `MODULE_FACTS` | proposal, building | — |
| D-REP-15 | Export: `export:hr-report` + matching per-report permission, CSV of the same bounded rows, no sensitive fields, event `hr_report.exported`; capture logs `hr_report.snapshot_captured`; data-exchange descriptor is a named follow-up | proposal, building | — |
| D-REP-16 | Bounds: period ≤ 366 days (absence 92), page size ≤ 100, org-timezone business dates, money absent in v1 | proposal, building | — |

## Deviations
- Leave days travel as exact `halfUnits` integers (days = halfUnits / 2), the leave ledger's own unit; no day float and no money conversion in v1.
- Turnover denominator travels as `denominatorHalfUnits` (opening + closing) so the average stays exact; basis points are rounded by the server stage, null on a zero denominator.
- Snapshot capture freezes the counted set at capture time under the requested month; capture belongs at month end. An explicit capture always writes the next version; a concurrent capture losing the (org, month, version) unique race returns the winner's latest version instead of a duplicate. Past month-end headcount with no snapshot refuses HR_REPORT_SNAPSHOT_NOT_FOUND rather than reconstructing history.
- Headcount as-of: today answers live; a past month end answers from its snapshot; a past non-month-end or future as-of is HR_REPORT_INVALID_PERIOD.
- Dashboard widget data shapes are fixed exactly (hr_headcount {total,hires,terminations,netMovement,asOf}; hr_absence {absentDays,expectedEmployeeDays,absenceBasisPoints,lateCount,from,to}; hr_leave_liability {employeeCount,totalHalfUnits}); scope narrowing rides on the envelope scope "partial".
- Migration number 0114 is provisional: agent-001 allocates at merge off the live journal (dev ends 0113); the snapshot is Python-transformed from the 0113 snapshot and flagged for verification, with the #1370 checklist constraint drift (120 → 150) kept out (120 retained as in 0113).

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-11 | R1 staging | staged-text verification script (JSON validity, en/ar locale parity + error coverage, schema/migration/snapshot/journal consistency, registry/mode/app-catalog/sidebar/role-label completeness) | staged only — see PR/issue evidence for the run; repo tests, CI and screenshots have NOT run for R1 |
| 2026-12-11 | R2 server-core staging | staged-text verification script (inventory, no foreign-table imports in the reports service, permission/error/locale coverage, gate/facts/classification/dashboard wiring) | staged only — repo tests, typecheck, CI and screenshots have NOT run for the server core; spec tests are written, not executed |
| 2026-12-11 | R2 web staging | staged-text verification script (inventory, operationIds, permission keys, locale wiring, widget ids, no routeTree, hygiene) | staged only — repo tests, typecheck, CI, routeTree regeneration and screenshots have NOT run for R2 web |
| 2026-12-11 | R2 e2e staging | staged-text verification script (inventory, AC-to-test/screenshot mapping, #464 fixme, shard/capture entries, no routeTree, hygiene) | staged only — e2e journeys are written, not executed; CI and screenshots have NOT run for R2 e2e |
