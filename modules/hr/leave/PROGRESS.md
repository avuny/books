# PROGRESS — HR 04 Leave management

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-12-01 |
| Last updated | 2026-12-03 |
| Current phase | Phase 1 |
| Tasks done | 0 / 14 |
| Gates passed | 0 / 1 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> **L1** — Contracts: `packages/contracts/src/leave/` (constants, schemas, errors, locales en/ar, index, tests). Branch `bot-007/hr-leave` off dev `f33158b8`. Kickoff gate verified 2026-12-03 (see Verification log): D-HR-7, D-HR-8, D-HR-26 APPROVED 2026-12-01; employee (PR #513) and attendance (PR #529) merged; migration 0084 (renumbered 0082 → 0083 on 2026-12-03 after PR #592 took 0082 on dev, then 0083 → 0084 after PR #597 took 0083 on dev; re-verify at merge time).

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 1 | Leave management (#467) | L1–L14 | PR merged to dev on 5/5 green CI + Bot-001 review | in progress |

## Tasks
### Phase 1 — Leave management
| ID | Task | Done when | Status |
|---|---|---|---|
| L1 | Contracts: `packages/contracts/src/leave/` | Schemas mirror lead shape; statuses DRAFT/PENDING/APPROVED/REJECTED/CANCELLED; `HR_LEAVE_*` codes; en/ar same keys | [ ] |
| L2 | Registry: remove `hr_leave_request`, `hr_leave_type`, `hr_leave_policy`, `hr_leave_ledger` from `hr_core.plannedModules`; add MODULES entries (product `hr_leave`) | Entries match REGISTRY.md §4 + NAV.md; `hr_leave_request` has list/create/read/update/approve/read_all and NO delete (D-LVE-1, pending owner answer); `hr_leave_type` has list/create/read/update/delete; no-sidebar `hr_leave_policy` (CRUD) and `hr_leave_ledger` (adjust) | [ ] |
| L3 | Role locales: resource + action labels en/ar | Same keys en/ar | [ ] |
| L4 | Sidebar permission map: `hrLeave`, `hrLeaveType` | Typecheck passes | [ ] |
| L5 | DB schema: `packages/db/src/schema/hr/` (4 tables: hr_leave_types, hr_leave_policies, hr_leave_ledger, hr_leave_requests) + barrel | Follows crm-leads.ts shape; text + CHECK, never pgEnum | [ ] |
| L6 | Migration 0084 (renumbered 0082 → 0083 after PR #592 took 0082, then 0083 → 0084 after PR #597 took 0083 on dev; latest on dev is 0083_tax_sales_adoption — re-verify at merge time) | Journal no gaps, `when` strictly increasing | [ ] |
| L7 | Server: `apps/server/src/api/modules/leave/` + mount + intl locales | Every route returns `Result`; org scoping on every query; R1–R6 enforced; day count imports the R6 holiday resolver from attendance (D-LVE-2), never re-implemented | [ ] |
| L8 | RBAC: grants validatable; scope all / direct reports / own in service; `approve:hr_leave_request` refuses self-approval | Permission matrix test exists | [ ] |
| L9 | Routes + integration tests | Every route + every reachable error code; isolation, scope, feature switch | [ ] |
| L10 | Web: `leave-module` feature + routes + en/ar — ships WITH inspected screenshots from the start (Khaled decision 2026-12-03 06:19 Cairo: UI PRs do not merge without inspected screenshots en/ar, light/dark, desktop/mobile; no waiver) | Pure views; only `leave-api.ts` knows `@/api`; request form with live balance + day count, my leave page, approvals inbox, team calendar, balance statement | [ ] |
| L11 | E2E journey spec (en + ar RTL) | Spec exists; CI runs it; screenshots inspected before the work is called done | [ ] |
| L12 | Gate wiring: `canDisable(orgId)` blockers-as-data | Covered by tests | [ ] |
| L13 | Docs: this file, TEST-PLAN.md, IMPLEMENTATION-PLAN.md; update HR PROGRESS.md | Evidence per tick | [ ] |
| L14 | PR `bot-007/hr-leave` → dev, Closes #467 | PR open, CI 5/5 green, merged by Bot-001 | [ ] |

## Decision log
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| D-HR-7 | Leave approval chain: manager then optional HR in v1 | APPROVED | Khaled, 2026-12-01 (DECISIONS.md) |
| D-HR-8 | Statutory leave types and amounts are seeded as editable data only after the owner or an accountant confirms them | APPROVED | Khaled, 2026-12-01 (DECISIONS.md) |
| D-HR-26 | Leave liability journal: not posted in v1. Report only (module 14). Add a provision journal later if the accountant asks | APPROVED | Khaled, 2026-12-01 (DECISIONS.md) |
| D-LVE-1 | `delete:hr_leave_request` — SPEC §5 lists delete for `hr_leave_request`, but REGISTRY.md §4 (line 53) and NAV.md §2 (line 25) omit it (only list/create/read/update/approve/read_all). Recommended answer: NO delete; a request is never hard-deleted, it is CANCELLED (CANCELLED status exists in SPEC §3). `hr_leave_type` keeps its delete per REGISTRY/NAV | OPEN — for Bot-001 / Khaled, in #479 and the PR body | — |
| D-LVE-2 | R6 resolver import: day count (R2/AC5) imports `holiday-resolver.ts` from the attendance module (`workDateInTimezone`, `weekdayOf`, `resolveDayType`, `minutesSinceDateStart`); nobody re-implements it. A holiday wins over a weekly-off day (D-ATT-18) | Decided by Bot-007, for Bot-001 review | — |
| D-LVE-3 | D-EMP-5 deviation repeated: permission check first, then module gate on writes only, per-resource `*_MODULE_DISABLED` code; reads are never gated. SPEC says gate first; the deviation is flagged for Bot-001 in the PR body | Decided by Bot-007, for Bot-001 review | — |
| D-LVE-4 | Statutory leave types seeded DRAFT only (D-HR-8): no statutory figure appears in code or tests as truth; seed rows carry effective dates, legal references and approval history and stay DRAFT until an accountant verifies and Khaled approves | Decided by Bot-007, for Bot-001 review | — |
| D-LVE-5 | Half-day counting — SPEC §3 lists `half_day` flags on `hr_leave_requests` but gives no counting rule. RESOLVED by reconciliation 2026-12-03: days are INTEGER HALF-UNITS everywhere in contracts and the service (1 = half day, 2 = one day; `LEAVE_HALF_UNITS_PER_DAY = 2`), never 0.5 floats. The DB still stores `numeric(10,2)` days; the server mapper converts (halfUnits = days × 2, exact at 2dp). Balance DTO: `balanceHalfUnits` / `accruedHalfUnits` / `usedHalfUnits` / `asOfDate`; accrued = sum(ACCRUAL + CARRY_OVER + positive ADJUSTMENT), used = abs(sum(USAGE + EXPIRY + negative ADJUSTMENT)), balance = accrued − used | Decided by Bot-007 (reconciliation), for Bot-001 review | — |
| D-LVE-6 | Accrual idempotency (R6/AC4): a re-run of the accrual job for the same employee, leave type and period creates no duplicate ledger row. Recommended: enforce with a unique key on (employee, leave type, accrual period) plus a re-run guard in the job, so a duplicate is impossible even under concurrency | Decided by Bot-007, for Bot-001 review | — |
| D-LVE-7 | R5 approved-leave → attendance excused: approved leave marks attendance as excused leave for those dates WITHOUT editing attendance records. Recommended: attendance day-type resolution reads approved leave requests (via the leave service) when resolving a date; no attendance rows are written, and the `hr.leave.approved` domain event (REGISTRY.md §5) is the reserved name for when the event bus exists | Decided by Bot-007, for Bot-001 review | — |
| D-LVE-8 | REJECTED audit event: the registry has no `reject` action and no `hr_leave_request.rejected` event, so a REJECTED decision logs `hr_leave_request.updated` (the update action's event, which IS a valid ActivityLogAction); APPROVED logs `hr_leave_request.approved`. Implemented in the decide path; recorded in contracts `constants.ts` (audit-events comment) and the service header | Decided by Bot-007 (reconciliation), for Bot-001 review | — |
| D-LVE-10 | Hand-edited generated files for Bot-001 to verify by running the generators — pending, filled by the build (attendance precedent D-ATT-5: server `routes.ts` codegen regions, web `routeTree.gen.ts`, web `i18n.ts` / `resources.ts`, contracts `index.ts` + `package.json` exports, server `i18next.ts` / `i18next.d.ts`). Renumbered from D-LVE-8 by the 2026-12-03 reconciliation (D-LVE-8 is now the reject audit event) | Pending — filled by the build | — |
| D-LVE-11 | Monthly accrual rate source: `runLeaveAccrual` is scaffolded in v1 and creates NO rows — no monthly accrual rate exists in the contracts/DB surface (policies carry only total `entitlementHalfUnits`; types carry only `accrualRuleRef`, a free string naming a rule row with no table in this PR). The job validates the period (→ `HR_LEAVE_ACCRUAL_INVALID_PERIOD`), bounds the batch, matches in-force policies per employee, and counts an employee/type as `skipped` when an ACCRUAL row for the period already exists (D-LVE-6 guard) or no rate applies; `created` is always 0. Do NOT invent a rate (e.g. entitlement/12) | OPEN — for Bot-001 / Khaled, in #479 and the PR body | — |
| D-LVE-12 | "My employee" resolution: no endpoint exists to learn the caller's own employee id, so "my balances" and "mine" request scoping cannot resolve in v1. The web balances query requires a concrete `employeeId`; the "showMine" button is removed. Needs a `GET …/hr/employees/me` endpoint or an `employeeId=me` convention | OPEN — for Bot-001, in the PR body | — |
| D-LVE-13 | Merged carry-over pair validation on type update: contracts says the service validates the stored carry-over rule after a patch, but no error code exists for a merged `CARRY_UP_TO_DAYS`-without-max state; the service merges the fields without refusing. Known limitation in v1 | OPEN — for Bot-001 review | — |
| D-LVE-14 | E2E entitlement (Bot-001 decision, #479 comment 7379895270, 2026-12-03): no new HTTP endpoint and no plan change — the leave e2e journeys enable hr_core, hr_attendance and hr_leave for their own org directly in the CI test database, in e2e support code only (`apps/web/e2e/support/hr-modules.ts` spawns the server test-only script `apps/server/src/api/test-support/enable-hr-modules.ts`, which uses the int-test `setModuleOverride` + `recomputeEntitlements`). hr_attendance is enabled too because hr_leave depends on it (resolver R2 would otherwise report `blocked_by_dependency`). Both layers refuse unless TEST_DATABASE_URL points at localhost or localtest.me | Decided by Bot-001, implemented by Bot-007 | Bot-001, 2026-12-03 |
| D-LVE-9 | Screenshots: Khaled decided 2026-12-03 06:19 Cairo (Decisions log, 23 entries) that UI PRs do not merge without inspected screenshots (en/ar, light/dark, desktop/mobile), no waiver — leave's web UI must ship with inspected screenshots from the start. This agent cannot inspect screenshots; inspection status is recorded honestly in the PR body and must be completed before merge | Gate — recorded | Khaled, 2026-12-03 |

## Reconciliation (2026-12-03, Bot-007)

Five agents wrote drafts that did not agree; reconciled into ONE surface with contracts as the source of truth. Server and web changed to match contracts (except the two error-code additions and the DRAFT fix, which extend contracts). Nothing was committed; the coordinator assembles and commits.

- **Error codes (24):** contracts' 22 + `HR_LEAVE_LEDGER_INVALID_ADJUSTMENT` (422) + `HR_LEAVE_ACCRUAL_INVALID_PERIOD` (422). Server codes mapped: `HR_LEAVE_NOT_FOUND` → per-resource NOT_FOUND; `HR_LEAVE_FORBIDDEN` → `HR_LEAVE_REQUEST_FORBIDDEN`; `HR_LEAVE_MODULE_DISABLED` → per-resource `*_MODULE_DISABLED`; `HR_LEAVE_REQUEST_TYPE_NOT_FOUND` → `HR_LEAVE_TYPE_NOT_FOUND`; `HR_LEAVE_REQUEST_NOT_APPROVER` → `HR_LEAVE_REQUEST_FORBIDDEN`; `NOT_EDITABLE` / `NOT_CANCELLABLE` / `NOT_PENDING` → `HR_LEAVE_REQUEST_INVALID_STATE`; `NO_WORKING_DAYS` → `HR_LEAVE_REQUEST_INVALID_DATE_RANGE`. `HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE` is 409 (not 422).
- **Routes (22 operationIds):** the server's 21 + new `previewLeaveDayCount` (POST `/organizations/{orgId}/hr/leave/day-count-preview`, read-only, permission read on `hr_leave_request`, no gate). `decideLeaveRequest` covers approve AND reject; no delete-request route (D-LVE-1); no separate calendar endpoint (team calendar derives from `listLeaveRequests`); `leaveTypeOptions` is a client-side helper over `listLeaveTypes`. Live client URLs are `/api/leave/organizations/{orgId}/hr/…` (mount `/leave`, verified against the attendance precedent in dev `routes.ts`).
- **Days:** integer half-units (D-LVE-5 resolved, see decision log). DB `numeric(10,2)` days ↔ half-units int via the server mapper.
- **Field names:** contracts names everywhere — `leaveTypeId`, `entitlementHalfUnits`, `entryType`, `quantityHalfUnits`, `leaveRequestId`, `effectiveDate` + `period` on ledger entries, `daysHalfUnits` on requests. Dropped: `accrualDaysPerMonth`, `carryOverMaxDays`, policy status (policies have no status column).
- **DRAFT types:** `LEAVE_TYPE_STATUSES` is now `["DRAFT", "ACTIVE", "INACTIVE"]` (D-HR-8); types are created DRAFT; balances list ACTIVE types only, so the e2e activates the type before reading its balance.
- **D-LVE-8 reject event:** REJECTED logs `hr_leave_request.updated`; APPROVED logs `hr_leave_request.approved` (see decision log). Old D-LVE-8 (hand-edited generated files) renumbered to D-LVE-10.
- **Accrual scaffold (D-LVE-11):** `runLeaveAccrual` creates NO rows in v1 — no rate exists in the surface. Open question for Bot-001/Khaled.
- **"My employee" (D-LVE-12):** no endpoint resolves the caller to an employee id; balances need a concrete `employeeId` in v1.
- **Locales merged:** contracts + web copies merged into one 421-key file (en/ar identical key sets), written identically to `packages/contracts/src/leave/locales/` and the web copy. Contracts wins on the 10 en / 17 ar colliding keys; the web's wrong error codes and the removed balance fields were dropped; `labels.statuses.*` → `labels.requestStatuses.*`, `labels.ledgerKinds.*` → `labels.entryTypes.*`, `fields.adjustmentHalfUnits.*` → `fields.quantityHalfUnits.*`; `labels.statuses.DRAFT` and `leaveTypes.statuses.DRAFT` added.
- **Web surface completed:** the request list gained a submit row action (DRAFT only — `submitLeaveRequest` was unreachable from the UI); the reject dialog now calls `decideLeaveRequest` with REJECTED; the e2e uses two accounts (a "Leave requester" member creates/submits, the owner approves — H12 self-approval forbids the owner approving their own requests).
- **DB fixes:** missing `requested_by` (requests), `effective_date` + `request_id` (ledger) columns added; contract-type max 64→32, accrual-rule-ref max 64→128, `carry_over_rule` default `'{"mode":"NONE"}'`; ledger `period`/`idempotency_key` nullable with a partial unique index.
- **Server i18n:** `apps/server/src/api/intl/i18next.ts` produced (leave imports + resources + ns entry) per the server NOTES §4.

## Deviations
- D-LVE-3: permission-before-gate deviates from security SPEC R2 ("gate before permission"). Lead code is the precedent, copied from employee (D-EMP-5), org structure (D-ORG-10) and attendance (D-ATT-3); recorded here, not silently.
- D-LVE-1 (pending): if the owner confirms NO delete, SPEC §5 ("delete" on `hr_leave_request`) is wrong against REGISTRY.md §4 + NAV.md §2 and the SPEC must be corrected in the PR, not silently — the correction is recorded here.
- D-LVE-4: statutory leave types seeded DRAFT only — no statutory figure is active data in this PR (D-HR-8, D-15/D-18 stay open).

## Open questions
- `delete:hr_leave_request` (D-LVE-1): confirm NO delete, CANCELLED only — or add the delete permission to REGISTRY.md §4 + NAV.md §2 and the registry? Recommended: no delete.
- Half-day counting (D-LVE-5): RESOLVED — integer half-units (1 = half day, 2 = one day), never 0.5 floats.
- Accrual idempotency mechanism (D-LVE-6): unique key on (employee, leave type, period) plus a re-run guard, or guard only? Recommended: both.
- R5 excused-leave mechanism (D-LVE-7): attendance reads approved leave via the leave service at resolve time — or is a different read path wanted? Recommended: read at resolve time, no attendance rows written.
- Hand-edited generated files (D-LVE-10, renumbered from D-LVE-8): Bot-001 to run `pnpm intl:generate`, `pnpm routes:generate`, `pnpm openapi:generate` + `pnpm api:generate` on fresh dev and confirm no diff.
- Monthly accrual rate source (D-LVE-11): where does the monthly accrual amount come from? `runLeaveAccrual` creates no rows in v1 — no rate exists in the surface. Recommended: Khaled / Bot-001 decide the rate source (policy field, type rule table, or a later PR) before accrual is wired to real rows.
- "My employee" resolution (D-LVE-12): how does the client learn the caller's own employee id? Recommended: a `GET …/hr/employees/me` endpoint or an `employeeId=me` convention, in a follow-up.
- Merged carry-over pair validation (D-LVE-13): refuse a type update that leaves `CARRY_UP_TO_DAYS` without a max, or accept the merged state? Recommended: add a validation code if the pair must be refused; v1 accepts the merged state.
- HTTP coverage gaps: pending, filled by the build (attendance precedent: approve happy paths and scoped-grant codes need a second org member / scoped grants, #464 fixture).
- E2E screenshots (D-LVE-9): inspection must happen before merge; this agent cannot inspect them.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-03 09:43 | Gate | Helper: DECISIONS.md D-HR-7/D-HR-8/D-HR-26; leave SPEC §9 | All three APPROVED 2026-12-01; §9 lists only D-HR-7/D-HR-8 (D-HR-26 is in DECISIONS.md) |
| 2026-12-03 09:43 | Gate | Helper: PR #513 merged 2026-12-02T08:35:54Z, merge commit bb931caba99f2cdc43b16aa770c5ea8cd1c54ad8; PR #529 merged 2026-12-03T02:36:18Z, merge commit afed830e5376b1e64af2e914a66cbeb2218b492f | Employee (hard dependency) and attendance (hard dependency, R6 resolver) merged; #467 unblocked |
| 2026-12-03 09:43 | Gate | Task handoff: branch `bot-007/hr-leave` off dev f33158b8 | Branch base as handed off — NOT verified via the API by this agent; coordinator fills at branch time |
| 2026-12-03 09:43 | L6 | Helper: `packages/db/drizzle/meta/_journal.json` on dev | Latest migration on dev is 0081_hr_attendance (idx 81, PR #529); 0082 was the next free number for leave at branch time — renumbered to 0083 on 2026-12-03 after PR #592 took 0082 on dev, then to 0084 after PR #597 took 0083 on dev (D-9 rule; latest on dev is now 0083_tax_sales_adoption, verify again at merge time) |
| 2026-12-03 09:43 | L2 | Helper: REGISTRY.md §4 line 53 + NAV.md §2 line 25 vs leave SPEC §5 | SPEC §5 lists `delete` for `hr_leave_request`; REGISTRY + NAV omit it — D-LVE-1 recorded, recommended NO delete |
| 2026-12-03 09:43 | L13 | Docs | `docs/modules/hr/leave/PROGRESS.md`, `TEST-PLAN.md`, `IMPLEMENTATION-PLAN.md` written from `docs/templates/` with evidence per tick; all open questions recorded with recommended answers (D-LVE-1 to D-LVE-9) |
| TODO | L1 | TODO: contracts tests — CI Unit job | TODO: CI is the proof |
| TODO | L2 | TODO: catalog.test.ts — CI Unit job | TODO: CI is the proof |
| TODO | L3 | TODO: locale parity test — CI Unit job | TODO: CI is the proof |
| TODO | L4 | TODO: typecheck — CI Typecheck & build job | TODO: CI is the proof |
| TODO | L5 | TODO: db build — CI jobs | TODO: CI is the proof |
| TODO | L6 | TODO: migration-journal.test.ts — CI Unit job | TODO: CI is the proof |
| TODO | L7 | TODO: int tests — CI API integration job | TODO: CI is the proof |
| TODO | L8 | TODO: permission matrix test — CI API integration job | TODO: CI is the proof |
| TODO | L9 | TODO: int tests (all describes green) — CI API integration job | TODO: CI is the proof |
| TODO | L10 | TODO: typecheck + lint — CI Typecheck & build job | TODO: CI is the proof |
| 2026-12-03 | L11 | Helper: Bot-001 decision #479/7379895270 + resolver R2 (`packages/entitlements/src/resolver.ts`) + `setModuleOverride` (`apps/server/src/api/test-support/factories.ts`) | E2E helper added: `apps/web/e2e/support/hr-modules.ts` + `apps/server/src/api/test-support/enable-hr-modules.ts`, called from all 5 leave journeys' arrange steps; no endpoint, no plan change, no production code; CI Web e2e is the proof (pending at commit time) |
| 2026-12-03 | L11 | Helper: Web e2e job 144297502841 log + `packages/contracts/src/modules/registry.ts` (leave entries lines 486-531, `employee` line 309) + `packages/contracts/src/role/permission-catalog.ts` (`findInvalidStatement`, catalog derived from registry) + `apps/server/src/api/modules/role/role.service.ts` (`invalidPermission` -> `ROLE_INVALID_PERMISSION`) + `packages/ui/src/blocks/data-table/confirm-dialog.tsx` (Base UI AlertDialog) + Playwright v1.62 `roleUtils.ts` (no alertdialog->dialog alias; `getByRole("dialog")` matches role `dialog` only) | Two e2e-only faults in `apps/web/e2e/specs/hr-leave.e2e.ts`, no RBAC or production change: (1) `inviteRequester` passed resource `hr_employee`, which is not a catalog resource (registry key is `employee`, actions list + CRUD incl. read) — the first invalid statement, index 7, `unknown_resource`, 422 `ROLE_INVALID_PERMISSION` on all 4 journeys that invite a requester; fixed to `employee` for list/read. (2) The approve ConfirmDialog is a Base UI AlertDialog (role `alertdialog`), so `page.getByRole("dialog")` never matched it and the self-approval click timed out after 30s; both approve sites now use `getByRole("alertdialog", { name: t("approve.title") })` + a visibility assertion. Create/edit/reject dialogs are real Dialogs (role `dialog`) and are unchanged. CI Web e2e is the proof (pending at commit time); screenshots still uninspected (D-LVE-9). |
| 2026-12-03 | L11 | Helper: Web e2e job 144333094934 log (run 47128970008: 110 passed, 5 failed, all hr-leave) + `apps/server/src/api/modules/organization-invitation/organization-invitation.service.ts` (`accept`/`findForInvitee`/`linkPendingInvitations`, SPEC §5) + `apps/server/src/api/modules/auth/shell/auth.service.ts` signUp + OTP verify route/service + users service (no `linkPendingInvitations` caller found in any of them) + `packages/hono/src/result/handle-result.ts` (message = `responseMessage` when no `messageKey`) + `apps/server/src/api/modules/leave/leave.errors.ts` (`HR_LEAVE_REQUEST_SELF_APPROVAL` responseMessage has no trailing full stop; web locale string has one) | Round 2, e2e-only in `apps/web/e2e/specs/hr-leave.e2e.ts`: (1) `inviteRequester` now registers the member BEFORE inviting — the SPEC §5 sign-up auto-link is not wired (no caller found), so invite-then-register left `invitee_user_id` unset and accept-by-id 404d `ORGANIZATION_INVITATION_NOT_FOUND` on all 4 requester journeys; inviting the already-registered verified user sets the link at invite time (`findVerifiedByContact`). The missing auto-link is flagged to Bot-001 in #479 as a cross-module product gap. (2) Self-approval: the dialog click now works (round-1 fix verified — no more timeout); the refusal is asserted inside the open alertdialog instead of `page.getByRole("alert")`, because the modal hides the page-level alert from the accessibility tree while open, and the dialog shows the server message (locale stem without the trailing full stop). CI Web e2e is the proof (pending at commit time); screenshots still uninspected (D-LVE-9). |
| TODO | L11 | TODO: Web e2e CI run + screenshots inspected | TODO: CI is the proof; screenshots must be inspected before merge (D-LVE-9) |
| TODO | L12 | TODO: canDisable tests — CI API integration job | TODO: CI is the proof |
| 2026-12-03 | Reconciliation | Five implementation agents' drafts reconciled into one surface, contracts as source of truth (see "Reconciliation (2026-12-03)" below) | 24 error codes, 22 routes, integer half-units, DRAFT types, preview endpoint, merged locales (421 keys en/ar, identical files) |
| TODO | L13 | TODO: docs review — evidence per tick | TODO: coordinator fills at merge |
| TODO | L14 | TODO: PR CI 5/5 green + Bot-001 review + merge — PR number, head SHA, merge commit here | TODO: coordinator fills |
