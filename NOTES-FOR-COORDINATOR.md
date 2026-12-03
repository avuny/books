# HR 04 Leave (#467) — server slice: notes for the coordinator

Branch: `bot-007/hr-leave` off dev `f33158b8` (per the task).
Scope of THIS delivery: `apps/server` only — the files under
`server/` in this directory mirror repo paths 1:1. Nothing here was
committed; the coordinator assembles and commits.

**Status: NOT typecheckable / NOT testable yet.** The contracts
(`packages/contracts/src/leave/`) and DB tables + migration do not
exist on dev (verified 2026-12-03: no `leave` dir under
`packages/contracts/src/`, no `hr_leave_*` tables under
`packages/db/src/schema/hr/`). This server code is written against
the surface specified below; the contracts + DB agents MUST match it
exactly, or the coordinator must reconcile the names before CI.

## 1. Files in this delivery

`apps/server/src/api/modules/leave/` — `leave.service.ts`,
`leave.repository.ts`, `leave.mapper.ts`, `leave.rules.ts`,
`leave.permissions.ts`, `leave.errors.ts`, `leave.error-map.ts`,
`leave.types.ts`, `deps.ts`, `index.ts`, `leave.todo.md`,
`testing.ts`, `leave.routes.int.test.ts`,
`__tests__/leave.rules.spec.ts`, `__tests__/leave.service.spec.ts`,
`hono-routes/` (21 route files + `_shared.ts` +
`module-routes.types.ts` + `index.ts`).
`apps/server/src/api/test-support/factories.ts` — full file,
`enableHrLeave` / `disableHrLeave` added (after `disableHrAttendance`).
`apps/server/src/api/routes.ts` — full file, `leaveRoutes` import +
`app.route("/leave", leaveRoutes)` added (inside the codegen regions,
attendance precedent). No `module-gate.ts` entry: attendance has none
either; the service-level gate is the guard.
`apps/server/src/api/modules/sidebar/sidebar.permission-map.ts` —
full file, `hrLeaveRequest: "hr-leave-request"` and
`hrLeaveType: "hr-leave-type"` added.
`apps/server/src/api/intl/locales/leave/en.json` + `ar.json` —
errors only (attendance pattern, all 25 codes, en/ar parity).

## 2. Contracts surface REQUIRED (`@avuny/contracts/leave`)

New folder `packages/contracts/src/leave/` with `errors.ts`,
`constants.ts`, `schemas.ts`, `index.ts`, `locales/{en,ar}.json`
(errors/labels/msgs), following `packages/contracts/src/attendance/`
naming exactly.

### 2a. Error codes (`LeaveErrorCode`, const object + union type)

25 codes, statuses as in `leave.errors.ts`:
- 404: `HR_LEAVE_NOT_FOUND`, `HR_LEAVE_TYPE_NOT_FOUND`,
  `HR_LEAVE_POLICY_NOT_FOUND`, `HR_LEAVE_REQUEST_NOT_FOUND`,
  `HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND`,
  `HR_LEAVE_REQUEST_TYPE_NOT_FOUND`
- 403: `HR_LEAVE_FORBIDDEN`, `HR_LEAVE_MODULE_DISABLED`,
  `HR_LEAVE_TYPE_MODULE_DISABLED`, `HR_LEAVE_POLICY_MODULE_DISABLED`,
  `HR_LEAVE_LEDGER_MODULE_DISABLED`,
  `HR_LEAVE_REQUEST_SELF_APPROVAL`, `HR_LEAVE_REQUEST_NOT_APPROVER`
- 409: `HR_LEAVE_TYPE_CODE_CONFLICT`, `HR_LEAVE_TYPE_REFERENCED`,
  `HR_LEAVE_POLICY_OVERLAP`, `HR_LEAVE_REQUEST_OVERLAP`,
  `HR_LEAVE_REQUEST_ALREADY_DECIDED`,
  `HR_LEAVE_REQUEST_NOT_EDITABLE`, `HR_LEAVE_REQUEST_NOT_CANCELLABLE`
- 422: `HR_LEAVE_REQUEST_NOT_PENDING`,
  `HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE`,
  `HR_LEAVE_REQUEST_NO_WORKING_DAYS`,
  `HR_LEAVE_LEDGER_INVALID_ADJUSTMENT`,
  `HR_LEAVE_ACCRUAL_INVALID_PERIOD`

### 2b. Constants (`constants.ts`)

