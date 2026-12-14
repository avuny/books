# PROGRESS — HR 12 Employee self-service

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-12-01 |
| Last updated | 2026-12-05 |
| Current phase | Phase 1 — Contracts + migration (kickoff; branch created, PR not opened) |
| Tasks done | 0 / 11 |
| Gates passed | 0 / 3 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> **P0 — SS-01 / SS-02 / SS-03** — Contracts first (contracts agent), then registry + migration 0096. PR stays UNOPENED until both holds clear (coordinator rule, GATE.md): G1 ticked on dev (docs-touchup PR `bot-007/hr-docs-touchup-470` not merged yet) AND dev CI on 2409ba0c green (Unit + Platform API success at last check, API integration + e2e still running). Nothing is green until CI says so.

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 1 | Contracts + migration | 0 / 3 | contracts build + locale parity | not started |
| 2 | Server (service, routes, int tests) | 0 / 4 | service unit tests + test:int green | not started |
| 3 | Web (feature, routes, e2e) | 0 / 4 | vitest + e2e green, screenshots inspected | not started |

## Tasks
### Phase 1 — Contracts + migration (this PR, branch bot-007/hr-self-service)
| ID | Task | Done when | Status |
|---|---|---|---|
| SS-01 | Contracts: constants, errors, schemas, locales en/ar | `packages/contracts/src/self-service/` mirrors expenses (constants + errors + schemas + locales barrel); ~4–6 HR_SELF_* codes (unlinked employee, forbidden, module-disabled, profile-change-request not-found + invalid-state); read DTOs for /me home + sections, write schemas for profile-change requests; en/ar leaf-key parity | [ ] |
| SS-02 | Registry: hr_self entry + product-module cleanup | `hr_self` MODULES entry in registry.ts (product `hr_self_service`, sidebar group `hr`, path `/hr/me`, icon `user` — verified in the repo ICON_MAP at reconciliation; `circle-user-round` / `user-round` are absent — actions `read`, `request_change`, `decide` per D-SS-1); `hr_self` removed from `hr_self_service.plannedModules` (whole line deleted, no empty array); `hrSelf: "hr_self"` in sidebar.permission-map.ts; role labels `hr_self` + `request_change` en/ar | [ ] |
| SS-03 | DB schema + migration 0096 | One table `hr_profile_change_requests` (employee_id, field, proposed_value, status, decided_by, org_id, timestamps; status CHECK DRAFT/PENDING/APPROVED/REJECTED; soft references, no FKs — expenses soft-reference design); `0096_hr_self_service.sql` + journal idx 96, `when` strictly newer than 1796492291635; no frozen migration touched; `meta/0096_snapshot.json` NOT hand-written (Bot-001 regenerates with drizzle-kit on fresh dev) | [ ] |

### Phase 2 — Server (after contracts)
| ID | Task | Done when | Status |
|---|---|---|---|
| SS-04 | Service: link resolution, own scope, profile-change requests | Employee id ONLY from the authenticated member link (`hr_employees.user_id` via `findByUserId`); no /me route accepts an employee id (R1); own scope only, no `read_all:hr-self` bypass, no direct-reports path; unlinked → sees nothing, never falls through to "all" (ZERO_EMPLOYEE_ID lesson); permission before module gate on writes (D-EMP-5 deviation, carried); reads never gated (H11); profile-change-request flow create/list/get/decide with requester ≠ decider (H12); activity-log event per state change (D-SS-1); `canDisable`: pending profile-change requests are the only blocker class | [ ] |
| SS-05 | Routes: one file per /me endpoint + hono-routes/index.ts + mount | One endpoint per file (GET /me, GET /me/leave, POST /me/leave/requests, GET /me/attendance, POST /me/attendance/clock-in, POST /me/attendance/clock-out, GET /me/expenses, GET /me/profile, profile-change-requests create/list/get/decide); operationIds camelCase, unique; errorMaps list only the codes the endpoint can raise; mounted `app.route("/self-service", selfServiceRoutes)` in the codegen block of `apps/server/src/api/routes.ts`; client regenerated (Bot-001 to run the generator on fresh dev) | [ ] |
| SS-06 | Tests: service specs + routes int tests | Every SPEC rule / state transition unit-tested by rule id (R1–R4, H12/H13/H14); int test covers every route and every reachable error code (401, 403, tenant isolation, 422, audit entry) — see TEST-PLAN.md | [ ] |
| SS-07 | Test support: enableHrSelfService + e2e arrange | `enableHrSelfService(orgId)` / `disableHrSelfService(orgId)` in test-support `factories.ts` (one-liners over `setModuleOverride`); `enable-hr-modules.ts` gains the call + `"hr_self_service"` in the verification array; no new e2e helper, no test-only HTTP endpoint (Bot-001 decision) | [ ] |

