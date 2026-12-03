import type { PermissionKey } from "@avuny/contracts"
import type {
  CreateCustomerPaymentInput,
  CustomerPaymentDto,
} from "@avuny/contracts/customer-payment"
import type {
  ConfirmSalesOrderInput,
  CreateSalesOrderInput,
  SalesOrderDto,
  UpdateSalesOrderInput,
} from "@avuny/contracts/sales-order"
import type {
  CreateSalesDeliveryInput,
  SalesDeliveryDto,
} from "@avuny/contracts/sales-delivery"
import type {
  CreateSalesInvoiceFromDeliveryInput,
  SalesInvoiceDto,
} from "@avuny/contracts/sales-invoice"
import type {
  PostStockMovementInput,
  StockMovementDto,
} from "@avuny/contracts/stock-movement"
import type { Tx } from "@avuny/db"
import type { Result } from "@avuny/utils"
import type { ConsumeDocumentQuotaResult } from "@avuny/entitlements"
import type { createSyncRepository } from "./sync.repository.js"
import type { createSyncService } from "./sync.service.js"
import type { PowerSyncConfig } from "./sync.powersync.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type SyncRepository = ReturnType<typeof createSyncRepository>
export type SyncService = ReturnType<typeof createSyncService>

export interface PermissionChecker {
  check(
    subject: { userId: string },
    key: PermissionKey,
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean>
}

/**
 * Org-membership boundary for the PowerSync token mint (Phase 4).
 * Minting a token for an org the user is not a member of must fail
 * 403 — even though the RBAC permission check already implies
 * membership (its resolver reads membership fresh and returns
 * "none" for non-members), the mint must not depend on that
 * internal property alone. This port makes the property explicit
 * and unit-testable, and is a second layer if the permission
 * checker is ever misconfigured. Production wires it to the role
 * repository's `findMembership` (active membership row).
 */
export interface MembershipPort {
  isMember(userId: string, orgId: string): Promise<boolean>
}

/**
 * Sales-order boundary (lead Party-port pattern). The Sync service
 * never touches sales-order tables; it delegates create/update/delete
 * of DRAFT orders to the sales-order service, which re-validates
 * (customer, lines, prices, tax) and recomputes totals server-side.
 * The port returns the domain DTO's identity only — sync maps the
 * domain error code to a per-entry `reasonCode` string, it does not
 * re-implement the domain's error taxonomy.
 *
 * Phase 2: `create` (and `update`/`delete`) accept an optional
 * transaction. When the sync service supplies one, the domain row,
 * the idempotency claim and the change_log write commit together —
 * the crash window that could double-create an order on retry is
 * closed (see SPEC §7). The domain service's own `create` gained
 * the same optional `opts: { tx }` parameter for this; when no tx
 * is supplied it behaves exactly as before. `confirm` and `get`
 * exist for promotion: an offline invoice capture promotes through
 * confirm → delivery → invoice, and the order DTO (with lines) is
 * what the captured price snapshot is checked against.
 */
export interface SalesOrderPort {
  create(
    actorId: string,
    orgId: string,
    input: CreateSalesOrderInput,
    opts?: { tx?: Tx }
  ): Promise<Result<{ id: string; number: string; status: string }, string>>
  update(
    actorId: string,
    orgId: string,
    serverId: string,
    input: UpdateSalesOrderInput,
    opts?: { tx?: Tx }
  ): Promise<Result<{ id: string; number: string; status: string }, string>>
  delete(
    actorId: string,
    orgId: string,
    serverId: string,
    opts?: { tx?: Tx }
  ): Promise<Result<{ id: string }, string>>
  get(
    actorId: string,
    orgId: string,
    serverId: string
  ): Promise<Result<SalesOrderDto, string>>
  confirm(
    actorId: string,
    orgId: string,
    serverId: string,
    input?: ConfirmSalesOrderInput
  ): Promise<Result<{ id: string; number: string; status: string }, string>>
}

/**
 * Sales-delivery boundary (Phase 2 promotion only). The offline
 * invoice path is confirm → create + post delivery → create + post
 * invoice: the delivery is what deducts stock (through the stock
 * engine's locked-balance check) and what the invoice's post step
 * re-validates against, so there is no invoice without a posted
 * delivery. The delivery service enforces its own permissions and
 * order-status rules (CONFIRMED only); sync only maps the result.
 */
export interface DeliveryPort {
  createForOrder(
    actorId: string,
    orgId: string,
    salesOrderId: string,
    input: CreateSalesDeliveryInput
  ): Promise<Result<SalesDeliveryDto, string>>
  post(
    actorId: string,
    orgId: string,
    deliveryId: string
  ): Promise<Result<SalesDeliveryDto, string>>
  listByOrder(
    actorId: string,
    orgId: string,
    salesOrderId: string
  ): Promise<Result<SalesDeliveryDto[], string>>
}

/**
 * Sales-invoice boundary (Phase 2 promotion only). Promotion never
 * calls the ordinary `create`: that path rejects DRAFT orders and
 * requires POSTED delivery lines, and an offline POS sale has
 * neither. It calls `createFromDelivery` (uninvoiced quantity of
 * one posted delivery, at the order's agreed prices) and then
 * `post` (journal Dr AR / Cr revenue + VAT, double-entry balance
 * enforced by the accounting module). The captured price snapshot
 * is checked against the order lines BEFORE this port is called —
 * the invoice prices come from the order, never from the phone.
 */
export interface InvoicePort {
  createFromDelivery(
    actorId: string,
    orgId: string,
    deliveryId: string,
    input: CreateSalesInvoiceFromDeliveryInput,
    opts?: { skipQuota?: boolean }
  ): Promise<Result<SalesInvoiceDto, string>>
  post(
    actorId: string,
    orgId: string,
    invoiceId: string
  ): Promise<Result<SalesInvoiceDto, string>>
  /**
   * Retry recovery: find invoices of one order by status. Promotion
   * marks the invoice it creates with the capture id in `notes`, so
   * a re-run can find the POSTED invoice (crash after post, before
   * the capture flip) or a DRAFT one (crash between create and post)
   * instead of creating a second invoice for the same delivery.
   */
  listByOrder(
    actorId: string,
    orgId: string,
    salesOrderId: string,
    status?: "DRAFT" | "POSTED" | "REVERSED"
  ): Promise<Result<SalesInvoiceDto[], string>>
  /**
   * Promotion fallback for ordinary online-created invoices. The
   * invoice a payment capture names usually has no `change_log`
   * row (only the sync module writes those), so `resolveServerId`
   * cannot find it. `promotePayment` falls back to this read and
   * accepts the invoice only when it exists in this org and is
   * POSTED — the payment service only allocates against POSTED
   * invoices, so anything else still fails visibly.
   */
  get(
    actorId: string,
    orgId: string,
    invoiceId: string
  ): Promise<Result<SalesInvoiceDto, string>>
}

/**
 * Customer-payment boundary (Phase 2 promotion only). Promotion
 * runs invoice-first: `create` only allocates against POSTED
 * invoices, so a payment capture can only promote after its
 * invoice is POSTED. `create` then `post` (journal Dr cash/bank /
 * Cr AR). The captured amount is used as-is; the payment service
 * rejects anything above the outstanding amount.
 */
export interface PaymentPort {
  create(
    actorId: string,
    orgId: string,
    input: CreateCustomerPaymentInput,
    opts?: { skipQuota?: boolean }
  ): Promise<Result<CustomerPaymentDto, string>>
  post(
    actorId: string,
    orgId: string,
    paymentId: string
  ): Promise<Result<CustomerPaymentDto, string>>
}

/**
 * Stock boundary (Phase 2 promotion only). Delegates to
 * `stockMovementService.post(actorId, orgId, input, tx?)`, which
 * takes an optional transaction and does the locked-balance
 * availability check (STOCK_MOVEMENT_INSUFFICIENT_STOCK). Sync
 * passes its promotion transaction so the stock posting, the
 * capture flip to PROMOTED and the change_log write commit
 * together. The `sourceType`/`sourceId` on the input MUST be the
 * capture (`sync_capture` / capture id): the stock engine posts a
 * source once, so a crashed promotion that already posted can
 * never double-deduct on retry.
 */
export interface StockPort {
  post(
    actorId: string | null,
    orgId: string,
    input: PostStockMovementInput,
    tx?: Tx
  ): Promise<Result<StockMovementDto, string>>
}

/**
 * POS-sale quota boundary (DOCUMENT-QUOTAS.md, rule 10). An offline
 * POS sale consumes exactly one `pos_sale` unit
 * (`limit.pos_sales_per_month`) when its invoice capture promotes —
 * in the same transaction that flips the capture to PROMOTED, so a
 * failed promotion consumes nothing and a retry counts once (the
 * usage ledger is unique per org + quota key + document id).
 *
 * The quota key, source and overage behaviour are fixed in the
 * production wiring (deps.ts), not by the caller: `source:
 * "pos_sync"`, `allowOverage: true` — a finalized offline sale is
 * never rejected on overage, the overage is recorded. The port
 * receives only the document identity and its receipt time (the
 * `capturedAt` from the capture patch, which decides the quota
 * period); the period is never the sync time.
 */
export interface QuotaPort {
  consume(
    tx: Tx,
    input: { orgId: string; documentId: string; createdAt?: Date }
  ): Promise<ConsumeDocumentQuotaResult>
}

/**
 * Reference-data boundary for capture re-validation. Existence only:
 * the phone's patch is checked against server master data at replay
 * (a party that was deactivated, an item that was discontinued, a
 * location that was blocked must fail visibly, not be trusted).
 *
 * Deliberately NOT a stock-balance check: the balance-level
 * availability re-check at replay lives with the Phase 2 promotion
 * step (it needs the stock engine's locked-balance read, and the
 * promotion is what deducts stock). Phase 1 validates existence and
 * records the capture; see SPEC §5.
 */
export interface ReferencePort {
  assertActiveCustomer(
    orgId: string,
    partyId: string
  ): Promise<
    | { ok: true }
    | {
        ok: false
        reason: "party_not_found" | "party_not_customer" | "party_inactive"
      }
  >
  assertItemExists(
    orgId: string,
    itemId: string
  ): Promise<{ ok: true } | { ok: false; reason: "item_not_found" | "item_inactive" }>
  assertWarehouseLocation(
    orgId: string,
    warehouseId: string,
    locationId?: string | null
  ): Promise<
    | { ok: true }
    | {
        ok: false
        reason:
          | "warehouse_not_found"
          | "location_not_found"
          | "location_not_in_warehouse"
      }
  >
}

export interface PeriodPort {
  /**
   * Phase 3 — explicit fiscal-period pre-check for promotion.
   * The accounting module already enforces period-open when a
   * journal is written (assertPeriodOpen in accounting.service.ts,
   * reached through postBusinessEvent -> writeEntry, and it fails
   * with JOURNAL_ENTRY_PERIOD_CLOSED), so invoice / payment /
   * delivery promotion could never post into a closed period even
   * without this port. This pre-check exists so the failure is
   * reported EARLY, with the promotion-specific code
   * SYNC_PERIOD_CLOSED, before the saga creates a delivery or a
   * DRAFT invoice — instead of surfacing as a mid-saga posting
   * failure with an orphan DRAFT behind it.
   *
   * Stock promotion has no period check and needs none: the stock
   * engine posts no journal entry (zero accounting references in
   * stock-movement.service.ts, verified 2026-11-30), so there is
   * no period for it to fall in.
   *
   * There is deliberately NO credit-limit port here. No credit
   * limit exists anywhere in the domain (no credit_limit column on
   * parties, no credit.?limit rule in any service checked
   * 2026-11-30), so promotion cannot invent one: a check with no
   * field, no threshold and no agreed block-vs-warn rule would be
   * a fake. See SPEC §2b for the decision and the extension point.
   */
  assertOpen(
    orgId: string,
    date: string
  ): Promise<Result<void, string>>
}

export interface SyncServiceDeps {
  repository: SyncRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  salesOrders: SalesOrderPort
  references: ReferencePort
  /** Phase 2 promotion ports. All optional at the type level so existing unit-test fakes keep working; the promotion service fails visibly (SYNC_PROMOTION_FAILED) when a port is missing. */
  deliveries?: DeliveryPort
  invoices?: InvoicePort
  payments?: PaymentPort
  stock?: StockPort
  /** Phase 3: explicit fiscal-period pre-check (see PeriodPort). When absent, promotion still cannot post into a closed period — the journal write enforces it — but the failure surfaces mid-saga as JOURNAL_ENTRY_PERIOD_CLOSED instead of early as SYNC_PERIOD_CLOSED. */
  periods?: PeriodPort
  /**
   * POS-sale quota (see QuotaPort). Optional at the type level so
   * existing unit-test fakes keep working; when absent, an invoice
   * capture promotes without consuming a quota unit (the production
   * wiring always provides it). A refusal from this port fails the
   * promotion visibly — it never silently skips the count.
   */
  quota?: QuotaPort
  /**
   * PowerSync token-mint config override (RS256 JWK / audience /
   * TTL / dev flags). Unit tests pass a generated test key here;
   * production leaves it unset and the service reads the global
   * server config. Never set from request input.
   */
  powerSync?: PowerSyncConfig
  /**
   * Org-membership check for the PowerSync token mint. When
   * absent the RBAC permission check remains the membership
   * enforcement (its resolver reads membership fresh); when
   * present it is checked as a second, explicit layer.
   */
  memberships?: MembershipPort
}