- `LEAVE_REQUEST_STATUSES = ["DRAFT","PENDING","APPROVED","REJECTED","CANCELLED"]`
- `LEAVE_REQUEST_DECISIONS = ["APPROVED","REJECTED"]`
- `LEAVE_LEDGER_ENTRY_KINDS = ["ACCRUAL","USAGE","ADJUSTMENT","EXPIRY","CARRY_OVER"]`
- `LEAVE_STATUSES = ["ACTIVE","INACTIVE"]` (types + policies)
- Audit events (must typecheck as `ActivityLogAction`, i.e. the
  registry entries in §4 must exist first):
  - `LEAVE_REQUEST_AUDIT_EVENTS = { CREATED: "hr_leave_request.created", UPDATED: "hr_leave_request.updated", APPROVED: "hr_leave_request.approved" }`
  - `LEAVE_TYPE_AUDIT_EVENTS = { CREATED: "hr_leave_type.created", UPDATED: "hr_leave_type.updated", DELETED: "hr_leave_type.deleted" }`
  - `LEAVE_POLICY_AUDIT_EVENTS = { CREATED: "hr_leave_policy.created", UPDATED: "hr_leave_policy.updated", DELETED: "hr_leave_policy.deleted" }`
  - `LEAVE_LEDGER_AUDIT_EVENTS = { ADJUSTED: "hr_leave_ledger.adjusted" }`
- Limits: code 1–32, names 1–150, reason 1–500, decision note ≤500,
  `LEAVE_DEFAULT_PAGE = 1`, `LEAVE_DEFAULT_PAGE_SIZE = 20`,
  `LEAVE_MAX_PAGE_SIZE = 100`, `LEAVE_SEARCH_MAX_LENGTH = 100`.
  All figures are TEST data, never statutory figures (H9, D-HR-8).

### 2c. Schemas (`schemas.ts`) — every name the server imports

DTOs (all with `id, orgId, createdAt, updatedAt, deletedAt: string|null`;
dates are `YYYY-MM-DD` strings; days are `z.number()`):
- `LeaveTypeDtoSchema` — `code, nameEn, nameAr, paid: boolean,
  requiresAttachment: boolean, maxConsecutiveDays: number|null,
  status: LeaveStatus`
- `LeavePolicyDtoSchema` — `typeId, gradeId: string|null,
  branchId: string|null, contractType: string|null,
  entitlementDays: number, accrualDaysPerMonth: number|null,
  carryOverMaxDays: number|null, effectiveFrom: string,
  effectiveTo: string|null, status: LeaveStatus`
- `LeaveRequestDtoSchema` — `employeeId, typeId, startDate, endDate,
  halfDayStart: boolean, halfDayEnd: boolean, days: number,
  status: LeaveRequestStatus, requestedBy: string,
  reason: string|null, decidedBy: string|null,
  decidedAt: string|null, decisionNote: string|null`
- `LeaveLedgerEntryDtoSchema` — `employeeId, typeId,
  kind: LeaveLedgerEntryKind, days: number` (signed),
  `period: string|null, requestId: string|null, reason: string|null,
  idempotencyKey: string|null`
- `LeaveBalanceDtoSchema` — `employeeId, typeId, balanceDays,
  accruedDays, usedDays, adjustmentsDays, expiredDays, carriedOverDays`
  (all `number`; `usedDays`/`expiredDays` are positive magnitudes)
- `DecideLeaveRequestResponseSchema` — `{ request: LeaveRequestDtoSchema, excusedDates: string[] }`
- `AdjustLeaveLedgerResponseSchema` — `{ entry: LeaveLedgerEntryDtoSchema, balanceDays: number }`
- `RunLeaveAccrualResponseSchema` — `{ period: string, processed: number, created: number, skipped: number }`
- `DeleteLeaveTypeResponseSchema` / `DeleteLeavePolicyResponseSchema` — `{ id: string }`
- Offset list responses: `{ items, page, pageSize, total }` for types,
  policies, requests, ledger, balances.

Input schemas (with inferred `*Input` / `*Query` / `*Response` types):
- `CreateLeaveTypeSchema` — `code (1–32), nameEn/nameAr (1–150),
  paid, requiresAttachment, maxConsecutiveDays?: number|null`
- `UpdateLeaveTypeSchema` — all fields optional (+ `status?`)
- `CreateLeavePolicySchema` — `typeId: uuid, gradeId?: uuid|null,
  branchId?: uuid|null, contractType?: string|null,
  entitlementDays: number (>0), accrualDaysPerMonth?: number|null (>=0),
  carryOverMaxDays?: number|null (>=0), effectiveFrom: date,
  effectiveTo?: date|null, status?` (default ACTIVE)
- `UpdateLeavePolicySchema` — all fields optional
- `CreateLeaveRequestSchema` — `employeeId: uuid, typeId: uuid,
  startDate/endDate: date (end >= start, superRefine),
  halfDayStart?/halfDayEnd?: boolean (default false),
  reason: string (1–500, required)`
