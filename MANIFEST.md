# HR 04 Leave (#467) — web implementation manifest (Bot-007 web agent)

Local root: `~/workspace/hr-work/leave-467/web/` — every path below mirrors
its repo path under that root. The coordinator assembles and commits;
nothing here was committed to GitHub. Pattern source: employee-module and
org-structure-module on dev (attendance web was split out of PR #529 and
was NOT used as a pattern). SPEC: `docs/modules/hr/leave/SPEC.md` §7;
routes/permissions: `docs/modules/hr/NAV.md` §2.

## Read first (dev head used)

- `AGENTS.md` web rules + `apps/web/AGENTS.md` (feature folders
  `<name>-module`, kebab-case, one component per file, `index.ts` barrels,
  pure views with a `copy` prop, containers alone use `useTranslation`/API/
  navigation, only `*-api.ts` knows `@/api`, thin routes,
  `createFileRoute` string equals file location, RTL logical utilities,
  semantic tokens only, no hard-coded strings, single-brace `{variable}`
  interpolation, `z` only from `@avuny/zod`).
- Base for `resources.ts` / `i18n.ts` / `routeTree.gen.ts`: dev as fetched
  2026-12-03. If dev has moved, re-apply the leave lines (diffs are
  minimal — see "i18n" and "route tree" below) rather than copying blindly.

## Files (repo path)

### Feature `apps/web/src/features/leave-module/`

- `index.ts`
- `types.ts` — re-exports `@avuny/contracts/leave` + UI-only types
- `leave-api.ts` — the only file that knows `@/api`
- `leave-api.test.ts`
- `leave-page.tsx` — tab container: requests / my leave / approvals / calendar / balances
- `lib/index.ts`, `lib/leave-days.ts`, `lib/leave-days.test.ts`,
  `lib/leave-permissions.ts`, `lib/leave-permissions.test.ts`,
  `lib/leave-preview.ts`, `lib/leave-transitions.ts`,
  `lib/use-leave-labels.ts`
- `components/index.ts`, `components/leave-status-badge.tsx`
- `forms/index.ts`, `forms/leave-request-form.tsx` (pure),
  `forms/leave-request-form-schema.ts`,
  `forms/leave-request-form-schema.test.ts`,
  `forms/leave-request-form-types.ts`,
  `forms/use-leave-request-form-copy.ts`,
  `forms/create-leave-request.tsx`, `forms/update-leave-request.tsx`,
  `forms/leave-request-dialog.tsx`, `forms/leave-request-button.tsx`,
  `forms/reject-leave-request-form.tsx`,
  `forms/reject-leave-request-form-types.ts`,
  `forms/reject-leave-request-dialog.tsx`,
  `forms/leave-type-form.tsx` (pure), `forms/leave-type-form-schema.ts`,
  `forms/leave-type-form-types.ts`, `forms/use-leave-type-form-copy.ts`,
  `forms/create-leave-type.tsx`, `forms/update-leave-type.tsx`,
  `forms/leave-type-dialog.tsx`, `forms/leave-type-button.tsx`,
  `forms/adjust-leave-balance-form.tsx` (pure),
  `forms/adjust-leave-balance-form-schema.ts`
- `list/index.ts`, `list/leave-request-columns.tsx` (pure),
  `list/leave-request-list.tsx` (container),
  `list/leave-request-mobile-card.tsx` (pure)
- `details/index.ts`, `details/leave-request-details-view.tsx` (pure),
  `details/leave-request-details.tsx` (container)
- `approvals/index.ts`, `approvals/leave-approvals-inbox.tsx`
- `calendar/index.ts`, `calendar/team-calendar-view.tsx` (pure),
  `calendar/team-calendar.tsx` (container)
- `balances/index.ts`, `balances/leave-balance-view.tsx` (pure),
  `balances/leave-balance-statement.tsx` (container)
- `leave-types/index.ts`, `leave-types/leave-type-columns.tsx` (pure),
  `leave-types/leave-type-list.tsx` (container),
  `leave-types/leave-type-mobile-card.tsx` (pure)
- `my-leave/index.ts`, `my-leave/my-leave.tsx`

### API client (Orval-format, hand-written — codegen wins)

- `apps/web/src/api/leave.ts` — 22 operations + the `leaveTypeOptions`
  client-side helper (see "Reconciled" below)
- `apps/web/src/api/model/leave.ts`

### Routes (repo layout is `organization/$orgId/hr/…`, NOT `routes/hr/…`)

- `apps/web/src/routes/organization/$orgId/hr/leave/index.tsx`
  (`createFileRoute("/organization/$orgId/hr/leave/")`)
- `apps/web/src/routes/organization/$orgId/hr/leave/$leaveRequestId.tsx`
  (`createFileRoute("/organization/$orgId/hr/leave/$leaveRequestId")`)