### Phase 3 — Web (after server)
| ID | Task | Done when | Status |
|---|---|---|---|
| SS-08 | Feature apps/web/src/features/self-service-module/ | Mobile-first /me home with cards per enabled feature; types → self-service-api.ts → lib → components → forms → list → details → barrels; `@/api` imported only in self-service-api.ts; en/ar, RTL, dark/light, empty/loading/error states | [ ] |
| SS-09 | Routes /hr/me + i18n namespace | Thin `createFileRoute` files under `apps/web/src/routes/organization/$orgId/hr/me/`; `self-service` namespace registered in i18n/resources.ts; `routeTree.gen.ts` NOT hand-edited — Bot-001 to run the TanStack generator on fresh dev | [ ] |
| SS-10 | e2e: AC1–AC4 journeys + permission-denied journey | `apps/web/e2e/specs/hr-self-service.e2e.ts`: id-guessing probes (AC1), sections vanish when the owner is off (AC2), unlinked-member empty state (AC3), profile-change-request approval (AC4), viewer sees no write actions; layout variants (narrow / Arabic RTL / dark / Arabic-RTL-mobile-dark) with axe wcag2a+wcag2aa; ZERO test.fixme; screenshots inspected en/ar, light/dark, desktop/mobile | [ ] |
| SS-11 | DoD: typecheck, lint, tests, screenshots, CHANGELOG | AGENTS.md §6 fully ticked; CHANGELOG Unreleased entry; PR to dev, Bot-001 reviews/merges | [ ] |

