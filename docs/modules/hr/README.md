# HR suite: split module README

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, docs only. Nothing is approved until Khaled records it in `DECISIONS.md` |
| Owner | unassigned. Khaled decides which bot |
| Source of truth | [`SPEC.md`](SPEC.md) (shared rules), then each module's `SPEC.md` |
| Template | `docs/templates/MODULE-SPEC.md` |
| Layout | Same as CRM: `docs/modules/hr/` index plus one folder per module |

## 1. What HR is
A professional HR suite inside the main app. `hr` is only the sidebar group and this docs folder, with no business logic of its own. Each HR item is its own switchable product module (`hr_core`, `hr_attendance`, `hr_leave`, `hr_payroll`, `hr_expenses`, `hr_recruitment`, `hr_onboarding`, `hr_performance`, `hr_training`, `hr_self_service`, `hr_reports`, `hr_extras`). `hr_core` is the required base and everything else depends on it. The HR sidebar group works like the CRM group: items underneath, hidden when the module is off or the permission is missing (see [`NAV.md`](NAV.md)).

**Conflict with the existing catalog row:** `docs/modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md` lists one business module `hr` (depends on accounting). This suite replaces that single row with the split above. Module 05 keeps the accounting link as a soft dependency. The row and its event table need a docs update in Phase 0. Khaled confirms (D-HR-25). It uses the platform roles and permissions, accounting, party, attachments, the activity log and the import and export platform. It does not copy any of them.

Verticals (gym, nursery and others) point at the HR employee master and never keep their own.

## 2. Module map
| # | Module | Phase | Product module | Disable class | Kickoff |
|---|---|---|---|---|---|
| 01 | [Employee master](core/employee/SPEC.md) | 1 | `hr_core` | none | [kickoff](kickoff/01-employee.md) |
| 02 | [Organization structure](core/org-structure/SPEC.md) | 1 | `hr_core` | none | [kickoff](kickoff/02-org-structure.md) |
| 03 | [Attendance, shifts and holidays](attendance/SPEC.md) | 1 | `hr_attendance` | new_documents | [kickoff](kickoff/03-attendance.md) |
| 04 | [Leave management](leave/SPEC.md) | 1 | `hr_leave` | new_documents | [kickoff](kickoff/04-leave.md) |
| 05 | [Payroll](payroll/SPEC.md) | 2 | `hr_payroll` | structural | [kickoff](kickoff/05-payroll.md) |
| 06 | [Compliance rules engine (data-driven)](payroll/rules/SPEC.md) | 2 | `hr_payroll` | none | [kickoff](kickoff/06-payroll-rules.md) |
| 07 | [Employee expenses, advances and loans](expenses/SPEC.md) | 2 | `hr_expenses` | new_documents | [kickoff](kickoff/07-expenses-custody.md) |
| 08 | [Recruitment (applicant tracking)](recruitment/SPEC.md) | 3 | `hr_recruitment` | new_documents | [kickoff](kickoff/08-recruitment.md) |
| 09 | [Onboarding and offboarding](onboarding/SPEC.md) | 3 | `hr_onboarding` | new_documents | [kickoff](kickoff/09-onboarding-offboarding.md) |
| 10 | [Performance management](performance/SPEC.md) | 3 | `hr_performance` | none | [kickoff](kickoff/10-performance.md) |
| 11 | [Training and certifications](training/SPEC.md) | 3 | `hr_training` | none | [kickoff](kickoff/11-training.md) |
| 12 | [Employee self-service](self-service/SPEC.md) | 2 | `hr_self_service` | none | [kickoff](kickoff/12-self-service.md) |
| 13 | [HR roles, sensitive data and audit](security/SPEC.md) | 1 | `hr_core` | none | [kickoff](kickoff/13-hr-security.md) |
| 14 | [HR reports and dashboard widgets](reports/SPEC.md) | 3 | `hr_reports` | none | [kickoff](kickoff/14-hr-reports.md) |
| 15 | [Assets, disciplinary actions and letters](extras/SPEC.md) | 4 | `hr_extras` | none | [kickoff](kickoff/15-hr-extras.md) |

## 3. Phases
1. **Phase 1, core people:** 01 employee, 02 org structure, 03 attendance, 04 leave, 13 security rules (built with 01).
2. **Phase 2, money and self-service:** 05 payroll, 06 compliance rules engine, 07 expenses and loans, 12 self-service.
3. **Phase 3, talent and reporting:** 08 recruitment, 09 onboarding and offboarding, 10 performance, 11 training, 14 reports.
4. **Phase 4, add-ons:** 15 assets, disciplinary, letters.

Payroll waits for attendance and leave because it reads both. Payroll rules are data, so 06 is built with 05.

## 4. Files in this folder
| File | Purpose |
|---|---|
| [`REGISTRY.md`](REGISTRY.md) | Exact registry files and entries each HR module adds: product modules, sidebar group and items, permissions, activity-log events, domain events, locale keys |
| [`ACCOUNTING.md`](ACCOUNTING.md) | All HR money through accounting: mapping keys, default accounts, posting templates per module, idempotency, reconciliation |
| [`NAV.md`](NAV.md) | Sidebar group, items, route prefixes, permission keys, product module keys, en and ar labels |
| [`SPEC.md`](SPEC.md) | Shared goals, boundaries, rules H1 to H14, feature gate design, permissions model, integration contracts |
| [`IMPLEMENTATION-PLAN.md`](IMPLEMENTATION-PLAN.md) | Phase plan, gates, how an agent executes it |
| [`PROGRESS.md`](PROGRESS.md) | Task table, gates, decision log pointer, next action |
| [`TEST-PLAN.md`](TEST-PLAN.md) | Shared test strategy and the cross-module acceptance matrix |
| [`DECISIONS.md`](DECISIONS.md) | Every open decision with a recommendation. Status OPEN until Khaled answers |
| [`kickoff/`](kickoff) | One self-contained prompt file per module |
| `<module>/SPEC.md` | The module spec, one folder per module (`core/employee`, `core/org-structure`, `attendance`, `leave`, `payroll`, `payroll/rules`, `expenses`, `recruitment`, `onboarding`, `performance`, `training`, `self-service`, `security`, `reports`, `extras`) |

Each module's `PROGRESS.md`, `TEST-PLAN.md` and `IMPLEMENTATION-PLAN.md` are created by its owning bot at kickoff from the templates. They are not written ahead of an owner and a start decision.

## 5. Not yet decided
No bot owns HR. No decision in these files is approved. See `DECISIONS.md`.
