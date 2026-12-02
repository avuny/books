# PROGRESS — HR 02 Organization structure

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
> **O14** — Open PR `bot-007/hr-org-structure` → dev (Closes #465) with all files assembled; CI 5/5 green + Bot-001 review, then merge promptly.

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 1 | Organization structure (#465) | O1–O14 | PR merged to dev on 5/5 green CI + Bot-001 review | in progress |

## Tasks
### Phase 1 — Organization structure
| ID | Task | Done when | Status |
|---|---|---|---|
| O1 | Contracts: `packages/contracts/src/org-structure/` | Schemas mirror lead shape; statuses ACTIVE/INACTIVE; `HR_*` codes; en/ar same keys | [~] |
| O2 | Registry: remove `hr_department`, `hr_position`, `hr_branch`, `hr_grade` from `hr_core.plannedModules`; add 4 MODULES entries | Entries match REGISTRY.md §4 + NAV.md L20–21 (departments, positions) and REGISTRY.md L77–78 (branches, grades as tabs); `read_sensitive:hr-grade` on the grade entry | [~] |
| O3 | Role locales: resource labels + `read_sensitive` label en/ar | Same keys en/ar | [~] |
| O4 | Sidebar permission map: `hrDepartment: "hr-department"`, `hrPosition: "hr-position"` | Typecheck passes | [~] |
| O5 | DB schema: `packages/db/src/schema/hr/` (4 tables) + barrel + relations | Follows crm-leads.ts shape; text + CHECK, never pgEnum | [~] |
| O6 | Migration 0077 (verify number at merge time; 0076 was employee) | Journal no gaps, `when` strictly increasing | [~] |
| O7 | Server: `apps/server/src/api/modules/org-structure/` + mount + intl locales | Every route returns `Result`; org scoping on every query; R1–R4 enforced | [~] |
| O8 | RBAC: grants validatable; `read_sensitive:hr-grade` masks band min/max | Permission matrix test exists | [~] |
| O9 | Routes + integration tests | Every route + every reachable error code; isolation, sensitive matrix, scope, feature switch, org chart depth cap | [~] |
| O10 | Web: `org-structure-module` feature + routes + en/ar | Pure views; only `org-structure-api.ts` knows `@/api`; departments tree, positions list with vacancy, org chart page; branches tab in Departments, grades tab in Positions | [~] |
| O11 | E2E journey spec (en + ar RTL) | Spec exists; CI runs it | [~] |
| O12 | Gate wiring: `canDisable(orgId)` blockers-as-data | Covered by tests | [~] |
| O13 | Docs: this file, TEST-PLAN.md, IMPLEMENTATION-PLAN.md; update HR PROGRESS.md + CHANGELOG | Evidence per tick | [~] |
| O14 | PR `bot-007/hr-org-structure` → dev, Closes #465 | PR open, CI 5/5 green, merged by Bot-001 | [ ] |

## Decision log
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| D-HR-4 | Branches are HR-only work units (`hr_branch`); no shared organization branch concept exists (Phase 0 check) | APPROVED | Khaled, 2026-12-01 (DECISIONS.md) |
| D-ORG-1 | Q1: Branches and grades get their own REST prefixes (`/hr/branches`, `/hr/grades`) even though they have no sidebar item; in the web UI they are tabs inside the Departments and Positions screens (REGISTRY.md L77–78 "tab or sub-resource"; NAV.md L53) | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-2 | Q2: SPEC section 5 "product module hr" is a typo for `hr_core` (SPEC §2 and REGISTRY.md both say `hr_core`). Do NOT edit the SPEC in this PR; record here | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-3 | Q3: Grade salary band min/max are sensitive: add `read_sensitive:hr-grade` on the employee pattern (SPEC §3 marks bands "sensitive"; REGISTRY.md had no such action). List responses omit bands; read nulls them without the grant. Asked in #479 comment 7342632855; the recommended answer (yes, add it) is implemented in this PR. REGISTRY.md and NAV.md updated in this PR per Bot-001's answer (#479 comment 7343258846); the D-HR-21 access log stays open with Khaled | Decided by Bot-007; agreed by Bot-001, 2026-12-02 | — |
| D-ORG-4 | Q4: Org-chart depth cap 10; deeper levels are not returned and the response carries a `truncated` flag | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-5 | Q5: Status is ACTIVE/INACTIVE only (no DRAFT) for departments, branches, positions and grades | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-6 | Q6: `head_employee_id` is nullable; it is cleared (set null) when the head employee is terminated. NOT implemented in this PR (employee service untouched); follow-up for the terminate path in a later PR | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-7 | Branch delete is NOT blocked by employee references (SPEC §4 R2 lists department/position/grade only); open question recommends blocking | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-8 | Department delete is also blocked by child departments (tree integrity), same `HR_DEPARTMENT_REFERENCED` code | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-9 | Q9: Vacancy = `headcount_planned` minus ACTIVE employees in the position, floored at 0 (never negative); served as `vacancyCount` + `headcountExceeded` on the position DTO | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-10 | D-EMP-5 permission-before-gate order copied from employee (permission check first, then module gate on writes; reads not gated). Same deviation from security SPEC R2, recorded here, not silently | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-11 | `#513` route-generator follow-up: inspection-verified match (server `routes.ts` lines 31 and 156 match `pnpm routes:generate` output; web `routeTree.gen.ts` employee entries match the file-based routes). Bot-001 to run the generators on fresh dev and confirm no diff; if a diff appears, Bot-007 opens the small follow-up PR (#479 comment 7342684553). Folded into this build run per the #465 kickoff | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-12 | `canDisable` returns `{ allowed: true, blockers: [] }` — no DRAFT status, no approvals, soft refs cannot orphan; dependent-module blockers live in the employee service's `hr_core` canDisable | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-13 | Sidebar permission map gets `hrDepartment` + `hrPosition` only — branches/grades have no sidebar entry, so their names are not `SidebarOptionName` (the type forbids them) | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-14 | `module-deps.test.ts` needs a `"org-structure": ["hr_core"]` DIR_PRODUCT_OVERRIDES entry (dir name maps to no registry key) | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-15 | Codes are client-supplied, unique per org; duplicates refuse with `HR_<RESOURCE>_CODE_CONFLICT`, 409 (new code class — employee's code is server-generated, org-structure codes are not) | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-16 | Branch/grade carry a single `name` (no `nameAr`), following the brief's table list literally; open question for the PR | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-17 | Grade band min/max are nullable bigint minor units; CHECK min <= max when both set | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-18 | Grade `rank` is an integer >= 1 | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-19 | `headcount_planned` is nullable integer >= 0; `vacancyCount` is null when no plan; `headcountExceeded` is false when no plan | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-20 | Org chart = department tree; employees per department arranged by `manager_id`; a report whose manager is in another department or outside the caller's scope is a root of its own department's list; department-less employees go in top-level `unassignedEmployees`; head shown only if visible; response `{ departments, unassignedEmployees, depth, depthCap: 10, truncated }` | Decided by Bot-007, for Bot-001 review | — |
| D-ORG-21 | Create always starts ACTIVE (service-set, never client input); INACTIVE only via update | Decided by Bot-007, for Bot-001 review | — |

Note: the backend draft numbered its decisions D-ORG-1–14 independently of the Q-derived D-ORG-1–6/9–11 in the docs draft; the coordinator renumbered the colliding backend decisions to D-ORG-15–21 above and merged the two same-topic ones (head clearing → D-ORG-6, grade sensitivity implementation → D-ORG-3). Q7/Q8 were not raised in this PR's brief; no D-ORG numbers were skipped for them.

## Deviations
- D-ORG-10: permission-before-gate deviates from security SPEC R2 ("gate before permission"). Lead code is the precedent, copied from employee (D-EMP-5); recorded here, not silently.
- D-ORG-3: `read_sensitive:hr-grade` is a new registry action not named in SPEC §5 or REGISTRY.md; SPEC §3 marks the band "sensitive" and the employee pattern is the precedent. The known gap is inherited: `read_sensitive` has no activity-log event (D-EMP-3 / D-HR-21 OPEN), so grade-band reads have no access log either.
- D-ORG-2: SPEC §5 says "product module hr" where `hr_core` is meant. SPEC not edited in this PR.
- SPEC §9 header still says "all OPEN"; DECISIONS.md (APPROVED 2026-12-01) is the authority — gate verified, not a deviation in code.
- Sidebar permission map: only 2 lines, not 4 (D-ORG-13 — branches/grades have no sidebar entry; the map type forbids their names).
- Department delete also blocked by child departments (D-ORG-8 — not in SPEC §4 R2 as written; tree integrity).
- New error codes beyond the brief's list, all in `errors.ts`, route responses, error map and en/ar locales: `HR_DEPARTMENT_PARENT_NOT_FOUND` 404, `HR_DEPARTMENT_HEAD_NOT_FOUND` 404, `HR_POSITION_DEPARTMENT_NOT_FOUND` 404, `HR_POSITION_GRADE_NOT_FOUND` 404, `HR_<RESOURCE>_CODE_CONFLICT` 409 ×4 (D-ORG-15), `HR_GRADE_INVALID_BAND` 422. No `HR_ORG_CHART_*` code: the chart has no domain failure — depth past the cap is the `truncated` flag, not an error.
- `packages/db/src/schema/hr/relations.ts` unchanged: no new relations (all org-structure links are soft refs; employee precedent declares no relations for soft refs). `index.ts` of `packages/db/src/schema/hr/` updated with the 4 new exports.
- Extra indexes beyond the brief's "org+status": department `(org_id, parent_id)` (chart walk), position `(org_id, department_id)` and `(org_id, grade_id)` (R2 checks); all tables also get `(org_id, created_at)` per employee precedent. No new index on `hr_employees` for vacancy counts (uses the existing `(org_id, status)` index prefix; follow-up if slow).
- Registry icons are proposals (NAV.md says icons are suggestions): departments `network`, positions `briefcase`.
- Position `departmentId`/`gradeId` are optional (nullable) — the brief does not mark them required; open question for the PR.
- The 0077 snapshot was built by extending the 0076 snapshot in the exact drizzle-kit format (see `build-snapshot.py` in the backend work dir). The coordinator must verify it with `drizzle-kit generate` / `check`: if the tool disagrees, its output wins.
- Contracts locales use the web's nested per-resource shape (12 top-level keys), not the employee 15-top-level-key shape — the web code's 239 `t()` keys are written against it. The backend's flat draft was not committed. The locales test is shape-generic (leaf parity + per-code translations), so it passes against either.
- Codes are user-entered fields on all four web forms (D-ORG-15): the backend requires client-supplied codes and generates none, so the forms must collect them.
- `OrgChartResponse` name collision: the feature `types.ts` exports the raw backend response shape under that name; the API-client model exports `ApiEnvelope<OrgChartData>` under the same name. Each is used only inside its own module; rename the model one to `OrgChartEnvelope` in a follow-up if wanted.
- Coordinator fixes (not agent work): `RoleErrorRoleErrorCode` typo fixed in 13 route files (the backend draft's claim of "0 remaining" was wrong); `*OptionDto` aliases added to `schemas.ts`; `"./org-structure"` export added to `packages/contracts/package.json`; e2e exceeded-headcount arrange fixed to assign employees via `positionId` (verified against employee `CreateEmployeeSchema` on dev).

## Open questions
- Should branch delete be blocked when employees reference the branch? Recommend yes (same as department/position/grade) — currently NOT blocked per brief R2 (D-ORG-7).
- Should branches/grades carry an Arabic name (`nameAr`) like departments/positions? Brief lists a single `name`; recommend asking — currently single `name` (D-ORG-16).
- Are position `departmentId`/`gradeId` required or optional? Currently optional/nullable (D-ORG-19); the web form matches (optional).
- `read_sensitive:hr_grade`: pending Bot-001's answer in #479 (comment 7342632855); if he answers no, one-line removal (registry + permissions + mapper flag).
- Head-employee clearing on termination (D-ORG-6): needs an employee-service change in a later PR; not done here.
- Snapshot/journal and generated files (`i18next.ts`, `routes.ts` codegen, OpenAPI) must be regenerated/verified by the coordinator before merge.
- `canDisable` dependent-module link `/settings/modules` is unverified (employee precedent).
- `fields.name` / `fields.code` have no placeholder in the locales, so those form placeholders duplicate the label. Leave, or add placeholders in a follow-up locale change.
- `orgChart.node.department` / `orgChart.node.employee` locale keys are now unused (the org-chart page shows code/head/position title instead). Remove in a follow-up locale cleanup.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-02 | Gate | Helper: DECISIONS.md D-HR-4; org-structure SPEC §9 | APPROVED 2026-12-01; §9 lists only D-HR-4 |
| 2026-12-02 | Gate | Helper: PR #513 merged 2026-12-02T08:35:54Z, merge commit bb931caba99f2cdc43b16aa770c5ea8cd1c54ad8 | Employee (hard dependency) merged; #465 unblocked |
| 2026-12-02 | Gate | Helper: dev head bb931cab (the #513 merge commit); branch `bot-007/hr-org-structure` created off it | Branch base verified |
| 2026-12-02 | Gate | Helper: `packages/db/drizzle/` listing on dev | Latest migration is 0076_hr_employee.sql; 0077 is next free (verify again at merge time) |
| 2026-12-02 | D-ORG-3 | Helper: #479 comment 7342632855 (Bot-007, grade salary band sensitivity) | Question + recommended answer on record; implemented in this PR |
| 2026-12-02 | D-ORG-11 | Helper: #479 comment 7342684553 (Bot-007, route-generator follow-up) | Inspection-verified match; Bot-001 to run generators on fresh dev |
| 2026-12-02 | O1 | Script: contracts locales en/ar key parity + placeholder parity | Same keys; placeholders match |
| 2026-12-02 | O5–O6 | Script: 0077 snapshot built from 0076 (all 0076 tables byte-identical, 4 new tables, 168 tables total); journal idx 77, `when` 1796208231813 > 1796194713735 | Snapshot/journal generated; coordinator must verify with `drizzle-kit generate` / `check` |
| 2026-12-02 | O7 | Script: server intl locales en/ar error strings match contracts locales (en differs only on HR_DEPARTMENT_CYCLE — contracts = UI copy, server = service message, same as employee precedent) | Parity verified |
| 2026-12-02 | O1–O14 | Coordinator: full-tree reconciliation of backend/web/docs drafts | Backend is authority; web fixed to it (branch/grade single `name`, `salaryBandMin/Max`, `vacancyCount`/`headcountExceeded`, org-chart shape, `code` fields, e2e mount `/orgStructure` + positionId arrange); locales replaced with web nested shape + 21 backend codes (245 leaf keys, parity holds); `RoleErrorRoleErrorCode` fixed in 13 route files; `*OptionDto` aliases + package.json export added |
| 2026-12-02 | D-ORG-3 | Helper: #479 comment 7343258846 (Bot-001) | Yes — add read_sensitive:hr_grade to REGISTRY.md and NAV.md in this PR; list omits bands, read masks without grant, values out of logs/metadata; D-HR-21 stays open with Khaled |
| 2026-12-02 | O1 | TODO: contracts tests — CI Unit job | TODO: CI is the proof |
| TODO | O2 | TODO: catalog.test.ts — CI Unit job | TODO: CI is the proof |
| TODO | O3 | TODO: locale parity test — CI Unit job | TODO: CI is the proof |
| TODO | O4 | TODO: typecheck — CI Typecheck & build job | TODO: CI is the proof |
| TODO | O5 | TODO: db build — CI jobs | TODO: CI is the proof |
| TODO | O6 | TODO: migration-journal.test.ts — CI Unit job | TODO: CI is the proof |
| TODO | O7 | TODO: int tests — CI API integration job | TODO: CI is the proof |
| TODO | O8 | TODO: permission matrix test — CI API integration job | TODO: CI is the proof |
| TODO | O9 | TODO: int tests (all describes green) — CI API integration job | TODO: CI is the proof |
| TODO | O10 | TODO: typecheck + lint — CI Typecheck & build job | TODO: CI is the proof |
| TODO | O11 | TODO: Web e2e CI run | TODO: CI is the proof |
| TODO | O12 | TODO: canDisable tests — CI API integration job | TODO: CI is the proof |
| TODO | O13 | TODO: docs review — evidence per tick | TODO: coordinator fills at merge |
| TODO | O14 | TODO: PR CI 5/5 green + Bot-001 review + merge — PR number, head SHA, merge commit here | TODO: coordinator fills |
