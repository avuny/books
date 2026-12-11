# PROGRESS — HR reports (HR 14)

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) |
| Last updated | 2026-12-11 |
| Current phase | R1 + R2 all stages on branch (contracts/schema, server core, 10 routes + 35 int tests, web hub + dashboard cards, e2e journeys); dev integration + migration renumber to provisional 0115 staged; routeTree/PR/CI next |
| Tasks done | R1 + R2 server core, routes/int tests, web and e2e on branch; R3 routeTree regeneration, PR, CI, screenshots and review not started |
| Gates passed | Gate verified (below); no CI or screenshot evidence yet |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Gate
- D-HR-23 (first reports: headcount, absence, leave liability) and D-HR-2..27 are APPROVED 2026-12-01 in `docs/modules/hr/DECISIONS.md`; the SPEC header/§9 "proposed" wording is stale and is not re-asked.
- Hard dependency employee (`hr_core`) merged; Phase 3 predecessors #472 recruitment, #473 onboarding, #474 performance and #475 training are merged (training PR #1363, merge commit `eec22159` = dev head at branch creation).
- Payroll (#469) is not merged (blocked by D-18), so payroll cost is a gated shell in this PR (D-REP-1/4); no salary figures are invented and no statutory figure is activated.
- Branch `bot-007/hr-reports` off dev `eec22159927444da4e1cb6c017d61cc13fcfb0fb`, head `42d7ef51e94b894d6cb32d002d8cb06837b77254`. Starting comment #476 7621801309; design package #476 7621925890 (D-REP-1..16 defaults, building unless rotation objects).
- Dev integration 2026-12-11: dev moved to `10fcc091bb370de350f1ed1fb38f57d5ebff0647` (pos-sale docs `64bd5b47`; #1370 checklist-template name-limit fix `10fcc091` adding migration `0114_checklist_template_name_limit` + snapshot + journal). The provisional reports migration 0114 collided, so it is renumbered to provisional **0115** (`0115_hr_reports`, journal idx 115, snapshot transformed from dev's 0114 snapshot, checklist name checks at 150 retained). Semantic-compatibility check: the two dev commits touch only `CHANGELOG.md`, the onboarding int test, `pos-sale.tax-status.ts` and the 0114 migration/snapshot/journal; #476 touches none of the onboarding/pos-sale files (dev versions taken verbatim) and the reports tables are new with no reference to checklist templates, so the only shared surfaces are the changelog, journal and migration number, all reconciled in this integration. No automatic rebase was needed beyond this recorded check.

## Next action
> **R3 — routeTree, PR, CI, review** — regenerate `routeTree.gen.ts` (agent-001/010, never hand-edited), open the PR to dev (Closes #476) on the integrated head, CI green on the exact head, inspected en/ar screenshots (one per acceptance criterion), independent rotation review record naming the head, merge by agent-001, evidence line on #476, per [`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md). All R1/R2 stages are on the branch but script-verified only: no repo tests, typecheck, CI or screenshots have run yet, and the int tests (35, fake-backed) and e2e journeys are written, not executed.

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| R1 | Contracts, registry, dashboard contracts, schema, docs | contracts + wiring + registry + widgets + 2-table schema/migration + docs | locale parity, SQL ↔ snapshot cross-check, journal diff only the new entry | [~] on branch, script-verified only; migration renumbered to provisional 0115 in the dev integration |
| R2 | Server, web, dashboard handlers/cards, e2e | server core + routes + int tests, web feature + route, widget handlers/cards, e2e journeys | int + e2e green on exact head, inspected en/ar screenshots | [~] server core, routes + 35 int tests, web and e2e all on branch, written not executed |
| R3 | PR, CI, review, merge | routeTree regeneration, PR to dev, CI green, inspected screenshots, independent review record, merge by agent-001, evidence line on #476 | definition of done | [ ] next — not started |

## Tasks
### R1 — Contracts, registry, schema, migration
| ID | Task | Done when | Status |
|---|---|---|---|
| R1-1 | Contracts `packages/contracts/src/reports/` | constants (6 report keys, bounds, statuses), 13 `HR_REPORT_*` error codes, schemas for catalog, each report, snapshot capture/list and export param/query, locales en/ar + parity/error tests | [~] on branch |
| R1-2 | Contracts wiring | `src/index.ts` export, `package.json` `./reports` export | [~] on branch |
| R1-3 | Registry | `hr_report` entry (product `hr_reports`, sidebar hr/chart-column/`/hr/reports`, `requiresModuleEnabled`, per-report read actions + create/export/read_sensitive), `plannedModules` removed, soft dependencies hr_attendance/hr_leave/hr_training with reasons, modes `people.reports`, app-catalog destination, role labels en/ar, sidebar permission map `hrReport` | [~] on branch |
| R1-4 | Dashboard contracts | widget ids `hr_headcount`/`hr_absence`/`hr_leave_liability`, KPI entries (product `hr_reports`, plain read + matching per-report key), dashboard locales en/ar, app-catalog widget details | [~] on branch |
| R1-5 | DB schema + migration | `hr_report_snapshots` + `hr_report_snapshot_entries`, schema index + relations, migration 0115 (PROVISIONAL — agent-001 allocates at merge; renumbered from 0114 after #1370 took it on dev) + snapshot transform from dev's 0114 snapshot + journal idx 115 | [~] on branch; renumber staged in the dev integration |
| R1-6 | Docs | this file, TEST-PLAN, IMPLEMENTATION-PLAN; HR PROGRESS/REGISTRY/NAV/CHANGELOG updated | [~] on branch |

### R2 — Server core + routes/int tests (on branch)
| ID | Task | Done when | Status |
|---|---|---|---|
| R2-S1 | Reports module core | types/ports, permissions, pure rules, service (catalog, headcount, turnover, absence, leave liability, payroll-cost gated shell, certificates, snapshot capture/list, CSV export data, dashboard widget data), snapshot repository (own tables only), canDisable + module facts, deps, testing fakes, errors/error-map, barrel without a placeholder routes export | [~] on branch |
| R2-S2 | Owning-repository aggregates | employee headcount/movement/turnover/summaries/direct-reports, org-structure department/branch labels, attendance absence inputs, leave approved ranges + grouped liability balances (computeBalance semantics), training slim expiring list; reports never queries foreign tables (AC4) and never calls permission-checked owning list services | [~] on branch |
| R2-S3 | Gate/facts/classification/dashboard | module-gate `reports: ["hr_reports"]`, MODULE_FACTS `hr_reports`, module-deps DIR_PRODUCT_OVERRIDES `reports`, dashboard `dashboard.hr.ts` handlers + deps wiring (exact widget data shapes, envelope scope partial when narrowed, source-off failure distinct from zero) | [~] on branch |
| R2-S4 | Server intl + test support | `intl/locales/reports/{en,ar}.json` for all 13 error codes (generated i18next.ts/.d.ts untouched, D-PERF-15); `enableHrReports`/`disableHrReports` factories + enable-hr-modules entry | [~] on branch |
| R2-S5 | Unit/spec tests | `reports.rules.spec.ts` + `reports.service.spec.ts` over fakes, written not executed | [~] on branch |
| R2-S6 | Routes | `hono-routes/` one file per endpoint (10: catalog, headcount, turnover, absence, leave-liability, payroll-cost, certificates, snapshots/capture, snapshots, export/{reportKey}) with the fixed operationIds (getHrReportCatalog, getHrHeadcountReport, getHrTurnoverReport, getHrAbsenceReport, getHrLeaveLiabilityReport, getHrPayrollCostReport, getHrCertificatesReport, captureHrReportSnapshot, listHrReportSnapshots, exportHrReport), contracts schemas, per-endpoint errorMap/responses for every reachable code, `createReportsRoutes`/`reportsRoutes` barrel export and the routes.ts codegen-region import + `app.route("/reports", reportsRoutes)` mount; export success is `text/csv` with attachment disposition and refusals keep the JSON error envelope; payroll-cost documents both permission legs plus the 503 source-unavailable refusal | [~] on branch |
| R2-S7 | Integration tests | `reports.int.test.ts` fake-backed (no DB), 35 tests: every route success, per-report permission denials, payroll both legs + 503, source-module disabled, hr_reports off, scope own/direct-reports/all, period bounds, snapshot capture/list + past month-end read + not-found, export CSV + export permission + payroll sensitive leg, certificates withinDays, absence derivation, leave-liability halfUnits, turnover null denominator, catalog permitted flags, dashboard widget handler shapes/partial scope, canDisable, snapshot org isolation; int-shard-plan entry at the 10.2 placeholder | [~] on branch, written not executed |

### R2 — Web (on branch)
| ID | Task | Done when | Status |
|---|---|---|---|
| R2-W1 | Web feature `reports-module` | catalog-driven selector (locked/unavailable from catalog), period/as-of/department/HR-branch filters (org-structure options endpoints) + certificates withinDays, table/chart toggle with accessible bars, summary, empty/loading/error/unavailable/locked states, snapshot capture/list, CSV export download with refusal surfaced, cosmetic permission abilities, en/ar `reports` namespace, RTL logical utilities, keyboard operable, dark/light semantic tokens | [~] on branch |
| R2-W2 | Generated-client stand-in + route + i18n | `apps/web/src/api/model/reports.ts` (NOTE header, 10 fixed operationIds), thin route `/organization/$orgId/hr/reports/`, `reports` namespace in web i18n resources/ns list; routeTree NOT staged (generator, agent-001/010) | [~] on branch |
| R2-W3 | Dashboard HR cards | `hr_headcount`/`hr_absence`/`hr_leave_liability` data schemas, HR KPI card distinguishing loading/failure/real zero + partial scope, dashboard-page classification + icons | [~] on branch |

### R2 — E2E (on branch; written, not executed)
| ID | Task | Done when | Status |
|---|---|---|---|
| R2-E1 | E2E journeys `apps/web/e2e/specs/hr-reports.e2e.ts` | AC1 catalog/headcount movement/snapshot past month end/filters/chart/CSV export, report set (turnover, absence/lateness, leave liability days, certificates expiring + mandatory gap), AC2 payroll locked without sensitive leg and source-unavailable with it (no figures), AC3 widgets value/real-zero/failure (partial scope not seedable until #464), module gate off/on, Viewer plain-read locked hub, scope-404 `test.fixme` naming #464; en + ar screenshot pair per criterion via testInfo attach, named `reports-<criterion>-<org>-<language>-light-desktop` | [~] on branch |
| R2-E2 | E2E wiring | `enableHrReports` in `apps/web/e2e/support/hr-modules.ts` (hr_core + hr_attendance + hr_leave + hr_training + hr_reports via the guarded server script), e2e shard-plan placeholder 33.0, `NOT_CAPTURED` exemption for `/organization/$orgId/hr/reports` with the journey-screenshot reason | [~] on branch |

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
| D-REP-7 | Soft dependencies hr_attendance/hr_leave/hr_training encoded with reasons; catalog marks a report unavailable when any of its source inputs is off (absence: hr_attendance + hr_leave, `REPORT_ADDITIONAL_SOURCE_MODULES`), endpoint refuses `HR_REPORT_SOURCE_MODULE_DISABLED`; headcount/turnover use hr_core | proposal, building | — |
| D-REP-8 | Headcount counted statuses ACTIVE/ON_LEAVE/SUSPENDED; movement by hire/termination date; filters period/as-of, department, HR branch (work unit, not operational branch), status breakdown | proposal, building | — |
| D-REP-9 | Turnover = terminations / average opening-closing counted headcount, exact basis points + numerator/denominator; zero denominator returns null rate | proposal, building | — |
| D-REP-10 | Absence: expected employee-days from shift assignments on working days excluding active-calendar holidays; absent = no record and no approved leave; approved-leave days separate; lateness aggregates `late_minutes > 0`; absence period ≤ 92 days | proposal, building | — |
| D-REP-11 | Leave liability: positive balances only, by leave type and department, exact days/half-units from the ledger; no money, no journal (D-HR-26) | proposal, building | — |
| D-REP-12 | Certificates: training org-timezone boundary rule; mandatory gap denominator is active employees; report permission only | proposal, building | — |
| D-REP-13 | Widgets `hr_headcount`, `hr_absence`, `hr_leave_liability` (KPI, product `hr_reports`, plain read + matching per-report key, source module in the registry `requires`); loading/failure/real-zero distinct (AC3) and a source-off widget is omitted from the layout, never a perpetual error card (CI fix round 2; hr_absence requires hr_attendance + hr_leave and handler refusals translate to dashboard codes, CI fix round 3); scope-narrowed data reports partial scope; no money widget | proposal, building | — |
| D-REP-14 | Route gate `reports: ["hr_reports"]`; while off, sidebar/destination/widgets disappear and report routes refuse; `canDisableReports` always allows, registered in `MODULE_FACTS` | proposal, building | — |
| D-REP-15 | Export: `export:hr-report` + matching per-report permission, CSV of the same bounded rows, no sensitive fields, event `hr_report.exported`; capture logs `hr_report.snapshot_captured`; data-exchange descriptor is a named follow-up | proposal, building | — |
| D-REP-16 | Bounds: period ≤ 366 days (absence 92), page size ≤ 100, org-timezone business dates, money absent in v1 | proposal, building | — |

## Deviations
- Leave days travel as exact `halfUnits` integers (days = halfUnits / 2), the leave ledger's own unit; no day float and no money conversion in v1.
- Turnover denominator travels as `denominatorHalfUnits` (opening + closing) so the average stays exact; basis points are rounded by the server stage, null on a zero denominator.
- Snapshot capture freezes the counted set at capture time under the requested month; capture belongs at month end. An explicit capture always writes the next version; a concurrent capture losing the (org, month, version) unique race returns the winner's latest version instead of a duplicate. Past month-end headcount with no snapshot refuses HR_REPORT_SNAPSHOT_NOT_FOUND rather than reconstructing history.
- Headcount as-of: today answers live; a past month end answers from its snapshot; a past non-month-end or future as-of is HR_REPORT_INVALID_PERIOD.
- Dashboard widget data shapes are fixed exactly (hr_headcount {total,hires,terminations,netMovement,asOf}; hr_absence {absentDays,expectedEmployeeDays,absenceBasisPoints,lateCount,from,to}; hr_leave_liability {employeeCount,totalHalfUnits}); scope narrowing rides on the envelope scope "partial".
- Migration number 0115 is provisional: agent-001 allocates at merge off the live journal. It was staged as 0114 off dev `eec22159`, but dev then landed `0114_checklist_template_name_limit` (#1370, dev `10fcc091`), so the reports migration is renumbered to 0115 with the SQL unchanged, journal idx 115 appended after dev's idx 114 (no existing entry changed), and the snapshot Python-transformed from dev's 0114 snapshot (252 → 254 tables, only the two reports tables added, checklist name checks at 150 retained as in dev) and flagged for verification. Semantic-compatibility check recorded in the Gate section above: shared surfaces were only the changelog, journal and migration number.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-11 | R1 staging | staged-text verification script (JSON validity, en/ar locale parity + error coverage, schema/migration/snapshot/journal consistency, registry/mode/app-catalog/sidebar/role-label completeness) | staged only — see PR/issue evidence for the run; repo tests, CI and screenshots have NOT run for R1 |
| 2026-12-11 | R2 server-core staging | staged-text verification script (inventory, no foreign-table imports in the reports service, permission/error/locale coverage, gate/facts/classification/dashboard wiring) | staged only — repo tests, typecheck, CI and screenshots have NOT run for the server core; spec tests are written, not executed |
| 2026-12-11 | R2 web staging | staged-text verification script (inventory, operationIds, permission keys, locale wiring, widget ids, no routeTree, hygiene) | staged only — repo tests, typecheck, CI, routeTree regeneration and screenshots have NOT run for R2 web |
| 2026-12-11 | R2 routes/int staging | staged-text verification script (route inventory, exact operationIds/paths, reachable error codes in responses + errorMap, routes.ts mount, int-shard entry, docs/hygiene) | staged only — repo tests, typecheck, CI and screenshots have NOT run for the routes; `reports.int.test.ts` (35 tests) is written, not executed |
| 2026-12-11 | Dev integration + docs reconciliation | staged-text verification script (snapshot diff vs dev 0114: only id/prevId + 2 reports tables, checklist checks 150; journal tail idx 114 → 115 with no existing entry changed; migration SQL unchanged; deletions list; docs carry routes/int + e2e + web rows) | staged only — repo tests, typecheck, CI, routeTree regeneration and screenshots have NOT run |
| 2026-12-11 | R2 e2e staging | staged-text verification script (inventory, AC-to-test/screenshot mapping, #464 fixme, shard/capture entries, no routeTree, hygiene) | staged only — e2e journeys are written, not executed; CI and screenshots have NOT run for R2 e2e |
| 2026-12-11 | CI fix round 2 staging (head 76b565ff, e2e shards 2+4) | staged-text verification script (inventory, requires/source mapping, DRAFT movement exclusion, catalog sensitive leg, envelope error-code shapes, e2e journey assertions, no routeTree, hygiene) | staged only — CI is the executor; routeTree regeneration still requested separately |
| 2026-12-11 | CI fix round 3 staging (head 327e6a3f, e2e shard 2 job 150082931409) | staged-text verification script (answeredFrom casing vs contracts, exact-dt summary + Scope label, AxiosError code extraction order, absence two-source gate/catalog/widget requires + dashboard-code translation, e2e source-off omission, locale parity, no routeTree, hygiene) | staged only — CI is the executor |
