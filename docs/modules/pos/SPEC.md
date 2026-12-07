# POS Workspace — Product and Technical Specification

| | |
|---|---|
| Version | 1.0 · 2026-12-04 |
| Status | proposed implementation baseline |
| Owner | Avuny product / engineering |
| Platforms | Web first; mobile terminal is a separately gated release |
| Depends on | App Modes, Sales, Sales Delivery, Sales Invoice, Customer Payment, Sales Return, Inventory, Operational Branches, Treasury, Accounting, RBAC |

## 0. Reading order and authority

Before implementation, read:

1. Root AGENTS.md and the relevant contracts, database, server and web AGENTS.md files.
2. [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md) for the global branch and financial-service ownership rules.
3. [App Modes SPEC](../app-modes/SPEC.md), [Operational Branches SPEC](../operational-branches/SPEC.md) and [Financial Operations/Treasury SPEC](../treasury/SPEC.md).
4. Existing Sales Order, Sales Delivery, Sales Invoice & Customer Payment, Sales Return, Inventory Transfer and Accounting specifications.
5. The source files listed in §2.4 and this document, then the current phase in IMPLEMENTATION-PLAN.md and PROGRESS.md.

This document owns only the cashier experience, register/shift operations and POS-specific orchestration/context. Operational Branches and Financial Operations are organization-wide foundations consumed by POS in the same way as other ERP modules. POS must not define branch semantics, create a second payment-method/account catalogue or own general cash/bank balances. Existing Sales documents, stock movement, valuation, payment allocation and journal services remain authoritative for their domains. Where a conflict appears, record it in PROGRESS.md before changing a contract.

## 1. Goals and non-goals

### 1.1 Goals

1. Give a cashier a focused, fast terminal: scan/search, add to cart, take payment, issue receipt and start the next sale.
2. Support a physical register assigned to one operational branch and one active shift at a time.
3. Record which cashier, register, shift, branch and tender handled every POS sale.
4. Use the existing pos-sale workflow and existing Sales, Inventory, Payment and Accounting services.
5. Support controlled cash drawer opening/closing, cash movements and variance review.
6. Keep the POS terminal usable with minimal configuration for a small single-store business while supporting multiple stores and registers.
7. Prevent duplicate sales, duplicate payment posting and unsafe compensation after partial failure.
8. Provide a clear payment result and durable receipt/reprint workflow.
9. Support country-specific payment methods through Treasury configuration rather than hardcoded country names.
10. Release POS on web and mobile independently, based on actual platform and device tests.

### 1.2 Non-goals for the first release

- Replacing Sales Orders, Deliveries, Invoices, Customer Payments or the Stock Movement ledger.
- A second POS stock balance, accounting ledger or customer/payment master.
- Assuming all card providers or payment methods support offline authorization.
- Building an online payment gateway, acquiring bank or terminal protocol without a verified provider contract.
- Multi-currency checkout before Avuny supports multi-currency accounting.
- Full restaurant/table service, kitchen display, appointment billing or industry-specific POS workflows.
- Loyalty, gift cards, complex promotions, subscription sales or ecommerce orchestration.
- A new independent App Mode permission system.
- POS refunds that bypass the Sales Return and payment-refund domain workflows.

## 2. Repository baseline and domain boundaries

### 2.1 Existing implementation that must be reused

The repository already contains a POS sale workflow:

- Contracts: packages/contracts/src/pos-sale/.
- Persistence: packages/db/src/schema/sales/pos-sale.ts and pos_sales.
- Server: apps/server/src/api/modules/pos-sale/.
- Orchestration: pos-sale.engine.ts and pos-sale.ports.ts.
- Setup helpers: pos-sale.setup.ts.
- Routes: pos-sale/hono-routes/.

The existing engine is resumable and idempotent. It records a request hash and progresses through Sales Order, Delivery, Invoice and Customer Payment. It records the generated document IDs. Transient failures remain retryable; terminal failures compensate already-posted steps with reversal/cancellation documents. This is a sound integration foundation.