- `UpdateLeaveRequestSchema` — `startDate?, endDate?,
  halfDayStart?, halfDayEnd?, reason?` (DRAFT only, enforced server-side)
- `DecideLeaveRequestSchema` — `decision: LeaveRequestDecision,
  note?: string (≤500)`
- `AdjustLeaveLedgerSchema` — `employeeId: uuid, typeId: uuid,
  days: number (!= 0, bounded, e.g. -365..365), reason: string (1–500)`
- `RunLeaveAccrualSchema` — `period: string (YYYY-MM),
  employeeIds?: uuid[] (≤500), limit?: int (1–500, default 100)`
- List queries (all `page, pageSize` with the attendance defaults):
  - `LeaveTypeOffsetListQuerySchema` — `status?, search?`
  - `LeavePolicyOffsetListQuerySchema` — `typeId?, gradeId?,
    branchId?, status?, effectiveOn?`
  - `LeaveRequestOffsetListQuerySchema` — `employeeId?, typeId?,
    status?, startDateFrom?, startDateTo?`
  - `LeaveLedgerOffsetListQuerySchema` — `employeeId?, typeId?,
    kind?, period?, requestId?`
  - `LeaveBalanceOffsetListQuerySchema` — `employeeId: uuid (REQUIRED),
    typeId?`

### 2d. Registry (`packages/contracts/src/modules/registry.ts`)

`hr_leave_request` (product `hr_leave`, sidebar group `hr`,
path `/hr/leave`, label en "Leave requests" / ar "طلبات الإجازة",
`requiresModuleEnabled: true`; actions `list`, `create` (event
`created`), `read`, `update` (event `updated`), `approve` (event
`approved`), `read_all`), `hr_leave_type` (product `hr_leave`,
sidebar group `hr`, path `/hr/leave-types`, label en "Leave types" /
ar "أنواع الإجازات", `requiresModuleEnabled: true`; `list` + CRUD),
`hr_leave_policy` (product `hr_leave`, NO sidebar entry — tab under
Leave types, `hr_holiday_calendar` precedent; `list` + CRUD),
`hr_leave_ledger` (product `hr_leave`, NO sidebar entry; actions
`list`, `read`, `adjust` (event `adjusted`)).
Also: `SidebarOptionName` gains `hrLeaveRequest` and `hrLeaveType`
(required by `sidebar.permission-map.ts`), and the `hr_leave`
`plannedModules` move out of `product-modules.ts` when the MODULES
entries land (Phase 0 pattern).

## 3. DB surface REQUIRED (`@avuny/db`)

Tables in `packages/db/src/schema/hr/`, following
`hr-employees.ts` conventions (text status + CHECK from contracts
constants, `...timestamps()`, `...softDelete()`, soft references as
plain uuids with NO foreign keys, money rule N/A — days are
`numeric(10, 2)` stored as strings):
- `hr_leave_types` → export `hrLeaveTypes`, types `HrLeaveType` /
  `NewHrLeaveType`. Columns: `id` (pk), `orgId` (orgRef), `code`
  text, `status` text default `"ACTIVE"`, `nameEn`/`nameAr` text,
  `paid` boolean, `requiresAttachment` boolean,
  `maxConsecutiveDays` int null. Unique `(org_id, code)`.
- `hr_leave_policies` → `hrLeavePolicies`, `HrLeavePolicy` /
  `NewHrLeavePolicy`. Columns: `id`, `orgId`, `typeId` uuid,
  `gradeId` uuid null, `branchId` uuid null, `contractType` text
  null, `entitlementDays` numeric(10,2), `accrualDaysPerMonth`
  numeric(10,2) null, `carryOverMaxDays` numeric(10,2) null,
  `effectiveFrom` date, `effectiveTo` date null, `status` text
  default `"ACTIVE"`. Index `(org_id, type_id)`.
- `hr_leave_requests` → `hrLeaveRequests`, `HrLeaveRequest` /
  `NewHrLeaveRequest`. Columns: `id`, `orgId`, `employeeId` uuid,
  `typeId` uuid, `startDate`/`endDate` date, `halfDayStart`/
  `halfDayEnd` boolean default false, `days` numeric(10,2),
  `status` text default `"DRAFT"`, `requestedBy` uuid, `reason`
  text, `decidedBy` uuid null, `decidedAt` timestamptz null,
  `decisionNote` text null. Indexes `(org_id, employee_id)`,
  `(org_id, status)`.
- `hr_leave_ledger` → export **`hrLeaveLedger`** (table const),
  types `HrLeaveLedgerEntry` / `NewHrLeaveLedgerEntry`. Columns:
  `id`, `orgId`, `employeeId` uuid, `typeId` uuid, `kind` text,
  `days` numeric(10,2) (SIGNED), `period` text null (`YYYY-MM`),
  `requestId` uuid null, `reason` text null, `idempotencyKey`
  text null. Partial unique index on `(org_id, idempotencyKey)`
  where not null (R6). Index `(org_id, employee_id, type_id)`.
