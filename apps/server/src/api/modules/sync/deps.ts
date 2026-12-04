import { and, eq } from "drizzle-orm"
import { fail, ok } from "@avuny/utils"
import {
  items,
  warehouseLocations,
  warehouses,
  type Tx,
} from "@avuny/db"
import { db } from "../../db.js"
import { consumeDocumentQuota } from "@avuny/entitlements"
import { activityLogService } from "../activity-log/index.js"
import { getAccountingService } from "../accounting/deps.js"
import { getCustomerPaymentService } from "../customer-payment/deps.js"
import { assertActiveRole } from "../party/index.js"
import { getPermissionChecker, getRoleRepository } from "../role/deps.js"
import { getSalesDeliveryService } from "../sales-delivery/deps.js"
import { getSalesInvoiceService } from "../sales-invoice/deps.js"
import { getSalesOrderService } from "../sales-order/deps.js"
import { getStockMovementService } from "../stock-movement/deps.js"
import { createSyncRepository } from "./sync.repository.js"
import { createSyncService } from "./sync.service.js"
import type {
  DeliveryPort,
  InvoicePort,
  MembershipPort,
  PaymentPort,
  PeriodPort,
  QuotaPort,
  ReferencePort,
  SalesOrderPort,
  StockPort,
  SyncRepository,
  SyncService,
} from "./sync.types.js"

let _repoInstance: SyncRepository | undefined
let _serviceInstance: SyncService | undefined

export function getSyncRepository(): SyncRepository {
  if (!_repoInstance) {
    _repoInstance = createSyncRepository({ db })
  }
  return _repoInstance
}

/**
 * Sales-order boundary: delegates to the sales-order service and
 * normalises its Result to the port shape (identity + string error
 * code). The sync service never reads sales-order tables itself.
 *
 * Phase 2: `create` threads the sync transaction through
 * (`opts.tx`) so the order, the idempotency claim and the
 * change_log write commit together — the crash window that could
 * double-create an order on retry is closed (see SPEC §7).
 * `update`/`delete` are deliberately NOT threaded: the domain
 * service wraps them in its own transaction, and both are safe to
 * re-apply by server id.
 */
const salesOrderPort: SalesOrderPort = {
  async create(actorId, orgId, input, opts?: { tx?: Tx }) {
    const result = await getSalesOrderService().create(actorId, orgId, input, opts)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({
      data: { id: result.data.id, number: result.data.number, status: result.data.status },
      msg: "Sales order created",
    })
  },
  async update(actorId, orgId, serverId, input) {
    const result = await getSalesOrderService().update(actorId, orgId, serverId, input)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({
      data: { id: result.data.id, number: result.data.number, status: result.data.status },
      msg: "Sales order updated",
    })
  },
  async delete(actorId, orgId, serverId) {
    const result = await getSalesOrderService().delete(actorId, orgId, serverId)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: { id: result.data.id }, msg: "Sales order deleted" })
  },
  async get(actorId, orgId, serverId) {
    const result = await getSalesOrderService().get(actorId, orgId, serverId)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: result.data, msg: "Sales order retrieved" })
  },
  async confirm(actorId, orgId, serverId, input) {
    const result = await getSalesOrderService().confirm(actorId, orgId, serverId, input)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({
      data: { id: result.data.id, number: result.data.number, status: result.data.status },
      msg: "Sales order confirmed",
    })
  },
}

/**
 * Phase 2 promotion ports. Each delegates to its domain service,
 * which enforces its own permissions (the syncing user needs the
 * domain permissions, not just push:sync) and its own validation.
 * The promotion service only maps Result → port shape; it never
 * re-implements the domain's rules. Stock `post` receives the
 * promotion transaction so the movement, the capture flip and the
 * change_log write commit together.
 */
const deliveryPort: DeliveryPort = {
  async createForOrder(actorId, orgId, salesOrderId, input) {
    const result = await getSalesDeliveryService().createForOrder(actorId, orgId, salesOrderId, input)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: result.data, msg: "Sales delivery created" })
  },
  async post(actorId, orgId, deliveryId) {
    const result = await getSalesDeliveryService().post(actorId, orgId, deliveryId)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: result.data, msg: "Sales delivery posted" })
  },
  async listByOrder(actorId, orgId, salesOrderId) {
    const result = await getSalesDeliveryService().listByOrder(actorId, orgId, salesOrderId)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: result.data.items, msg: "Sales deliveries retrieved" })
  },
}

const invoicePort: InvoicePort = {
  async createFromDelivery(actorId, orgId, deliveryId, input, opts) {
    const result = await getSalesInvoiceService().createFromDelivery(actorId, orgId, deliveryId, input, opts)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: result.data, msg: "Sales invoice created" })
  },
  async post(actorId, orgId, invoiceId) {
    const result = await getSalesInvoiceService().post(actorId, orgId, invoiceId)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: result.data, msg: "Sales invoice posted" })
  },
  async listByOrder(actorId, orgId, salesOrderId, status) {
    const result = await getSalesInvoiceService().list(actorId, orgId, {
      salesOrderId,
      ...(status ? { status } : {}),
    })
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: result.data.items, msg: "Sales invoices retrieved" })
  },
  async get(actorId, orgId, invoiceId) {
    const result = await getSalesInvoiceService().get(actorId, orgId, invoiceId)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: result.data, msg: "Sales invoice retrieved" })
  },
}

const paymentPort: PaymentPort = {
  async create(actorId, orgId, input, opts) {
    const result = await getCustomerPaymentService().create(actorId, orgId, input, opts)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: result.data, msg: "Customer payment created" })
  },
  async post(actorId, orgId, paymentId) {
    const result = await getCustomerPaymentService().post(actorId, orgId, paymentId)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: result.data, msg: "Customer payment posted" })
  },
}

