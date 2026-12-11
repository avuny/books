# PROGRESS — Financial Operations & Treasury

| | |
|---|---|
| Spec | [SPEC.md](./SPEC.md) v1.0 · 2026-12-04 |
| Plan | [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) |
| Tests | [TEST-PLAN.md](./TEST-PLAN.md) |
| Last updated | 2026-12-08 |
| Status | Planned expansion; core Accounting and Payment Account foundations already exist |
| Current phase | T0 — repository and accounting audit |
| Tasks done | 4 / 46 (read-only baseline verification only) |
| Gates passed | 0 / 9 |

## Delivery tracking

- Overall: [Shared ERP Foundations tracker #653](https://github.com/avuny/books/issues/653)
- Module tracker: [Financial Operations tracker #655](https://github.com/avuny/books/issues/655)
- Contributor protocol: [docs/WORK-TRACKING.md](../../WORK-TRACKING.md)

| Phase / slice | Issue | Current status |
|---|---:|---|
| F0 — cross-domain audit | [#668](https://github.com/avuny/books/issues/668) | [x] Audit merged in PR #962; 13 defect issues opened (#963-#976) |
| F1 — shared settlement/account contract | [#669](https://github.com/avuny/books/issues/669) | [~] First slice (organisation-wide Cash/Bank resolution) in progress on branch bot-012/669-f1-payment-account-boundary; branch-restricted scope deferred to B1-B3 |
| F2 — Payment Method catalogue | [#670](https://github.com/avuny/books/issues/670) | [~] First slice built on branch `bot-017/670-f2-method-catalogue` (replacement PR to `dev` pending; supersedes closed #1153): contracts catalogue family, `payment_method_definitions` + `organization_payment_methods` tables with one migration, resolver composing the F1 boundary, generic + Egypt packs as data, gate test green locally. Source-domain integration is F3. AC22 is parity only in this slice — RTL and localised method labels on screen are deferred with the web surface. The `payment_method` registry permissions are grantable from this slice but control nothing until the routes arrive |
| F3-SALES-AR-RETURNS | [#671](https://github.com/avuny/books/issues/671) | [ ] Not started; refunds also depend on #162 |
| F3-PURCHASING-AP | [#672](https://github.com/avuny/books/issues/672) | [ ] Not started |
| F3-EXPENSES-PAYROLL | [#673](https://github.com/avuny/books/issues/673) | [ ] Not started; HR owner gates remain |
| F3-ASSETS-TAX | [#674](https://github.com/avuny/books/issues/674) | [ ] Not started; owner/statutory gates apply |
| F3-POS | [#675](https://github.com/avuny/books/issues/675) | [ ] Not started |
| F4 — vouchers/transfers | [#676](https://github.com/avuny/books/issues/676) | [ ] Not started |
| F5 — petty cash/cash controls | [#677](https://github.com/avuny/books/issues/677) | [ ] Not started |
| F6 — bank/provider reconciliation | [#678](https://github.com/avuny/books/issues/678) | [ ] Not started |
| F7 — cash reports/IAS 7 | [#679](https://github.com/avuny/books/issues/679) | [ ] Not started |
| F8 — forecast/connectors/hardening | [#680](https://github.com/avuny/books/issues/680) | [ ] Not started |

All task issues are currently unassigned. Core Cash/Bank foundation already exists in the repository; see verified baseline below. Follow WORK-TRACKING.md and update this index with the issue/PR in the same implementation PR.

## How to resume

Read [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md), root and affected contracts/db/server/web AGENTS.md files, then the source specs and current F0 phase. Continue at Next action. Do not describe Payment Accounts as missing: the account table, service/API and feature setup already exist. Keep the source-document owner separate from the shared settlement/account resolver.

## Next action

> F0 audit merged (PR #962). F1 first slice: organisation-wide shared payment-account boundary folding defects 3, 6, 7, 8, 11 and doc drift 13; branch-restricted account scope waits for Branches B1-B3 (#658-#660).

## Verified current foundation

| Area | Current state | Evidence |
|---|---|---|
| GL | Chart, CASH/BANK mapping keys, balanced immutable entries and reports exist | packages/contracts/src/accounting/chart-of-accounts.ts; Accounting SPEC |
| Payment Accounts | Existing table, CRUD, default receipt/payment and setup readiness | packages/db/src/schema/accounting/payment-accounts.ts; apps/server/src/api/modules/payment-account/ |
| Feature gate | feature.payment_accounts defined, setup checks require account and defaults | docs/modules/saas-architecture/FEATURES-SPEC.md; organization-feature/feature-facts.ts |
| Default resolution | One shared boundary resolves direction defaults for customer/supplier payments and expense money events; advance documents do not exist, so advance events have no caller | payment-account.boundary.ts (F1 #669) |
| Customer/Vendor Payments | Existing documents settle invoice/bill allocations and post journals | customer-payment and vendor-payment modules |
| POS Card Clearing | System card clearing asset/payment account is created | pos-sale.setup.ts |
| Country payment methods | Configurable catalogue exists (F2 first slice): contracts families + stable text keys, pack definitions (generic + Egypt) seeded as data, organisation enable/copy rows, resolver with legacy cash/bank projection-or-refusal; the `customer_payment_method` / `vendor_payment_method` enums are deliberately untouched (conversion is F3) | packages/contracts/src/payment-method/; packages/db/src/schema/accounting/payment-methods.ts; apps/server/src/api/modules/payment-method/ |
| General Treasury | No generic receipt/payment voucher or internal transfer module found | Read-only route/schema inventory |
| Bank/provider reconciliation | No dedicated statement line import/match workflow found | Current generic reconciliation schema is not bank statement model |
| Cash reporting | GL, TB, P&L and BS exist; no formal IAS 7 cash flow/forecast | Accounting SPEC |

## Status board

| Phase | Title | Gate | Status |
|---|---|---|---|
| F0 | Cross-domain source/payment/accounting audit | Payment-source matrix approved | [~] |
| F1 | Shared settlement and Payment Account foundation | Feature on/off and defaults tests pass | [ ] |
| F2 | Payment Method catalogue | Country and custom method tests pass | [~] |
| F3 | All source-domain settlement integrations | All money flows use correct account | [ ] |
| F4 | Treasury Vouchers and Transfers | Posting/reversal/GL reconciliation pass | [ ] |
| F5 | Petty Cash and operational cash controls | Shift/cash/branch reconciliation pass | [ ] |
| F6 | Bank and provider reconciliation | Statement/clearing totals reconcile | [ ] |
| F7 | Cashbook/position/IAS 7 | Report agrees with GL and BS | [ ] |
| F8 | Forecast, connectors and release | Operational/recovery checklist signed | [ ] |

## F0 tasks

| ID | Task | Done when | Status |
|---|---|---|---|
| F0-01 | Audit Payment Account schema, API, feature setup and defaults | Current source paths/behavior recorded | [x] |
| F0-02 | Map every posting event in all ERP domains to account/method/branch/GL | Source-by-source integration matrix exists | [ ] |
| F0-03 | Audit method enums, account kind and DB migration strategy | All consumers and enum risks listed | [ ] |
| F0-04 | Audit POS/card clearing, Sales return/refund and external settlement | Provider lifecycle and refund gaps recorded | [x] |
| F0-05 | Audit Accounting period/currency/source uniqueness/reversal rules | Posting invariants recorded | [x] |
| F0-06 | Approve cash equivalent, clearing and cash-flow classification | Accountant-reviewed policy recorded | [ ] |

## Decision log

| ID | Decision | Status | Rationale |
|---|---|---|---|
| TR-01 | General Ledger is source of truth | Baseline | Avoid a second financial balance ledger |
| TR-02 | Basic Cash/Bank stays available | Baseline | No forced Treasury setup |
| TR-03 | Existing feature.payment_accounts is preserved | Baseline | Multiple cash/bank accounts are an existing product decision |
| TR-04 | Payment Method differs from settlement account | Proposed | InstaPay/card/Fawry are not the account receiving funds |
| TR-05 | Provider clearing is shown separately from cash/bank | Proposed | Amount due from provider is not necessarily available cash |
| TR-06 | Customer/Vendor Payment own AR/AP | Baseline | No duplicate payment documents |
| TR-07 | Internal transfers are not income/expense | Baseline | Asset-to-asset only |
| TR-08 | Cashbook, cash position, IAS 7 statement and forecast are separate | Proposed | Different business/accounting questions |
| TR-09 | Country method packs suggest; organization enables | Proposed | Never force a method or country provider |
| TR-10 | V1 remains in organization currency | Baseline | Multi-currency accounting not yet built |

## Deviations

None.

## Verification log

| Date | Scope | Evidence | Result |
|---|---|---|---|
| 2026-12-04 | Payment Accounts | Read-only inspection of payment-accounts schema, service/routes, feature-facts and adapter | Table, CRUD, defaults, setup and customer/vendor default adapter exist |
| 2026-12-04 | Posting | Read-only inspection of Accounting posting schemas/templates/service and Customer/Vendor Payment | Method enums remain cash/bank; direct sale and other paths require integration audit |
| 2026-12-04 | POS | pos-sale.setup.ts and pos-sale.ports.ts | Card Clearing account is system-created; provider settlement not implemented |
| 2026-12-04 | Reporting | Accounting SPEC and reconciliation schema | No bank statement import/match, Cashbook, Cash Position or IAS 7 Cash Flow implementation identified |
| 2026-12-04 | Documentation | SPEC, plan, progress and test plan authored | Documentation only; no code/schema/API or tests changed |

## Open decisions

| ID | Question | Recommended default | Blocks |
|---|---|---|---|
| TR-O1 | Which plan includes advanced Treasury controls? | Basic financial settlement is foundational; advanced vouchers, automation, bank feeds and forecasting may be separately entitled | F4+ |
| TR-O2 | Which account kinds are eligible in V1? | Cash, bank, and explicit clearing category after accounting review | T2 |
| TR-O3 | Which country pack ships first? | Egypt first, other packs only after source validation | T2 |
| TR-O4 | Is split tender in POS V1? | Defer until single-tender and refund lifecycle are safe | POS P5 |
| TR-O5 | Cash equivalent account policy | Accountant confirms IAS 7 classification | T7 |

## Related work

- [App Modes](../app-modes/SPEC.md)
- [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md)
- [POS](../pos/SPEC.md)
- [Operational Branches](../operational-branches/SPEC.md)
- [SaaS feature decision](../saas-architecture/FEATURES-SPEC.md)
