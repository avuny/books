# PROGRESS — Treasury, Cash & Cash Flow

| | |
|---|---|
| Spec | [SPEC.md](./SPEC.md) v1.0 · 2026-12-04 |
| Plan | [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) |
| Tests | [TEST-PLAN.md](./TEST-PLAN.md) |
| Last updated | 2026-12-04 |
| Status | Planned expansion; core Accounting and Payment Account foundations already exist |
| Current phase | T0 — repository and accounting audit |
| Tasks done | 4 / 46 (read-only baseline verification only) |
| Gates passed | 0 / 9 |

## How to resume

Read root and affected contracts/db/server/web AGENTS.md files, then SPEC sections 0-3 and the current plan phase. Read this file and continue at Next action. Do not describe Payment Accounts as missing: the account table, service/API and feature setup already exist.

## Next action

> T0-02: trace and test every posting path that should use the Payment Account default adapter, especially direct Sales Invoice settlement, sales return/refund and POS tender.

## Verified current foundation

| Area | Current state | Evidence |
|---|---|---|
| GL | Chart, CASH/BANK mapping keys, balanced immutable entries and reports exist | packages/contracts/src/accounting/chart-of-accounts.ts; Accounting SPEC |
| Payment Accounts | Existing table, CRUD, default receipt/payment and setup readiness | packages/db/src/schema/accounting/payment-accounts.ts; apps/server/src/api/modules/payment-account/ |
| Feature gate | feature.payment_accounts defined, setup checks require account and defaults | docs/modules/saas-architecture/FEATURES-SPEC.md; organization-feature/feature-facts.ts |
| Default adapter | customer/supplier payments and advances can resolve direction-specific account | payment-account.adapter.ts |
| Customer/Vendor Payments | Existing documents settle invoice/bill allocations and post journals | customer-payment and vendor-payment modules |
| POS Card Clearing | System card clearing asset/payment account is created | pos-sale.setup.ts |
| Country payment methods | Not implemented as configurable country catalogue | Current contracts still cash/bank; POS CASH/CARD |
| General Treasury | No generic receipt/payment voucher or internal transfer module found | Read-only route/schema inventory |
| Bank/provider reconciliation | No dedicated statement line import/match workflow found | Current generic reconciliation schema is not bank statement model |
| Cash reporting | GL, TB, P&L and BS exist; no formal IAS 7 cash flow/forecast | Accounting SPEC |

## Status board

| Phase | Title | Gate | Status |
|---|---|---|---|
| T0 | Repository and accounting audit | Payment-source matrix approved | [~] |
| T1 | Complete Cash & Bank Accounts | Feature on/off and defaults tests pass | [ ] |
| T2 | Payment method catalogue | Country and custom method tests pass | [ ] |
| T3 | Existing source settlement integration | All money flows use correct account | [ ] |
| T4 | Treasury Vouchers and Transfers | Posting/reversal/GL reconciliation pass | [ ] |
| T5 | Petty Cash and POS drawer integration | Shift/cash/branch reconciliation pass | [ ] |
| T6 | Bank and provider reconciliation | Statement/clearing totals reconcile | [ ] |
| T7 | Cashbook/position/IAS 7 | Report agrees with GL and BS | [ ] |
| T8 | Forecast, connectors and release | Operational/recovery checklist signed | [ ] |

## T0 tasks

| ID | Task | Done when | Status |
|---|---|---|---|
| T0-01 | Audit Payment Account schema, API, feature setup and defaults | Current source paths/behavior recorded | [x] |
| T0-02 | Map every posting event to account/default adapter | Source-by-source integration matrix exists | [ ] |
| T0-03 | Audit method enums, account kind and DB migration strategy | All consumers and enum risks listed | [ ] |
| T0-04 | Audit POS/card clearing and Sales return/refund | Provider lifecycle and refund gaps recorded | [x] |
| T0-05 | Audit Accounting period/currency/source uniqueness/reversal rules | Posting invariants recorded | [x] |
| T0-06 | Approve cash equivalent, clearing and cash-flow classification | Accountant-reviewed policy recorded | [ ] |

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
| TR-O1 | Which plan includes Treasury Management? | Keep advanced Treasury optional; owner/plan decision required | T4+ |
| TR-O2 | Which account kinds are eligible in V1? | Cash, bank, and explicit clearing category after accounting review | T2 |
| TR-O3 | Which country pack ships first? | Egypt first, other packs only after source validation | T2 |
| TR-O4 | Is split tender in POS V1? | Defer until single-tender and refund lifecycle are safe | POS P5 |
| TR-O5 | Cash equivalent account policy | Accountant confirms IAS 7 classification | T7 |

## Related work

- [App Modes](../app-modes/SPEC.md)
- [POS](../pos/SPEC.md)
- [Operational Branches](../operational-branches/SPEC.md)
- [SaaS feature decision](../saas-architecture/FEATURES-SPEC.md)