The current request accepts one tender per sale, currently CASH or CARD. A card payment is represented by a bank-kind payment account backed by the system-managed Card Clearing ledger account. Card Clearing is not a real bank account; provider settlement and fees are not implemented by this POS workflow.

The current workflow is online-only. There is no register, shift, till, branch, cashier assignment, split-tender, drawer close, cash count or POS-specific refund lifecycle in pos_sales.

### 2.2 Domain ownership

| Concept | Owner | POS responsibility |
|---|---|---|
| POS sale orchestration | pos-sale | Idempotency, progress, register/shift context, resulting document links |
| Order, delivery, invoice | Existing Sales modules | Create and post the canonical business documents |
| Stock quantity and movement | Inventory / Stock Movement | Issue stock from a real location and retain immutable movement history |
| Inventory valuation / COGS | Inventory Costing + Accounting | Produce and post the exact cost returned by the stock engine |
| Customer settlement | Customer Payment | Allocate payment to the posted invoice and post the journal |
| Tender catalogue and settlement accounts | Treasury / Payment Accounts | Define allowed methods and selected destination accounts |
| Refund and return | Sales Return + payment refund workflow | Validate original sale, stock disposition, credit and money-out |
| Register and shift | POS | Define physical till, active cashier session and counted cash |
| Branch | Operational Branches | Operating unit, access scope and branch reporting |

POS must not insert directly into stock projections, cost layers, invoices, customer-payment allocations or journal tables.

### 2.3 App Mode relationship

The canonical mode ID is pos and its layout is specialized. The current App Modes registry already defines:

- pos.terminal at /pos-sales/new.
- pos.sale-history at /pos-sales.
- Web readiness true and mobile readiness false.
- POS mode access is separate from business permissions.

The mode is a workspace/navigation concept. It is not the cashier's authorization to sell. POS business actions must use POS-specific permissions and register/branch scope. Do not treat access:mode as permission to post a sale or move money.

### 2.4 Audit these sources before changing code

| Area | Source |
|---|---|
| Current App Modes registry | packages/contracts/src/modes/registry.ts |
| App Modes destination evidence | docs/modules/app-modes/destinations/pos-sales-purchasing.md |
| POS engine, service and ports | apps/server/src/api/modules/pos-sale/ |
| POS schema and contracts | packages/db/src/schema/sales/pos-sale.ts; packages/contracts/src/pos-sale/ |
| Cash / card clearing | apps/server/src/api/modules/pos-sale/pos-sale.setup.ts |
| Payment account setup | apps/server/src/api/modules/payment-account/ |
| Existing business lifecycle | docs/modules/sales-order/, sales-delivery/, sales-invoice-payment/ |
| Return lifecycle | docs/modules/sales-return/ |
| Branch ownership | docs/modules/operational-branches/ |
| Treasury and tender model | docs/modules/treasury/ |

## 3. Cashier experience

### 3.1 Terminal layout

The default POS destination is the checkout surface, not a dashboard or document list.

The main layout must keep the cart and payable total visible while the cashier works:

| Area | Required behavior |
|---|---|
| Scanner/search | Focusable barcode input; accept hardware keyboard-wedge scanners; search by barcode, SKU, item code or name |
| Product shortcuts | Optional category and frequently sold item tiles; never required for scanning |
| Cart | Item, description, quantity, unit, price, discount and line total |
| Cart actions | Increment/decrement quantity, edit authorized fields, remove line, clear cart with confirmation |
| Customer | Default Walk-in Customer; quick search/select existing customer; customer creation only when permitted and required |
| Stock context | Register default branch and sale warehouse/location preselected; no cross-branch location can be submitted by editing client state |
| Total | Fixed visual prominence; show subtotal, discount, tax and total |
| Checkout | One obvious action that opens the tender/payment step |
| Secondary actions | Park/hold (when implemented), resume, sale history, returns (when ready), register/shift menu |
| Status | Active cashier, register, branch, shift and network/processing state remain visible |