- Barrel `packages/db/src/schema/hr/index.ts` + `relations.ts`
  updated; migration **0084** (renumbered 0082 → 0083 after PR #592 took 0082, then 0083 → 0084 after PR #597 took 0083 on dev, D-9 merge-order rule) — the coordinator MUST
  re-verify the drizzle journal on fresh dev at assembly/merge time
  (the kickoff brief notes tax PRs #561–#563 landed after the 0081
  attendance migration, so 0084 was NOT re-verified here). Renumber
  if another PR lands first.
- No statutory figures seeded (D-HR-8): no seed rows for statutory
  leave types; nothing is seeded by this module at all.

## 4. Server i18n registration (`apps/server/src/api/intl/i18next.ts`)

Do NOT run `pnpm intl:generate` / `sync:i18n` — it would rewrite
`resources.ts` wholesale (flag for Bot-001, as #529 did). Hand-edit
only, mirroring the attendance lines:
- imports (after the attendance pair):
  `import leaveEn from "./locales/leave/en.json" with { type: "json" }`
  `import leaveAr from "./locales/leave/ar.json" with { type: "json" }`
- resources: `leave: leaveEn` in the `en` block (alphabetical, after
  `lead`, before `opportunity`) and `leave: leaveAr` in the `ar` block.
- `ns` array: add `"leave"` (after `"lead"`).

## 5. D-EMP-5 flag text for the PR body

> **Deviation — permission before module gate (D-EMP-5, repeated):**
> On writes, this module checks the permission FIRST, then the
> `hr_leave` module gate; reads check permission only and are never
> gated. SPEC §7 says gate before permission. This follows the
> employee (#513) and attendance (#529) precedent so the three HR
> services behave the same. The pattern is copied from
> `attendance.service.ts` (header comment, `can()` helper,
> `assertModuleEnabled`, permission-then-gate at every write).
> `hr_leave` is the gate key; each resource reports its own
> `*_MODULE_DISABLED` code.

Other review flags for the PR body (see `leave.todo.md`):
- R4 approver = direct manager (`manager_id` → manager row →
  `user_id`); no manager → any `approve:hr-leave-request` holder
  decides (HR step, D-HR-7). No new chain invented.
- R5: approval reads attendance records in range and names them in
  audit metadata; no attendance row is ever written.
- Day count with no shift assignment skips no weekly-off days (no
  default weekend assumed).
- Cancel of an APPROVED request refunds via a compensating ADJUSTMENT
  row; the USAGE row stays (H8).
- Accrual matches branch-scoped or org-wide policies only in v1;
  grade/contract-type-scoped policies are skipped (the employee row
  carries neither).
- The employee `ON_LEAVE` status is NOT set by leave in v1 (the
  employee doc says leave owns it — open question).
- `hr_onboarding` soft-depends on `hr_leave` but does not block
  `canDisable`; only hard dependent `hr_payroll` blocks.
- NAV.md writes leave permission keys with underscores
  (`list:hr_leave_request`); the code uses kebab-case
  (`list:hr-leave-request`) per the attendance precedent.
- No accounting posts anywhere (D-HR-26 report-only); no tax logic;
  no statutory figures as active data (D-HR-8).

## 6. What I could NOT verify (honest gaps)

- No `git` commands, no clone, no build/test runs (task safety
  limits). I could not run `typecheck`, `lint`, `test` or `test:int`.
  The coordinator must run all of them after the contracts + DB
  surfaces land.
- I read every attendance file I mirrored (service, repository,
  mapper, rules, permissions, errors, error-map, types, deps, index,
  testing, holiday-resolver, hono-routes, int test, service/rules
  specs, intl locales, i18next.ts, factories, routes, sidebar map,
  HR SPEC/NAV/DECISIONS, product-modules, registry, hr-employees
  schema) via the GitHub API helper on dev — but I could not verify
  the live dev head or the drizzle journal at assembly time; the
  task pins the base at `f33158b8` while the kickoff brief reports
  dev has moved since (tax PRs #561–#563). Re-verify both before
  branching/committing.
- The int test's manager-approval happy path seeds a PENDING request
  directly in the DB (documented in the test): the owner is the only
  HTTP caller, so an API-created request is always `requestedBy` the
  owner and H12 would block the owner from approving it. A second
  member with scoped grants (invitation flow + role) is still needed
  to exercise "own" / "direct-reports" over HTTP — same gap as the
  employee int test.
- Arabic copy in `ar.json` is my translation, not native-reviewed
  (same caveat as prior HR modules).
