# PROGRESS — POS Workspace

| | |
|---|---|
| Spec | [SPEC.md](./SPEC.md) v1.0 · 2026-12-04 |
| Plan | [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) |
| Tests | [TEST-PLAN.md](./TEST-PLAN.md) |
| Last updated | 2026-12-04 |
| Status | Planned expansion; existing quick-sale backend already exists |
| Current phase | P0 — repository audit and decisions |
| Tasks done | 5 / 45 (read-only baseline verification only) |
| Gates passed | 0 / 8 |

## How to resume

Read relevant AGENTS.md files, then SPEC sections 0-2 and the current phase in IMPLEMENTATION-PLAN.md. Read this file and continue at Next action. Mark a task complete only with named source/test/build evidence. Update this log in the same commit as implementation. Do not treat existing quick-sale implementation as proof that registers, shifts or payment tender features are done.

Legend: [ ] todo · [~] in progress · [x] done · [!] blocked · [-] not applicable (explain).

## Next action

> P0-06: audit Sales Return and the refund/payment state needed for POS returns. Then close P0 with a reviewed permission/dependency decision before code.

## Verified baseline

| Area | Current state | Evidence |
|---|---|---|
| App Mode | pos is a beta specialized mode, web-ready and mobile-not-ready; terminal/history destinations exist | packages/contracts/src/modes/registry.ts |
| Sale orchestration | Existing idempotent/resumable workflow: Sales Order → Delivery → Invoice → Customer Payment | apps/server/src/api/modules/pos-sale/pos-sale.engine.ts and pos-sale.service.ts |
| Persistence | pos_sales stores idempotency, request hash, progress state and resulting document IDs | packages/db/src/schema/sales/pos-sale.ts |
| Tender | One payment method per request, CASH or CARD | packages/contracts/src/pos-sale/constants.ts and schemas.ts |
| Card clearing | System Card Clearing asset account, marked as bank-kind Payment Account; provider settlement is future work | apps/server/src/api/modules/pos-sale/pos-sale.setup.ts |
| Register/shift | No pos_registers, cash drawer shift lifecycle, branch ID or cashier assignment in the current POS sale schema/service | source inspection 2026-12-04 |
| Offline/mobile | Current POS is online-only; mobile is not released | App Modes registry and POS routes |

## Status board

| Phase | Title | Gate | Status |
|---|---|---|---|
| P0 | Repository audit and decisions | Permission and dependency decision approved | [~] |
| P1 | Contracts, RBAC and POS domain context | Resource and role tests pass | [ ] |
| P2 | Register configuration and assignment | Branch/register scope tests pass | [ ] |
| P3 | Shift lifecycle and cash controls | Shift and GL reconciliation pass | [ ] |
| P4 | Cashier terminal UX | End-to-end cashier journey passes | [ ] |
| P5 | Country-aware methods and tenders | Tender/settlement tests pass | [ ] |
| P6 | Returns, refunds and advanced operations | Stock/credit/refund reconciliation passes | [ ] |
| P7 | Mobile and release hardening | Platform release checklist passes | [ ] |

## P0 tasks

| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Verify current App Modes POS registry and destination routes | Registry IDs, permission keys and readiness recorded | [x] |
| P0-02 | Trace pos-sale engine, persistence, retries and compensation | Four steps and state machine documented | [x] |
| P0-03 | Trace current tender/card clearing and payment-account integration | CASH/CARD behavior and limitations recorded | [x] |
| P0-04 | Identify register/shift/branch and split-tender gaps | No missing register/shift data model; gaps recorded | [x] |
| P0-05 | Coordinate Branch and Treasury dependencies | Cross-spec dependency order recorded | [x] |
| P0-06 | Verify Sales Return and payment-refund readiness | Source functions and blockers recorded | [ ] |
| P0-07 | Decide POS permission and narrow internal service authorization | Owner decision and security test plan recorded | [ ] |

## Decision log

| ID | Decision | Status | Rationale |
|---|---|---|---|
| POS-01 | Extend existing pos-sale engine; do not build another sales engine | Baseline | Preserve idempotent order/delivery/invoice/payment composition |
| POS-02 | Register belongs to one operational branch | Baseline | POS register is a checkout station, not a warehouse |
| POS-03 | One active shift per register | Proposed | Prevent concurrent drawer ownership |
| POS-04 | Cash count is not a second receipt | Baseline | Count/transfer and sales posting are different events |
| POS-05 | V1 online-only | Baseline | No offline tender protocol currently exists |
| POS-06 | Payment method is distinct from settlement account | Baseline | Treasury owns country/method/account semantics |
| POS-07 | Dedicated POS business authorization required | Open | Existing route reuses Sales Order create and Invoice read permissions |
| POS-08 | Refunds depend on Sales Return and money-out workflow | Baseline | Do not bypass stock, credit-note or payment rules |

## Deviations

None.

## Verification log

| Date | Scope | Evidence | Result |
|---|---|---|---|
| 2026-12-04 | Existing POS backend | Read-only inspection of pos-sale service, engine, ports, repository, schema, contracts and routes on dev | Existing idempotent/resumable workflow confirmed; no register or shift support identified |
| 2026-12-04 | Existing POS mode | packages/contracts/src/modes/registry.ts and docs/modules/app-modes/destinations/pos-sales-purchasing.md | POS is beta/web-ready/mobile-not-ready with two current destinations |
| 2026-12-04 | Card setup | pos-sale.setup.ts and Payment Account implementation | Card Clearing is a system-managed asset/payment account; settlement batches/fees remain future work |
| 2026-12-04 | Documentation | SPEC, plan, progress and test plan authored | Documentation only; no code/schema/API or tests changed |

## Related work

- App Modes: [SPEC](../app-modes/SPEC.md), [PROGRESS](../app-modes/PROGRESS.md), implementation P6.
- Operational Branches: [SPEC](../operational-branches/SPEC.md).
- Treasury: [SPEC](../treasury/SPEC.md).
- Historical quick-sale proposal: [sales-quick-sale progress](../sales-quick-sale/PROGRESS.md).