const stockPort: StockPort = {
  async post(actorId, orgId, input, tx) {
    const result = await getStockMovementService().post(actorId, orgId, input, tx)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: result.data, msg: "Stock movement posted" })
  },
}

/**
 * Phase 3 — explicit fiscal-period pre-check. The accounting
 * service owns the rule (assertPeriodOpen, enforced again at the
 * journal write); this port only READS it through the public
 * listPeriods, so promotion can fail early with SYNC_PERIOD_CLOSED
 * instead of mid-saga. Dates are ISO YYYY-MM-DD on both sides, so
 * plain string comparison is the containment check.
 */
const periodPort: PeriodPort = {
  async assertOpen(orgId, date) {
    // listPeriods never fails (it always returns ok): there is no
    // failure branch to forward, so read the items directly.
    const result = await getAccountingService().listPeriods(orgId)
    const closed = result.data.items.find(
      (p) => p.status === "CLOSED" && p.startDate <= date && date <= p.endDate
    )
    if (closed) {
      return fail({
        error: "JOURNAL_ENTRY_PERIOD_CLOSED",
        msg: `${date} falls in the closed accounting period "${closed.name}"`,
      })
    }
    return ok({ data: undefined, msg: "Accounting period is open" })
  },
}

/**
 * Reference-data boundary. Follows the sales-order deps precedent:
 * adapters read other modules' tables directly for existence checks
 * (never write them), and reuse the Party service's assertActiveRole
 * for customer checks. No module gate: sync is cross-module, and
 * availability is governed by the per-entity permissions
 * (push:sync / pull:sync / read:sync) plus the delegated services'
 * own permission checks. SYNC_MODULE_DISABLED is reserved for a
 * future entitlement gate.
 */
const referencePort: ReferencePort = {
  async assertActiveCustomer(orgId, partyId) {
    const res = await assertActiveRole(orgId, partyId, "CUSTOMER")
    if (res.success) return { ok: true }
    if (res.error === "PARTY_NOT_FOUND")
      return { ok: false, reason: "party_not_found" }
    if (res.error === "PARTY_ROLE_INACTIVE")
      return { ok: false, reason: "party_inactive" }
    return { ok: false, reason: "party_not_customer" }
  },
  async assertItemExists(orgId, itemId) {
    const [item] = await db
      .select({ isActive: items.isActive })
      .from(items)
      .where(and(eq(items.orgId, orgId), eq(items.id, itemId)))
      .limit(1)
    if (!item) return { ok: false, reason: "item_not_found" }
    if (!item.isActive) return { ok: false, reason: "item_inactive" }
    return { ok: true }
  },
  async assertWarehouseLocation(orgId, warehouseId, locationId) {
    const [wh] = await db
      .select({ isActive: warehouses.isActive })
      .from(warehouses)
      .where(and(eq(warehouses.orgId, orgId), eq(warehouses.id, warehouseId)))
      .limit(1)
    if (!wh || !wh.isActive) return { ok: false, reason: "warehouse_not_found" }
    if (!locationId) return { ok: true }
    const [loc] = await db
      .select({ warehouseId: warehouseLocations.warehouseId, isActive: warehouseLocations.isActive })
      .from(warehouseLocations)
      .where(and(eq(warehouseLocations.orgId, orgId), eq(warehouseLocations.id, locationId)))
      .limit(1)
    if (!loc || !loc.isActive) return { ok: false, reason: "location_not_found" }
    if (loc.warehouseId !== warehouseId)
      return { ok: false, reason: "location_not_in_warehouse" }
    return { ok: true }
  },
}

/**
 * Org-membership boundary for the PowerSync token mint. Reads the
 * membership row directly (one indexed query, always fresh — the
 * role repository's `findMembership`); only an active membership
 * counts. Portal members are members here — the pull:sync
 * permission check still denies them, since portal users hold no
 * roles.
 */
const membershipPort: MembershipPort = {
  async isMember(userId: string, orgId: string): Promise<boolean> {
    const member = await getRoleRepository().findMembership(orgId, userId)
    return member !== null && member.isActive
  },
}

/**
 * POS-sale quota boundary (DOCUMENT-QUOTAS.md, rule 10). One
 * `pos_sale` unit per finalized offline sale, counted when the
 * invoice capture promotes. The key, source and overage behaviour
 * are fixed here, not by the promotion service: `source:
 * "pos_sync"`, `allowOverage: true` — a finalized sale is never
 * rejected because the quota was reached later; the overage is
 * recorded. The generated invoice and payment consume none of
 * their own quotas (their ports receive `skipQuota: true` from
 * promotion); the quota service itself decides the period from the
 * receipt time the promotion passes in.
 */
const quotaPort: QuotaPort = {
  async consume(tx, input) {
    return consumeDocumentQuota(tx, {
      ...input,
      quotaKey: "limit.pos_sales_per_month",
      source: "pos_sync",
      allowOverage: true,
    })
  },
}

export function getSyncService(): SyncService {
  if (!_serviceInstance) {
    _serviceInstance = createSyncService({
      repository: getSyncRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      memberships: membershipPort,
      salesOrders: salesOrderPort,
      references: referencePort,
      deliveries: deliveryPort,
      invoices: invoicePort,
      payments: paymentPort,
      stock: stockPort,
      periods: periodPort,
      quota: quotaPort,
    })
  }
  return _serviceInstance
}

export const syncRepository = new Proxy({} as SyncRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getSyncRepository() as any)[prop]
  },
})

export const syncService = new Proxy({} as SyncService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getSyncService() as any)[prop]
  },
})
