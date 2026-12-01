# HR suite: shared specification

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed** |
| Owner | unassigned |
| Depends on | core (roles, permissions, organization members), feature switch, activity log |
| Soft depends on | accounting, party, attachments, import-export, dashboard |

## 0. Reading order for agents
`AGENTS.md`, this file, your module SPEC, then PROGRESS.

## 1. Goals and non-goals
Goals: employee master, structure, attendance, leave, payroll, expenses and loans, recruitment, onboarding and exit, performance, training, self-service, reports. Every part switchable. Every sensitive field protected. Every statutory rule data.

Non-goals for v1: bank file generation, biometric devices, public career site, e-learning hosting, fixed asset accounting, multi-company consolidation, any hardcoded statutory figure.

## 2. Boundaries
- HR owns its tables only. It reads other modules through their services.
- Accounting entries only through the accounting service, only from payroll (module 05) and optional expense reimbursement.
- Employees are not Parties and not users. They can link to both (module 01 R4, D-HR-2).
- Files go through the attachments module. Until it exists no HR module stores bytes.

## 3. Shared rules
- **H1** Every tenant row has a non-null `org_id`. Every route is org scoped. Services return `Result`.
- **H2** Money is bigint minor units, strings in contracts, in the organization currency only (no FX in v1). No floats in any calculation. Rounding is half up on the final minor unit, stated in line metadata.
- **H2b** Tax is never computed in HR. Payroll income tax and withholding call the core tax module (see [`../tax/SPEC.md`](../tax/SPEC.md), D-TAX-12). Currency and multi-currency belong to the currency module owned by Bot-002: HR depends on it, does not design it, and uses organization-currency minor units now and becomes currency-aware when that module lands.
- **H2a** Every movement of money in HR (payroll, payment of salary, remittance of withheld amounts, expense claims and reimbursement, advances, loans, final settlement) is posted through the accounting module: journal entries, accounts via mapping keys, payments via the accounting payment path. HR has no ledger, no account numbers in code and no separate balance of money. See [`ACCOUNTING.md`](ACCOUNTING.md).
- **H3** Dates that mean a business day use the organization time zone, never UTC.
- **H4** Migrations are append-only. Check the journal for the next free number and `when` ordering before adding one.
- **H5** All user text is in contracts locale files, en and ar, RTL checked. Screenshots are inspected before UI is called done.
- **H6** One endpoint per file, permission checked in the route, scope applied in the service.
- **H7** Sensitive fields (national id, birth date, bank data, compensation, payslips, offers, review text, disciplinary records) are excluded from lists, masked without `read_sensitive`, never logged, never in activity metadata.
- **H8** History is append-only: job history, leave ledger, payslip lines, rule versions. Corrections are new rows.
- **H9** Statutory and policy numbers are rule data with effective dates and sign-off (module 06). No such number lives in code, in this spec, or in a test used as truth. Test data is labeled TEST.
- **H10** A Workers request must not compose many posting or heavy calls. Bulk work (accrual, payroll calculation, posting) runs in bounded batches and is idempotent by key.
- **H11** Disabling a module never deletes data and never rewrites posted records. Re-enabling restores the prior state.
- **H12** Approval flows: no one approves their own request. Approvers come from the manager chain and permissions, never from a client field.
- **H13** Every state change writes an activity-log event. Each module TEST-PLAN checks it.
- **H14** Cross-tenant isolation has an integration test per resource: another organization cannot read, list, update or delete by id guessing.

## 4. Feature gate design
- Each HR item is a product module in the catalog (`product-modules.ts`): `hr_core`, `hr_attendance`, `hr_leave`, `hr_payroll`, `hr_expenses`, `hr_recruitment`, `hr_onboarding`, `hr_performance`, `hr_training`, `hr_self_service`, `hr_reports`, `hr_extras`. All switchable, `defaultOn: false`, `showLocked: true` like `crm`. No product module named `hr` exists.
- Dependencies (hard `dependsOn`): everything depends on `hr_core`. `hr_payroll` depends on `hr_attendance` and `hr_leave`. `hr_expenses`, `hr_onboarding` and `hr_reports` depend on `hr_core` only. `hr_self_service` depends on `hr_core`.
- Soft dependencies (`softDependsOn`, with a reason each): `hr_payroll` on `accounting` (posting skipped with a clear code when accounting is off), `hr_expenses` on `hr_payroll`, `hr_onboarding` on `hr_payroll` and `hr_leave` (settlement), `hr_reports` on every module a report reads. The accounting dependency is soft for the module catalog test, and a payroll run cannot post while accounting is off.
- Each registry module (resource) names its product module in `product`, and its sidebar entry carries `requiresModuleEnabled: true`, as the CRM entries do.
- Effective access = entitled AND enabled AND dependencies effective. Disabling a module others depend on is refused with the dependents named.
- The exact format and the module-deps test are verified against the repo in P0 of `hr_core`, not assumed from this file. Which plans entitle HR is a commercial decision for Khaled.

## 5. Permissions model
Resources per module listed in the module specs, registered with product module `hr`. Scope levels own, direct reports, all. Proposed built-in roles: HR Admin, HR Officer, Payroll Officer, Manager, Employee. Defaults are proposals (D-HR-22).

## 6. Compliance data model summary
Module 06 holds rule sets, versions, parameters and brackets. The evaluator is the only code. Payslips store rule versions used. Activation of a statutory set needs sign-off by a named person. No bot activates a statutory pack by itself.

## 7. Integration contracts
| With | How |
|---|---|
| Roles and permissions | Registry entries, module gate before permission, scope in services |
| Tax | `TaxCalculationPort` of the core tax module (docs/modules/tax). Payroll income tax and withholding only. HR stores amounts, parameters and the rate version id, never a rate. Hard soft-dependency: payroll income tax is unavailable when `tax` is off |
| Accounting | Port interface `HrPostingPort` implemented over `accountingService.postBusinessEvent`. Posting templates and mapping keys are in [`ACCOUNTING.md`](ACCOUNTING.md). Domain event name `hr.payroll_run.approved` as in the platform doc, activity-log event `hr_payroll_run.approved`, see [`REGISTRY.md`](REGISTRY.md). Idempotent by source type and source id |
| Party | Optional `party_id` on employee, via the Party service |
| Attachments | Target types registered per HR resource when the attachments module exists |
| Activity log | Action names per module, no sensitive metadata |
| Import and export | Employee import and HR exports as profiles on the platform, export permission per resource |
| Dashboard | Widgets registered through the widget registry (module 14) |
| Verticals | They link to `hr_employees` and never duplicate it |

## 8. Cross-module acceptance
- AC-H1 Switching a module off and on keeps data and grants.
- AC-H2 A role without `read_sensitive` gets no sensitive field from any HR route (matrix test across modules).
- AC-H3 Another organization can read nothing from any HR route.
- AC-H4 A posted payroll run is reproducible from stored lines after rule data changes.
- AC-H5 Every state change has an activity-log row.
- AC-H6 English and Arabic copy parity for every HR locale file.

## 9. Decisions
All listed in [`DECISIONS.md`](DECISIONS.md). All OPEN.

## 10. Repository checks before implementation (module 01 P0)
1. Product module catalog and registry format (`product-modules.ts`, `registry.ts`).
2. Organization feature switch service and `organization_features` as built.
3. Existing organization branch concept, if any (D-HR-4).
4. Party service surface for the optional link.
5. Accounting service surface for journal posting and its idempotency support.
6. Attachments module status.
7. Roles: how built-in role grants are seeded for a new resource.
8. Activity log action registration.
Record each answer in PROGRESS with the file and line.
