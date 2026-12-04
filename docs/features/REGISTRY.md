# Feature registry

One row per module. Update in the same commit that changes status. Statuses: proposed, planned, in-progress, done, deprecated.

| Module | Status | Spec | Progress | Tests | Notes |
|---|---|---|---|---|---|
| app-modes (cross-cutting workspace navigation) | planned | [SPEC](../modules/app-modes/SPEC.md) | [PROGRESS](../modules/app-modes/PROGRESS.md) | [TEST-PLAN](../modules/app-modes/TEST-PLAN.md) | Shared mode registry and virtual mode RBAC are implemented; navigation resolver and full shell release remain staged |
| pos (cashier workspace and register operations) | planned | [SPEC](../modules/pos/SPEC.md) | [PROGRESS](../modules/pos/PROGRESS.md) | [TEST-PLAN](../modules/pos/TEST-PLAN.md) | Cashier/register/shift workflow consuming global Branch and Financial Operations foundations; tracker [#656](https://github.com/avuny/books/issues/656), phases #681-#688; existing idempotent pos-sale orchestration remains canonical |
| operational-branches | planned | [SPEC](../modules/operational-branches/SPEC.md) | [PROGRESS](../modules/operational-branches/PROGRESS.md) | [TEST-PLAN](../modules/operational-branches/TEST-PLAN.md) | Organization-wide operating dimension for Inventory, Sales, Purchasing, payments, Accounting, Expenses, Payroll, Assets, Tax and POS; tracker [#654](https://github.com/avuny/books/issues/654), phases #657-#667; existing hr_branches remains HR-only |
| treasury / financial operations | planned | [SPEC](../modules/treasury/SPEC.md) | [PROGRESS](../modules/treasury/PROGRESS.md) | [TEST-PLAN](../modules/treasury/TEST-PLAN.md) | Shared payment-account/method/settlement foundation across all money flows; GL remains authoritative; tracker [#655](https://github.com/avuny/books/issues/655), phases #668-#680; existing Payment Accounts foundation exists |
| auth, otp | done | n/a | n/a | unit; e2e auth | audit B6 invite link host |
| organization | done | n/a | n/a | int, e2e | audit B1 orphan org, B10 defaults |
| organization-invitation, organization-user | done | n/a | n/a | unit | no int/e2e |
| role | done | n/a | n/a | unit | audit B7, B12 |
| party (customer, vendor) | in-progress | [SPEC](../modules/party/SPEC.md) | [PROGRESS](../modules/party/PROGRESS.md) | int | phase 7 of 9 |
| crm (lead) | in-progress | [SPEC](../modules/crm/lead/SPEC.md) (PR #231, unmerged) | [PROGRESS](../modules/crm/lead/PROGRESS.md) (PR #231, unmerged) | unit; route integration written, not run (no test DB); e2e fixme | LP1–LP5 done on `bot-005/crm-lead-p4-p5`; PRs #244/#246/#249 open, unmerged; LG4+LG5 evidence in `apps/server/src/api/modules/lead/lead.todo.md` and `apps/web/src/features/lead-module/lead.todo.md`; D-CRM-2/6/9 OPEN |
| crm (activity) | in-progress | [SPEC](../modules/crm/activity/SPEC.md) (PR #231, unmerged) | [PROGRESS](../modules/crm/activity/PROGRESS.md) (PR #231, unmerged) | unit; route integration written, not run (no test DB); e2e fixme | ACT-P1–P5 done on `bot-005/crm-activity-p4-p5`; PRs #332/#336/#339/#342 open, unmerged; ACT-G5 evidence in `apps/server/src/api/modules/activity/activity.todo.md` and `apps/web/src/features/activity-module/activity.todo.md`; D-CRM-1/2/6/9 OPEN |
| import-export (data exchange) | in-progress | [SPEC](../modules/import-export/SPEC.md) | [PROGRESS](../modules/import-export/PROGRESS.md) | [TEST-PLAN](../modules/import-export/TEST-PLAN.md) | phase 1 of 15 |
| unit, unit-collection, item-category | done | n/a | n/a | unit | no int/e2e |
| item | done | n/a | n/a | unit | audit B2, B8 |
| warehouse, warehouse-location | done | n/a | n/a | unit | audit B9 |
| inventory-adjustment, stock-movement, inventory-costing, batch | done | n/a | n/a | unit | audit B3, B4 |
| inventory-transfer | done (phases 1-5, 7; phase 6 shortage journal skipped) | n/a | n/a | unit, route integration | docs/modules/inventory-transfer/SPEC.md |
| accounting | in-progress | n/a | n/a | unit | server only, no web page (B5). Web spec and plan: [docs/modules/accounting-web](../modules/accounting-web/README.md) |
| activity-log, audit | done | n/a | n/a | unit | no viewer in web |
| SaaS: plan, subscription, payment, billing, feature-gate | planned | [overview](../modules/SAAS-OVERVIEW.md) | [plan](../modules/IMPLEMENTATION-PLAN.md) | none | see SAAS-SPEC-FIXES-PLAN |
| purchase-order | in-progress | [SPEC](../modules/purchase-order/SPEC.md) | [PROGRESS](../modules/purchase-order/PROGRESS.md) | [TEST-PLAN](../modules/purchase-order/TEST-PLAN.md) | server, contracts, list, details, create form done; edit, shipments UI, int run, e2e open; D1 |
| purchase-receipt | planned | [SPEC](../modules/purchase-receipt/SPEC.md) | [PROGRESS](../modules/purchase-receipt/PROGRESS.md) | [TEST-PLAN](../modules/purchase-receipt/TEST-PLAN.md) | stage 1 |
| vendor-bill-payment | in-progress | [SPEC](../modules/vendor-bill-payment/SPEC.md) | [PROGRESS](../modules/vendor-bill-payment/PROGRESS.md) | [TEST-PLAN](../modules/vendor-bill-payment/TEST-PLAN.md) | stage 1 |
| sales-order | server + web (e2e pending) | [SPEC](../modules/sales-order/SPEC.md) | [PROGRESS](../modules/sales-order/PROGRESS.md) | [TEST-PLAN](../modules/sales-order/TEST-PLAN.md) | stage 2 |
| sales-delivery | server + web panel (e2e pending) | [SPEC](../modules/sales-delivery/SPEC.md) | [PROGRESS](../modules/sales-delivery/PROGRESS.md) | [TEST-PLAN](../modules/sales-delivery/TEST-PLAN.md) | stage 2 |
| sales-invoice-payment | in progress (M7 sales receipt) | [SPEC](../modules/sales-invoice-payment/SPEC.md) | [PROGRESS](../modules/sales-invoice-payment/PROGRESS.md) | [TEST-PLAN](../modules/sales-invoice-payment/TEST-PLAN.md) | stage 2 |
| inventory-costing (weighted average and cost integrity) | proposed | [SPEC](../modules/inventory-costing/SPEC.md) | [PROGRESS](../modules/inventory-costing/PROGRESS.md) | [TEST-PLAN](../modules/inventory-costing/TEST-PLAN.md) | analysis in ANALYSIS.md, blocks assembly |
| assembly-cost-type | proposed | [SPEC](../modules/assembly-cost-type/SPEC.md) | [PROGRESS](../modules/assembly-cost-type/PROGRESS.md) | [TEST-PLAN](../modules/assembly-cost-type/TEST-PLAN.md) | item assembly, phase 2, see docs/modules/assembly/README.md |
| bill-of-materials | proposed | [SPEC](../modules/bill-of-materials/SPEC.md) | [PROGRESS](../modules/bill-of-materials/PROGRESS.md) | [TEST-PLAN](../modules/bill-of-materials/TEST-PLAN.md) | item assembly, phase 3 |
| assembly-order | proposed | [SPEC](../modules/assembly-order/SPEC.md) | [PROGRESS](../modules/assembly-order/PROGRESS.md) | [TEST-PLAN](../modules/assembly-order/TEST-PLAN.md) | item assembly, phases 4 to 8 |
| import-export (data import and export platform) | proposed | [SPEC](../modules/import-export/SPEC.md) | [PROGRESS](../modules/import-export/PROGRESS.md) | [TEST-PLAN](../modules/import-export/TEST-PLAN.md) | spec only, 16 phases, owner Avuny-Bot-004 |
| sales-return (goods return with restock and cost reversal) | proposed | [SPEC](../modules/sales-return/SPEC.md) | [PROGRESS](../modules/sales-return/PROGRESS.md) | [TEST-PLAN](../modules/sales-return/TEST-PLAN.md) | spec only, owner Avuny-Bot-003, needs sales delivery on the costing engine (#99) |
| dashboard (organization home, permission filtered widgets) | in progress | [SPEC](../modules/dashboard/SPEC.md) | [PROGRESS](../modules/dashboard/PROGRESS.md) | [TEST-PLAN](../modules/dashboard/TEST-PLAN.md) | backend handlers merged; role/module/sales/isolation tests added; ledger and W8-W14 real-row coverage pending; web foundation started (#309), rendered UI and performance pending; Avuny-Bot-001 |
| hr (suite: hr_core, hr_attendance, hr_leave, hr_payroll, hr_expenses, hr_recruitment, hr_onboarding, hr_performance, hr_training, hr_self_service, hr_reports, hr_extras) | proposed | [README](../modules/hr/README.md), [SPEC](../modules/hr/SPEC.md) | [PROGRESS](../modules/hr/PROGRESS.md) | n/a (docs only) | Docs only, no code, no owner assigned. D-HR-1..28 OPEN, Khaled decides. Money via accounting ([ACCOUNTING](../modules/hr/ACCOUNTING.md)) |