The UI must be usable on a typical desktop checkout screen and a supported tablet width. Scanner input must not be trapped inside a text field that gets lost when dialogs open. Provide keyboard shortcuts only where they do not conflict with browser or assistive-technology behavior.

### 3.2 New sale flow

1. The cashier enters POS mode.
2. The server confirms the user is assigned to the register/branch, the register is active and an open shift exists.
3. A barcode scan or product selection adds the item to the cart.
4. The terminal validates the item, unit, price, tax configuration, availability and selected stock location using server-owned data.
5. The cashier reviews the cart and chooses checkout.
6. The cashier selects an enabled tender method and enters any required amount/reference or obtains terminal/provider confirmation.
7. The server records the POS sale using a stable idempotency key and the existing pos-sale engine.
8. The UI shows a completed receipt only after the canonical invoice and payment are confirmed.
9. The cashier can print/share the receipt and select New Sale.

The terminal must distinguish processing, retryable, terminal failure, compensated and completed states. A timeout is not proof that a sale failed. A retry uses the same idempotency key and request hash; it must not create a second invoice or payment.

### 3.3 Cart, pricing and customer behavior

- The organization’s configured price list/default sales pricing is authoritative. The client may display suggestions, but cannot submit an arbitrary price without the relevant permission and server-side validation.
- Price overrides and discounts require explicit actions and permission; optional supervisor approval thresholds are a later capability.
- The default customer is the existing organization Walk-in Customer. Do not force a named customer for an ordinary anonymous retail sale.
- Tax calculation and invoice snapshots remain owned by Sales/Tax. The POS must not invent country-specific tax rates.
- Item quantities use existing unit and base-unit conversion rules.
- Stock is issued from a stockable location in a physical warehouse assigned to the register branch.
- Do not silently switch warehouses when the selected location is unavailable. Show a clear stock/location error and require an authorized choice.

### 3.4 Tender and checkout

The first enhanced terminal can keep one tender per sale if that is the accepted scope. Split tender is a separate implementation slice and must not be simulated by one payment method label.

When split tender is implemented:
- The tender rows must sum exactly to the invoice total.
- Each tender retains its own method, account, amount, reference and provider state.
- Every tender is idempotent and linked to the same POS sale/invoice.
- The invoice is settled only to the sum of posted payment allocations.
- A partial provider failure must not claim the whole sale was paid.
- A void/refund must follow provider and payment refund lifecycle, not delete a posted Customer Payment.

For card terminals, “authorized”, “captured”, “settled” and “reconciled” are not interchangeable states. The provider adapter owns these states. Until an actual terminal integration exists, the cashier may record a manually confirmed card tender with a reference, but Avuny must not claim automatic authorization.

### 3.5 Receipts

The receipt is a rendering of the posted invoice and associated posted tender(s), not a separate financial document.

Receipt content:
- Organization / registered branch header where configured.
- Invoice number, date/time, cashier and register.
- Items, quantities, prices, discounts, tax components and total.
- Tender method(s), paid amount and reference where appropriate.
- Change due for cash over-tender, if the payment workflow accepts cash received above the exact due.
- Return/exchange policy text only when configured.
- English/Arabic localization and RTL.
- Print stylesheet suitable for ordinary paper and supported thermal widths; browser print/save-to-PDF is acceptable for V1.

Receipt reprint must read the immutable original sale documents and snapshots. It must not call checkout again or re-calculate historical prices/tax.

## 4. Registers, shifts and cash drawer

### 4.1 Register

A POS Register is a physical or logical checkout station. It belongs to exactly one operational branch.

