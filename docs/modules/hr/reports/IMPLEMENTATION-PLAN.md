# HR 14 Reports — Implementation Plan

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) |
| Issue | #476 |
| Owner | Avuny-Bot-007 (HR owner, D-14) |
| Product module | `hr_reports` (dependsOn `hr_core`; soft hr_attendance, hr_leave, hr_training) |
| Branch | `bot-007/hr-reports` off dev `eec22159`, head `c8daa806`, PR #1374; dev integration 2 to `8044676` staged (migration renumbered to provisional 0116) |

## 0. Reading order and authority
AGENTS.md, `docs/modules/hr/SPEC.md` (H1–H14), `docs/modules/hr/reports/SPEC.md`,
`docs/modules/hr/DECISIONS.md` (D-HR-23 first reports APPROVED 2026-12-01),
`NAV.md` / `REGISTRY.md`, then this plan and [`PROGRESS.md`](./PROGRESS.md).
The SPEC is thin (no per-report definitions, widget set or snapshot
model), so D-REP-1..16 in PROGRESS.md are proposals implemented as
defaults pending rotation review (design package #476 comment
7621925890), same precedent as D-REC/D-ONB/D-PERF/D-TRN.

## 1. Existing implementation and prerequisites
- Employee (`hr_core`), attendance, leave and training/certifications
  merged; dashboard widget registry exists on dev.
- Sequence: #472 recruitment, #473 onboarding, #474 performance and
  #475 training (PR #1363) merged; reports (#476) is the last Phase 3
  module.
- Payroll (#469) is not merged (D-18), so payroll cost ships as a
  gated shell: permission checks first (AC2), then
  `HR_REPORT_SOURCE_UNAVAILABLE`; no figures are invented.
- Template: the merged training module — contracts shape, registry
  wiring, schema/migration/snapshot method, server ports, web feature,
  e2e gate journey.

## 2. Scope and boundaries
### In scope
Reports hub with the six SPEC §5 keys (headcount with movement,
turnover, absence/lateness, leave liability, payroll cost shell,
certificates expiring + mandatory-training gap), month-end headcount
snapshots, CSV export, three dashboard KPI widgets, en/ar copy.
### Out of scope
Free-form report builder and predictive analytics (SPEC §1); money
valuation of leave liability and any journal (D-HR-26, D-REP-11);
payroll-cost figures until #469; data-exchange descriptor integration
(named follow-up, D-REP-15); any statutory figure as active data.
### Domain ownership
Reports owns only `hr_report_snapshots` and
`hr_report_snapshot_entries`. It reads every other domain through
narrow ports over owning-module repositories (AC4, D-REP-6), never
another module's tables and never permission-checked owning list
services. Employee/department/branch/manager references in snapshot
entries are soft uuids (no FK except `org_id`). Branch always means
the HR work unit, never an operational branch (OD-3). Nothing posts
to accounting.

## 3. Open decisions and risks
D-REP-1..16 (PROGRESS.md decision log). Questions for rotation with
defaults implemented: the six-key report set, snapshot model,
per-report permission shape, interim payroll sensitive leg, absence
derivation, widget set. Risks: migration number provisional
(agent-001 allocates at merge; staged as 0114, renumbered to 0115
after #1370 landed `0114_checklist_template_name_limit` on dev
`10fcc091`, then renumbered to 0116 after #997 landed
`0115_email_delivery_event_recipient_fk` on dev `8044676` — SQL
byte-identical, snapshot transformed from dev's 0115 snapshot with
the composite email recipient FK and the checklist name checks at
150 retained, journal idx 116 appended; semantic-compatibility
check: the #997 commit touches only the email schema/migration/
snapshot/journal, its tenant int test and the int-shard plan, and
the reports tables reference neither email table, so the changes
are disjoint except the migration number, journal and shard plan,
all reconciled),
routeTree regeneration by agent-001/010 (never hand-edited),
server-intl registration follows the D-PERF-15 ruling state, scope
resolver defaults to all pending #464.

## 4. Dependency graph
`hr_core` (employee, org structure) hard; hr_attendance (absence),
hr_leave (leave liability, approved leave) and hr_training
(certificates) soft — a report whose source is off is unavailable in
the catalog and refuses with `HR_REPORT_SOURCE_MODULE_DISABLED`
(D-REP-7). Payroll is a future dependency only. Scope-resolver port
(default "all" until #464); organization timezone for business dates
and month boundaries.

## 5. Phases and gates
### Phase R1 — Contracts, registry, schema, migration
Contracts `reports/` (6 report keys, bounds, 13 error codes, schemas
for the 10 endpoints, en/ar locales + parity tests), registry
`hr_report` + plannedModules removal + soft dependencies +
modes/catalog/role labels + dashboard widget contracts, DB 2 tables +
relations + migration 0116 (PROVISIONAL, renumbered from 0114 after #1370 took it and from 0115 after #997 took it on dev) + snapshot transform from dev's 0115 snapshot +
journal, docs. Gate: locale parity, SQL ↔ snapshot cross-check,
journal diff only the new entry. Endpoint inventory is fixed in
`packages/contracts/src/reports/schemas.ts`.
### Phase R2 — Server, web, dashboard, e2e
Server `modules/reports/` (types/ports, permissions, rules, service,
snapshot repository, can-disable + module facts, deps, testing fakes,
10 hono routes, server intl en/ar, int tests + shard entry), module
gate `reports: ["hr_reports"]`, `MODULE_FACTS` registration,
import-scan classification; aggregate read methods added to owning
repositories where missing; dashboard widget handlers; web
`reports-module` (hub, filters, table/chart toggle, export, snapshot
capture/list), route `/hr/reports`, i18n registration, dashboard
cards; e2e `hr-reports.e2e.ts` (AC1/AC2/AC3 + module gate, en/ar
screenshots, scope-404 `test.fixme` on #464), shard plans, capture
exemption. All R1/R2 stages are on the branch (PR #1374, head `c8daa806`;
CI fix rounds 2-3 staged, integrated head not yet run). Gate: int + e2e green on exact head, screenshots inspected.
### Phase R3 — PR, review, merge
PR #1374 to dev (Closes #476) is open and mergeable-dirty against
dev `8044676`; next: apply dev integration 2 (provisional 0116),
CI green on the exact integrated head, inspected en/ar screenshots,
independent review record naming the head (rotation 010/008, 001
primary + merger), merge by agent-001, evidence line on #476.
`routeTree.gen.ts` is already on the branch, never hand-edited.
Migration number only as allocated by agent-001 (provisional 0116
until then).
