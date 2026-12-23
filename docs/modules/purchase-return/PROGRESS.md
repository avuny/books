# Purchase return progress

2026-12-24 (#968, option C2 approved by Khaled): unapplied supplier credit can be applied to another open bill of the same supplier (`POST .../supplier-credit-notes/{id}/apply`, allocation only, no journal) or refunded by the supplier (`POST .../refund`, Dr Cash/Bank Cr AP dated the refund date, idempotency key supported); sales credit notes can be issued up to the invoice total on a paid invoice and refunded to the customer (Dr AR Cr Cash/Bank). `refunded_amount` column on both credit-note tables (provisional migration 0136, final number from avuny-agent-001 at merge); allocated + withheld + refunded + unapplied = total; a refunded note cannot be reversed.

Spec: SPEC.md (PR #192). Refs #97.

## PR A (this branch, `feat/purchase-return`)

Done:
- Tables `purchase_returns` and `purchase_return_lines` (migration 0049).
- Module: create, update, delete, get, list, returnable, post, reverse. Routes under `/purchaseReturn`.
- Post: stock leaves at the engine cost. WAC takes the pool value. FIFO takes only the layers of the returned receipt line and fails with `LAYER_UNAVAILABLE` if they do not cover the quantity.
- New accounting event `supplier_return_goods`: Dr GRNI, Cr Inventory.
- Vendor bill: billable quantity is net of POSTED unbilled returns. Reversing a bill is blocked when billed goods were returned. GRNI reconciliation is net of POSTED returns.
- Receipt reversal is blocked while a POSTED return exists.

Deviations from the spec text (flagged in the PR):
- The existing `supplier_return` template is left as is. A new event `supplier_return_goods` is added instead of replacing it.
- The return carries no credit value or price. Those belong to the supplier credit note (PR B).
- `STOCK_ALREADY_USED` is declared and used only when the stock movement reversal fails.

Open in this PR: real-DB integration and rollback tests (CI-only, they need `LOCAL_NEON_WS_PORT`).

## Next
- PR B: supplier credit note (Dr AP, Cr GRNI, PPV, Input Tax) and the `HAS_DOWNSTREAM` guard.
- Web UI for returns.