Proposed fields:
- id, org_id, branch_id, code, name, status.
- default warehouse/location (optional but constrained to the same branch).
- default cash payment account (must be an active cash-kind Payment Account).
- allowed payment methods and permitted account scope (references Treasury configuration).
- receipt/printer/device configuration references; do not store secrets in this row.
- created/updated and deactivation metadata.

A register is not a warehouse, branch or GL account. A cash drawer is represented by a designated cash Payment Account linked to a ledger account. One branch may have multiple registers; a register must not be moved between branches after it has posted transactions. Create a replacement register and perform a documented cash transfer when operations move.

### 4.2 Shift lifecycle

Proposed lifecycle:

| State | Allowed transition | Meaning |
|---|---|---|
| CLOSED | open | Cashier starts a counted shift |
| OPEN | start closing | Stop new sales and calculate expected tender totals |
| CLOSING | close | Enter counted amounts and record variance |
| OPEN | handover | Optional manager-controlled cashier handoff without closing the physical drawer |
| CLOSED | reopen | Not allowed as an edit; use a new shift and correcting cash movement |

At most one open shift may exist per register. A cashier may have only the explicitly allowed number of concurrent shifts. The register must not accept a new sale if it is inactive, has no open shift, or the current member lacks access.

Shift fields include register, branch snapshot, cashier, opened/closed timestamps, opening float, expected totals by tender/account, counted totals by tender/account, variance and close reason/approval. Counted values are user-entered evidence; expected values are derived from posted tender and cash movements.

### 4.3 Opening float and physical cash

Opening a shift does not automatically create revenue or an expense.

- If the drawer already contains the opening float, record the counted opening amount and establish the expected baseline.
- If cash is physically moved from a safe or another cashbox into the drawer, create an internal Treasury Transfer and link it to the shift.
- Never post an extra journal merely because a cashier counted cash that already exists in the GL.
- A new register/drawer cash account must be set up as a Payment Account before it is used for posted POS cash receipts.

### 4.4 Cash in, cash out and close

A drawer can have non-sale movements such as change float, safe drop, petty cash payout or an approved cash top-up. These must be explicit Treasury/shift movements with direction, reason, actor, amount, reference and approval state.

Expected drawer cash:

Opening float
+ posted cash tenders received
+ approved cash-in movements
- cash refunds
- approved cash-out movements
- safe drops / transfers out
= expected cash.

Closing flow:
1. Stop new sales on that shift.
2. Calculate expected totals by payment account/method from posted source documents.
3. Cashier enters actual counted amounts.
4. Show variance clearly; never auto-adjust it silently.
5. Require reason and configured supervisor approval above threshold.
6. Post a correcting Treasury cash adjustment only after the variance is accepted.
7. Close the shift and preserve the close report.

Closing a shift must never repost the underlying sale/payment journals.

## 5. Branch, warehouse and access rules

- Every register has one immutable operational branch.
- Every POS sale records register, shift and branch attribution. The branch is copied into the POS sale aggregate and relevant posted business documents so that later register configuration edits cannot rewrite history.
- The register's default warehouse/location must belong to its branch.
- Every sale line location must resolve to a physical warehouse in the register branch for V1.
- Cross-branch fulfilment is not allowed in V1. Transfer stock to the selling branch first, or design a separate approved fulfillment workflow later.
- Branch selector is not editable inside an open cashier shift. Changing branch requires an authorized handover/close and a register assigned to the new branch.
- Branch data-scope checks apply server-side to list, create, receipt, refund and shift operations.
- Mode access, RBAC resource/action permissions, product entitlements, branch scope and register assignment are separate checks.
- A user with POS mode visibility but no POS sale permission cannot checkout. A user with a sales invoice read permission but no POS history permission must not automatically gain POS history if a dedicated resource is adopted.

## 6. Permissions and security

### 6.1 Proposed resources

Do not rely on create:sales-order and read:sales-invoice as the long-term POS permission model. Add explicit registry resources/actions through packages/contracts/src/modules/registry.ts after P0 validates the permission design.

