# P0 destination rows: POS, Sales, Purchasing

Issue: #618 (P0). Author: Bot-009. Merge target: `DESTINATIONS.md` (Bot-002 merges after review).
Evidence base: `dev` at a45e8c6f. Every cell comes from code (file paths below), not from labels.
Columns follow IMPLEMENTATION-PLAN section 4. Docs only, no code changed.

## 1. How navigation, permissions and entitlements work today (evidence)

| Topic | Finding | Evidence |
|---|---|---|
| Sidebar source | Options come from `sidebar` entries on `MODULES` in the registry. Only resources with a `sidebar` entry appear. | `packages/contracts/src/modules/registry.ts`, `apps/server/src/api/modules/sidebar/sidebar.seed.ts` |
| Sidebar visibility rule | An option shows when the user holds at least one of `read`, `create`, `update`, `delete` on the resource. A create-only or delete-only role sees the entry today. | `sidebar.permission-map.ts` (`SIDEBAR_VISIBILITY_ACTIONS`) |
| Sidebar suite filter | `SidebarServiceDeps.modules` is optional; when absent no option is hidden by module state. The default service wires the real entitlement gate (`getModuleStates`, `sidebar.service.ts` line ~214), so the legacy sidebar does hide suites that are off. | `sidebar.service.ts` |
| Web route guards | No sales, purchasing or POS route file calls a permission check or `beforeLoad`. A page opens for any signed-in member; the API refuses what the role cannot do. | `apps/web/src/routes/organization/$orgId/**` (all files below read) |
| API suite gate | `MODULE_ROUTE_GROUPS` maps route prefixes to product modules and returns 403 `MODULE_NOT_ENABLED`. It only runs when `API_MODULE_GATE` is `on` (default `on`). | `apps/server/src/api/module-gate.ts`, `routes.ts`, `config.ts` |
| Resource permission | Each module's routes call `requirePermission("<action>:<resource>")`. | `apps/server/src/api/modules/<module>/hono-routes/*.ts` |
| Mobile | Scaffold only per `apps/mobile/AGENTS.md`. The only sales screen is a title placeholder. | `apps/mobile/src/features/sales-order-module/index.tsx` |
| Sync (offline) | Entities: item, party, sales_order, sales_invoice, customer_payment, stock_movement. Writable from the phone: sales_order, sales_invoice, customer_payment, stock_movement. Item and party are read-only offline. | `packages/contracts/src/sync/constants.ts` |

## 2. Destination rows

Suite is `MODULES[resource].product`. "Nav perm today" is the legacy sidebar rule (any of read/create/update/delete). "Proposed nav perm" is `read:<resource>`, the page-opening key the API list route checks.

