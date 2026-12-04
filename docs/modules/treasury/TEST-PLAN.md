# Test Plan — Treasury, Cash & Cash Flow

Standard: docs/TESTING-PLAN.md section 4. Every acceptance criterion in SPEC.md §11 must map to named automated tests before implementation is marked done.

## Acceptance criteria to tests

| AC / rules | Layer | Required test | Status |
|---|---|---|---|
| AC1 legacy behavior | Accounting unit/integration | feature off posts to mapped CASH/BANK exactly as before | [ ] |
| AC2 Payment Accounts | Contract/service/API | multiple accounts; one default receipt/payment; setup blockers; invalid account rejection | Existing base tests; completion tests pending |
| AC3 defaults | Accounting integration | inbound uses receipt default, outbound uses payment default; explicit selection wins | [ ] |
| AC4 immutable history | Accounting integration | changing defaults has no effect on already-posted journals | [ ] |
| AC5 account validation | Unit/integration | wrong kind, non-postable, inactive, non-asset and cross-org accounts refused | [ ] |
| AC6 direct sales/refunds | Accounting integration | sale settlement and refund debit/credit correct selected account; no duplicate income | [ ] |
| AC7-8 methods | Contracts/service/e2e | country packs/custom IDs, channel/direction rules, disabled methods and historical snapshots | [ ] |
| AC9 provider state | Unit/integration | PENDING/FAILED are not posted as settled; webhook replay idempotent | [ ] |
| AC10 AR/AP ownership | Integration | generic voucher cannot settle invoice/bill; Customer/Vendor Payment allocation remains canonical | [ ] |
| AC11 vouchers | Service/integration | other receipt/expense voucher creates one balanced source journal | [ ] |
| AC12 transfers | Integration | debit destination, credit source; no revenue/expense; idempotent/reversible | [ ] |
| AC13 petty cash | Integration | cash fund balance derives from posted GL and source voucher/tender lines | [ ] |
| AC14 cash reports | Report integration | cashbook and position reconcile to GL; clearing separated | [ ] |
| AC15 duplicates | Integration | duplicate file, statement line, source document and webhook cannot double post/match | [ ] |
| AC16 bank matching | Service/e2e | exact, partial and one-to-many match; no duplicate payment on import | [ ] |
| AC17 bank recon | Integration | statement closing, matched, unmatched and book balances reconcile | [ ] |
| AC18 provider settlement | Integration | gross - fees - refunds = net deposit; clearing balance closes | [ ] |
| AC19 IAS 7 | Report integration | classifications, internal transfer exclusion and BS reconciliation | [ ] |
| AC20 branch scope | RBAC/integration | branch cashbox and voucher access enforced server-side | [ ] |
| AC21 legacy safety | Migration/integration | feature off tenants retain old mappings and posting semantics | [ ] |
| AC22 localization | Component/e2e | EN/AR parity, RTL, amounts/dates and localized method labels | [ ] |

## Required accounting examples

- Customer invoice paid later by cash, bank and clearing account.
- Vendor bill paid from a selected bank/cash account.
- POS cash sale and card sale to clearing.
- Card/processor gross receipt, fee, refund/chargeback and net settlement.
- Cashbox/safe/internal transfer.
- Direct business expense from petty cash.
- Payroll payable settled by bank.
- Customer advance and supplier advance, if the workflow is released.
- Bank fee/interest received from statement and matched once.
- Reversal of posted voucher, transfer, payment and settlement.
- Closed-period rejection and wrong-currency rejection.
- Partial/duplicate statement matches and over-allocation rejection.

## Checklist

- [ ] Posting template unit tests for each source type and settlement account.
- [ ] Accounting integration tests with real Postgres transactions.
- [ ] Source uniqueness and idempotent retries.
- [ ] Reversal and closed accounting period behavior.
- [ ] BigInt/minor-unit arithmetic; no float arithmetic.
- [ ] Bank statement dedupe and matching concurrency.
- [ ] Provider webhook signature, replay and stale/out-of-order state tests.
- [ ] Payment-account/branch/register scope integration.
- [ ] All list/get/options/export/import APIs tenant and branch isolated.
- [ ] Every posted voucher has one balanced journal and an audit trail.
- [ ] GL and subledger reconciliation tests.
- [ ] Cashbook, cash position and cash flow report reconciliation.
- [ ] EN/AR parity, RTL, accessibility and locale formatting.
- [ ] Typecheck, lint, codegen, module registry/feature catalog tests.
- [ ] Production-like provider/statement import recovery drill.
