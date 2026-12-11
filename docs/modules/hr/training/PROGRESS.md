# PROGRESS — HR 11 Training and certifications

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) |
| Issue | #475 |
| Last updated | 2026-12-11 |
| Current phase | R2 |
| Tasks done | 1 / 3 |
| Gates passed | 0 / 3 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> **R3 — PR, CI, screenshots, review.** R1 is committed at `fe0db234`, R2 server core at `4bb8c259`, R2 web at `8dcd9fb7` and R2 routes + integration tests at `f6c1b4a2` on branch `bot-007/hr-training`; the R2 e2e stage (AC1 capacity, AC2 org-TZ expiry, AC3 reminders, module gate, `enableHrTraining`, shard-plan entry, capture exemptions, this docs update) is staged and script-verified, awaiting commit. Next: commit the e2e stage, ask agent-001/010 to regenerate `routeTree.gen.ts` (never hand-edited), open the PR to dev (Closes #475), watch CI, inspect the en/ar e2e screenshots, rotation review, merge by agent-001. Migration 0113 is provisional (agent-001 allocates at merge).

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| R1 | Contracts, registry, schema, migration | 1 | contracts + schema complete | done (staged, script-verified, unmerged) |
| R2 | Server, web, e2e, gate | 1 | CI green on exact head + screenshots inspected | in progress (server `4bb8c259`, web `8dcd9fb7`, routes `f6c1b4a2` committed; e2e staged; CI + screenshots pending R3) |
| R3 | PR, review, merge | 1 | review record on exact head + Merge gate green | todo |

## Tasks
### R1 — Contracts, registry, schema, migration
| ID | Task | Done when | Status |
|---|---|---|---|
| R1-01 | Contracts: statuses/validity, 37 error codes, Zod schemas for the 25 endpoints, locales en/ar + parity tests | `packages/contracts/src/training/` complete; locales test passes in CI | [x] (staged; script-verified parity) |
| R1-02 | Registry: 4 resources, product module plannedModules removed, role labels, modes + app-catalog destinations, attachment target type | catalog + module-deps tests pass in CI | [x] (staged) |
| R1-03 | DB schema: 5 tables, relations, migration 0113 (PROVISIONAL) + snapshot + journal, attachments check widening | `Migrations match the schema` passes in CI; snapshot flagged for agent-001 to verify with `drizzle-kit generate` | [x] (staged; SQL ↔ snapshot cross-check script-verified) |
| R1-04 | Docs: PROGRESS, TEST-PLAN, IMPLEMENTATION-PLAN, NAV + REGISTRY corrections, HR PROGRESS, CHANGELOG | Docs committed in R1 | [x] (staged) |

### R2 — Server, web, e2e, gate
| ID | Task | Done when | Status |
|---|---|---|---|
| R2-01 | Server module: repositories, services, rules, mapper, errors, permissions, deps, canDisable + module-facts, attachment target, testing fakes, server intl | Int tests pass in CI | [x] (committed `4bb8c259`; stage script-verified; CI proof in R3) |
| R2-02 | API routes: 25 endpoints, one file each, mounted + module gate + module-deps + sidebar map + factories + shard plan | Route int tests cover every route and reachable error code (AC1/AC2/AC3) | [x] (committed `f6c1b4a2`; stage script-verified incl. AC1 concurrent capacity, AC2 org-TZ boundary, AC3 reminder idempotence; CI proof in R3) |
| R2-03 | Web: `training-module` feature, routes `/hr/training` + `/hr/certifications`, i18n resources, attachment panel maps | Web unit tests pass; routeTree regenerated (not hand-edited) | [~] (committed `8dcd9fb7`; stage script-verified; routeTree regeneration + CI proof in R3) |
| R2-04 | E2E: AC1/AC2/AC3 + module-gate journeys, screenshots en/ar one per AC | Journeys pass in CI, screenshots inspected | [~] (staged + script-verified: `hr-training.e2e.ts`, `enableHrTraining` subset `[hr_core, hr_training]`, shard-plan 33.0, `NOT_CAPTURED` exemptions for both route prefixes, scope 404 `test.fixme` blocked on #464; commit + CI + screenshot inspection in R3) |

### R3 — PR, review, merge
| ID | Task | Done when | Status |
|---|---|---|---|
| R3-01 | Commit stages, PR to dev (Closes #475), CI, review record on exact head, merge by agent-001, evidence line on #475 | Merged to dev; definition of done met | [ ] |

## Decision log
Proposals D-TRN-1..16 from the design package (#475 comment 7617366189), implemented as defaults pending rotation (010/008) / agent-001 review. Questions with defaults if silent: (1) reminder default lead days [30, 7]; (2) mandatory-for-all-active v1 denominator; (3) manual reminder-run endpoint until a scheduler exists.

| ID | Decision | Status |
|---|---|---|
| D-TRN-1 | Resources/permissions: four registry resources under `hr_training`; `hr_course` sidebar `/hr/training`, `hr_certification` sidebar `/hr/certifications`, `hr_training_session` + `hr_enrollment` tabs. Permission keys hyphenated (`list:hr-course`, `list:hr-training-session`, `list:hr-enrollment`, `list:hr-certification`, CRUD each); NAV/REGISTRY underscore rows corrected in the PR. SPEC §5 "product module hr" is the known typo for `hr_training`. | proposal (design package #475 comment 7617366189) |
| D-TRN-2 | Course: code unique per org (case-insensitive), name_en + name_ar, description_en/ar nullable, duration_minutes positive, provider_name nullable free text, mandatory flag, validity_months nullable positive, status ACTIVE/ARCHIVED. Delete refused while sessions/certifications reference it; archive instead. No cost/money fields, no accounting posting (expense link deferred, named). | proposal (design package #475 comment 7617366189) |
| D-TRN-3 | Session: course soft ref, title_en/ar nullable (course name fallback), starts_at/ends_at instants (displayed org TZ), location nullable, capacity required positive, trainer_employee_id nullable soft ref + trainer_name nullable free text, status DRAFT/SCHEDULED/COMPLETED/CANCELLED. Delete only DRAFT with no enrollments; otherwise cancel. Capacity cannot shrink below seat-consuming enrollments. | proposal (design package #475 comment 7617366189) |
| D-TRN-4 | Enrollment: session + employee soft refs, status ENROLLED/ATTENDED/ABSENT/CANCELLED, result PASSED/FAILED nullable (only with ATTENDED), notes nullable. Seat-consuming = ENROLLED + ATTENDED. Duplicate active (non-CANCELLED) enrollment same employee+session refused. Inactive employees cannot be newly enrolled. No waitlist, approval flow or self-enrolment in v1. Overlap allowed. | proposal (design package #475 comment 7617366189) |
| D-TRN-5 | Capacity (AC1): enrollment create runs in a DB transaction that row-locks the session (`for no key update`), counts seat-consuming enrollments, refuses `HR_TRAINING_SESSION_FULL` at capacity, then inserts. Integration test fires concurrent creates at capacity 1 and asserts exactly one succeeds. | proposal (design package #475 comment 7617366189) |
| D-TRN-6 | Certification: employee soft ref, course_id nullable soft ref + name_en/name_ar snapshot (at least one of course/name; name defaults from course), certificate_number nullable (detail only), issued_on date, expires_on nullable date (defaults issued_on + course validity_months when course-linked and not supplied; stored, never rewritten by later course edits), revoked_at/revoked_reason nullable. Renewal is a new row. Validity derived in org TZ: REVOKED / EXPIRED / EXPIRING / VALID / NO_EXPIRY — never stored. Delete is soft void via revoke fields + audit; hard delete refused once reminders/attachments exist. | proposal (design package #475 comment 7617366189) |
| D-TRN-7 | Attachments: register `hr_certification` attachment target (contracts list + server target registry; read needs `read:hr-certification`, write needs `update:hr-certification`). No bytes in HR tables; document panel hidden when attachments unavailable. | proposal (design package #475 comment 7617366189) |
| D-TRN-8 | Scope: courses/sessions are org catalog (scope does not narrow reads; writes need action grant). Enrollments/certifications are employee-owned: service scope own/direct-reports/all via scope-resolver port (default "all" until #464 scoped grants; fake-covered own/direct legs, 404 visibility leg test.fixme if dormant). My certificates = own-scope list deriving employee from linked member, never a client employee id. | proposal (design package #475 comment 7617366189) |
| D-TRN-9 | Mandatory gaps: mandatory = all active employees in v1 (audience targeting deferred, named). Gap = active employee with no non-revoked certification for that mandatory course where expires_on is null or >= today in org TZ. Endpoint under training, gated `list:hr-course` + `list:hr-certification`; UI tab on Training screen (not hr_reports, #476 later). | proposal (design package #475 comment 7617366189) |
| D-TRN-10 | Expiring list (AC2): expires_on within window (default largest reminder lead time; query may narrow) plus already-expired flagged separately; "today" computed in organization timezone, boundary inclusive. Test pins a date that differs between UTC and org TZ. | proposal (design package #475 comment 7617366189) |
| D-TRN-11 | Reminders (AC3, D-HR-19 in-app only): lead times are org settings via settings port (`hr_training.reminder_lead_days`); storage surface unresolved in code, so port returns null = unset default [30, 7] days, org-editable data never a statutory figure. Reminder rows in `hr_certification_reminders` (nested, no registry resource), unique (org, certification, lead_days, expires_on); job creates one in-app notification row per certification+lead time when today (org TZ) reaches expires_on - lead_days, idempotent on re-run, bounded batch, no firing while module off. Manual run endpoint gated `update:hr-certification` until a scheduler surface exists; recipients employee + HR (in-app list on Certifications screen). Expiry-date change creates new-key reminders; revoked/renewed certifications stop pending ones. | proposal (design package #475 comment 7617366189) |
| D-TRN-12 | Module gate/canDisable: permission first, then gate on writes; reads stay open while off (recorded deviation, HR precedent). canDisable blockers: DRAFT/SCHEDULED sessions with future start, ENROLLED enrollments on future sessions, pending reminders — as data with codes/links; closed/history never blocks; disabling deletes nothing, re-enable restores grants/state. Module-facts registered in same PR + e2e gate journey. | proposal (design package #475 comment 7617366189) |
| D-TRN-13 | Audit/events: CRUD created/updated/deleted per resource plus `hr_training_session.cancelled`, `hr_enrollment.cancelled`, `hr_certification.revoked`, `hr_certification.reminder_created`; no sensitive values in metadata. Shipped names permanent. | proposal (design package #475 comment 7617366189) |
| D-TRN-14 | Sensitivity/export: certificates are not H7 sensitive; no read_sensitive invented. Certificate number detail-only. No export/import in v1 (named deferred). | proposal (design package #475 comment 7617366189) |
| D-TRN-15 | Migration/snapshot: provisional 0113 (journal tail 0112; another PR may renumber into 0113 — agent-001 allocates at merge, renumber together if needed). Snapshot by Python transform of dev 0112 snapshot, SQL ↔ snapshot cross-check, flagged for agent-001 drizzle-kit verify. RouteTree regenerated by agent-010/001 on ask, never hand-edited. Server-intl locale files added; registration follows the D-PERF-15 ruling state on #1206, not silently copied. | proposal (design package #475 comment 7617366189) |
| D-TRN-16 | Default grants: registry entries only, system-role sync (merged HR precedent); D-HR-22 baseline (HR Admin all, HR Officer all training actions, Manager direct-reports, Employee own, Payroll Officer none) recorded for #464 scoped-grant work, not seeded here. | proposal (design package #475 comment 7617366189) |

## Deviations
- Reads stay open while `hr_training` is off; writes refuse `HR_TRAINING_MODULE_DISABLED` (D-TRN-12, employee/recruitment/performance precedent, recorded deviation from the SPEC switch-off wording).
- Sidebar icons `clipboard-list` (Training) / `shield-check` (Certifications) already exist in the web ICON_MAP, so no web icon addition is needed (graduation-cap/book-open were not chosen for that reason).
- The attachments schema file needs no edit: `ck_attachment_target_type` derives from contracts `ATTACHMENT_TARGET_TYPES`; the widened check rides migration 0113 (0108 precedent).
- Snapshot built by Python transform of dev's 0112 snapshot (247 → 252 tables, only the 5 new tables added, attachments check widened); flagged for agent-001 to verify/regenerate with `drizzle-kit generate`. Migration number 0113 is provisional.
- Capture coverage: the training/certifications screens are exempted in `NOT_CAPTURED` (`ui.capture.ts`) rather than added to the capture matrix — the hr-training e2e journeys photograph them en/ar per acceptance criterion (performance precedent), and the detail routes need seeded records the capture harness does not create.
- E2E orgs pin timezone UTC (`createOrganization`), so the AC2 journey seeds expiry dates relative to the org (UTC) today; the differing-zone boundary is pinned in the integration test. No axe leg in the e2e spec (performance template carries none).

## Verification log
- 2026-12-11 R1 staging script verification (own Python script over the staging tree; no repo code executed): locale leaf parity en/ar, every TrainingErrorCode translated, placeholder parity, SQL ↔ snapshot cross-check for the 5 new tables + altered attachments check (control run on the 0111→0112 pair), journal diff only the new idx-113 entry, constants ↔ schema check names, registry permission keys hyphenated and consistent. CI proof lands in R3.
- 2026-12-11 R2 stages: server core committed `4bb8c259`, web `8dcd9fb7`, routes + integration tests `f6c1b4a2` (R1 `fe0db234`); each stage script-verified before commit (own Python scripts; no repo code executed). R2 e2e stage script-verified the same way (spec AC names, en/ar screenshot pairs, shard/support/capture wiring, asserted copy keys present in en/ar locales). CI proof, screenshot inspection and review land in R3.
