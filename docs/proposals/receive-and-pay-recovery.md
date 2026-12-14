# Receive and pay: server-side recovery for interrupted requests

Status: proposal. Nothing here is built. Issue #100.

## The problem

"Receive and pay" turns one purchase order into a posted receipt, a posted vendor bill and a posted
vendor payment. It cannot be one server request: Cloudflare Workers stop a request that makes too
many database calls, so since v0.6.1 the browser runs the steps itself
(`apps/web/src/features/purchase-order-module/receipts/quick-receive.ts`):

1. create receipt, post receipt
2. create bill from receipt, post bill
3. create payment, post payment

The browser also holds the undo list, and that is where it breaks. Three failures, all real:

- **A lost response.** The last request may have been applied and the answer never arrived. The code
  stops and asks the user to check before retrying, because undoing blind could reverse the wrong
  state. The user is left with a posted receipt and no bill.
- **A closed tab or a lost connection.** Nothing is undone, nothing records what happened, and the
  only trace is the documents themselves. Whoever finds it later has to work out by hand which of
  the six steps ran.
- **A failed undo.** The catch block walks the undo list backwards and stops at the first
  compensation that fails, so a half-reversed set is possible and nothing tries again.

The current behaviour is documented in the vendor-bill-payment D14 note and in the CHANGELOG. It is
an honest limitation, but it is the only multi-step flow left where the browser is the only record
of what has been done.

## What the repo already has

The POS quick sale solved the same problem and is the pattern to copy, not invent around
(`apps/server/src/api/modules/pos-sale/pos-sale.engine.ts`, table `pos_sales` in
`packages/db/src/schema/sales/pos-sale.ts`). Its rules are recorded as the owner's
(2026-12-01 20:52):

- **Idempotent.** The client sends a key; the same key always resolves to the same run. A completed
  run is returned as it is, never re-run.
- **Resumable.** Every finished step stores its document id, so a retry continues at the first step
  without one.
- **Transient versus terminal.** A transient code leaves the run FAILED and retryable and reverses
  nothing. Only a terminal failure compensates.
- **Compensation never edits history.** Posted documents are reversed with reversal documents;
  drafts are deleted.
- **The same key with a different request is a conflict**, never a silent resume (`request_hash`).

That engine is pure orchestration over ports and has its own tests, so the shape is proven in this
codebase.

## The proposal

A run record for receive-and-pay, in the same shape.

### Table

`purchase_receipt_runs` (one row per attempt to receive-and-pay a purchase order):

| Column | Purpose |
|---|---|
| `id`, `org_id`, `created_at`, `updated_at` | as every table here |
| `idempotency_key` | the client's key, unique per organization |
| `request_hash` | SHA-256 of the canonical request; a different body under the same key is a conflict |
| `purchase_order_id` | what is being received |
| `status` | `PROCESSING`, `FAILED`, `COMPLETED`, `COMPENSATED` |
| `step` | the last step that finished, from `RECEIPT`, `RECEIPT_POST`, `BILL`, `BILL_POST`, `PAYMENT`, `PAYMENT_POST` |
| `failed_step`, `error_code` | set only when `status = FAILED`, same check constraint the POS sale uses |
| `purchase_receipt_id`, `vendor_bill_id`, `vendor_payment_id` | nullable, composite FK to each document in the same organization, `on delete restrict` |
| `created_by` | the user who started it |

Indexes: unique `(org_id, idempotency_key)`; `(org_id, status, created_at)` for the needs-attention
list; `(org_id, purchase_order_id, created_at)` for "is there an open run for this order".

### Endpoints

One step per request, so each stays well under the subrequest budget:

- `POST /organizations/{orgId}/quick-receipt-runs` with the receipt input, method and supplier
  invoice number. Creates the run and returns it. Same key returns the same run; a different body
  under the same key is `409 QUICK_RECEIPT_KEY_REUSED`.
