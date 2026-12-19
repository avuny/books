# Leave module — working notes (HR 04, #467, hr_leave)

Owner: Avuny-Bot-007. Copy model: attendance (HR 03) + employee (HR 01),
file-for-file. Server slice only; web/docs/PR are later phases.

## What exists in this build (server, backend only)

- `leave.service.ts` — `createLeaveService(deps)`: leave types CRUD+list,
  leave policies CRUD+list, requests create (DRAFT) / get / list /
  update (DRAFT only) / submit / decide / cancel, ledger list / adjust,
  balances list, accrual run, plus `canDisable`. Every method returns
  `Result`; permission first, then the `hr_leave` gate on writes only
  (D-EMP-5); reads are never gated.
- `leave.repository.ts` — per-resource insert / findById (+lock) /
  findByCode / list / update / softDelete, overlap lookups (approved
  requests, policies), policies-in-force, ledger sums per kind,
  idempotency-key lookup, plus read-only attendance/employee lookups
  (shift in force, holidays on date / in range, attendance records in
  range, employee + direct reports, ACTIVE employee ids).
- `leave.mapper.ts` — per-resource DTO mappers; DB `numeric(10, 2)` days
  (string) convert to integer half-day units (days * 2) for the DTOs
  (D-LVE-5: 1 unit = half a day, 2 units = one day).
- `leave.rules.ts` — `countLeaveDays` (R2, via the shared resolver),
  `eachDate`, `rangesOverlap`, `sumLedgerHalfUnits` + `computeBalance`
  (R1, integer half units: accrued = ACCRUAL + CARRY_OVER + positive
  ADJUSTMENT, used = abs(USAGE + EXPIRY + negative ADJUSTMENT)),
  `daysStringFromHalfUnits` / `halfUnitsFromDaysString` (DB conversion),
  `accrualIdempotencyKey`, `isValidAccrualPeriod`,
  `accrualPeriodRange`, `leaveRules`.
- `leave.types.ts` — `PermissionChecker`, `ModuleGate`,
  `ScopeResolver`, `CanDisableBlocker/Result`, `LeaveServiceDeps`.
- `leave.permissions.ts` — LIST/CREATE/READ/UPDATE (+DELETE where the
  registry allows it) per resource as `"<action>:hr-leave-<resource>"`,
  plus `approve:hr-leave-request` and `read_all:hr-leave-request`.
- `leave.errors.ts` / `leave.error-map.ts` — 24 `HR_LEAVE_*` codes with
  HTTP statuses (404 / 403 / 409 / 422), reconciled to the contracts
  set (see the mapping header in `leave.errors.ts`).
- `deps.ts` — lazy singletons + Proxy exports; gate reads the entitlement
  snapshot (`hr_leave`); default scope resolver returns "all".
- `testing.ts` — in-memory repository fake for all 4 leave tables +
  employee/shift/holiday/attendance-record rows, `FakeActivityLog`,
  `FakePermissionChecker`, `FakeModuleGate`
  (default `{hr_leave: "enabled", hr_core: "enabled", hr_attendance: "enabled"}`),
  `FakeScopeResolver`.
- `hono-routes/` — one file per endpoint (22 total), operationIds
  `createLeaveType`, `listLeaveTypes`, `getLeaveType`,
  `updateLeaveType`, `deleteLeaveType`, `createLeavePolicy`,
  `listLeavePolicies`, `getLeavePolicy`, `updateLeavePolicy`,
  `deleteLeavePolicy`, `createLeaveRequest`, `listLeaveRequests`,
  `getLeaveRequest`, `updateLeaveRequest`, `submitLeaveRequest`,
  `decideLeaveRequest`, `cancelLeaveRequest`,
  `previewLeaveDayCount` (POST `/leave/day-count-preview`, read-only,
  no gate), `listLeaveLedger`, `adjustLeaveLedger`,
  `listLeaveBalances`, `runLeaveAccrual`.
  Mounted in `routes.ts` as `app.route("/leave", …)` (hand-edit of the
  codegen regions only). No `module-gate.ts` entry: attendance has none
  either — the service-level gate is the guard.
- `__tests__/` — service spec (fakes) + rules spec.
- `leave.routes.int.test.ts` — auth, authorization, entitlement,
  lifecycle per resource, AC2/AC4/AC5, R1/R3/R4/R5, conflicts,
  tenant isolation, audit log, scope (owner all-scope only — see below),
  sensitive-field matrix (no employee PII in any leave list).