## Decision log
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| D-HR-20 | Self-service for non-members: members only in v1 | APPROVED 2026-12-01 (DECISIONS.md) — SPEC §9 still lists it OPEN; SPEC is stale, not edited | Khaled via DECISIONS.md, 2026-12-01 |
| D-SS-1 | `hr_self` actions: `read` (no event), `request_change` (event `hr_self.change_requested`), `decide` (event `hr_self.change_decided`, NOT own-scope — HR approver only, requester ≠ decider per H12; grantable to HR Admin / HR Officer per D-HR-22). Follows the leave/expenses `approve` precedent | Open — recommended answer: confirm the `decide` action and the two event names | — |
| D-SS-2 | GET /me while `hr_self_service` is off: reads stay open (H11 — data stays readable while disabled); writes refuse with `MODULE_NOT_ENABLED`; sidebar item disappears. R2 "show nothing, not an error" applies to sections whose OWNING module is off, not to `hr_self_service` itself. Follows the expenses precedent (identical SPEC wording, reviewed in #754) | Open — recommended answer: confirm reads stay open | — |
| D-SS-3 | Section gating vs owning permissions: a /me section is present only when its owning module is effective (entitled AND enabled AND dependencies effective). Data access inside a section goes through the owning service with the actor's own id; the owning service enforces its own read/list permission + own scope. No `read_all:hr-self` bypass, no direct-reports path | Open — recommended answer: confirm the owning service enforces its own permission + own scope | — |
| D-SS-4 | Unlinked member (AC3): GET /me with no linked employee returns 200 with an explicit empty state (`employee: null`, `sections: []`, `linked: false`) — not an error. Writes without a link (request_change, clock-in, leave-request create) return 404 `HR_SELF_EMPLOYEE_NOT_LINKED` | Open — recommended answer: confirm the 200 empty state + the 404 code | — |
| D-SS-5 | /me v1 surface (bounded): Home + read sections (leave requests + balance, attendance records, expense claims + balance, profile) + clock in/out + profile-change requests (create/list/get/decide) + leave-request creation (thin POST delegation to the leave service). Expense-claim creation stays in the expenses UI (complex: lines, categories, receipts); /me shows claims read-only. Payslip card hidden until #469 merges (no payroll logic, no fake data, no stub data — hidden = nothing rendered). Documents panel hidden until the attachments module exists (no bytes in HR tables) | Open — recommended answer: confirm the bounded surface | — |
| D-SS-6 | Profile-change-request field list: `firstNameEn`, `lastNameEn`, `firstNameAr`, `lastNameAr`, `nationalId`, `birthDate` (contracts `SELF_SERVICE_PROFILE_CHANGE_FIELDS`). Pay/position fields are excluded; `nationalId`/`birthDate` are H7-sensitive and never appear in the audit log. The web form/schema/types/locales were aligned to this list at reconciliation; the list itself is a proposal for Bot-001/Khaled to confirm | Open — recommended answer: confirm the six-field list (no pay/position fields) | — |

## Deviations
- D-EMP-5 deviation (carried, not re-decided): permission before module gate on writes, per the employee precedent and leave/expenses. The server agent must follow it and flag it in the PR body for Bot-001.
- D-EMP-3 / D-HR-21: sensitive-read audit logging still OPEN with Khaled; `read_sensitive` access currently lacks the activity-log event the hard rules call for. Own reads in /me do not add a sensitive-read log event (R3 — own payslips use the own-record permission, not `read_sensitive`).
- No test-only HTTP endpoint (Bot-001 ruling, #479): e2e enablement goes through the server script `enable-hr-modules.ts` (§SS-07) — do not add a test endpoint for self-service either.
- Generators cannot run in this API-only environment: the TanStack route generator, `pnpm api:generate`, and the drizzle-kit snapshot (`meta/0096_snapshot.json` NOT hand-written) are for Bot-001 to run/verify on fresh dev. Hand-written Orval-format web client follows the #754 pattern (force-added despite `/src/api/*` gitignore; `routeTree.gen.ts` NOT hand-edited).
- Dev moved while this branch was built: branch base is 2409ba0c; dev head is now c216b8b5 (checked 2026-12-05, PR #644). Migration 0096 is still free (journal tail still idx 95 at branch time and at check time); re-check the number again right before merge and renumber if another PR takes 0096 first.

## Open questions
- (a) D-SS-1 — decide action + event names: see decision log. Confirm with Bot-001/Khaled.
- (b) D-SS-2 — GET /me while `hr_self_service` is off: see decision log. Confirm with Bot-001.
- (c) D-SS-3 — section gating vs owning-module permissions: see decision log. Confirm with Bot-001.
- (d) D-SS-4 — unlinked member (AC3): see decision log. Confirm with Bot-001.
- (e) D-SS-5 — /me v1 surface (bounded): see decision log. Confirm with Bot-001.
- (e2) D-SS-6 — profile-change-request field list (firstNameEn/lastNameEn/firstNameAr/lastNameAr/nationalId/birthDate; pay/position excluded): see decision log. The list is a proposal for Bot-001/Khaled to confirm.
- (f) G1 — `product module "hr"` does not exist. Self-service SPEC §5 says permissions are "added to the registry (product module `hr`)". HR SPEC §4 says "No product module named `hr` exists", NAV.md §2 row 1 and REGISTRY.md §4 both put `hr_self` under `hr_self_service`, and live code has no `hr` product module. `hr` is only the sidebar group and the docs folder. The SPEC §5 parenthetical is stale; the registry entry must use `hr_self_service`. Doc correction in the PR, not a code decision.
- (g) G2 — `request_change` missing from NAV.md and REGISTRY.md. Self-service SPEC §5 names two actions (`read`, `request_change`); NAV.md §2 row 1 and REGISTRY.md §4 name only `read:hr_self`. No activity-log event name exists for `request_change` anywhere. Covered by D-SS-1 (recommended: `hr_self.change_requested` / `hr_self.change_decided` + `decide` action). Confirm with Bot-001/Khaled.
- (h) G3 — no `request_change` / `hr_self` locale keys exist. The `request_change` label text has no source; the en/ar strings (`Request change` / `طلب تغيير`) are proposals. NAV.md §5 requires native review of Arabic labels. Confirm with Bot-001.
- (i) G4 — Arabic label mismatch for "My HR". NAV.md §2 row 1: `موارد البشرية الخاصة بي`. REGISTRY.md §2 and live `product-modules.ts:411`: `موارد بشرية الخاصة بي` (no `ال` on بشرية). Recommended answer: the live product-module label is the default, with native review. Confirm with Bot-001.
- (j) G5 — soft-dependency wording vs code. REGISTRY.md §2 lists `hr_self_service` softDependsOn as "each owning HR module (a card shows only when its module is on)", and NAV.md §4 says the same. Live code (`product-modules.ts:416-419`) deliberately encodes no soft edge, with a comment explaining why. The docs' table column implies an encodable edge that does not exist; the per-card runtime gate is the real mechanism. No code change — do not try to "fix" the missing edge.
- (k) G6 — reads while the module is off. Self-service SPEC §2 says "routes refuse writes with the stable module-off code" but does not say what GET /me returns while off. Covered by D-SS-2 (recommended: reads stay open per H11). Confirm with Bot-001.
- (l) G7 — "see module 13" for scope. Self-service SPEC §5 says scope is "applied in the service, see module 13". No module 13 is identified in the HR SPEC or the issues list (12 modules + HR Core); the rules engine (#468) is a different module and is blocked on payroll. Covered by D-SS-3 (recommended: own-scope enforcement lives in the self-service service via the member link). Confirm with Bot-001 where the own-scope enforcement actually lives.
- (m) G8 — section gating vs owning-module permissions. R2 gates a section on the owning module being "enabled and entitled" and NAV.md §3 gates the My HR sidebar item on `read:hr_self` alone. Nothing states whether a section additionally requires the owning resource's read permission or relies on `read:hr_self` + own scope through the owning service. Covered by D-SS-3 (recommended: the owning service enforces its own permission + own scope). Confirm with Bot-001.
- (n) G9 — D-HR-21 sensitive-access log vs own reads. D-HR-21 is APPROVED ("Yes for compensation and payslips"), but the employee module notes the log is not built (D-EMP-3). For /me this is consistent — own payslips use the own-record permission, not `read_sensitive` (R3) — but the build should not add a sensitive-read log event for own reads. Confirm with Bot-001.
- (o) G10 — `hr_profile_change_requests` has no registry footprint. The table (self-service SPEC §3) is the module's only new table, but REGISTRY.md does not list it as a resource and no permission beyond `request_change:hr_self` is named for approving/deciding requests. Covered by D-SS-1 (recommended: `decide` action on `hr_self`, HR Admin / HR Officer per D-HR-22, requester ≠ decider). Confirm with Bot-001.
- (p) #468 rules engine is blocked (hard dependency payroll #469 not merged, blocked by D-18 statutory signer), so #471 started as the next unblocked backlog item after #470 merged. #471 does not depend on #468.
- (q) Payslips are hidden until payroll (#469) merges — there is no payslip service to call on dev; do not build a payslip read against payroll tables or a stub. Payslip actions stay hidden the same way reimbursement stayed refused in expenses until payroll.
- (r) Self-service SPEC §9 still lists D-HR-20 as OPEN though DECISIONS.md shows it APPROVED 2026-12-01. The SPEC is stale; do not edit the SPEC's decision table without Bot-001.
- (s) Self-service SPEC §3 says "No new business tables" and in the same section lists `hr_profile_change_requests`. The build brief resolves it: the table lands as migration 0096; if it is out of v1 scope, the PR takes no migration at all. Record the resolution here, do not edit the SPEC.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-05 | Gate | GitHub API helper only (no clone, no build, no test run): issue #471 open; D-HR-20 APPROVED 2026-12-01 in DECISIONS.md; employee PR #513, leave PR #573, attendance PR #529 + web UI #647, expenses PR #754 MERGED 2026-12-05T19:10:22Z (merge commit 920f5fae, head 69f3aecb, CI 8/8) — hard deps verified; payroll #469 NOT merged (blocked by D-18) so payslips hidden; #479 checked through comment 7444130953, no new comment addressed to Bot-007 | Gate verified (coordinator, GATE.md 2026-12-05 ~21:36 EET). G1 ticked on dev by PR #823 (merged 2026-12-05T19:58:03Z, c4006b0a); dev CI to be confirmed green before the PR opens |
| 2026-12-05 | SS-03 | GitHub API helper only: `packages/db/drizzle/meta/_journal.json` on dev head 6208ab90 — 96 entries, tail idx 95 `0095_hr_expenses` (when 1796492291635) | 0096 still the next free number; re-verify the live journal at merge time, renumber if another PR takes 0096 first |
| 2026-12-05 | SS-01–SS-11 | (docs written at kickoff; no code yet) | Pending — CI is the proof; do not claim green until CI says so |
| 2026-12-05 | SS-10 | Screenshots | PENDING human inspection (en/ar, light/dark, desktop/mobile) — never claimed inspected |

### Commits (branch bot-007/hr-self-service)
- contracts: 25684e1c69a1906121e027a0fe0e94a73ce1f3ac
- migration: bf90e3092700498d72af766cc5d21042042bf354
- server: a8558e01ba62bf764fed1493a2a1b3d96f402b2b
- web: 01ab1617d7ea2e9d0c2221de5069b82297401d2e
- docs: 1ba6d30a9adbd14c494f0eafaf75df1beb6cc749
