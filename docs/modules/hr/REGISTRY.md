# HR registry changes (contracts package)

Status: Proposed, docs only, no code. Permissions, sidebar entries and activity-log events are declared in the contracts registry, the way CRM and Sales do it. This file lists exactly what each HR module adds and where. The names are proposals until Phase 0 of `hr_core` confirms them against the repo.

## 1. Files that change (verified paths on dev, 2026-12-01)
| File | What HR adds |
|---|---|
| `packages/contracts/src/modules/product-modules.ts` | 12 keys in `PRODUCT_MODULE_KEYS` and 12 entries in `PRODUCT_MODULES` (section 2). The pattern is `crm`: `switchable: true`, `defaultOn: false`, `showLocked: true`, `dependsOn`, `softDependsOn` with a reason, and `plannedModules` listing resources that are not built yet so the catalog gates nothing until they exist (the `assembly` entry does this today) |
| `packages/contracts/src/modules/registry.ts` | `hr` in `SIDEBAR_GROUPS` (after `crm`) and one entry per HR resource in `MODULES` with `product`, `sidebar` (with `requiresModuleEnabled: true`), and `actions` (section 3 and 4). The CRM `lead`, `crm_activity` and `opportunity` entries are the model |
| `packages/contracts/src/role/locales/en.json` and `ar.json` | A resource label per new resource and a label per new action name (the `assembly_order` entry was added this way) |
| `packages/contracts/src/sidebar/constants.ts` | Reads `SIDEBAR_GROUPS` and the modules. Expected to need no edit. Phase 0 confirms |
| `apps/server/src/api/modules/sidebar/sidebar.permission-map.ts` | One line per sidebar resource in `sidebarOptionResources` |
| `apps/server/src/api/routes.ts` | One `app.route("/hr...", ...)` mount per module, plus the module's `hono-routes/index.ts` |
| `packages/contracts/src/modules/catalog.test.ts` and the module-deps test | New product modules and dependency edges must pass the existing catalog and dependency tests |
| `packages/contracts/src/accounting/constants.ts`, `.../schemas.ts` and the accounting module | New mapping keys, default accounts, posting events and templates (see [`ACCOUNTING.md`](ACCOUNTING.md)) |
| `apps/platform-server/.../platform-registry.service.ts` | Reads the registry for the platform admin catalog. Phase 0 confirms the new modules appear without edits |

There is no per-module registry file in the repo. All modules live in `registry.ts` and `product-modules.ts`. If HR grows large, splitting the HR entries into `registry.hr.ts` imported by `registry.ts` is a refactor to propose to Khaled, not assume (D-HR-28).

