# HR 13 security: progress

Last updated: 2026-12-11 · Owner Avuny-Bot-007 · Issue #464 (sensitive-read
audit + live scoped grants), branch `bot-007/hr-sensitive-audit`. D-HR-21 and
D-HR-22 are APPROVED 2026-12-01 (`../DECISIONS.md`); the as-built shape is
recorded as D-SEC-1 to D-SEC-11 below. No migration, no new table, no
statutory figures, no money movement.

## As built

| ID | Decision as built |
|---|---|
| D-SEC-1 | Sensitive-read audit is an activity-log event, always on, no per-org opt-in and no `hr_sensitive_access_log` table. `event: "sensitive_read"` on each `read_sensitive` registry action gives `employee.sensitive_read`, `hr_grade.sensitive_read`, `hr_offer.sensitive_read`, `hr_final_settlement.sensitive_read` and `hr_report.sensitive_read` (the last emits only once payroll figures exist, #469). |
| D-SEC-2 | One entry per unmasked disclosure, per record: detail reads, the final-settlement list (one per row shown), standalone settlement-line reads/writes, and write responses (create/update/terminate/approve/review/record-outcome) that return unmasked values. No entry for masked, denied, 404 or cross-organization reads, catalog probes, or the reports payroll-cost gated shell. |
| D-SEC-3 | Fail-closed: the entry is written with the activity log's `required: true` mode and awaited before disclosure; if it fails the response is masked instead. A write that already committed still stands; no sensitive value is disclosed unaudited. |
| D-SEC-4 | Metadata is exactly `{ grant: "read_sensitive:<resource>", surface }`. Never values, field fragments, names, codes or search inputs. |
| D-SEC-5 | Masking gaps closed: final-settlement line `amountMinor`/`sourceData` follow the same `read_sensitive` boolean as the totals (detail, list and standalone line endpoints), and self-service profile-change `proposedValue` for `nationalId`/`birthDate` is masked except for the requester or an audited `read_sensitive:employee` holder. |
| D-SEC-6 | One global scope resource `hr_scope` (product `hr_core`, no sidebar) with grantable `scope_own`, `scope_direct_reports` and `scope_all` actions (keys `scope_own:hr-scope` etc.), labelled en/ar in the role locales. Per-resource `read_all:*` bypasses remain and can widen one module. |
| D-SEC-7 | One shared resolver (`apps/server/src/api/modules/hr-security/`) feeds all ten scoped modules. Owner and Administrator wildcard resolve to all; the widest allowed scope wins with deny beating allow per action; no scope grant resolves to own (plain read/list no longer implies all); an explicit deny of `scope_own` with no wider allow resolves to own with `employeeId: null` and `userIds: []` (sees nothing, including rows they created); direct-reports is self plus one manager level. Services trust a present resolver's `employeeId` — null means unlinked or denied, with no user-id fallback. |
| D-SEC-8 | No backfill and no auto-assignment: existing custom roles with plain HR read/list and no scope action narrow to own at deploy (unlinked actors see nothing / scope-404) until an admin adds a scope action or assigns a D-HR-22 system role. Owner/Administrator are unaffected. Disabling `hr_core` keeps the grants; re-enabling restores them. |
| D-SEC-9 | D-HR-22 system roles seeded (not assigned): HR Admin (every HR action including `read_sensitive` and `scope_all`), HR Officer (every HR action except `read_sensitive` and payroll approve, `scope_all`), Payroll Officer (payroll actions — none until #469 — plus employee read/list and `scope_all`), Manager (`scope_direct_reports`, HR read/list, `hr_self` read/request_change) and Employee (`scope_own`, HR read/list, `hr_self` read/request_change). Labels en/ar. |
| D-SEC-10 | Reports: an unlinked own/direct-reports actor gets `HR_REPORT_NOT_FOUND` on report data endpoints, export and widgets; linked own/direct actors get narrowed aggregates; the catalog and snapshot list/capture are unchanged. |
| D-SEC-11 | Evidence: unit tests for resolver precedence/deny/default and audit emit/metadata/failure-masking; route integration tests for the audit rows and scope narrowing; the parked scope-404 e2e legs in performance, training and reports are un-parked. See `TEST-PLAN.md`. |

## Evidence lines

- Resolver and audit helper: `apps/server/src/api/modules/hr-security/`
  (`hr-scope-resolver.ts`, `sensitive-read-audit.ts`) with specs in
  `__tests__/`.
- Emit points: employee, org-structure (grade), recruitment (offer),
  onboarding (final settlement and lines) and self-service
  (profile-change proposals) services; reports emits nothing until #469.
- Scope wiring: the ten module `deps.ts` files supply the shared resolver
  through its three adapters; the per-module "everyone resolves to all"
  stubs are gone.
- E2E: `hr-performance.e2e.ts` AC4 404 leg, `hr-training.e2e.ts` scope 404
  leg and `hr-reports.e2e.ts` scope 404 leg run as live tests; the
  employee viewer leg stays `test.fixme` (its assertions predate scoped
  grants — a Viewer now resolves own-unlinked, so the list/detail
  expectations need rewriting, not just an arrange fix).

## Remaining

- Payroll compensation/payslip paths (#469, blocked on D-18) adopt
  D-SEC-1/2 when built, including the `hr_report.sensitive_read` emit on
  a successful payroll-cost read/export.
- The employee viewer e2e leg (above) and the role-editor scope-label
  screenshots are PR evidence items, recorded on the PR.
