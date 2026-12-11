# HR navigation, routes, permissions and gates

Follows the CRM sidebar pattern: one sidebar group, items underneath (like Sales then Sales orders). Status Proposed. Phase 0 of `hr_core` checks the real registry shape first (`SIDEBAR_GROUPS`, `MODULES[...].sidebar`, `requiresModuleEnabled`) and records any difference in PROGRESS.

## 1. Sidebar group
| Field | Value |
|---|---|
| Group key | `hr` (added to `SIDEBAR_GROUPS`, placed after `crm`, before `purchases`) |
| Label | en `HR` / ar `الموارد البشرية` |
| Icon | `users-round` (lucide name, confirm it exists in the icon set in P0) |
| Order | Items appear in the order below. Group order is the order of `SIDEBAR_GROUPS`. |

## 2. Items
Each item is one registry module (resource) with `product` set to its product module and `sidebar.requiresModuleEnabled: true`.

| # | Product module (gate) | Registry resource | Label en / ar | Web route | API prefix | Permission keys |
|---|---|---|---|---|---|---|
| 1 | `hr_self_service` | `hr_self` | My HR / موارد البشرية الخاصة بي | `/hr/me` | `/organizations/{orgId}/hr/me` | read:hr_self |
| 2 | `hr_core` | `employee` | Employees / الموظفون | `/hr/employees` | `/organizations/{orgId}/hr/employees` | list:employee create:employee read:employee update:employee delete:employee read_sensitive:employee terminate:employee |
| 3 | `hr_core` | `hr_department` | Departments / الأقسام | `/hr/departments` | `/organizations/{orgId}/hr/departments` | list:hr-department create:hr-department read:hr-department update:hr-department delete:hr-department |
| 4 | `hr_core` | `hr_position` | Positions / الوظائف | `/hr/positions` | `/organizations/{orgId}/hr/positions` | list:hr-position create:hr-position read:hr-position update:hr-position delete:hr-position |
| 5 | `hr_attendance` | `hr_attendance` | Attendance / الحضور | `/hr/attendance` | `/organizations/{orgId}/hr/attendance` | list:hr_attendance create:hr_attendance read:hr_attendance update:hr_attendance approve_correction:hr_attendance read_all:hr_attendance |
| 6 | `hr_attendance` | `hr_shift` | Shifts / الورديات | `/hr/shifts` | `/organizations/{orgId}/hr/shifts` | list:hr_shift create:hr_shift read:hr_shift update:hr_shift delete:hr_shift |
| 7 | `hr_attendance` | `hr_holiday` | Holidays / العطلات | `/hr/holidays` | `/organizations/{orgId}/hr/holidays` | list:hr_holiday create:hr_holiday read:hr_holiday update:hr_holiday delete:hr_holiday |
| 8 | `hr_leave` | `hr_leave_request` | Leave requests / طلبات الإجازة | `/hr/leave` | `/organizations/{orgId}/hr/leave` | list:hr_leave_request create:hr_leave_request read:hr_leave_request update:hr_leave_request approve:hr_leave_request read_all:hr_leave_request |
| 9 | `hr_leave` | `hr_leave_type` | Leave types / أنواع الإجازات | `/hr/leave-types` | `/organizations/{orgId}/hr/leave-types` | list:hr_leave_type create:hr_leave_type read:hr_leave_type update:hr_leave_type delete:hr_leave_type |
| 10 | `hr_payroll` | `hr_payroll_run` | Payroll runs / مسيرات الرواتب | `/hr/payroll` | `/organizations/{orgId}/hr/payroll` | list:hr_payroll_run create:hr_payroll_run read:hr_payroll_run calculate:hr_payroll_run approve:hr_payroll_run post:hr_payroll_run reverse:hr_payroll_run |
| 11 | `hr_payroll` | `hr_payslip` | Payslips / قسائم الرواتب | `/hr/payslips` | `/organizations/{orgId}/hr/payslips` | list:hr_payslip read:hr_payslip read_all:hr_payslip |
| 12 | `hr_payroll` | `hr_salary_structure` | Salary structures / هياكل الرواتب | `/hr/salary-structures` | `/organizations/{orgId}/hr/salary-structures` | list:hr_salary_structure create:hr_salary_structure read:hr_salary_structure update:hr_salary_structure delete:hr_salary_structure |
| 13 | `hr_payroll` | `hr_rule_set` | Compliance rules / قواعد الامتثال | `/hr/payroll-rules` | `/organizations/{orgId}/hr/payroll-rules` | list:hr_rule_set create:hr_rule_set read:hr_rule_set update:hr_rule_set activate:hr_rule_set sign_off:hr_rule_set |
| 14 | `hr_expenses` | `hr_expense_claim` | Expense claims / مطالبات المصروفات | `/hr/expenses` | `/organizations/{orgId}/hr/expenses` | list:hr_expense_claim create:hr_expense_claim read:hr_expense_claim update:hr_expense_claim approve:hr_expense_claim reimburse:hr_expense_claim |
| 15 | `hr_expenses` | `hr_loan` | Advances and loans / السلف والقروض | `/hr/loans` | `/organizations/{orgId}/hr/loans` | list:hr_loan create:hr_loan read:hr_loan update:hr_loan approve:hr_loan (hr_advance has the same actions, shown as a tab) |
| 16 | `hr_recruitment` | `hr_job_opening` | Job openings / الوظائف الشاغرة | `/hr/recruitment` | `/organizations/{orgId}/hr/recruitment` | list:hr-job-opening create:hr-job-opening read:hr-job-opening update:hr-job-opening delete:hr-job-opening |
| 17 | `hr_recruitment` | `hr_applicant` | Applicants / المتقدمون | `/hr/applicants` | `/organizations/{orgId}/hr/applicants` | list:hr-applicant create:hr-applicant read:hr-applicant update:hr-applicant delete:hr-applicant (hr_application, hr_interview, hr_offer are tabs) |
| 18 | `hr_onboarding` | `hr_checklist_instance` | Checklists / قوائم المهام | `/hr/checklists` | `/organizations/{orgId}/hr/checklists` | list:hr-checklist-instance create:hr-checklist-instance read:hr-checklist-instance update:hr-checklist-instance delete:hr-checklist-instance (hr_checklist_template is a tab; template items and instance items are nested rows, not resources) |
| 19 | `hr_onboarding` | `hr_final_settlement` | Final settlements / المستحقات النهائية | `/hr/settlements` | `/organizations/{orgId}/hr/settlements` | list:hr-final-settlement create:hr-final-settlement read:hr-final-settlement update:hr-final-settlement delete:hr-final-settlement review:hr-final-settlement approve:hr-final-settlement post:hr-final-settlement read_sensitive:hr-final-settlement read_all:hr-final-settlement |
| 20 | `hr_performance` | `hr_review` | Reviews / التقييمات | `/hr/reviews` | `/organizations/{orgId}/hr/reviews` | list:hr-review create:hr-review read:hr-review update:hr-review delete:hr-review read_all:hr-review close:hr-review (hr_review_cycle is a tab; hr_review_template and hr_feedback_request are nested rows) |
| 21 | `hr_performance` | `hr_goal` | Goals / الأهداف | `/hr/goals` | `/organizations/{orgId}/hr/goals` | list:hr-goal create:hr-goal read:hr-goal update:hr-goal delete:hr-goal |
| 22 | `hr_training` | `hr_course` | Training / التدريب | `/hr/training` | `/organizations/{orgId}/hr/training` | list:hr-course create:hr-course read:hr-course update:hr-course delete:hr-course (hr_training_session, hr_enrollment are tabs) |
| 23 | `hr_training` | `hr_certification` | Certifications / الشهادات | `/hr/certifications` | `/organizations/{orgId}/hr/certifications` | list:hr-certification create:hr-certification read:hr-certification update:hr-certification delete:hr-certification (my certificates, expiring and reminders are tabs) |
| 24 | `hr_reports` | `hr_report` | HR reports / تقارير الموارد البشرية | `/hr/reports` | `/organizations/{orgId}/hr/reports` | read:hr-report read_headcount:hr-report read_turnover:hr-report read_absence:hr-report read_leave_liability:hr-report read_payroll_cost:hr-report read_certificates:hr-report create:hr-report export:hr-report read_sensitive:hr-report (built in #476) |
| 25 | `hr_extras` | `hr_asset` | Assets / العهد والأصول | `/hr/assets` | `/organizations/{orgId}/hr/assets` | list:hr_asset create:hr_asset read:hr_asset update:hr_asset delete:hr_asset |
| 26 | `hr_extras` | `hr_letter` | Letters / الخطابات | `/hr/letters` | `/organizations/{orgId}/hr/letters` | list:hr_letter create:hr_letter read:hr_letter generate:hr_letter |
| 27 | `hr_extras` | `hr_disciplinary` | Disciplinary / الإجراءات التأديبية | `/hr/disciplinary` | `/organizations/{orgId}/hr/disciplinary` | list:hr_disciplinary create:hr_disciplinary read:hr_disciplinary update:hr_disciplinary |

Web routes live under `/organization/$orgId/hr/...`. Icons are suggestions, confirmed in P0.

## 3. Visibility rules
- An item shows only when its product module is effective for the organization AND the caller holds at least `list:<resource>` (or `read:<resource>` for read-only items such as My HR, Payslips and HR reports).
- A group with no visible items is hidden.
- A disabled module keeps stored role grants inert. Re-enabling restores them without role edits (H11).
- Locked modules (not in plan) show locked with the upgrade prompt only where `showLocked` is true, as for CRM. HR modules use `showLocked: true`.
- Tabs inside a screen (grades, branches, advances, applications, interviews, offers, sessions, enrollments) are gated by their own resource permission and the same product module. The grades tab additionally requires `read_sensitive:hr-grade` to show salary bands.
- My HR is visible to every active employee member with a linked employee record (permission `read:hr_self`), without any list permission.

## 4. Product modules, dependencies and sidebar summary
| Product module | Hard depends on | Soft depends on (reason) | Sidebar items |
|---|---|---|---|
| `hr_core` | core | none | Employees, Departments, Positions |
| `hr_attendance` | hr_core | none | Attendance, Shifts, Holidays |
| `hr_leave` | hr_core, hr_attendance (holiday function) | none | Leave requests, Leave types |
| `hr_payroll` | hr_core, hr_attendance, hr_leave | accounting (posting skipped with a code when off) | Payroll runs, Payslips, Salary structures, Compliance rules |
| `hr_expenses` | hr_core | hr_payroll (reimburse and recover through payroll), accounting | Expense claims, Advances and loans |
| `hr_recruitment` | hr_core | none | Job openings, Applicants |
| `hr_onboarding` | hr_core | hr_payroll and hr_leave (settlement), hr_expenses (recoveries) | Checklists, Final settlements |
| `hr_performance` | hr_core | none | Reviews, Goals |
| `hr_training` | hr_core | none | Training, Certifications |
| `hr_self_service` | hr_core | each owning module for its card | My HR |
| `hr_reports` | hr_core | hr_attendance, hr_leave, hr_training (per-report source modules) | HR reports |
| `hr_extras` | hr_core | none | Assets, Letters, Disciplinary |

## 5. Copy
All labels live in the contracts locale files for the sidebar and each module, en and ar, with parity tests. Arabic labels above are proposals for review by a native reviewer.
