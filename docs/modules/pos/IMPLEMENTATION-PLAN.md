# POS Workspace — Implementation Plan

Companion to SPEC.md v1.0. Target: small, independently reviewable PRs to dev. This plan does not authorize parallel implementation of the same registry, schema or generated client files.

## 1. Execution rules

- Read root and package/app AGENTS.md files before each slice.
- Read the relevant SPEC rules and current PROGRESS.md Next action.
- Do not duplicate the existing pos-sale engine or its underlying business documents.
- Add a todo checklist in every touched package/app according to its AGENTS.md.
- Contracts first; migration after checking latest dev migration journal; server and tests before UI.
- Update PROGRESS.md, docs/features/REGISTRY.md and source module specs in the same workstream.
- Never mark a task complete without test/evidence details.

## 2. Dependency graph

The chain below describes prerequisites for releasing the POS cashier workflow only. Operational Branches and Financial Operations are enterprise-wide workstreams that must independently integrate Sales, Purchasing, Inventory, Accounting, Expenses, Payroll, Assets and Tax; they are not being built just to unlock POS. POS consumes their stable shared contracts as one channel.

    Operational Branches B0-B3
              |
              v
    Treasury T0-T3 (payment accounts/methods)
              |
              v
    POS P0 (permission and service boundary)
              |
       +------+------+
       |             |
       v             v
    POS P1-P3     POS P4 cashier UI
    register/     may start with stable API
    shift/scope
       |             |
       +------+------+
              |
              v
        POS P5 tender integration
              |
              v
        POS P6 return/refund and reconciliation
              |
              v
        POS P7 platform-specific release/hardening

App Modes P6 (specialized layout) is a consumer of this work, not a replacement for it. It must not be released as production-ready until its gates pass.

## 3. Phase plan

### P0 — Repository audit and decisions
Goal: verify the existing quick-sale journey, route permissions, sales/tax, provider state and branch/treasury dependencies.

- P0-01: trace current web routes and cashier terminal UX.
- P0-02: trace pos-sale engine/ports/repository/schema, request hashing, step lease and compensation.
- P0-03: map each downstream permission and suite entitlement; decide narrow POS operation authorization.
- P0-04: verify current Payment Account feature/default adapter and POS Card Clearing handling.
- P0-05: audit Operational Branches and Treasury implementation plans/dependencies.
- P0-06: inspect Sales Return/credit note/refund readiness and inventory-costing post/reversal behavior.
- P0-07: record register, shift, tender, refund, offline and mobile release decisions.
Gate P0: a reviewed source-to-target matrix and no unresolved permission escalation path.

### P1 — POS contracts, RBAC and domain context
Goal: define POS business permissions and typed register/shift/sale context.

- Add pos_sale, pos_register and pos_shift resources/actions/events through the contracts registry.
- Define schemas and errors in packages/contracts/src/pos-sale (or a focused pos-register package if ownership warrants it).
- Add audited default grants for owner/admin, cashier, supervisor and POS manager roles.
- Preserve mode access as navigation-only; use create/read/action permissions for POS business behavior.
- Define a narrow server-only service delegation design or retain explicit underlying permissions for initial rollout.
Gate P1: contract registry tests, RBAC tests, role seed/preflight and escalation tests pass.

### P2 — Register configuration and assignment
Goal: create and manage registers tied to operational branches.

- Create register schema/repository/service/routes.
- Validate branch, warehouse, stock location, Payment Account and organization ownership.
- Support register active/inactive, immutable branch ownership after first posted activity, and default location setup.
- Integrate member branch and register assignment/scope.
Gate P2: tenant, branch-scope, referential, register lifecycle and concurrency tests pass.

### P3 — Shift lifecycle and cash controls
Goal: open, use, hand over and close a register shift safely.