- `POST /organizations/{orgId}/quick-receipt-runs/{id}/advance`. Runs **one** step and returns the
  updated run with `status` and `step`. The client loops until the status is terminal. A retry after
  a lost response is safe: the run resumes at the first step that has no result recorded.
- `POST /organizations/{orgId}/quick-receipt-runs/{id}/undo`. Compensates in reverse order and is
  itself safe to repeat. Posted documents are reversed, drafts deleted. The run becomes
  `COMPENSATED` only when every compensation reports success; otherwise it stays `FAILED` with the
  compensation's error code and can be retried.
- `GET /organizations/{orgId}/quick-receipt-runs/{id}` and a list filtered by `status=FAILED` for
  the needs-attention surface.

A lease on `PROCESSING` rows (claim by `updated_at`) keeps two tabs from advancing the same run at
once, the same way the POS sale engine claims.

### Client

`quick-receive.ts` keeps its shape but stops being the record:

1. generate one key per user intent (the dialog opening, not the button press);
2. create the run;
3. call `advance` until the status is terminal;
4. on a lost response, retry `advance` with the same run id;
5. on return to the screen, look for a non-terminal run for the order and offer **resume** or
   **undo** instead of leaving the user to inspect documents by hand.

The "check before retrying" message stays, but it now has a place to point at.

### What this does not change

- One request per step stays. The engine does not compose posting services into one request.
- Documents, postings and reversals are unchanged. No new document types, no edits to posted
  history.
- The purchase-order screen's behaviour when everything succeeds is identical; the run row is
  written and completed in the same pass.

## Why not the simpler options

- **Client-side retry only (idempotency header on the existing six endpoints).** Fixes the lost
  response, and nothing else: a closed tab still leaves no record, and the undo list is still only
  in the browser. It also spreads the same header across six unrelated endpoints.
- **One server endpoint that does all six steps.** That is what the subrequest limit stopped. The
  POS sale fits four documents in one request; this flow posts journals twice on top of creating
  three documents and is the heavier of the two, which is why it was split in the first place.
- **A generic idempotency middleware for every route.** Attractive, but the hard part here is not
  replaying a response, it is resuming and compensating a multi-document business flow. A middleware
  would not have anywhere to record which of the six steps ran.

## Cost

- 1 migration (`purchase_receipt_runs`), 1 schema file, 1 module: engine, repository, routes, and a
  contracts file for the schemas, statuses and error codes.
- Client: rewrite of `quick-receive.ts` plus a resume/undo surface on the purchase order screen, with
  en/ar copy.
- Tests: engine unit tests over fake ports (the POS sale has 20 of these and they are cheap), one
  integration test per terminal outcome, one e2e journey for the resume path with a lost response
  simulated at the advance call.
- Risk is contained: the table and the endpoints are new, and the client only stops using its own
  undo list once the server path is green. The existing behaviour stays until then.

## Order of work

1. Table, contracts, engine and its unit tests. No routes yet.
2. Routes, integration tests, and the needs-attention list endpoint.
3. Client switch, e2e resume test, and the screen's resume/undo prompt.
4. Only then remove the client's own undo list.

## Open questions for the owner

1. **A second attempt on the same order.** Block it while a run is non-terminal, with a resume-or-undo
   prompt, or warn and allow a second run? I would block: two posted receipts for one order is the
   state this proposal exists to prevent.
2. **Retention.** Keep completed runs indefinitely as an audit trail of which documents one action
   created, or prune them after a period? I would keep them; the rows are small and they answer
   "what did this action create" without a join across three modules.
3. **One engine or two.** Keep this as a purchasing-side module that copies the POS sale's shape, or
   generalise the POS engine into a shared step runner used by both? I would copy first: the steps
   differ (this one posts twice mid-flow) and a shared abstraction with two callers is the usual way
   to get a bad abstraction. If a third flow needs it, generalise then.
