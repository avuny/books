# PROGRESS — POS Workspace

| | |
|---|---|
| Spec | [SPEC.md](./SPEC.md) v1.0 · 2026-12-04 |
| Plan | [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) |
| Tests | [TEST-PLAN.md](./TEST-PLAN.md) |
| Last updated | 2026-12-06 |
| Status | Planned expansion; existing quick-sale backend already exists |
| Current phase | P0 — repository audit and decisions |
| Tasks done | 7 / 45 (read-only baseline verification and decisions only) |
| Gates passed | 0 / 8 |

## Delivery tracking

- Overall: [Shared ERP Foundations tracker #653](https://github.com/avuny/books/issues/653)
- Module tracker: [POS tracker #656](https://github.com/avuny/books/issues/656)
- Contributor protocol: [docs/WORK-TRACKING.md](../../WORK-TRACKING.md)

| Phase | Issue | Current status |
|---|---:|---|
| P0 — repository/security/dependency audit | [#681](https://github.com/avuny/books/issues/681) | [~] Audit written ([AUDIT-P0.md](./AUDIT-P0.md)), Bot-009; cashier authorization decided (owner, 2026-12-06) |
| P1 — POS permission boundary | [#682](https://github.com/avuny/books/issues/682) | [~] Documentation and test design in progress (Bot-009); implementation gated on B0–B3 acceptance |
| P2 — register API/configuration | [#683](https://github.com/avuny/books/issues/683) | [ ] Not started |
| P3 — shifts/cash count | [#684](https://github.com/avuny/books/issues/684) | [ ] Not started |
| P4 — cashier terminal UI | [#685](https://github.com/avuny/books/issues/685) | [ ] Not started; reuse #572 item search |
| P5 — shared tender integration | [#686](https://github.com/avuny/books/issues/686) | [ ] Not started |
| P6 — returns/refunds/reports | [#687](https://github.com/avuny/books/issues/687) | [ ] Not started; Sales Return #162 prerequisite |
| P7 — mobile/platform release | [#688](https://github.com/avuny/books/issues/688) | [ ] Not started; App Modes #624 is shell only |

All task issues are currently unassigned. Keep POS as a consumer of Branches and Financial Operations. Follow WORK-TRACKING.md when claiming, handing off or closing an issue.

## How to resume

Read relevant AGENTS.md files, then SPEC sections 0-2 and the current phase in IMPLEMENTATION-PLAN.md. Read this file and continue at Next action. Mark a task complete only with named source/test/build evidence. Update this log in the same commit as implementation. Do not treat existing quick-sale implementation as proof that registers, shifts or payment tender features are done.

Legend: [ ] todo · [~] in progress · [x] done · [!] blocked · [-] not applicable (explain).

## Next action

> Cashier authorization is decided (owner directive on #788, 2026-12-06: one narrow, server-only POS orchestration capability; decision log POS-07 here, POS-08 in SPEC.md). Current work: P1 (#682) capability-boundary documentation and test design, see [P1-CAPABILITY-TEST-DESIGN.md](./P1-CAPABILITY-TEST-DESIGN.md). Implementation waits on B0–B3 branch chain acceptance (#657 to #660). Fix AUDIT-P0 F4 (compensation ignores failures) and F3 (client-supplied prices, tracked as #801) inside P1; F3 behavior changes wait on the four open #801 owner decisions.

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
| P0 | Repository audit and decisions | Permission and dependency decision approved | [~] #681 — partial baseline only |
| P1 | Contracts, RBAC and POS domain context | Resource and role tests pass | [ ] #682 |
| P2 | Register configuration and assignment | Branch/register scope tests pass | [ ] #683 |
| P3 | Shift lifecycle and cash controls | Shift and GL reconciliation pass | [ ] #684 |
| P4 | Cashier terminal UX | End-to-end cashier journey passes | [ ] #685 |
| P5 | Shared Payment Method/account tenders | Tender/settlement tests pass | [ ] #686 |
| P6 | Returns, refunds and operational reports | Stock/credit/refund reconciliation passes | [ ] #687 |
| P7 | Mobile and release hardening | Platform release checklist passes | [ ] #688 |

## P0 tasks

| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Verify current App Modes POS registry and destination routes | Registry IDs, permission keys and readiness recorded | [x] |
| P0-02 | Trace pos-sale engine, persistence, retries and compensation | Four steps and state machine documented | [x] |
| P0-03 | Trace current tender/card clearing and payment-account integration | CASH/CARD behavior and limitations recorded | [x] |
| P0-04 | Identify register/shift/branch and split-tender gaps | No missing register/shift data model; gaps recorded | [x] |
| P0-05 | Coordinate Branch and Treasury dependencies | Cross-spec dependency order recorded | [x] |
| P0-06 | Verify Sales Return and payment-refund readiness | Source functions and blockers recorded | [x] no sales-return module and no customer refund workflow, see AUDIT-P0.md F9 |
| P0-07 | Decide POS permission and narrow internal service authorization | Owner decision and security test plan recorded | [x] Owner decided 2026-12-06 (directive on #788): narrow server-only POS orchestration capability; security test design in [P1-CAPABILITY-TEST-DESIGN.md](./P1-CAPABILITY-TEST-DESIGN.md) |

## Decision log

| ID | Decision | Status | Rationale |
|---|---|---|---|
| POS-01 | Extend existing pos-sale engine; do not build another sales engine | Baseline | Preserve idempotent order/delivery/invoice/payment composition |
| POS-02 | Register belongs to one operational branch | Baseline | POS register is a checkout station, not a warehouse |
| POS-03 | One active shift per register | Proposed | Prevent concurrent drawer ownership |
| POS-04 | Cash count is not a second receipt | Baseline | Count/transfer and sales posting are different events |
| POS-05 | V1 online-only | Baseline | No offline tender protocol currently exists |
| POS-06 | Payment method is distinct from settlement account | Baseline | Treasury owns country/method/account semantics |
| POS-07 | Dedicated POS business authorization required | Decided (owner, relayed 2026-12-05, confirmed 2026-12-06) | One narrow, server-only POS orchestration capability, not a bundle of broad Sales create/post keys; organization membership, Sales entitlement, branch/register/shift restrictions and all business rules keep applying |
| POS-08 | Refunds depend on Sales Return and money-out workflow | Baseline | Do not bypass stock, credit-note or payment rules |
| POS-09 | Server-authoritative price, promotions as stored rules, manual discounts off by default, channel policies over one shared engine, server-resolved tax, deterministic rounding | Decided (owner, 2026-12-07, #801 comment 7474158904) | Full text on #801; recorded as SPEC POS-11 to POS-16; slice 1 (price authority and rejection) in PR #921 |

> Decision IDs are per-document: this log and the SPEC.md decision log are numbered independently, so POS-01 to POS-08 do not align across the files. The cashier authorization decision is POS-07 here and POS-08 in SPEC.md; POS-08 here is refunds (= SPEC POS-10). Cross-issue shorthand must name the file.

## Deviations

None.

## Verification log

| Date | Scope | Evidence | Result |
|---|---|---|---|
| 2026-12-04 | Existing POS backend | Read-only inspection of pos-sale service, engine, ports, repository, schema, contracts and routes on dev | Existing idempotent/resumable workflow confirmed; no register or shift support identified |
| 2026-12-04 | Existing POS mode | packages/contracts/src/modes/registry.ts and docs/modules/app-modes/destinations/pos-sales-purchasing.md | POS is beta/web-ready/mobile-not-ready with two current destinations |
| 2026-12-04 | Card setup | pos-sale.setup.ts and Payment Account implementation | Card Clearing is a system-managed asset/payment account; settlement batches/fees remain future work |
| 2026-12-04 | Documentation | SPEC, plan, progress and test plan authored | Documentation only; no code/schema/API or tests changed |
| 2026-12-05 | POS P0 audit (#681) | Read-only trace of pos-sale engine, ports, repository, service, routes, contracts, document-service permission checks, module gate, roles; see [AUDIT-P0.md](./AUDIT-P0.md) | 11 findings recorded (F1 to F11); no code changed; POS-08 pending owner |
| 2026-12-07 | POS money decisions (#801) | Owner decision comment 7474158904; slice 1 PR #921 (server price authority, conflict/discount/tax rejection, 13 unit cases green locally) | Price/discount/tax questions closed; tax classification (Agent-008) and #914 settings design remain open |
| 2026-12-06 | POS-07 cashier authorization decision | Owner directive on #788 (comment 7465631245), restating the 2026-12-05 10:11 EET relay recorded on #682 (comment 7434702370) | Decided: one narrow, server-only POS orchestration capability; PROGRESS, SPEC and AUDIT-P0 reconciled; no code changed |

## Related work

- App Modes: [SPEC](../app-modes/SPEC.md), [PROGRESS](../app-modes/PROGRESS.md), implementation P6.
- Operational Branches: [SPEC](../operational-branches/SPEC.md).
- Treasury: [SPEC](../treasury/SPEC.md).
- Historical quick-sale proposal: [sales-quick-sale progress](../sales-quick-sale/PROGRESS.md).
