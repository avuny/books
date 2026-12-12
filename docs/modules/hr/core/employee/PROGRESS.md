# PROGRESS — HR 01 Employee master

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-12-01 |
| Last updated | 2026-12-02 |
| Current phase | Phase 1 |
| Tasks done | 0 / 14 |
| Gates passed | 0 / 1 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> **E1** — Contracts: build `packages/contracts/src/employee/` (constants, schemas, errors, locales en/ar, tests) per the lead copy model.

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 1 | Employee master (#463) + security module 13 (#464) | E1–E14 | PR merged to dev on 5/5 green CI + Bot-001 review | in progress |

## Tasks
### Phase 1 — Employee master
| ID | Task | Done when | Status |
|---|---|---|---|
| E1 | Contracts: `packages/contracts/src/employee/` | Schemas mirror lead shape; statuses DRAFT/ACTIVE/ON_LEAVE/SUSPENDED/TERMINATED; `HR_EMPLOYEE_*` codes; en/ar same keys | [~] |
| E2 | Registry: remove `employee` from `hr_core.plannedModules`; add `employee` MODULES entry | Entry matches REGISTRY.md §4 + NAV.md L19 | [ ] |
| E3 | Role locales: resource + terminate + read_sensitive labels en/ar | Same keys en/ar | [ ] |
| E4 | Sidebar permission map: `employee: "employee"` | Typecheck passes | [ ] |
| E5 | DB schema: `packages/db/src/schema/hr/` (5 tables) + barrel + relations | Follows crm-leads.ts shape; text + CHECK, never pgEnum | [ ] |
| E6 | Migration 0076 (verify number at merge time) | Journal no gaps, `when` strictly increasing | [ ] |
| E7 | Server: `apps/server/src/api/modules/employee/` + mount + intl locales | Every route returns `Result`; org scoping on every query; R1–R6 enforced | [ ] |
| E8 | RBAC / #464: grants validatable; Viewer list gap decided | Permission matrix test exists | [ ] |
| E9 | Routes + integration tests | Every route + every reachable error code; isolation, sensitive matrix, scope, feature switch | [ ] |
| E10 | Web: `employee-module` feature + routes + en/ar | Pure views; only `employee-api.ts` knows `@/api` | [ ] |
| E11 | E2E journey spec (en + ar RTL) | Spec exists; CI runs it | [ ] |
| E12 | Gate wiring: `canDisable(orgId)` blockers-as-data | Covered by tests | [ ] |
| E13 | Docs: this file, TEST-PLAN.md, IMPLEMENTATION-PLAN.md; update HR PROGRESS.md + CHANGELOG | Evidence per tick | [~] |
| E14 | PR `bot-007/hr-employee-p1` → dev, Closes #463, Refs #464 | PR open, CI 5/5 green, merged by Bot-001 | [ ] |

## Decision log
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| D-HR-2 | Employee link to Party is optional, no duplicate master | APPROVED | Khaled, 2026-12-01 (DECISIONS.md) |
| D-HR-3 | National id encrypted with per-org key if a field-encryption helper exists, otherwise mask and restrict | APPROVED | Khaled, 2026-12-01 (DECISIONS.md) |
| D-EMP-1 | department/position/branch/party/user ids are plain uuid soft references, no FK | Decided by Bot-007, for Bot-001 review | — |
| D-EMP-2 | No field-encryption helper exists in the repo; D-HR-3 fallback applies (mask + restrict, plain text storage) | Decided by Bot-007, for Bot-001 review | — |
| D-EMP-3 | List DTO omits sensitive fields; get masks unless `read_sensitive:employee`; D-HR-21 sensitive-read access log built in #464 (one required `employee.sensitive_read` entry per unmasked disclosure) | Decided by Bot-007, for Bot-001 review | — |
| D-EMP-4 | `terminate:employee` is a grantable action, event `employee.terminated`, TERMINATED terminal | Decided by Bot-007, for Bot-001 review | — |
| D-EMP-5 | Permission check first, then module gate on writes (lead precedent); deviates from security R2 | Decided by Bot-007, for Bot-001 review | — |
| D-EMP-6 | Activate/suspend via `update` with `status` limited to ACTIVE/SUSPENDED (no `activate` action in REGISTRY.md). Amended 2026-12-02 (fix on PR #513): the update schema now accepts the FULL status enum and the service rejects any target other than ACTIVE/SUSPENDED with HR_EMPLOYEE_INVALID_TRANSITION (409) — the rejection moved from schema validation (422) to the service, which is what the service + integration tests expect. Intent preserved: `update` still cannot set TERMINATED / ON_LEAVE / DRAFT. | Decided by Bot-007, for Bot-001 review | — |
| D-EMP-7 | Employee service never sets ON_LEAVE (leave module owns it, #467) | Decided by Bot-007, for Bot-001 review | — |
| D-EMP-8 | Scope applied in service (all / direct reports / own); scoped grants live in #464 (`hr_scope` actions + shared resolver, no grant resolves to own) | Decided by Bot-007, for Bot-001 review | — |
| D-EMP-9 | `grade_id` omitted (absent from SPEC §3) | Decided by Bot-007, for Bot-001 review | — |
| D-EMP-10 | Verify whether `packages/contracts/src/index.ts` is build-generated before hand-editing | Open | — |
| D-EMP-11 | `hr_core` soft-depends on `sales` + `purchasing` in PRODUCT_MODULES: the employee vendor link (D-HR-2) is validated through the party module (`employee/deps.ts` → `assertActiveRole`), and party is shared by sales and purchasing, so the S1-02 module-deps test requires both edges declared (same precedent as `core` → `purchasing`). Soft only — nothing is gated on sales/purchasing. | Decided by Bot-007, for Bot-001 review | — |

## Deviations
- D-EMP-5: permission-before-gate deviates from security SPEC R2 ("gate before permission"). Lead code is the precedent; recorded here, not silently.
- D-EMP-6: `status` in the update body deviates from the lead pattern (lead rejects a smuggled status with 409) because employee has no `activate` lifecycle endpoint in REGISTRY.md. Amended 2026-12-02: the update schema accepts the full enum and the service 409s disallowed targets, so the schema no longer narrows `status` to ACTIVE/SUSPENDED — the transition table is the single authority.
- Type fix 2026-12-02 (PR #513): Drizzle `date()` columns are strings — the mapper passes birth/hire/termination dates through, the service writes YYYY-MM-DD strings, and the terminate reason lives only on the hr_employee_job_history row (no `terminationReason` on hr_employees or the DTO).
- SPEC §9 header still says "all OPEN"; DECISIONS.md (APPROVED 2026-12-01) is the authority — gate verified, not a deviation in code.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-02 | Gate | Helper: DECISIONS.md D-HR-2/D-HR-3; employee SPEC §9 | Both APPROVED 2026-12-01; §9 lists only D-HR-2/D-HR-3 |
| 2026-12-02 | Gate | Helper: PR #504 merged 2026-12-02T06:35:12Z, merge commit 2a3cd903388a22925919da60e53b6997689d336d | D-HR-25 gate cleared |
| 2026-12-02 | Gate | Helper: dev head 9a1575d04ada5a43b7fcff3e57964838e7590398; check-runs | Unit, API integration, Platform API integration, Web e2e all success — dev green |
| 2026-12-02 | Gate | Helper: #479 comments since 7336110822 | 69 total, max 7337253763; none addressed to Bot-007; Decisions log unchanged for HR |
| 2026-12-02 | D-EMP-2 | Helper code search "encrypt" / "field encryption" | No field-encryption helper; only platform-auth crypto (unrelated) |
| 2026-12-02 | D-EMP-11 | Helper: module-deps.test.ts S1-02 failure on PR #513 head `8f0e4b5e` (employee imports party → hr_core -> sales/purchasing undeclared); `employee/deps.ts` imports `assertActiveRole` from `../party/deps.js` | Added `softDependsOn` sales + purchasing to `hr_core` in `product-modules.ts`; CI re-run pending |
