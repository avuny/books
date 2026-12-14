# Test Plan — POS Workspace

Standard: docs/TESTING-PLAN.md section 4. Every acceptance criterion in SPEC.md §11 maps to one or more tests. Record actual file and test name in PROGRESS.md only after implementation.

## Acceptance criteria to tests

| AC / rules | Layer | Required test | Status |
|---|---|---|---|
| AC1, AC7, R register access | Unit + integration | assigned cashier can open own register; cross-branch and unassigned register are denied | [ ] |
| AC2, AC3, scanner/cart | Web component + e2e | scan adds expected item; repeated scan, quantity, unit, search and invalid item behavior | [ ] |
| AC4, AC5, AC6 idempotency | Engine unit + route integration | same key resumes; different hash conflicts; replay does not duplicate documents | Existing engine tests; register context extension pending |
| AC8 warehouse branch | Integration | register location must be stockable and belong to branch | [ ] |
| AC9, AC10 shift | Service + DB integration | no sale without open shift; two concurrent open requests result in one shift | [ ] |
| AC11 opening float | Accounting integration | count alone writes no journal; safe-to-drawer transfer writes exactly one internal transfer | [ ] |
| AC12 cash movement | Integration | cash-in/out and safe drop are permissioned, linked and audited | [ ] |
| AC13, AC14 close/variance | Integration + reconciliation | expected tender totals agree with posted payments; variance is not silently posted | [ ] |
| AC15 receipt | E2E | print/reprint reads immutable invoice/tender snapshots and posts nothing | [ ] |
| AC16 branch switch | Integration | branch/register change denied while shift open | [ ] |
| AC17 split tender/provider | Unit + integration | tender sum equals invoice; pending provider payment is not settled; duplicate tender retry is idempotent | [ ] |
| AC18 return/refund | Integration | original sale link, returnable quantities, inherited cost, credit/refund and reversal rules | Blocked by Sales Return/refund readiness |
| AC19 mobile | Device/E2E | scanner, printer, safe retry, no unsupported offline settlement | [ ] |
| AC20 localization/accessibility | Component + E2E | en/ar parity, RTL, keyboard focus, screen reader labels, contrast and print layout | [ ] |
| Security | Integration | direct Sales API cannot be reached using POS-only capability; capability cannot be forged by request body | [ ] |
| POS-11/16 price authority | Unit + integration | stored price resolves for base unit, unit-price row and factor fallback; client price conflict rejected; missing price is a setup error | [~] unit cases merged in PR #921; journey case added |
| POS-13 discount guard | Integration | free-form line discount rejected while the org feature does not exist | [~] journey case added in PR #921 |
| POS-15 tax guard | Integration | non-zero client tax rate rejected until POS tax configuration exists; later: server-resolved tax per org configuration | [~] rejection case added in PR #921; resolution pending Agent-008 classification |

## Existing regression coverage

Keep the current pos-sale tests green:
- pos-sale.engine.spec.ts
- pos-sale.ports.spec.ts
- pos-sale.routes.int.test.ts
- pos-sale.journey.int.test.ts
- pos-sale.setup.int.test.ts

The existing tests cover the quick-sale orchestration baseline, not the register, shift and cashier requirements in this specification.

## Checklist

- [ ] Unit tests for all state transitions, retries, request-hash conflicts and compensation.
- [ ] Integration tests for register/branch scope, shift uniqueness and all routes.
- [ ] Tenant isolation for register, shift, sale, tender and receipt.
- [ ] RBAC tests for cashier, supervisor, POS manager, Owner and Viewer.
- [ ] Accounting tests for cash, card clearing, safe transfer, drawer variance and payment reversal.
- [ ] Inventory/valuation tests for real location issue, batch, FIFO/WAC and return flows.
- [ ] Concurrency tests for double checkout, duplicate tender, shift open and close.
- [ ] E2E cashier journey: open shift → scan → pay → receipt → next sale → close shift.
- [ ] E2E failure journey: timeout at each existing pos-sale engine step → retry/resume → one canonical transaction.
- [ ] EN/AR parity, RTL, keyboard and accessibility test.
- [ ] Thermal print layout and receipt reprint tests.
- [ ] Mobile device tests before mobile readiness is turned on.
- [ ] Generated API code, typecheck, lint and relevant package tests.
- [ ] Production-like Worker subrequest/performance test before composing additional service operations.
