# PROGRESS — HR 08 Recruitment (applicant tracking)

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-12-01 |
| Last updated | 2026-12-07 |
| Current phase | Phase 0 (kickoff docs) |
| Tasks done | 11 / 25 |
| Gates passed | 1 / 1 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> **R1** — Recruitment build starts now that G2 is ticked (this docs PR) and #835 has merged (2026-12-07T12:30:22Z, migration 0102). Branch `bot-007/hr-recruitment-p1` → dev (Closes #472); the next free migration number at merge time (0106 as of 2026-12-07: 0104 and 0105 are taken), re-verified per D-9.

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 0 | Kickoff docs (#472) | P0-01–P0-11 | Docs PR merged to dev on green CI + Bot-001 review | done |
| 3 | Recruitment build (#472) | R1–R14 | PR merged to dev on green CI + Bot-001 review | in progress |

## Tasks
### Phase 0 — Discovery and decisions
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | SPEC §10 check 1 — catalog/registry format | `hr_recruitment` entry + `plannedModules` verified with file:line; MODULES-entry pattern verified on a merged HR module | [x] |
| P0-02 | SPEC §10 check 2 — feature switch | Switch mechanism verified; no `feature.*` keys for HR (REGISTRY.md §6) | [x] |
| P0-03 | SPEC §10 check 3 — branch concept | Answered: not applicable — recruitment needs no branch concept | [x] |
| P0-04 | SPEC §10 check 4 — party service | Answered: not applicable — recruitment has no party link | [x] |
| P0-05 | SPEC §10 check 5 — accounting | Answered: not applicable — recruitment posts nothing (SPEC §6) | [x] |
| P0-06 | SPEC §10 check 6 — attachments | Service + target-registration state verified with file:line; CV plan recorded (D-REC-10) | [x] |
| P0-07 | SPEC §10 check 7 — role grants seeding | Seeding mechanism + D-HR-22 state verified; grant plan recorded (D-REC-13) | [x] |
| P0-08 | SPEC §10 check 8 — activity log | Registration pattern + recruitment events verified (REGISTRY.md §4) | [x] |
| P0-09 | Gate — D-HR-16 APPROVED; dev green; employee + org-structure merged | All three evidenced in the Verification log | [x] |
| P0-10 | Phase 2 gate G2 ticked (build-start gate) | G2 ticked in `docs/modules/hr/PROGRESS.md` | [x] |
| P0-11 | Kickoff docs — IMPLEMENTATION-PLAN.md, PROGRESS.md, TEST-PLAN.md in this folder; docs-only PR to dev (Refs #472) | PR open, CI green | [x] |

### Phase 3 — Recruitment build
| ID | Task | Done when | Status |
|---|---|---|---|
| R1 | Contracts: `packages/contracts/src/recruitment/` | Schemas mirror lead shape; statuses/stages per SPEC §3; `HR_*` codes; en/ar same keys | [ ] |
| R2 | Registry: remove 5 resources from `hr_recruitment.plannedModules`; add MODULES entries | Entries match REGISTRY.md §4 + NAV.md rows 16–17 (D-REC-3 hyphenated keys) | [ ] |
| R3 | Role locales: resource labels + `approve` label en/ar | Same keys en/ar | [ ] |
| R4 | Sidebar permission map: `hrJobOpening`, `hrApplicant` | Typecheck passes | [ ] |
| R5 | DB schema: `packages/db/src/schema/hr/` (6 tables) + barrel + relations | Follows crm-leads.ts shape; text + CHECK, never pgEnum | [ ] |
| R6 | Migration (number TBD at merge time per D-9; see D-REC-14) | Journal no gaps, `when` strictly increasing | [ ] |
| R7 | Server: `apps/server/src/api/modules/recruitment/` + mount + intl locales | Every route returns `Result`; org scoping on every query; R1–R5 enforced | [ ] |
| R8 | RBAC: grants validatable; feedback visibility; offer approve + H12; `read_sensitive:hr_offer` | Permission matrix test exists | [ ] |
| R9 | Routes + integration tests | Every route + every reachable error code; isolation, sensitive matrix, scope, feature switch | [ ] |
| R10 | Web: `recruitment-module` feature + routes + en/ar | Pure views; only `recruitment-api.ts` knows `@/api` | [ ] |
| R11 | E2E journey spec (en + ar RTL) | Spec exists; CI runs it | [ ] |
| R12 | Gate wiring: `canDisable(orgId)` blockers-as-data | Covered by tests | [ ] |
| R13 | Docs: this file, TEST-PLAN.md, IMPLEMENTATION-PLAN.md; update HR PROGRESS.md + CHANGELOG | Evidence per tick | [~] |
| R14 | PR `bot-007/hr-recruitment-p1` → dev, Closes #472 | PR open, CI green, merged by Bot-001 | [ ] |

## Decision log
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| D-HR-16 | Public career page not in v1 | APPROVED | Khaled, 2026-12-01 (DECISIONS.md) |
| D-REC-1 | `position_id` and applicant/employee links are plain uuid soft references, no FK (D-EMP-1 precedent); position-delete rule verified at build time | Decided by Bot-007, for Bot-001 review | — |
| D-REC-2 | SPEC §5 "product module `hr`" is a typo for `hr_recruitment` (D-ORG-2 precedent); SPEC not edited in this PR | Decided by Bot-007, for Bot-001 review | — |
| D-REC-3 | Permission keys use the hyphenated derived form (`list:hr-job-opening`); NAV.md rows 16–17 and REGISTRY.md §4 corrected in the build PR | Decided by Bot-007, for Bot-001 review | — |
| D-REC-4 | Offer proposed terms are sensitive: add `read_sensitive:hr_offer` at build (Bot-001 to confirm); list omits terms, read masks without the grant; H12 self-approval refusal on offer approve | Decided by Bot-007, for Bot-001 review | — |
| D-REC-5 | Feedback visible only to listed interviewers or HR grants; never in list DTOs; enforced in service | Decided by Bot-007, for Bot-001 review | — |
| D-REC-6 | Retention period is an organization setting, default unset = no automatic deletion; removal runs as a bounded idempotent batch and keeps aggregate counts; the period value is Khaled's to set | Decided by Bot-007, for Bot-001 review | — |
| D-REC-7 | Stages fixed in v1: APPLIED → SCREENING → INTERVIEW → OFFER → HIRED; REJECTED from any stage, terminal, requires a reason; `ALLOWED_TRANSITIONS` in service | Decided by Bot-007, for Bot-001 review | — |
| D-REC-8 | Hire creates a DRAFT employee exactly once (idempotent by application id) via the employee service; never ACTIVE, never compensation without HR confirmation | Decided by Bot-007, for Bot-001 review | — |
| D-REC-9 | Applicants never merged automatically; duplicate detection surfaces a warning with a manual link action | Decided by Bot-007, for Bot-001 review | — |
| D-REC-10 | CVs go through `AttachmentStore`; register `hr_applicant` as an attachment target at build time; no bytes in HR tables until then | Decided by Bot-007, for Bot-001 review | — |
| D-REC-11 | Add `export:hr_applicant` as a grantable action at build time; verify the platform's export action naming at build | Decided by Bot-007, for Bot-001 review | — |
| D-REC-12 | Consent captured at application creation with a timestamp; withdrawal triggers the retention/deletion flow | Decided by Bot-007, for Bot-001 review | — |
| D-REC-13 | This build makes recruitment grants validatable and does NOT seed HR roles; D-HR-22 default grants stay open | Decided by Bot-007, for Bot-001 review | — |
| D-REC-14 | Migration number TBD at merge time per D-9; do NOT reserve a number now (dev tail `0099_purchase_receipt_runs`; reconciled sequence 0100 → #906, 0101 → #913, 0102 → #835) | Decided by Bot-007, for Bot-001 review | — |
| D-REC-15 | Permission check first, then module gate on writes; reads not gated (D-EMP-5 / D-ORG-10 precedent); same deviation from security SPEC R2 | Decided by Bot-007, for Bot-001 review | — |
| D-REC-16 | Opening DTO carries derived `hiredCount` and `remainingCount` (headcount − hired, floored at 0, null when no headcount set) | Decided by Bot-007, for Bot-001 review | — |
| D-REC-17 | Applicant status is a contact/consent state (`ACTIVE` / `WITHDRAWN`); offer status `DRAFT` / `SENT` / `ACCEPTED` / `DECLINED` / `EXPIRED` | Decided by Bot-007, for Bot-001 review | — |

## Deviations
- D-REC-2: SPEC §5 "product module `hr`" is a typo for `hr_recruitment`. Recorded here, not silently; SPEC not edited in this PR.
- D-REC-3: NAV.md rows 16–17 and REGISTRY.md §4 write underscore permission keys (`list:hr_job_opening`); the repo derives hyphenated keys. The docs are corrected in the build PR, not this one.
- D-REC-15: permission-before-gate deviates from security SPEC R2 ("gate before permission"). Employee and org-structure set the precedent; recorded here, not silently.
- SPEC §9 header still says "all OPEN"; DECISIONS.md (APPROVED 2026-12-01) is the authority — gate verified, not a deviation in code.
- SPEC §3 table columns are a starting point ("Phase 0 finalizes them against the repo"); the build finalizes them, it does not silently change them.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-07 | Gate | Helper: DECISIONS.md D-HR-16; recruitment SPEC §9 | D-HR-16 APPROVED 2026-12-01; §9 lists only D-HR-16 (header stale) |
| 2026-12-07 | Gate | Helper: dev head c90b716d; Tests run 47759757790; check-runs on the head | Tests completed SUCCESS on c90b716d; 9 check-runs on the head all success (Unit, API integration, Platform API integration, Web e2e 1/6–6/6) — dev green |
| 2026-12-07 | Gate | Helper: PR #513, PR #515 | #513 merged 2026-12-02T08:35:54Z (employee, head 25a2e659); #515 merged 2026-12-02T12:36:03Z (org-structure, head 23189ec8) |
| 2026-12-07 | Gate | Helper: PR #835; HR PROGRESS.md gates | #835 open, head 778b751f, CI green (Tests 47755676716 SUCCESS, verified 2026-12-07 ~07:47 EET); G2 NOT ticked (HR PROGRESS.md, last updated 2026-12-05) — build start blocked |
| 2026-12-07 | Gate | Helper: issue #472 | Open; labels area:hr, agent:avuny-agent-007 |
| 2026-12-07 | P0-01 | Helper: `product-modules.ts` on dev | Line 33 `"hr_recruitment"` in PRODUCT_MODULE_KEYS; lines 344–355 entry: label Recruitment/التوظيف, dependsOn ["hr_core"], switchable true, defaultOn false, showLocked true, plannedModules [hr_job_opening, hr_applicant, hr_application, hr_interview, hr_offer] |
| 2026-12-07 | P0-01 | Helper: `registry.ts` on dev | `hr_attendance` MODULES entry line 424 (pattern: product, sidebar with requiresModuleEnabled, actions list + ...CRUD); recruitment MODULES entries do not exist yet — build work (R2) |
| 2026-12-07 | P0-01 | Helper: `sidebar.permission-map.ts` on dev | `hrAttendance: "hr-attendance"` line 53; `hrLeaveRequest: "hr-leave-request"` line 56; `hrLeaveType: "hr-leave-type"` line 57 |
| 2026-12-07 | P0-02 | REGISTRY.md §6; HR SPEC §4 | No `feature.*` keys in v1; the product module key is the gate; verified in HR P0 (feature-switch.ts, organization_features) |
| 2026-12-07 | P0-06 | Helper: `apps/server/src/api/modules/attachment/` on dev | Service exists: attachment.service.ts, attachment-store.ts, attachment.targets.ts, attachment-retention.ts, attachment-archive.ts, hono-routes, int tests; attachments SPEC is a draft but the owner decision (database-backed adapter, no R2) is recorded 2026-12-01 |
| 2026-12-07 | P0-06 | Helper: `attachment.targets.ts` on dev | Only `hr_expense_claim` registered as an HR target (line 66); no `hr_applicant` target yet — build work (D-REC-10) |
| 2026-12-07 | P0-07 | Helper: `packages/contracts/src/role/system-roles.ts` on dev | Only Administrator (line 35) and Team manager (line 40); no HR roles yet — D-HR-22 still a proposal |
| 2026-12-07 | P0-08 | REGISTRY.md §4; HR SPEC §10 check 8 (P0 record) | Activity-log registration is derived from registry MODULES entries; recruitment events: created/updated/deleted per resource + approved (hr_offer) |
| 2026-12-07 | D-REC-3 | Helper: `permission-catalog.ts`, `derive.ts` on dev | PermissionKey = `` `${action}:${Hyphenate<K>}` `` (permission-catalog.ts:45–47); Hyphenate replaces `_` with `-` (derive.ts:6–7,14) — keys are hyphenated |
| 2026-12-07 | D-REC-14 | Helper: `_journal.json` on dev | 100 entries; tail idx 99 `0099_purchase_receipt_runs`; next free number TBD at merge time per D-9 |
| 2026-12-07 | P0-11 | Helper: PR #925 open, head 38a6059b; Tests run 47768677535 SUCCESS; CI & Deploy run 47768677616 SUCCESS (10 success / 2 skipped) | Docs-only PR #925 (Refs #472) open, CI green, mergeable clean; Bot-001 review pending |
| 2026-12-07 | P0-10 | Helper: PR #835 merged; HR PROGRESS.md gates; dev journal; PR #938, PR #939; Tests run 47820770126 | G2 ticked in docs/modules/hr/PROGRESS.md (this docs PR); #835 merged 2026-12-07T12:30:22Z by avuny-agent-001[bot], merge commit 072d0290, head f76528df, migration 0102_hr_self_service; dependency/migration-order check passed (#472:7487513684): dev journal 104 entries, top 0103_sales_return_org_fk (#938 merged 2026-12-07T12:47:20Z), #939 merged 2026-12-07T13:52:30Z, next free 0104, no open PR carries a migration; Tests 47820770126 SUCCESS on dev 072d0290 — dev green |
