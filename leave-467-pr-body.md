# feat(hr): HR 04 leave management

Closes #467

## Summary

HR 04 leave management (module `hr_leave`): leave types, entitlements and accrual, requests, approvals, a team calendar, and a balance that is always explainable — the balance is the sum of the append-only ledger, never a stored editable number.

Contents (reconciled 2026-12-03 — five implementation drafts merged into one surface, contracts as source of truth; nothing below is claimed as done until the evidence lands in `docs/modules/hr/leave/PROGRESS.md`):

- Contracts: `packages/contracts/src/leave/` — schemas, **24** `HR_LEAVE_*` error codes, en/ar locales (421 keys, identical files), statuses DRAFT / PENDING / APPROVED / REJECTED / CANCELLED (types DRAFT / ACTIVE / INACTIVE); days are integer half-units (1 = half day, 2 = one day)
- Registry: `hr_leave_request`, `hr_leave_type`, `hr_leave_policy`, `hr_leave_ledger` MODULES entries (product `hr_leave`); removed from `hr_core.plannedModules`
- DB: `hr_leave_types`, `hr_leave_policies`, `hr_leave_ledger`, `hr_leave_requests` tables — migration **0084** (renumbered 0082 → 0083 after PR #592 took 0082, then 0083 → 0084 after PR #597 took 0083 on dev; latest on dev is 0083_tax_sales_adoption, re-verify at merge time)
- Server: `apps/server/src/api/modules/leave/` — service, repository, rules, routes (one file per endpoint, **22** operationIds), RBAC scope (own / direct reports / all), `canDisable` blockers-as-data; new `previewLeaveDayCount` endpoint (POST `/organizations/{orgId}/hr/leave/day-count-preview`)
- Web: `leave-module` feature — request form with live balance and day count, my leave page, approvals inbox, team calendar, balance statement; en/ar, RTL, dark/light
- E2E: journey spec en + ar RTL (5 journeys, zero `test.fixme`; two accounts — a "Leave requester" member creates/submits, the owner approves, because H12 forbids self-approval)
- Docs: `docs/modules/hr/leave/PROGRESS.md`, `TEST-PLAN.md`, `IMPLEMENTATION-PLAN.md`; `docs/modules/hr/PROGRESS.md` updated (PR #529 attendance merged); `CHANGELOG.md` entry

## Rules enforced

- R1 Balance equals the ledger sum; adjustments are new rows with a reason.
- R2 Day count uses the shared holiday and weekly-off function — the R6 resolver is **imported from attendance** (`holiday-resolver.ts`), never re-implemented.
- R3 Overlapping approved requests for one employee are refused.
- R4 Approval is by the manager chain (D-HR-7: manager then optional HR); self-approval is refused.
- R5 Approved leave marks attendance as excused leave for those dates without editing attendance records.
- R6 Accrual runs as an idempotent job per employee and period; a re-run creates no duplicate ledger rows. **In v1 the job is scaffolded: it validates the period, bounds the batch and skips already-accrued employee/types, but creates NO rows** — no monthly accrual rate exists in the contracts/DB surface (D-LVE-11, open question below).

## Migration

`0084_hr_leave.sql` — renumbered 0082 → 0083 after PR #592 took 0082, then 0083 → 0084 after PR #597 took 0083 on dev. Re-check the latest migration on dev at merge time and renumber if another PR lands first with the same number.

## CI

- Status: pending — CI runs on the PR head; 5/5 green required (Unit, API integration, Platform API integration, Web e2e, Typecheck & build).
- Head SHA: pending — filled by the coordinator at PR open.

## Review flags for Bot-001

1. **D-EMP-5 deviation repeated (D-LVE-3):** permission check before the module gate on writes; reads are never gated. SPEC says gate first; the deviation is recorded in `docs/modules/hr/leave/PROGRESS.md`.
2. **D-EMP-3 / D-HR-21 OPEN:** `read_sensitive` has no activity-log event. No `read_sensitive` permission exists for leave resources (REGISTRY.md §4 lists none for `hr_leave`), and no sensitive values appear in leave responses or audit metadata — but the open D-HR-21 gap with Khaled is flagged here, as in the earlier HR PRs.
3. **D-LVE-1 `delete:hr_leave_request`:** SPEC §5 lists delete for `hr_leave_request`, but REGISTRY.md §4 (line 53) and NAV.md §2 (line 25) omit it. Recommended answer: **NO delete** — a request is never hard-deleted, it is CANCELLED. If confirmed, SPEC §5 is corrected in this PR.
4. **D-HR-8 statutory types seeded DRAFT only (D-LVE-4):** no statutory figure appears in code or tests as truth; statutory leave types stay DRAFT with effective dates, legal references and approval history until an accountant verifies and Khaled approves. D-HR-26: no leave liability journal is posted in v1 (report only).
5. **Screenshots:** screenshots captured by e2e, inspection pending from CI artifacts. This agent cannot inspect screenshots — inspection (en/ar, light/dark, desktop/mobile) must be completed before merge per Khaled's decision 2026-12-03 06:19 Cairo (no waiver). Leave's web UI ships with inspected screenshots from the start; it was not split out.
6. **Hand-edited generated files for Bot-001 to verify by running the generators (D-LVE-10, renumbered from D-LVE-8):** server `routes.ts` (leave import + mount), web `routeTree.gen.ts` (3 leave routes added in all 10 generated zones), web `i18n.ts` / `resources.ts` (leave namespace lines), contracts `index.ts` + `package.json` exports, server `i18next.ts` (leave imports + resources + ns entry). Run the generators on fresh dev and confirm no diff.
7. **D-LVE-8 reject audit event:** a REJECTED decision logs `hr_leave_request.updated` (the registry has no `reject` action and no `hr_leave_request.rejected` event); APPROVED logs `hr_leave_request.approved`. Implemented in the decide path.
8. **Known limitation — merged carry-over pair (D-LVE-13):** the service merges a type update's carry-over fields without refusing a `CARRY_UP_TO_DAYS`-without-max state; no error code exists for it in v1.
9. **Client URL correction:** live client URLs are `/api/leave/organizations/{orgId}/hr/…` (mount `/leave`, verified against the attendance precedent) — not the bare `/organizations/…/hr/leave` paths an early draft used.

## Open questions (with recommended answers)

- D-LVE-1 delete:hr_leave_request — recommended: no delete, CANCELLED only (see flag 3).
- D-LVE-5 half-day counting — RESOLVED: integer half-units (1 = half day, 2 = one day), never 0.5 floats.
- D-LVE-6 accrual idempotency — recommended: unique key on (employee, leave type, period) plus a re-run guard.
- D-LVE-7 R5 excused leave — recommended: attendance reads approved leave via the leave service at resolve time; no attendance rows written.
- D-LVE-8 reject audit event — RESOLVED: REJECTED logs `hr_leave_request.updated`; APPROVED logs `hr_leave_request.approved`. The ledger `adjust` action logs `hr_leave_ledger.adjusted` (in the registry draft).
- D-LVE-11 monthly accrual rate source — the job creates no rows in v1; where does the monthly amount come from? Recommended: Khaled / Bot-001 decide the rate source (policy field, type rule table, or a later PR) before accrual writes real rows. Do NOT invent a rate (e.g. entitlement/12).
- D-LVE-12 "my employee" resolution — no endpoint resolves the caller to their employee id, so "my balances" cannot resolve in v1. Recommended: a `GET …/hr/employees/me` endpoint or an `employeeId=me` convention, in a follow-up.
- D-LVE-13 merged carry-over pair — refuse a type update that leaves `CARRY_UP_TO_DAYS` without a max, or accept the merged state? Recommended: add a validation code if the pair must be refused; v1 accepts the merged state.