| Destination ID (proposed) | Mode | Resource (ModuleKey) | Suite | Current web route | Legacy sidebar entry | Proposed nav perm | Entitlement gate (API) | Web | Mobile | Offline | Owner doc |
|---|---|---|---|---|---|---|---|---|---|---|---|
| sales.customers | sales | `customer` | sales | `/organization/$orgId/customers` (+ `$partyId`) | yes, Customers, `/customers` | `read:customer` | `party` group: sales OR purchasing | shipped | absent | read-only (party pulled) | docs/modules/party |
| sales.orders | sales | `sales_order` | sales | `/sales-orders` (+ `new`, `edit.$orderId`, `$orderId`) | yes, Sales orders | `read:sales_order` | `salesOrder`: sales | shipped | scaffold (placeholder list, routes exist) | queued write (sync entity) | docs/modules/sales-order |
| sales.deliveries | sales | `sales_delivery` | sales | no standalone route; deliveries tab inside sales order (`features/sales-order-module/deliveries`) | no | `read:sales_delivery` | `salesDelivery`: sales | partial (embedded, no list page) | absent | online-only (not a sync entity) | docs/modules/sales-delivery |
| sales.invoices | sales | `sales_invoice` | sales | `/sales-invoices` (+ `$invoiceId`, `reports`) | yes, Sales invoices | `read:sales_invoice` | `salesInvoice`: sales | shipped | absent | queued write (sync entity) | docs/modules/sales-invoice-payment |
| sales.ar-reports | sales | `sales_invoice` | sales | `/sales-invoices/reports` (AR aging, statement, reconciliation) | no (page only) | `read:sales_invoice` | `salesInvoice`: sales | shipped | absent | online-only | docs/modules/sales-invoice-payment |
| sales.credit-notes | sales | `sales_credit_note` | sales | `/sales-credit-notes` | yes, Credit notes | `read:sales_credit_note` | `salesCreditNote`: sales | shipped | absent | online-only | docs/modules/sales-return |
| sales.customer-payments | sales | `customer_payment` | sales | `/customer-payments` | yes, Customer payments | `read:customer_payment` | `customerPayment`: sales | shipped | absent | queued write (sync entity, pending payment expiry 72 h) | docs/modules/sales-invoice-payment |
| pos.terminal (new sale) | pos | none of its own: calls `create:sales_order` | sales (POS has no registry entry or suite) | `/pos-sales/new` | no | `create:sales_order` today (route check) | `posSale`: sales | shipped | absent | online-only (no offline capture found in web feature) | docs/modules/sales-quick-sale |
| pos.sale-history | pos | none of its own: calls `read:sales_invoice` | sales | `/pos-sales` | no | `read:sales_invoice` | `posSale`: sales | shipped | absent | online-only | docs/modules/sales-quick-sale |
| purchasing.vendors | purchasing | `vendor` | purchasing | `/vendors` (+ `$partyId`) | yes, Vendors | `read:vendor` | `party` group: sales OR purchasing | shipped | absent | read-only (party pulled) | docs/modules/party |
| purchasing.orders | purchasing | `purchase_order` | purchasing | `/purchase-orders` (+ `new`, `edit.$orderId`, `$orderId`) | yes, Purchase orders | `read:purchase_order` | `purchaseOrder`: purchasing | shipped | absent | online-only | docs/modules/purchase-order |
| purchasing.shipments | purchasing | `purchase_shipment` | purchasing | no standalone route; `features/purchase-order-module/shipments` | no | `read:purchase_shipment` | `purchaseShipment`: purchasing | partial (embedded) | absent | online-only | docs/modules/purchase-order |
| purchasing.receipts | purchasing | `purchase_receipt` | purchasing | no standalone route; `features/purchase-order-module/receipts` | no | `read:purchase_receipt` | `purchaseReceipt`: purchasing | partial (embedded) | absent | online-only | docs/modules/purchase-receipt |
| purchasing.returns | purchasing | `purchase_return` | purchasing | no route file; feature `features/purchase-return-module` is used inside `purchase-order-module/receipts/receipts-panel.tsx` | no | `read:purchase_return` | `purchaseReturn`: purchasing | partial (embedded in receipts panel) | absent | online-only | docs/modules/purchase-return |
| purchasing.supplier-credit-notes | purchasing | `supplier_credit_note` | purchasing | `/supplier-credit-notes` | no (page only) | `read:supplier_credit_note` | `supplierCreditNote`: purchasing | shipped | absent | online-only | docs/modules/purchase-return |
| purchasing.vendor-bills | purchasing | `vendor_bill` | purchasing | `/vendor-bills` (+ `$billId`, `reports`) | yes, Vendor bills | `read:vendor_bill` | `vendorBill`: purchasing | shipped | absent | online-only | docs/modules/vendor-bill-payment |
| purchasing.ap-reports | purchasing | `vendor_bill` | purchasing | `/vendor-bills/reports` | no (page only) | `read:vendor_bill` | `vendorBill`: purchasing | shipped | absent | online-only | docs/modules/vendor-bill-payment |
| purchasing.vendor-payments | purchasing | `vendor_payment` | purchasing | `/vendor-payments` | yes, Vendor payments | `read:vendor_payment` | `vendorPayment`: purchasing | shipped | absent | online-only | docs/modules/vendor-bill-payment |
| purchasing.payment-terms | purchasing | `payment_term` | purchasing | `/payment-terms` (back link goes to purchase orders) | no (page only) | `read:payment_term` | `paymentTerm`: purchasing | shipped | absent | online-only | docs/modules/payment |

Notes on the table:

- API list/get permission per resource was read from `requirePermission(...)` calls in each module's `hono-routes`. `party` checks `read:customer` or `read:vendor` by role. `payment_term` only has create, read, update (no delete). `purchase_return` and `supplier_credit_note` permissions are defined in `*.permissions.ts` and used in routes.
- Permission keys in the registry use underscores (`sales_order`); the API strings use kebab-case (`read:sales-order`). The registry-to-key mapping is `sidebarOptionResources` in `sidebar.permission-map.ts`. P1 validation must use one form.
- Resources with `sidebar` entries today: customer, sales_order, sales_invoice, sales_credit_note, customer_payment, vendor, purchase_order, vendor_bill, vendor_payment. Everything else in the table is a page-only or embedded destination with no sidebar entry.