Proposed resources:
- pos_sale: read, create, cancel (only for unposted/eligible sales), refund/return action only if owned by POS and approved by Sales Return.
- pos_register: read, create, update, deactivate, assign (administrative).
- pos_shift: read, open, close, handover, record_cash_in, record_cash_out, approve_variance.

The exact verbs must follow the current registry conventions, RBAC skill, audit event registry and built-in role policy. A role editor must not offer actions that are not registered.

### 6.2 Internal document orchestration

The existing pos-sale ports call Sales Order, Delivery, Invoice and Customer Payment services as the cashier. This correctly preserves each module's authorization but can force cashiers to receive broader direct permissions than intended.

P0 compared two safe approaches (owner chose option 2 on 2026-12-06, directive on #788):
1. Conservative first release: require the cashier to hold all underlying create/post permissions and disclose this in role setup; or
2. Preferred long-term design: add a narrow server-only POS operation capability. The public POS route validates create:pos_sale, branch and register scope, then passes a typed, non-serializable internal context into the exact permitted service operations. It is not a generic RBAC bypass, not exposed over HTTP, and cannot be manufactured by client input.

Do not simply skip downstream permission checks globally or give the cashier wildcard Sales permissions. Add tests proving the capability is accepted only from the POS orchestrator and cannot be used to call arbitrary Sales APIs.

### 6.3 Security requirements

- Tenant isolation for every register, shift, POS sale, tender and document link.
- Branch scope and register assignment checked on every endpoint.
- Cashier cannot change register/branch context by editing request body.
- POS sale request hash includes register, shift, branch and tender data; key reuse with a different hash is a conflict.
- Register reassignment/deactivation blocked while an open shift or unreconciled sales exist.
- Price override, discount override, void, return, cash-out and variance approval are separate permissions.
- Audit all cash-affecting changes, handovers and approvals.
- No secret provider credentials or full card PAN/CVV in Avuny tables/logs.

## 7. Data model proposal

Exact names and migration shape are subject to P0 schema checks. All tables must use org_id, composite tenant foreign keys, explicit delete behavior and indexes.

| Table | Purpose |
|---|---|
| pos_sales (existing) | Extend current orchestration aggregate with register_id, shift_id and branch_id snapshots, while retaining existing document links and idempotency fields |
| pos_registers | Station configuration, branch binding and default location/payment-account context |
| pos_register_shifts | Open/close session, cashier, opening float, counts, expected totals and variance |
| pos_register_shift_movements | Link explicit cash-in/out/safe-drop or transfer events to a shift; source of money remains Treasury |
| pos_sale_tenders (later split-tender slice) | One row per tender with stable method key, amount, payment account, provider reference/state and Customer Payment link |
| register_device_bindings (optional later) | Device/printer/terminal metadata and secure provider token references |

Do not duplicate sale lines, inventory balances, batches, cost layers, invoices, customer payment allocations or journal lines. Do not store an independently mutable drawer balance. The expected drawer balance is derived from the opening count and linked posted cash movements.

Proposed immutable snapshots on a POS sale include register code/name, branch code/name and cashier display name at transaction time where they are needed for receipts/audit. IDs remain the authoritative links.

## 8. API and contracts

Proposed endpoint families (exact route naming follows existing route conventions):
- Registers: options/list/get/create/update/deactivate.
- Shifts: open/current/get/close/handover/expected-totals/count/approve-variance.
- POS sales: create/resume, get/list, receipt; existing route is retained and extended rather than duplicated.
- Cash drawer: cash-in/cash-out/safe-drop operations use Treasury services and are linked to the shift.
- Returns: only after Sales Return and payment refund workflow; use the original POS sale ID as lookup context.

Contracts must:
- Validate all amounts as integer minor-unit strings, never floats.
- Validate quantity with the existing quantity schema.
- Use stable method IDs, not country-specific PostgreSQL enums.
- Require an idempotency key for every posted checkout/tender action.
- Treat external provider reference as data, not proof of settlement.
- Make status transitions explicit and return resumable state for uncertain requests.

## 9. Accounting and inventory effects

- POS stock issue is the existing Sales Delivery and Stock Movement workflow. It uses the actual location, batch and costing engine.
- Revenue/tax and customer receivable are the existing Sales Invoice workflow.
- Receipt settlement is the existing Customer Payment workflow.
- Card/provider clearing is a clearing balance, not a real bank deposit. It remains outstanding until Treasury settlement is reconciled.
- Cash sale debits the register's mapped cash drawer GL account; card tender debits its configured provider clearing account.
- Cash register opening count is not a second receipt. A physical safe-to-drawer movement is an internal transfer.
- Cash shortage/overage is posted only after documented review/approval; use a Treasury adjustment with a mapped variance account and retain the shift reconciliation.
- Sales return and refund require the original transaction, returnable quantity, correct stock disposition/cost, credit note and actual money-out. The current Sales Return spec is the authority for stock/credit; the future refund workflow is the authority for the tender reversal. Never refund by deleting/re-writing the original payment.
- POS checkout must not write directly to stock balances, valuation tables or journal lines.

## 10. Reporting and reconciliation

V1 cashier/manager reports:
- Current register and active shift.
- Sales and tender totals for the shift.
- Expected versus counted cash by drawer.
- Variance and approval trail.
- Sales history and receipt reprint.
- Sales by cashier/register/branch/date.
- Tender totals by method and settlement account.

Every total must reconcile to the source POS sale, posted Customer Payment and General Ledger. A shift report must not add the invoice total and payment total together as if they were two separate receipts.

## 11. Acceptance criteria

- AC1: a cashier with valid branch/register assignment can open POS and see the correct register, branch and shift context.
- AC2: a barcode scan adds one eligible product once; repeated scan follows the configured quantity behavior.
- AC3: cart editing follows price, discount, tax, unit and stock rules enforced by the server.
- AC4: one sale creates exactly one POS aggregate and links to the canonical Sales Order, Delivery, Invoice and Customer Payment.
- AC5: duplicate retry with the same key resumes/returns the same sale; same key with different request returns conflict.
- AC6: timeout during a step does not create duplicate stock movement, invoice or payment.
- AC7: a cashier cannot use a register or branch outside assigned scope, including direct API attempts.
- AC8: register default location/warehouse must belong to the register branch.
- AC9: no sale can be posted without an open shift on an active register.
- AC10: only one active shift may exist per register; parallel opens serialize and one wins.
- AC11: opening float count does not create revenue or duplicate GL movement.
- AC12: cash-in/out and safe-drop movements are linked, permissioned and audited.
- AC13: shift expected totals are derived from posted source transactions and agree with GL.
- AC14: close variance is visible and cannot be silently auto-posted.
- AC15: receipt reprint reproduces original invoice/tender snapshots without a new sale or journal.
- AC16: branch switch is blocked while the register shift is open.
- AC17: tender sum equals invoice total for split tender; provider pending/failed states cannot be reported as paid.
- AC18: return/refund is linked to the original POS sale and preserves original posted history.
- AC19: mobile POS is not advertised until actual scanner, payment, navigation and recovery tests pass.
- AC20: English/Arabic locale parity, RTL, keyboard operation and accessibility checks pass.

## 12. Implementation phases

See IMPLEMENTATION-PLAN.md. Implementation is gated by:
1. operational branch ownership and branch scope;
2. Treasury payment method/account semantics and cash register integration;
3. POS-specific business permission decision;
4. existing pos-sale idempotency/compensation behavior retained;
5. Sales Return and actual refund workflow readiness before cashier refunds are released.

## 13. Repository checks before implementation

- Read the latest root, contracts, db, server, web and mobile AGENTS.md files.
- Verify actual POS route guards, permission checks, service wiring and all four domain-service calls.
- Verify POS suite entitlement and that Sales/Inventory/Accounting endpoints remain independently authorized.
- Verify the exact state of sales-return and inventory-costing code; do not infer completion from specs.
- Verify feature.payment_accounts state and payment-account default adapter wiring.
- Inspect migration journal and latest dev before choosing migration numbers.
- Run generated-contract, API OpenAPI, RBAC registry and role seed tests.
- Keep Cloudflare Worker subrequest budget in mind; current workflow makes multiple service requests. Do not compose a larger single request without a production-like measurement.
- Do not claim offline POS until a separate offline payment/capture design and security/replay controls exist.

## 14. Decisions to preserve

| ID | Decision | Default |
|---|---|---|
| POS-01 | POS is a specialized App Mode, not a duplicate Sales suite | Preserve current mode ID pos |
| POS-02 | Existing pos-sale engine is the orchestration base | Extend, do not replace |
| POS-03 | Invoice, payment, stock and GL sources remain canonical | No duplicate ledgers |
| POS-04 | Register belongs to one operational branch | Immutable after posting activity |
| POS-05 | POS terminal context is online-only initially | No offline card acceptance assumption |
| POS-06 | Basic small-shop checkout remains simple | Advanced registers/tenders are optional |
| POS-07 | Payment method and settlement account are different concepts | Treasury owns method/account mapping |
| POS-08 | POS business permission is separate from mode access | Decided (owner, 2026-12-06): one narrow, server-only POS orchestration capability (section 6.2 option 2); membership, Sales entitlement, branch/register/shift and business rules still apply |
| POS-09 | Cash count is not a sale or receipt | Only physical variance/movement posts |
| POS-10 | Refunds use original sale and approved Sales Return/refund services | No destructive edits |
| POS-11 | Selling price is database-authoritative; cashiers never enter, edit or override it | Owner 2026-12-07 (#801): server resolves from stored item/unit prices; conflicts rejected; no price fallback |
| POS-12 | Promotions are stored, system-managed rules applied automatically | Owner 2026-12-07 (#801): cashier never types a promotional discount; stacking/priority defaults documented for review, not invented |
| POS-13 | Manual cashier discounts are an organization feature, off by default | Owner 2026-12-07 (#801): per-channel policy, permission, org-configured cap, reason/approval and audit when enabled |
| POS-14 | POS, Fast Sale and Sales Orders run channel policies over one shared pricing engine | Owner 2026-12-07 (#801): no per-module pricing copies |
| POS-15 | Tax is server-resolved through the Tax module and org configuration | Owner 2026-12-07 (#801): no silent zero; configuration error when unresolvable; inclusive/exclusive and receipt format are org settings; display never disables tax |
| POS-16 | Server calculation and one deterministic rounding policy are authoritative | Owner 2026-12-07 (#801): conflicting client monetary values rejected, no tolerance; idempotency hash covers server-resolved values |

## 15. External product-pattern references

These sources inform workflow patterns; they do not imply that Avuny has the same integrations or capabilities.

- [Odoo POS overview](https://www.odoo.com/documentation/18.0/applications/sales/point_of_sale.html) — cashier session, payment and closing concepts.
- [Odoo POS payment methods](https://www.odoo.com/documentation/18.0/applications/sales/point_of_sale/payment_methods.html) — separating checkout payment methods from the journals/accounts that receive funds.
- [Odoo POS payment terminals](https://www.odoo.com/documentation/18.0/applications/sales/point_of_sale/payment_methods/terminals.html) — provider/terminal integration and explicit payment status.
- [Odoo POS employee login and rights](https://www.odoo.com/documentation/18.0/applications/sales/point_of_sale/employee_login.html) — cashier versus manager capabilities.

Avuny's existing pos-sale state machine, RBAC, Accounting, Treasury and operational branch rules remain authoritative. Validate provider, terminal, fiscal receipt and offline behavior against each chosen provider/country before implementation.
