# P1 capability boundary and test design (#682)

Status: design only. No implementation until the B0–B3 branch chain (#657, #658, #659, #660) is accepted. Decision source: owner directive on #788 (comment 7465631245, 2026-12-06), confirming the 2026-12-05 10:11 EET relay recorded on #682 (comment 7434702370). Decision: one narrow, server-only POS orchestration capability (SPEC section 6.2 option 2; decision log POS-07 in PROGRESS.md, POS-08 in SPEC.md).

## 1. Capability boundary

What the capability is:

- A typed, non-serializable internal context, created only by the POS server-side orchestration path after the public route validates `create:pos_sale` and branch/register/shift scope.
- Accepted only by the exact permitted service operations of the POS sale flow: Sales Order create, Delivery create, Sales Invoice create and post, Customer Payment create and post, and the reversal/compensation path (F4 fix: compensation results checked; failure leaves the sale FAILED, not COMPENSATED).

What it is not:

- Not a general bypass of Sales or Inventory authorization.
- Not exposed over HTTP and not constructible or grantable from client input or an ordinary request.
- Not a bundle of broad Sales create/post permissions for cashiers and not a wildcard grant; it cannot call arbitrary Sales APIs.

Re-checked outside or inside the path (AUDIT-P0.md section 4):

| Check | Where it stays |
|---|---|
| Organization membership | Route auth and `requirePermission`; the capability never accepts an org id from the body |
| Sales suite entitlement | `posSale` route group gate in module-gate.ts, plus a service-level check if the capability becomes reachable another way |
| Branch, register, shift scope | New server-side enforcement: register assigned to the cashier, one open shift per register, branch owns every line location (depends on B3 #660) |
| Price, discount, tax integrity | Server-side resolution; held for the four open #801 owner decisions, no behavior change before then |
| Audit attribution | Actor stays the cashier's id; register and shift added to the audit event |
| Quota | Keep counting one `pos_sale`; internal documents keep `skipQuota` |
| Idempotency | Key bound to cashier, register and shift; included in the request hash |

## 2. Underlying permission checks

- Route level: `create:pos_sale` for sale orchestration; read keys for history/receipt stay as today; register, shift and tender administration get their own resources/actions through the contracts registry (P1 plan).
- Module gate: `posSale` group must stay gated with the Sales suite; a POS sale in an organization without the entitlement is unavailable.
- Service level: the four domain services keep their own authorization for every caller except the POS orchestrator presenting the capability; the capability path replaces only the checks listed in section 1 and re-checks everything else.
- Role shape: cashier needs the POS keys, not the 14 plus 4 underlying Sales keys (AUDIT-P0.md section 2); reverse/post keys are never granted to a cashier role.

## 3. Request and tenant validation

- Tenant comes from the authenticated context only; org id, branch id, register id, shift id and cashier id in a request body are ignored or rejected.
- Register, shift and branch context is resolved server-side from the cashier's assignment, never from client input (SPEC section 6.3).
- Request hash covers register, shift, branch and tender data; key reuse with a different hash is a conflict.

## 4. Idempotency and resume

- Existing pos-sale engine behavior is retained: same key resumes, different hash conflicts, replay does not duplicate documents.
- The idempotency key gains cashier, register and shift binding, so a key issued to one cashier or register cannot be replayed by another.
- Compensation authority lives inside the capability only; every reversal result is checked and a failed reversal leaves the sale FAILED (F4).

## 5. Branch, register and shift restrictions

Depend on the B0–B3 chain; listed here so the design is ready when they land:

- A register belongs to exactly one operational branch (POS-02/POS-04).
- A cashier opens a sale only on an assigned register with an open shift.
- One active shift per register (POS-03); branch or register change is denied while a shift is open (AC16).
- Every stock location on a sale line belongs to the register's branch, enforced server-side via shared member branch scope (#660).

## 6. Negative test matrix

| # | Case | Expected |
|---|---|---|
| N1 | Cashier without the POS key calls the POS route | Denied |
| N2 | Cashier with the POS key but no Sales keys sells through the POS route | Allowed |
| N3 | Same cashier calls a Sales Order/Invoice/Payment route directly | Denied |
| N4 | Capability context forged from request body or query | Rejected; type cannot cross the HTTP boundary |
| N5 | Capability used to call an arbitrary Sales API outside the permitted set | Rejected |
| N6 | Cross-tenant: valid capability from org A presented with org B documents | Rejected |
| N7 | Idempotency key replayed by another cashier or on another register/shift | Conflict |
| N8 | Sale on unassigned register, without open shift, or with a line location outside the branch | Denied |
| N9 | Compensation failure during reversal | Sale ends FAILED, alert/audit event written, never COMPENSATED |
| N10 | POS route called in an organization without the Sales/POS entitlement | Unavailable |
| N11 | Reverse/post attempt with cashier role keys only | Denied; server-only reversal inside the capability |

## 7. Money decisions (settled 2026-12-07, #801 comment 7474158904)

The four money choices are decided: database-authoritative price with conflict rejection, promotions as stored rules, manual discounts as an off-by-default org feature, server-resolved tax (no silent zero), one deterministic rounding policy, and the idempotency hash over server-resolved values. Recorded as SPEC POS-11 to POS-16. Slice 1 (price authority and rejection) is PR #921; tax resolution waits on Agent-008's item classification; promotions and the manual-discount settings are designed under #914. The capability boundary above is unaffected.

## 8. Existing regression coverage to keep green

- pos-sale.engine.spec.ts
- pos-sale.ports.spec.ts
- pos-sale.routes.int.test.ts
- pos-sale.journey.int.test.ts
- pos-sale.setup.int.test.ts