## 2. Product modules (`product-modules.ts`)
| Key | Label en / ar | `dependsOn` | `softDependsOn` (reason) | `plannedModules` until built |
|---|---|---|---|---|
| `hr_core` | HR / الموارد البشرية | core | none | employee, hr_department, hr_position, hr_branch, hr_grade |
| `hr_attendance` | Attendance / الحضور | hr_core | none | hr_attendance, hr_shift, hr_holiday |
| `hr_leave` | Leave / الإجازات | hr_core, hr_attendance | none | hr_leave_request, hr_leave_type, hr_leave_policy, hr_leave_ledger |
| `hr_payroll` | Payroll / الرواتب | hr_core, hr_attendance, hr_leave | accounting: payroll journals are posted when Accounting is on, and posting is refused with a clear code when off | hr_payroll_run, hr_payslip, hr_salary_structure, hr_compensation, hr_rule_set |
| `hr_expenses` | Expenses and loans / المصروفات والقروض | hr_core | hr_payroll (reimburse and recover through payroll), accounting | hr_expense_claim, hr_advance, hr_loan |
| `hr_recruitment` | Recruitment / التوظيف | hr_core | none | hr_job_opening, hr_applicant, hr_application, hr_interview, hr_offer |
| `hr_onboarding` | Onboarding and exit / التعيين والإنهاء | hr_core | hr_payroll and hr_leave (settlement), hr_expenses (recoveries), accounting | none — built in #473 |
| `hr_performance` | Performance / الأداء | hr_core | none | none — built in #474 |
| `hr_training` | Training / التدريب | hr_core | none | none — built in #475 |
| `hr_self_service` | My HR / موارد بشرية الخاصة بي | hr_core | each owning HR module (a card shows only when its module is on) | hr_self |
| `hr_reports` | HR reports / تقارير الموارد البشرية | hr_core | hr_attendance, hr_leave, hr_training (a report is unavailable when its source module is off; payroll cost is a gated shell until #469) | none — built in #476 |
| `hr_extras` | HR extras / إضافات الموارد البشرية | hr_core | none | hr_asset, hr_letter, hr_disciplinary |

Arabic labels are proposals for a native reviewer. A key moves out of `plannedModules` in the same PR that adds its `MODULES` entry.

## 3. Sidebar group and items (`registry.ts`)
Group: `hr: { icon: "users-round", label: { en: "HR", ar: "الموارد البشرية" } }` placed after `crm` in `SIDEBAR_GROUPS` (icon name confirmed against the web icon set in Phase 0). Items, paths and permission keys: [`NAV.md`](NAV.md). Every item has `requiresModuleEnabled: true`.

## 4. Resources, permissions and activity-log events (`MODULES` entries)
Event naming follows the registry: an action with `event: "approved"` on resource `hr_payroll_run` is logged as `hr_payroll_run.approved`. `permission: true` makes the action grantable on roles. CRUD uses the shared `CRUD` constant (create, read, update, delete with events created, updated, deleted). CRM adds `list` as its own action; HR does the same.

| Resource | Product module | Sidebar path | Permission actions (all `permission: true`) |
|---|---|---|---|
| `hr_self` | `hr_self_service` | `/hr/me` | read:hr_self |
| `employee` | `hr_core` | `/hr/employees` | list:employee create:employee read:employee update:employee delete:employee read_sensitive:employee terminate:employee |
| `hr_department` | `hr_core` | `/hr/departments` | list:hr-department create:hr-department read:hr-department update:hr-department delete:hr-department |
| `hr_position` | `hr_core` | `/hr/positions` | list:hr-position create:hr-position read:hr-position update:hr-position delete:hr-position |
| `hr_attendance` | `hr_attendance` | `/hr/attendance` | list:hr_attendance create:hr_attendance read:hr_attendance update:hr_attendance approve_correction:hr_attendance read_all:hr_attendance |
| `hr_shift` | `hr_attendance` | `/hr/shifts` | list:hr_shift create:hr_shift read:hr_shift update:hr_shift delete:hr_shift |
| `hr_holiday` | `hr_attendance` | `/hr/holidays` | list:hr_holiday create:hr_holiday read:hr_holiday update:hr_holiday delete:hr_holiday |
| `hr_leave_request` | `hr_leave` | `/hr/leave` | list:hr_leave_request create:hr_leave_request read:hr_leave_request update:hr_leave_request approve:hr_leave_request read_all:hr_leave_request |
| `hr_leave_type` | `hr_leave` | `/hr/leave-types` | list:hr_leave_type create:hr_leave_type read:hr_leave_type update:hr_leave_type delete:hr_leave_type |
| `hr_payroll_run` | `hr_payroll` | `/hr/payroll` | list:hr_payroll_run create:hr_payroll_run read:hr_payroll_run calculate:hr_payroll_run approve:hr_payroll_run post:hr_payroll_run reverse:hr_payroll_run |
| `hr_payslip` | `hr_payroll` | `/hr/payslips` | list:hr_payslip read:hr_payslip read_all:hr_payslip |
| `hr_salary_structure` | `hr_payroll` | `/hr/salary-structures` | list:hr_salary_structure create:hr_salary_structure read:hr_salary_structure update:hr_salary_structure delete:hr_salary_structure |
| `hr_rule_set` | `hr_payroll` | `/hr/payroll-rules` | list:hr_rule_set create:hr_rule_set read:hr_rule_set update:hr_rule_set activate:hr_rule_set sign_off:hr_rule_set |
| `hr_expense_claim` | `hr_expenses` | `/hr/expenses` | list:hr_expense_claim create:hr_expense_claim read:hr_expense_claim update:hr_expense_claim approve:hr_expense_claim reimburse:hr_expense_claim |
| `hr_loan` | `hr_expenses` | `/hr/loans` | list:hr_loan create:hr_loan read:hr_loan update:hr_loan approve:hr_loan (hr_advance has the same actions, shown as a tab) |
| `hr_job_opening` | `hr_recruitment` | `/hr/recruitment` | list:hr_job_opening create:hr_job_opening read:hr_job_opening update:hr_job_opening delete:hr_job_opening |
| `hr_applicant` | `hr_recruitment` | `/hr/applicants` | list:hr_applicant create:hr_applicant read:hr_applicant update:hr_applicant delete:hr_applicant (hr_application, hr_interview, hr_offer are tabs) |
| `hr_checklist_instance` | `hr_onboarding` | `/hr/checklists` | list:hr-checklist-instance create:hr-checklist-instance read:hr-checklist-instance update:hr-checklist-instance delete:hr-checklist-instance (hr_checklist_template is a tab; item complete/skip/reopen and cancel are logged events, not grantable) |
| `hr_final_settlement` | `hr_onboarding` | `/hr/settlements` | list:hr-final-settlement create:hr-final-settlement read:hr-final-settlement update:hr-final-settlement delete:hr-final-settlement review:hr-final-settlement approve:hr-final-settlement post:hr-final-settlement read_sensitive:hr-final-settlement read_all:hr-final-settlement |
| `hr_review` | `hr_performance` | `/hr/reviews` | list:hr-review create:hr-review read:hr-review update:hr-review delete:hr-review read_all:hr-review close:hr-review (hr_review_cycle is a tab; hr_review_template and hr_feedback_request are nested rows) |
| `hr_goal` | `hr_performance` | `/hr/goals` | list:hr-goal create:hr-goal read:hr-goal update:hr-goal delete:hr-goal |
| `hr_course` | `hr_training` | `/hr/training` | list:hr-course create:hr-course read:hr-course update:hr-course delete:hr-course (hr_training_session, hr_enrollment are tabs; hr_certification_reminder is a nested row) |
| `hr_certification` | `hr_training` | `/hr/certifications` | list:hr-certification create:hr-certification read:hr-certification update:hr-certification delete:hr-certification (revoke and reminder_created are logged events, not grantable) |
| `hr_report` | `hr_reports` | `/hr/reports` | read:hr-report read_headcount:hr-report read_turnover:hr-report read_absence:hr-report read_leave_liability:hr-report read_payroll_cost:hr-report read_certificates:hr-report create:hr-report (snapshot capture, event snapshot_captured) export:hr-report (event exported) read_sensitive:hr-report |
| `hr_asset` | `hr_extras` | `/hr/assets` | list:hr_asset create:hr_asset read:hr_asset update:hr_asset delete:hr_asset |
| `hr_letter` | `hr_extras` | `/hr/letters` | list:hr_letter create:hr_letter read:hr_letter generate:hr_letter |
| `hr_disciplinary` | `hr_extras` | `/hr/disciplinary` | list:hr_disciplinary create:hr_disciplinary read:hr_disciplinary update:hr_disciplinary |
Resources without their own sidebar item:

| Resource | Product module | Sidebar | Actions |
|---|---|---|---|
| `hr_branch` | `hr_core` | none (tab or sub-resource) | CRUD |
| `hr_grade` | `hr_core` | none (tab or sub-resource) | CRUD + read_sensitive |
| `hr_leave_policy` | `hr_leave` | none (tab or sub-resource) | CRUD |
| `hr_leave_ledger` | `hr_leave` | none (tab or sub-resource) | adjust |
| `hr_compensation` | `hr_payroll` | none (tab or sub-resource) | CRUD + read_sensitive |
| `hr_advance` | `hr_expenses` | none (tab or sub-resource) | CRUD + approve |
| `hr_application` | `hr_recruitment` | none (tab or sub-resource) | CRUD |
| `hr_interview` | `hr_recruitment` | none (tab or sub-resource) | CRUD |
| `hr_offer` | `hr_recruitment` | none (tab or sub-resource) | CRUD + approve + read_sensitive |
| `hr_scope` | `hr_core` | none (grantable scope actions only, #464) | scope_own:hr-scope scope_direct_reports:hr-scope scope_all:hr-scope |
| `hr_checklist_template` | `hr_onboarding` | none (tab or sub-resource) | CRUD |
| `hr_review_cycle` | `hr_performance` | none (tab or sub-resource) | list:hr-review-cycle create:hr-review-cycle read:hr-review-cycle update:hr-review-cycle delete:hr-review-cycle close:hr-review-cycle (tab on the reviews page) |
| `hr_training_session` | `hr_training` | none (tab or sub-resource) | list:hr-training-session create:hr-training-session read:hr-training-session update:hr-training-session delete:hr-training-session (cancel is a logged event, not grantable; tab on the training page) |
| `hr_enrollment` | `hr_training` | none (tab or sub-resource) | list:hr-enrollment create:hr-enrollment read:hr-enrollment update:hr-enrollment delete:hr-enrollment (cancel is a logged event, not grantable; tab on the training page) |

Action events (logged as `<resource>.<event>`, proposal): `created`, `updated`, `deleted` from CRUD, plus `terminated` (employee), `activated` and `signed_off` (hr_rule_set), `calculated`, `approved`, `posted`, `reversed` (hr_payroll_run), `approved` and `reimbursed` (hr_expense_claim), `approved` (hr_loan, hr_advance, hr_leave_request, hr_offer, hr_final_settlement), `reviewed` and `posted` (hr_final_settlement), `item_completed`, `item_skipped`, `item_reopened`, `cancelled` (hr_checklist_instance), `closed` (hr_review, hr_review_cycle), `cancelled` (hr_training_session, hr_enrollment), `revoked` and `reminder_created` (hr_certification), `generated` (hr_letter), `corrected` (hr_attendance). Read-only actions have no event. As built in #464, `read_sensitive` carries the `sensitive_read` event on employee, hr_grade, hr_offer, hr_final_settlement and hr_report (logged as `<resource>.sensitive_read`, one required entry per unmasked disclosure, always on — D-HR-21); hr_compensation and hr_payslip adopt the same facet when payroll (#469) is built, and `hr_report.sensitive_read` first emits when payroll-cost figures exist.

Sensitive permission actions: `read_sensitive:employee`, `read_sensitive:hr_compensation`, `read_sensitive:hr-grade`, `read_sensitive:hr-offer`, `read_sensitive:hr-final-settlement`, `read_sensitive:hr-report`, and `read:hr_payslip` for payslips. Default grants for the built-in roles are D-HR-22 (approved 2026-12-01, seeded in #464).

## 5. Domain events (platform spec section 10)
These are the cross-module events in `MODULAR-MULTI-INDUSTRY-PLATFORM.md` format. They are separate from activity-log event names. The event bus and outbox in that spec are not in the repo today (Phase 0 checks), so v1 calls the accounting service through `HrPostingPort` in the same transaction, and these names are reserved for when the bus exists.

| Event | Publisher | Consumer | Result |
|---|---|---|---|
| `hr.payroll_run.approved` | hr_payroll | accounting | Post the run journal (ACCOUNTING.md 3.1). Listed in the platform spec section 10.5 |
| `hr.payroll_run.reversed` | hr_payroll | accounting | Reverse the journal |
| `hr.expense_claim.approved` | hr_expenses | accounting | Post the claim (ACCOUNTING.md 3.4) |
| `hr.loan.disbursed`, `hr.advance.given` | hr_expenses | accounting | Post the disbursement |
| `hr.final_settlement.approved` | hr_onboarding | accounting | Post the settlement |
| `hr.leave.approved` | hr_leave | hr_attendance | Mark dates as excused leave without editing attendance rows |
| `hr.employee.terminated` | hr_core | hr_onboarding, hr_leave, hr_expenses | Offer the offboarding checklist, freeze accrual, list recoveries |
| `hr.employee.hired` | hr_recruitment | hr_core, hr_onboarding | Create a DRAFT employee and start the onboarding instance |

## 6. Feature keys
No `feature.*` keys in v1. The product module key is the gate for each HR module. The sensitive-read access log is always on as built in #464 (D-SEC-1) — it is not a per-organization option and has no feature switch. Any future per-organization option inside a module uses the organization feature switch, with its own `touchesPostedData` class from `FEATURES-SPEC.md` section 6.

## 7. Phase 0 checks before any of this is written as code
1. The real `registry.ts` and `product-modules.ts` shapes and the dependency tests.
2. Icon names available in the web app.
3. Whether the sidebar reads `sidebarOptionResources` for every new group.
4. Whether any event bus or outbox exists.
5. The accounting changes in ACCOUNTING.md section 7.
Record the answers in PROGRESS with file and line.