- Implement open shift with counted opening float and one-open-shift-per-register uniqueness.
- Calculate expected totals from posted tenders and Treasury cash movements.
- Implement handover, close, counted balances, variance reasons and supervisor approvals.
- Record cash-in, cash-out and safe drops through Treasury, never by direct journal-line inserts.
- Reconcile shift closing totals to the source payments and GL.
Gate P3: concurrency, idempotency, cash arithmetic, permissions, audit and accounting reconciliation pass.

### P4 — Cashier terminal UX
Goal: deliver a high-speed checkout using existing pos-sale engine.

- Barcode scanner input, search, category/product shortcuts and persistent cart.
- Product, quantity/unit, discount and price validation; walk-in customer default.
- Register, branch, location and open-shift context shown persistently.
- Checkout, processing/retry/failure states, receipt and New Sale.
- History, receipt reprint and safe recovery from interrupted request.
- EN/AR, RTL, keyboard navigation, accessibility and thermal-print stylesheet.
Gate P4: end-to-end cashier journey and interruption/retry tests pass on supported web browsers and tablet size.

### P5 — Country-aware payment methods and tender integration
Goal: let each organization enable methods it can actually accept.

- Integrate the Treasury method catalogue and method/account eligibility resolver.
- Preserve CASH/CARD legacy behavior during migration.
- Support one tender per sale at first; introduce split tender only after the payment allocation design and receipt/settlement tests are approved.
- Map card/acquirer providers to clearing accounts; no assumption of automatic terminal confirmation.
- Store provider references and confirmation state; never store sensitive card credentials.
Gate P5: payment-account/tender mapping and all failure/settlement cases pass.

### P6 — Returns, refunds and advanced POS operations
Goal: complete the cashier lifecycle without mutating completed sales.

- Add original-sale lookup and returnable line selection through the Sales Return module.
- Add actual refund payout workflow through Treasury/Payment; distinguish credit note from money-out.
- Add void/cancel policies by lifecycle state; a posted sale is corrected by reversal/return/refund only.
- Add manager overrides, price override, discount approval and exception reason.
- Add session sales/tender/variance reports.
Gate P6: stock, costing, credit, payment and cash reconciliation all prove no duplicate/omitted postings.

### P7 — Mobile readiness and release hardening
- Treat mobile as a separate platform delivery; add real screens, scanner support, printer/device checks and API recovery.
- Keep offline confirmed card/cash sales out of scope until a separate secure offline protocol is approved.
- Performance tests for large item catalog and barcode scans.
- Full permission, branch-scope, tenant-isolation, audit, locales, RTL and accessibility regression.
Gate P7: signed platform checklist, no unowned partial transactions, complete operational runbook.

## 4. Suggested PR boundaries

1. P0 documentation/review only.
2. P1 contracts + role grants (no UI).
3. P2 register schema and server API.
4. P3 shifts and cash control.
5. P4 terminal UI over stable existing endpoints.
6. P5 tender/method integration.
7. P6 refunds and reporting.
8. P7 mobile and production hardening.

Do not bundle all phases into one PR. Branch and Treasury PRs must be separately reviewed by their owners.

## 5. Release dependencies

- [Operational Branches](../operational-branches/IMPLEMENTATION-PLAN.md): B1-B3 before register branch scoping.
- [Treasury](../treasury/IMPLEMENTATION-PLAN.md): T1-T3 before tender-method defaults and drawer movements.
- [Sales Return](../sales-return/SPEC.md): implementation required before production POS return/refund is enabled.
- [Inventory Costing](../inventory-costing/SPEC.md): transfer, delivery and return valuation paths must be confirmed.
- [App Modes](../app-modes/IMPLEMENTATION-PLAN.md): POS specialized shell is released after its destination and transaction prerequisites, not before.

## 6. Done definition

A phase is done only when acceptance criteria are mapped to automated tests, test/typecheck/lint/codegen commands pass, localized copy is complete, docs and todo files are updated, audit/security review is complete, and the PROGRESS verification log names the actual evidence.