- `apps/web/src/routes/organization/$orgId/hr/leave-types/index.tsx`
  (`createFileRoute("/organization/$orgId/hr/leave-types/")`)
- `apps/web/src/routeTree.gen.ts` — full file, 3 routes added in all 10
  generated zones, mirroring the employees entries (69 added lines).
  Hand-edited in generated format: run the TanStack generator before
  merge to normalize ordering.

### i18n (namespace `leave`, from `@avuny/contracts/leave`)

- `apps/web/src/i18n/resources.ts` — full file; diff vs dev is exactly 3
  added lines (import + `leave:` in `en` + `leave:` in `ar`).
- `apps/web/src/i18n/i18n.ts` — full file; diff vs dev is exactly 1 added
  line (`"leave"` in `ns`, after `"lead"`).
- `packages/contracts/src/leave/locales/en.json` — 421 keys
- `packages/contracts/src/leave/locales/ar.json` — 421 keys, identical key
  set, single braces `{variable}` only. This is the copy source the web
  `t("leave")` calls and the e2e `copy("leave")` helper read. It belongs
  to the contracts agent: if they already wrote these files, merge —
  do not ship two versions.
- `packages/contracts/src/leave/locales/index.ts` — mirrors
  `employee/locales/index.ts`.

### E2E

- `apps/web/e2e/specs/hr-leave.e2e.ts` — 5 journeys, all real `test(...)`,
  zero `test.fixme`. See "E2E journeys" below.

## What was verified locally (no repo code run, per task limits)

- en/ar locale key parity: 421 keys each, zero missing either way,
  no `{{variable}}`. The contracts and web copies of the leave locales
  are byte-identical files.
- All 155 literal `t("…")` keys used in TS/TSX (including the e2e spec)
  exist in `en.json`. Dynamic keys (`list.tabs.${status}`,
  `labels.requestStatuses.${status}`, `labels.entryTypes.${kind}`,
  `leaveTypes.statuses.${status}`) expand to keys that exist.
- No hard-coded user-facing strings in TSX (one zod literal,
  `"A reason is required"`, matches the employee schema precedent).
- No `useNavigate`/navigation inside features; only `leave-api.ts`
  imports `@/api`; only routes call `createFileRoute`.
- Day counts: integer half-day units only (`lib/leave-days.ts`); the only
  `/ 2` is the exact display formatting. No float arithmetic.
- `2026-12-06` is a Sunday (weekday anchor in the team calendar);
  `2026-12-07/08` are Mon/Tue (e2e dates).
- `resources.ts` / `i18n.ts` diffs vs fresh dev are exactly the leave lines.

## RECONCILED (Bot-007 reconciliation, 2026-12-03) — the items above are resolved

1. Contracts is the source of truth. `types.ts`, `api/model/leave.ts`
   and `api/leave.ts` now use the real `@avuny/contracts/leave` names:
   statuses DRAFT/PENDING/APPROVED/REJECTED/CANCELLED (types are
   DRAFT/ACTIVE/INACTIVE); ledger entry types
   ACCRUAL/USAGE/ADJUSTMENT/EXPIRY/CARRY_OVER; the final 24 error codes
   (`HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE`,
   `HR_LEAVE_REQUEST_SELF_APPROVAL`, `HR_LEAVE_REQUEST_INVALID_STATE`,
   per-resource `*_MODULE_DISABLED`; the web's
   `HR_LEAVE_INSUFFICIENT_BALANCE`, `HR_LEAVE_MODULE_DISABLED`,
   `HR_LEAVE_REQUEST_INVALID_TRANSITION`, `HR_LEAVE_SELF_APPROVAL` are
   gone). Days are integer half-day units everywhere (`daysHalfUnits`,
   `entitlementHalfUnits`, `quantityHalfUnits`, `balanceHalfUnits`).
2. OperationIds (22): createLeaveType, listLeaveTypes, getLeaveType,
   updateLeaveType, deleteLeaveType, createLeavePolicy,
   listLeavePolicies, getLeavePolicy, updateLeavePolicy,
   deleteLeavePolicy, createLeaveRequest, listLeaveRequests,
   getLeaveRequest, updateLeaveRequest, submitLeaveRequest,
   decideLeaveRequest, cancelLeaveRequest, previewLeaveDayCount,
   listLeaveLedger, adjustLeaveLedger, listLeaveBalances,
   runLeaveAccrual. `decideLeaveRequest` covers approve AND reject;
   there is no delete-request call (D-LVE-1: cancel instead);
   `leaveTypeOptions` is a client-side helper over `listLeaveTypes`;
   the team calendar is derived from `listLeaveRequests` (no calendar
   endpoint). Live client URLs are `/api/leave/organizations/{orgId}/hr/…`.
