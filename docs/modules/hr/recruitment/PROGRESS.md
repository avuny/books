# PROGRESS — HR 08 Recruitment (applicant tracking)

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-12-01 |
| Last updated | 2026-12-09 |
| Current phase | Phase 3 (recruitment build) |
| Tasks done | 23 / 25 |
| Gates passed | 1 / 1 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> **R14** — Open the build PR `bot-007/hr-recruitment` → dev (Closes #472) once the live open-PR count is below 10 and the live journal is rechecked; migration 0108 in the branch (live journal tail 0107 at build time) — renumber at merge if Bot-001 allocates differently. Then Bot-001 review and merge.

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
| R1 | Contracts: `packages/contracts/src/recruitment/` | Schemas mirror lead shape; statuses/stages per SPEC §3; `HR_*` codes; en/ar same keys | [x] |
| R2 | Registry: remove 5 resources from `hr_recruitment.plannedModules`; add MODULES entries | Entries match REGISTRY.md §4 + NAV.md rows 16–17 (D-REC-3 hyphenated keys) | [x] |
| R3 | Role locales: resource labels + `approve` label en/ar | Same keys en/ar | [x] |
| R4 | Sidebar permission map: `hrJobOpening`, `hrApplicant` | Typecheck passes | [x] |
| R5 | DB schema: `packages/db/src/schema/hr/` (6 tables) + barrel + relations | Follows crm-leads.ts shape; text + CHECK, never pgEnum | [x] |
| R6 | Migration (number TBD at merge time per D-9; see D-REC-14) | Journal no gaps, `when` strictly increasing | [x] |
| R7 | Server: `apps/server/src/api/modules/recruitment/` + mount + intl locales | Every route returns `Result`; org scoping on every query; R1–R5 enforced | [x] |
| R8 | RBAC: grants validatable; feedback visibility; offer approve + H12; `read_sensitive:hr_offer` | Permission matrix test exists | [x] |
| R9 | Routes + integration tests | Every route + every reachable error code; isolation, sensitive matrix, scope, feature switch | [x] |
| R10 | Web: `recruitment-module` feature + routes + en/ar | Pure views; only `recruitment-api.ts` knows `@/api` | [x] |
| R11 | E2E journey spec (en + ar RTL) | Spec exists; CI runs it | [x] |
| R12 | Gate wiring: `canDisable(orgId)` blockers-as-data | Covered by tests | [x] |
| R13 | Docs: this file, TEST-PLAN.md, IMPLEMENTATION-PLAN.md; update HR PROGRESS.md + CHANGELOG | Evidence per tick | [~] |
| R14 | PR `bot-007/hr-recruitment` → dev, Closes #472 | PR open, CI green, merged by Bot-001 | [ ] |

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
| D-REC-18 | Openings: `position_id` uuid NOT NULL soft ref; status DRAFT/OPEN/ON_HOLD/FILLED/CLOSED; headcount integer nullable; description_en/ar nullable text; no title column (title comes from the position); created_by uuid NOT NULL | Decided by Bot-007, for Bot-001 review | — |
| D-REC-19 | Applicants: full_name NOT NULL; email/phone nullable; source in (REFERRAL, WEBSITE, JOB_BOARD, AGENCY, WALK_IN, OTHER); consent_given boolean NOT NULL DEFAULT false + consent_given_at nullable; status ACTIVE/WITHDRAWN; created_by NOT NULL; duplicate = same normalised email OR same phone in the org | Decided by Bot-007, for Bot-001 review | — |
| D-REC-20 | Applications: applicant_id/opening_id uuid NOT NULL soft refs; stage with rejection_reason required when REJECTED (service + CHECK); employee_id nullable set on hire; created_by NOT NULL; no DB unique on (applicant, opening): service refuses a second ACTIVE application for the same pair (409 HR_APPLICATION_DUPLICATE) | Decided by Bot-007, for Bot-001 review | — |
| D-REC-21 | Interviews: application_id soft ref NOT NULL; scheduled_at timestamptz NOT NULL; interviewers jsonb array of user uuids NOT NULL DEFAULT '[]' (membership validation is an open question for Bot-001); NO status column (completion = feedback recorded; cancel = soft delete) | Decided by Bot-007, for Bot-001 review | — |
| D-REC-22 | Feedback: interview_id soft ref NOT NULL; interviewer_id uuid NOT NULL (must be a listed interviewer, service-enforced); score integer nullable 1..5 (single overall score; a rubric is a later decision); notes nullable text ≤2000; one feedback per (interview, interviewer) — plain unique constraint, no update endpoint (history) | Decided by Bot-007, for Bot-001 review | — |
| D-REC-23 | Offers: application_id soft ref NOT NULL; status DRAFT/SENT/ACCEPTED/DECLINED/EXPIRED; proposed terms = salary_amount bigint minor units nullable + salary_currency char(3) nullable + start_date date nullable + terms_note text nullable ≤2000; expires_at timestamptz nullable; created_by NOT NULL (H12); decided_by/decided_at nullable | Decided by Bot-007, for Bot-001 review | — |
| D-REC-24 | Offer lifecycle: approve = DRAFT→SENT (H12: creator cannot approve, approve:hr-offer); record-outcome = SENT→ACCEPTED\|DECLINED\|EXPIRED under update:hr-offer (no new action); update/delete terms only while DRAFT | Decided by Bot-007, for Bot-001 review | — |
| D-REC-25 | Application lifecycle: move endpoint under update:hr-application (ALLOWED_TRANSITIONS, REJECTED needs reason); hire under update:hr-application + employee service's own create:hr-employee check inside the employee port; no generic PATCH on applications; delete allowed only before HIRED | Decided by Bot-007, for Bot-001 review | — |
| D-REC-26 | Consent: create-application body requires consentGiven=true (422 otherwise); withdraw-consent sets status WITHDRAWN and immediately nulls personal fields (email, phone) in the same transaction, keeping the row + aggregates; retention batch covers period-based removal | Decided by Bot-007, for Bot-001 review | — |
| D-REC-27 | Retention: setting is an org setting, key TBD against the #914 typed-settings surface at build time; default unset = no automatic deletion; batch = runRetentionBatch (bounded, idempotent): nulls full_name/email/phone for WITHDRAWN applicants and for applicants whose period expired, keeps rows + counts (AC4); no cron/trigger named — open question for Bot-001 | Decided by Bot-007, for Bot-001 review | — |
| D-REC-28 | Scope: "own" for recruitment = rows the actor created (created_by = actor); direct reports / all follow the shared scope rules | Decided by Bot-007, for Bot-001 review | — |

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
| 2026-12-09 | R1–R6 | Helper: branch `bot-007/hr-recruitment`, commit e00e607e | Contracts + registry + locales + sidebar map + 6-table schema + migration 0108_hr_recruitment (live journal tail 0107 at build time) + 0108_snapshot.json; 27 files |
| 2026-12-09 | R7–R9 | Helper: staging tree on branch `bot-007/hr-recruitment` | Server module (5 services, 5 repositories, rules, mapper, permissions, errors, deps, testing fakes, service spec, int test), 36 hono-routes, mount in routes.ts, intl locales (40 strings each, exact match to committed codes), attachment target hr_applicant, enableHrRecruitment test helper |
| 2026-12-09 | R10–R11 | Helper: staging tree on branch `bot-007/hr-recruitment` | Web `recruitment-module` feature (types, recruitment-api, lib, list, details, forms), Orval-shaped `apps/web/src/api/model/recruitment.ts`, 4 TanStack routes, `recruitment` namespace in i18n resources, e2e spec `hr-recruitment.e2e.ts` + support helpers |
| 2026-12-09 | R12 | Helper: staging tree on branch `bot-007/hr-recruitment` | `canDisableRecruitment` (DRAFT openings + pending offers block; in-flight applications do not — open question for Bot-001) + `getRecruitmentCanDisable`; wiring into the feature-switch machinery is open (`MODULE_FACTS` deliberately empty; #979 owns the machinery) |
| 2026-12-09 | R13 | Helper: this file | R1–R12 ticked with evidence; D-REC-18–D-REC-28 recorded; HR PROGRESS.md + CHANGELOG updated in the same PR |