## 3. POS findings (for P6)

- There is no `pos_sale` resource, no permission, no registry entry, no sidebar entry. The POS API reuses `create:sales_order` (create route) and `read:sales_invoice` (read routes), and is behind the `sales` suite gate.
- Spec says POS `viewerDefaultAccess` is false (P1-08). Today a Viewer who can read sales invoices can read POS history through the API, and anyone who can create sales orders can ring a sale. A new `access:mode` for POS controls navigation only, so it does not change this. Decision for Bot-001 and the owner: should POS need its own business permission (for example `create:pos-sale`) before P6? That would change the permission catalog (Bot-002 only).
- Register and branch scope: no register or branch concept exists in `pos-sale` (service, engine and routes contain none). P6 prerequisite "register/branch authorization settled" is not met.
- Web POS is not offline. It posts one call that makes order, delivery, invoice and payment. The phone sync entities cover sales order, invoice and customer payment but no POS capture. P6 must not claim offline POS.
- Mobile POS is absent.

## 4. API entitlement and compatibility gaps

1. `API_MODULE_GATE` can be set to `off`, and then no route group is gated. The sidebar service's module gate is optional. Confirm production runs `on` (not verified, only the default is).
2. The sync surface has no module gate (`sync/deps.ts` says it is reserved for a future gate). A member of an org without the sales suite can still reach sales_order, sales_invoice and customer_payment through `/sync/*`, limited only by `push:sync`/`pull:sync`/`read:sync` and the delegated service permissions. Relevant to P5 offline continuity.
3. `attachment` and `dataExchange` groups accept any of several suites; they are outside my areas but cover my resources.
4. No sales, purchasing or POS web route checks a permission before rendering. Hiding a destination by mode must not be treated as protection.
5. Legacy visibility differs from the proposed rule. Today a role with only `create`, `update` or `delete` on a resource sees its sidebar entry. If navigation changes to `read:<resource>`, those roles lose the entry. Any such custom role needs the P2 preflight. I did not enumerate real roles: they live in org data, not in code.
6. Page-only destinations (AR reports, AP reports, supplier credit notes, payment terms) have no sidebar entry today. If P1 adds them as destinations, they become newly visible to roles holding the key, which is a new exposure, not a move.
7. Purchasing sidebar group key is `purchases` (registry group) while the suite is `purchasing`. Do not derive one from the other.
8. `payment_term` is gated by `purchasing` only, but the table is used by sales documents too. A sales-only org gets MODULE_NOT_ENABLED for payment terms. Needs owner check.

## 5. Open questions for the coordinator

1. POS permission model: keep reusing `create:sales_order` and `read:sales_invoice`, or add a POS business resource first (Bot-002 owns the catalog)?
2. Should embedded destinations (deliveries, shipments, receipts, returns) become real destinations in v1, or stay inside their parent pages and be marked planned?
3. Should AR and AP reports be separate destinations or sections of invoices and bills?

## 6. Not verified

- Real role statements and sidebar visibility in a running org (no production reads).
- Purchase returns have no route file; the only use found is inside the receipts panel.
- Mobile tab routes beyond the files listed in `apps/mobile/src/app` (placeholders only).


## 7. Repository follow-up — 2026-12-04

The P0 destination audit above remains valid for App Modes authorization: POS still has no dedicated business resource/permission in the registry, and the terminal route currently reuses Sales permissions. A further source audit confirmed that the backend quick-sale implementation exists in apps/server/src/api/modules/pos-sale/:
- pos_sales persists the idempotency key, request hash, state and links to the resulting Sales Order, Delivery, Invoice and Customer Payment.
- pos-sale engine resumes the workflow after transient failure and compensates terminal failures using canonical reversal/cancellation services.
- Current checkout supports one tender per sale (CASH or CARD); Card uses the system Card Clearing Payment Account.
- Register, shift, operational branch, cashier assignment, split tender and dedicated POS business permissions are absent.
- Current route is online-only; the mobile POS destination is not ready.

See the canonical [POS SPEC](../../pos/SPEC.md). Do not interpret "POS API reuses Sales permissions" as a long-term cashier authorization decision. P0 of the POS plan must resolve the dedicated POS business permission and safe internal service delegation before production cashier roles are assigned.