3. `previewLeaveDayCount` (POST `/organizations/{orgId}/hr/leave/day-count-preview`)
   exists on the server and in the client. It requires `employeeId`.
4. E2E mount prefix is VERIFIED `/leave`: dev `routes.ts` mounts the
   leave router at `/leave` and the route files carry the full
   `/organizations/{orgId}/hr/…` paths (attendance precedent).
5. Submit is POST `…/leave-requests/{requestId}/submit`, no body.
   Requests are created DRAFT. The list gained a submit row action
   (DRAFT only), so submit is reachable from the UI.
6. The server sends NO denormalized names (item 6 was wrong):
   `LeaveRequestDto` has no `employeeName` / `leaveTypeName`. Names are
   resolved client-side (`useEmployeeNames` / `useLeaveTypeNames`).
   There is also no scope query param and no "my employee" endpoint:
   visibility is server-side from grants, and balances need a concrete
   `employeeId` (the "showMine" button is removed; open question for
   Bot-001 in the PR body).
7. `adjust:hr_leave_ledger` permission key confirmed by the server
   draft (`P.LEDGER_ADJUST`).
8. Leave has NO `read_sensitive` key in NAV.md, so `canReadSensitive`
   is always false and no leave field is masked; the request reason is
   visible only inside the caller's scope (own/reports/all), enforced
   server-side. D-EMP-3 / D-HR-21 (sensitive-access audit) therefore
   does not apply to leave DTOs — carry as a review flag, not a fix.
9. `routeTree.gen.ts` was hand-edited in generated format (see above);
   regenerate before merge. The task's paths `routes/hr/leave.tsx` and
   `routes/hr/leave-types.tsx` do NOT exist in the repo — the real
   layout is `routes/organization/$orgId/hr/…` (NAV.md routes are
   `/hr/leave` under the org route); the manifest follows the repo.
10. Form-schema bounds now import the contracts constants (reason
    1–500, type code `[A-Z0-9_]` 1–32, names ≤ 150). The request form
    requires `employeeId` and a reason, and enforces the half-day rules
    client-side (single-day only, not both halves). The adjust form
    posts `entryType: "ADJUSTMENT"`, `quantityHalfUnits` and an
    `effectiveDate`.
11. E2E needs TWO accounts: the server refuses self-approval (H12),
    so the owner can never approve a request they created
    (`requestedBy` is the caller). Each journey that approves invites
    a second member with a "Leave requester" role (created via the
    roles API) who creates and submits; the owner approves.

## E2E journeys (`apps/web/e2e/specs/hr-leave.e2e.ts`, no fixme)

1. Happy path: empty list → the requester member creates the request
   in the UI with live day count (2 days, Mon 2026-12-07 → Tue
   2026-12-08) and live balance (10 days) → requester submits → owner
   approves in the UI → API asserts balance 20 → 16 half-day units.
   Screenshots: list-empty, request-form, detail-approved.
2. Error path: requester creates + submits, owner approves → overlapping
   request created in the UI, refused on submit with
   `HR_LEAVE_REQUEST_OVERLAP` (409) → 3-day request refused on submit
   via API with `HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE` (409) → total
   stays 3 (all three are DRAFTs; only the first was submitted).
3. Self-approval refused: owner's own PENDING request → approve in the
   UI → `HR_LEAVE_REQUEST_SELF_APPROVAL` → status stays PENDING (SPEC R4).
4. Layout: narrow (390×844, en, light), Arabic RTL (1280×720, ar,
   light), dark (1280×720, en, dark), Arabic RTL mobile dark (390×844,
   ar, dark) — axe wcag2a/wcag2aa clean on list dialog + detail, with a
   screenshot attached per variant per screen.
5. Viewer: invited viewer sees the list but no create/approve/reject
   buttons. (Caveat: needs the viewer role to hold `list:hr_leave_request`,
   same as the employee viewer test.)

Entitlement caveat: the journeys are real tests, but they assume
`hr_leave` is entitled for the test org. If an arrange step answers 403
`HR_LEAVE_REQUEST_MODULE_DISABLED`, entitlement — not the UI — is the
blocker.

## Screenshot statement (Khaled's decision, 2026-12-03 06:19 Cairo)

NO screenshots have been inspected. This agent cannot run a browser, so
by design it inspected nothing. The e2e spec attaches screenshots to the
test report for every journey and variant (see journey list above):
en/ar × light/dark × desktop (1280×720) / mobile (390×844), via
`testInfo.attach(name, { body: await page.screenshot({ fullPage: true }) })`.
The coordinator MUST inspect them from the CI artifacts before the PR
merges — the PR must not merge on green CI alone.