- Server intl: `apps/server/src/api/intl/locales/leave/en.json` +
  `ar.json` (errors only, attendance pattern — the 24 reconciled
  codes, strings copied from the contracts locales). `i18next.ts`
  draft produced in reconciliation (leave imports + resource entries
  + `ns` entry per NOTES-FOR-COORDINATOR.md §4); do NOT run
  `sync:i18n` — it would rewrite `resources.ts` wholesale (flag for
  Bot-001, as #529 did).

## Decisions taken in this build (flagged for Bot-001 in the PR body)

- D-EMP-5 repeated: permission first, then the module gate, on writes
  only; reads are never gated. SPEC §7 says gate first.
- R4 approver: the direct manager (`manager_id` → manager row →
  `user_id`); with no manager, any `approve:hr-leave-request` holder
  decides (the HR step, D-HR-7). No new chain invented.
- R5: approval reads the attendance records in range and names them in
  the audit metadata; no attendance row is ever written. Consumers
  derive excused dates from `findApprovedRequestsInRange`.
- Day count with no shift assignment: no weekly-off days are skipped
  (no default weekend assumed).
- Cancel of an APPROVED request refunds via a compensating ADJUSTMENT
  row; the USAGE row stays (H8).
- D-LVE-5 resolved: days are INTEGER half-day units everywhere in
  contracts/service/web (1 = half day, 2 = one day); the DB keeps
  numeric(10, 2) days and the mapper converts (days * 2).
- D-LVE-8: a REJECTED decision logs `hr_leave_request.updated` (the
  registry has no `reject` action / `rejected` event); APPROVED logs
  `hr_leave_request.approved`.
- Accrual (R6) is a scaffold in v1: the run validates the period and
  creates NO rows — no monthly accrual rate exists in the contracts/DB
  surface. Open question for Bot-001 / Khaled; do not invent a rate
  (e.g. entitlement / 12). Since #1571 the response carries a
  per-employee `reasons` tally (`NO_ACCRUAL_RATE_CONFIGURED`,
  `ALREADY_ACCRUED`, `NO_MATCHING_POLICY`, `POLICY_SCOPE_UNSUPPORTED`,
  `EMPLOYEE_NOT_FOUND`), so a run that credits nothing says why instead
  of returning a bare `skipped` count. All counts are per employee, so
  `skipped` can never exceed `processed`; when a monthly rate source
  exists it plugs into the same loop and those employees move from
  `NO_ACCRUAL_RATE_CONFIGURED` to `created`.
- Accrual matches branch-scoped or org-wide policies only; grade- and
  contract-type-scoped policies are skipped in v1 (the employee row
  carries neither). One policy per type per employee (branch-scoped
  beats org-wide).
- The employee ON_LEAVE status is NOT set by leave in v1 (the employee
  doc says leave owns it — open question for Bot-001).
- `hr_onboarding` soft-depends on `hr_leave` but does not block
  `canDisable`; only the hard dependent `hr_payroll` blocks.

## What this build depends on (contracts + DB agents)

- `packages/contracts/src/leave/` (errors, constants, schemas, index)
  with the exact surface in NOTES-FOR-COORDINATOR.md, registry
  MODULES entries for `hr_leave_request` / `hr_leave_type` /
  `hr_leave_policy` / `hr_leave_ledger` (with the audit events used
  here), sidebar options `hrLeaveRequest` / `hrLeaveType`, and the
  `leave` namespace in the contracts locale files.
- `packages/db` tables `hr_leave_types`, `hr_leave_policies`,
  `hr_leave_requests`, `hr_leave_ledger` (+ exports `hrLeaveTypes`,
  `hrLeavePolicies`, `hrLeaveRequests`, `hrLeaveLedger`,
  `HrLeaveType` / `HrLeavePolicy` / `HrLeaveRequest` /
  `HrLeaveLedger` + `New*` types) and migration 0084 (renumbered 0082 → 0083 after PR #592 took 0082, then 0083 → 0084 after PR #597 took 0083 on dev — re-verify at merge time, D-9 rule).
- Reconciliation (2026-12-03): the contracts + DB surfaces above now
  exist in reconciled form — contracts is the authority, 24 error
  codes, integer half-day units throughout, `leaveTypeId` /
  `entitlementHalfUnits` / `entryType` / `quantityHalfUnits` /
  `daysHalfUnits` naming, types created DRAFT, D-LVE-8 reject event,
  day-count preview endpoint, accrual run scaffolded (creates no rows
  in v1 — no monthly rate exists yet).

## Not covered here (open, for the PR body)

- Service-spec coverage of `updateLeavePolicy` overlap re-check and
  `listLeaveLedger` scope narrowing is thin; the int test covers the
  policy-overlap create path and owner all-scope only. A second member
  with scoped grants (invitation flow + role) is needed to exercise
  "own" / "direct-reports" over HTTP — same gap as the employee int
  test (see its scope note).
- Statutory leave types: D-HR-8 — seed as DRAFT only after the owner or
  accountant confirms the figures; nothing is seeded here.
- Leave liability journal: D-HR-26 — report-only in v1, no journal is
  posted anywhere in this module.
