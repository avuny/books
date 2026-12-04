import {
  CustomerPaymentCapturePatchSchema,
  SalesInvoiceCapturePatchSchema,
  StockMovementCapturePatchSchema,
  SYNC_AUDIT_EVENTS,
  SYNC_PROMOTION_LEASE_SECONDS,
  SyncErrorCode as Code,
  syncTranslationsEn,
  type CustomerPaymentCapturePatch,
  type PromotionResult,
  type RecoverCaptureResponse,
  type SalesInvoiceCapturePatch,
  type StockMovementCapturePatch,
  type SyncEntity,
} from "@avuny/contracts/sync"
import type { SalesOrderDto } from "@avuny/contracts/sales-order"
import type { SyncCapture } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { syncRules } from "./sync.rules.js"
import { appendChainEntry } from "./sync.audit-chain.js"
import type {
  ActivityLog,
  DeliveryPort,
  InvoicePort,
  PaymentPort,
  PeriodPort,
  QuotaPort,
  SalesOrderPort,
  StockPort,
  SyncRepository,
} from "./sync.types.js"

type SyncCode = Code | "ROLE_PERMISSION_DENIED"

const message = (code: Code) => syncTranslationsEn.errors[code]

/**
 * Sentinel for a refused quota consume inside a transaction. The
 * sales-invoice and customer-payment services use the same pattern:
 * throwing rolls the Drizzle transaction back (returning
 * `{ ok: false }` from the callback would commit — see
 * apps/server/AGENTS.md §5.2), so a refused consume never leaves a
 * half-promoted capture behind.
 */
class QuotaRefused extends Error {}

/**
 * Attribution marker written into the `notes` of the delivery and
 * invoice a promotion creates. It is the only link between a capture
 * and the documents its promotion created, and it is what makes a
 * re-run find them again instead of creating seconds: a crash after
 * the delivery/invoice posted but before the capture flip leaves a
 * posted document with this marker and a still-CAPTURED capture.
 * It is user-visible on purpose (the invoice shows it came from an
 * offline sync capture) — never put anything sensitive in it.
 */
const captureMarker = (captureId: string) =>
  `Offline sync capture ${captureId}`

const withMarker = (notes: string | null | undefined, captureId: string) =>
  notes ? `${notes} — ${captureMarker(captureId)}` : captureMarker(captureId)

/**
 * Stock promotion sides. One-side types are unambiguous from the
 * capture's single location: the counterparty side is filled from
 * the system locations by the stock engine (see stock-movement
 * rules `SIDES` / `resolveSides`).
 *
 * Phase 3: `transfer` and `adjustment` promote too, from the
 * capture schema extensions (contracts sync schemas):
 * - transfer lines carry BOTH `fromLocationId` and `toLocationId`;
 * - adjustment captures carry a patch-level `direction`
 *   (`gain` = to-side, `loss` = from-side); the engine fills the
 *   other side from the system ADJUSTMENT location.
 * A transfer line missing a side, or an adjustment capture with no
 * direction, still fails visibly with SYNC_VALIDATION_FAILED —
 * promotion never guesses a direction or a location.
 */
const STOCK_PROMOTION_SIDES = {
  opening: "to",
  purchase: "to",
  purchase_return: "from",
  sale: "from",
  sale_return: "to",
  assembly_consume: "from",
  assembly_produce: "to",
} as const

export interface PromotionDeps {
  repository: SyncRepository
  activityLog: ActivityLog
  salesOrders: SalesOrderPort
  deliveries?: DeliveryPort
  invoices?: InvoicePort
  payments?: PaymentPort
  stock?: StockPort
  /** Phase 3: explicit fiscal-period pre-check (see PeriodPort). */
  periods?: PeriodPort
  /** POS-sale quota (see QuotaPort in sync.types.ts). */
  quota?: QuotaPort
}

export function createPromotionService(deps: PromotionDeps) {
  const repo = deps.repository

  const audit = async (
    orgId: string,
    actorId: string,
    action: (typeof SYNC_AUDIT_EVENTS)[keyof typeof SYNC_AUDIT_EVENTS],
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => {
    await deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })
    // Hash-chained audit log (Phase 3): secondary tamper-evidence
    // trail, best-effort — a chain failure never fails the operation
    // it audits. The activity log above stays the primary trail.
    try {
      await appendChainEntry(repo, {
        orgId,
        event: action,
        resourceId,
        payload: { actorId, ...(metadata ?? {}) },
      })
    } catch {
      // Swallowed by design (see sync.audit-chain.ts).
    }
  }

  const failedResult = (
    capture: SyncCapture,
    reasonCode: string,
    reason: string
  ): PromotionResult => ({
    captureId: capture.id,
    entity: capture.entity as PromotionResult["entity"],
    status: "FAILED",
    postedDocumentId: null,
    postedNumber: null,
    reason,
    reasonCode,
  })

  /** Mark the capture FAILED with a visible domain code and return the payload. Never silently drops a capture. */
  const markFailed = async (
    orgId: string,
    actorId: string,
    capture: SyncCapture,
    reasonCode: string,
    reason: string
  ): Promise<PromotionResult> => {
    await repo.updateCapturePromotion(orgId, capture.id, {
      status: "FAILED",
      postedDocumentId: null,
      promotionErrorCode: reasonCode,
    })
    await audit(orgId, actorId, SYNC_AUDIT_EVENTS.CAPTURE_PROMOTION_FAILED, capture.id, {
      entity: capture.entity,
      reasonCode,
    })
    return failedResult(capture, reasonCode, reason)
  }

  /**
   * Flip to PROMOTED + write the change_log row in ONE transaction,
   * then audit. The flip is what makes a replay return the original
   * posting id.
   *
   * Quota: when an invoice capture promotes, one `pos_sale` unit is
   * consumed FIRST, inside the same transaction (DOCUMENT-QUOTAS.md,
   * rule 10) — so a failed promotion consumes nothing and a retry
   * counts once (the ledger is unique per org + key + document id).
   * The receipt time (`receiptAt`, the capture patch's `capturedAt`)
   * decides the quota period, never the sync time. The wiring sets
   * allowOverage: true, so a finalized sale is never rejected on
   * overage; a refusal here can only mean the port was miswired, so
   * it throws `QuotaRefused` and rolls the transaction back (the
   * capture stays PROMOTING for retry) instead of silently skipping
   * the count. Payment and stock captures never consume here: the
   * payment is part of the same offline sale (its own quota is
   * skipped at create when it belongs to one) and stock movements
   * are internal artifacts.
   */
  const markPromoted = async (
    orgId: string,
    actorId: string,
    capture: SyncCapture,
    posted: { id: string; number?: string | null },
    payload: Record<string, unknown>,
    receiptAt?: Date
  ): Promise<PromotionResult> => {
    const version = syncRules.nextServerVersion(
      await repo.latestVersion(orgId, capture.entity as SyncEntity, posted.id)
    )
    await repo.transaction(async (tx) => {
      if (capture.entity === "sales_invoice" && deps.quota) {
        const q = await deps.quota.consume(tx, {
          orgId,
          documentId: capture.id,
          ...(receiptAt ? { createdAt: receiptAt } : {}),
        })
        if (!q.ok) throw new QuotaRefused()
      }
      await repo.updateCapturePromotion(
        orgId,
        capture.id,
        { status: "PROMOTED", postedDocumentId: posted.id, promotionErrorCode: null },
        tx
      )
      await repo.insertChange(
        {
          orgId,
          entity: capture.entity,
          entityId: posted.id,
          clientEntityId: capture.entityId,
          serverEntityId: posted.id,
          op: "upsert",
          payload: { ...payload, _captureId: capture.id, _captureStatus: "PROMOTED" },
          version,
          actorId,
          deviceId: null,
        },
        tx
      )
    })
    await audit(orgId, actorId, SYNC_AUDIT_EVENTS.CAPTURE_PROMOTED, capture.id, {
      entity: capture.entity,
      postedDocumentId: posted.id,
    })
    return {
      captureId: capture.id,
      entity: capture.entity as PromotionResult["entity"],
      status: "PROMOTED",
      postedDocumentId: posted.id,
      postedNumber: posted.number ?? null,
    }
  }

  const requirePort = <T>(port: T | undefined): T | null => port ?? null

  /**
   * Phase 3 — explicit fiscal-period pre-check. The journal write
   * would enforce this anyway (assertPeriodOpen, reached through
   * postBusinessEvent -> writeEntry, failing with
   * JOURNAL_ENTRY_PERIOD_CLOSED), but that surfaces mid-saga, after
   * a delivery or a DRAFT invoice may already exist. Checking here
   * fails the capture EARLY with the promotion-specific code
   * SYNC_PERIOD_CLOSED and creates nothing. Without a periods port
   * the check is skipped and the journal remains the backstop.
   */
  const assertPeriodOpen = async (
    orgId: string,
    date: string
  ): Promise<{ ok: true } | { ok: false; code: string; reason: string }> => {
    if (!deps.periods) return { ok: true }
    const checked = await deps.periods.assertOpen(orgId, date)
    if (checked.success) return { ok: true }
    return {
      ok: false,
      code: Code.SYNC_PERIOD_CLOSED,
      reason: `The date ${date} falls in a closed accounting period, so this capture cannot be posted`,
    }
  }

  /* ── invoice promotion: confirm → delivery → invoice ─────────────── */

  const promoteInvoice = async (
    actorId: string,
    orgId: string,
    capture: SyncCapture
  ): Promise<PromotionResult> => {
    const patch = capture.payload as unknown as SalesInvoiceCapturePatch
    const parsed = SalesInvoiceCapturePatchSchema.safeParse(patch)
    if (!parsed.success) {
      return markFailed(
        orgId,
        actorId,
        capture,
        Code.SYNC_VALIDATION_FAILED,
        parsed.error.issues.map((i) => i.message).join("; ")
      )
    }
    const data = parsed.data
    const deliveries = requirePort(deps.deliveries)
    const invoices = requirePort(deps.invoices)
    if (!deliveries || !invoices) {
      return markFailed(
        orgId,
        actorId,
        capture,
        Code.SYNC_PROMOTION_FAILED,
        "Invoice promotion is not wired on this server (delivery/invoice port missing)"
      )
    }
    // The receipt time decides the quota period (DOCUMENT-QUOTAS.md,
    // rule 10): the device captured this sale at `capturedAt`, and
    // the sale may sync days later. When the patch carries no
    // receipt time, the capture's own creation time is the best
    // available proxy — never the promotion time by default.
    const receiptAt = data.capturedAt ? new Date(data.capturedAt) : capture.createdAt

    // 1. The order must have synced first (its create replays as a real DRAFT row).
    const orderId = await repo.resolveServerId(orgId, "sales_order", data.salesOrderId)
    if (!orderId) {
      return markFailed(
        orgId,
        actorId,
        capture,
        Code.SYNC_ENTITY_NOT_FOUND,
        "The offline sales order has not synced yet — sync its create first"
      )
    }
    const order = await deps.salesOrders.get(actorId, orgId, orderId)
    if (!order.success) {
      return markFailed(orgId, actorId, capture, order.error, order.msg ?? order.error)
    }
    const dto: SalesOrderDto = order.data
    if (dto.status === "CANCELLED" || dto.status === "CLOSED") {
      return markFailed(
        orgId,
        actorId,
        capture,
        Code.SYNC_PROMOTION_FAILED,
        `The sales order is ${dto.status} and cannot be invoiced`
      )
    }

    // 2. Price/tax snapshot vs the order lines — NEVER silently re-price.
    const match = matchCaptureLines(data, dto)
    if (!match.ok) return markFailed(orgId, actorId, capture, match.code, match.reason)

    // 2b. Fiscal period pre-check (Phase 3): fail early with
    // SYNC_PERIOD_CLOSED instead of mid-saga at the journal write.
    const period = await assertPeriodOpen(orgId, data.invoiceDate)
    if (!period.ok) return markFailed(orgId, actorId, capture, period.code, period.reason)

    // 3. DRAFT order → confirm (reserves stock under lock; insufficient stock fails here, visibly).
    if (dto.status === "DRAFT") {
      const confirmed = await deps.salesOrders.confirm(actorId, orgId, orderId)
      if (!confirmed.success) {
        return markFailed(
          orgId,
          actorId,
          capture,
          confirmed.error,
          confirmed.msg ?? confirmed.error
        )
      }
    }

    // 4. Reuse the delivery this capture already created (crash recovery via the notes marker).
    let deliveryId: string | null = null
    const listed = await deliveries.listByOrder(actorId, orgId, orderId)
    if (listed.success) {
      const mine = listed.data.find((d) => d.notes?.includes(captureMarker(capture.id)))
      if (mine) {
        if (mine.status === "POSTED") {
          deliveryId = mine.id
        } else if (mine.status === "DRAFT") {
          const posted = await deliveries.post(actorId, orgId, mine.id)
          if (!posted.success) {
            return markFailed(orgId, actorId, capture, posted.error, posted.msg ?? posted.error)
          }
          deliveryId = posted.data.id
        } else {
          return markFailed(
            orgId,
            actorId,
            capture,
            Code.SYNC_PROMOTION_FAILED,
            `The delivery for this capture is ${mine.status} and cannot be reused`
          )
        }
      }
    }
    if (!deliveryId) {
      const created = await deliveries.createForOrder(actorId, orgId, orderId, {
        deliveryDate: data.invoiceDate,
        notes: withMarker(data.notes, capture.id),
        lines: match.value.map((m) => ({
          salesOrderLineId: m.orderLine.id,
          quantity: m.captureLine.quantity,
          unitId: m.captureLine.unitId,
          locationId: m.captureLine.locationId ?? m.orderLine.locationId,
        })),
      })
      if (!created.success) {
        return markFailed(orgId, actorId, capture, created.error, created.msg ?? created.error)
      }
      const posted = await deliveries.post(actorId, orgId, created.data.id)
      if (!posted.success) {
        // The DRAFT delivery stays (visible online, deletable) — the
        // stock was NOT deducted: delivery post is what deducts, and
        // it failed before writing. A re-run reuses this DRAFT.
        return markFailed(orgId, actorId, capture, posted.error, posted.msg ?? posted.error)
      }
      deliveryId = posted.data.id
    }

    // 5. Reuse an already-posted invoice for this capture (crash after post, before the capture flip).
    const postedList = await invoices.listByOrder(actorId, orgId, orderId, "POSTED")
    if (postedList.success) {
      const mine = postedList.data.find((inv) => inv.notes?.includes(captureMarker(capture.id)))
      if (mine) {
        return markPromoted(orgId, actorId, capture, mine, mine as unknown as Record<string, unknown>, receiptAt)
      }
    }
    const draftList = await invoices.listByOrder(actorId, orgId, orderId, "DRAFT")
    if (draftList.success) {
      const mine = draftList.data.find((inv) => inv.notes?.includes(captureMarker(capture.id)))
      if (mine) {
        const posted = await invoices.post(actorId, orgId, mine.id)
        if (!posted.success) {
          return markFailed(orgId, actorId, capture, posted.error, posted.msg ?? posted.error)
        }
        return markPromoted(orgId, actorId, capture, posted.data, posted.data as unknown as Record<string, unknown>, receiptAt)
      }
    }

    // 6. Create from the posted delivery (order's agreed prices) and post (journal + double-entry balance).
    // The generated invoice consumes no sales-invoice quota of its
    // own: the offline sale it belongs to is counted once as a
    // `pos_sale` when this capture promotes (see markPromoted).
    const created = await invoices.createFromDelivery(actorId, orgId, deliveryId, {
      invoiceDate: data.invoiceDate,
      dueDate: data.dueDate ?? null,
      paymentTermId: data.paymentTermId ?? null,
      notes: withMarker(data.notes, capture.id),
    }, { skipQuota: true })
    if (!created.success) {
      return markFailed(orgId, actorId, capture, created.error, created.msg ?? created.error)
    }
    const posted = await invoices.post(actorId, orgId, created.data.id)
    if (!posted.success) {
      // DRAFT invoice stays (visible online, deletable) — nothing
      // posted, no journal. A re-run finds this DRAFT by its marker
      // and posts it instead of creating a second invoice.
      return markFailed(orgId, actorId, capture, posted.error, posted.msg ?? posted.error)
    }
    return markPromoted(orgId, actorId, capture, posted.data, posted.data as unknown as Record<string, unknown>, receiptAt)
  }

  /* ── payment promotion: invoice-first, then create + post ────────── */

  const promotePayment = async (
    actorId: string,
    orgId: string,
    capture: SyncCapture
  ): Promise<PromotionResult> => {
    const patch = capture.payload as unknown as CustomerPaymentCapturePatch
    const parsed = CustomerPaymentCapturePatchSchema.safeParse(patch)
    if (!parsed.success) {
      return markFailed(
        orgId,
        actorId,
        capture,
        Code.SYNC_VALIDATION_FAILED,
        parsed.error.issues.map((i) => i.message).join("; ")
      )
    }
    const data = parsed.data
    const payments = requirePort(deps.payments)
    if (!payments) {
      return markFailed(
        orgId,
        actorId,
        capture,
        Code.SYNC_PROMOTION_FAILED,
        "Payment promotion is not wired on this server (payment port missing)"
      )
    }

    // 72h hard expiry, re-checked at promotion (not just at capture replay).
    const expiresAt = capture.expiresAt ? new Date(capture.expiresAt) : null
    if (syncRules.isPaymentExpired(expiresAt)) {
      await repo.updateCapturePromotion(orgId, capture.id, {
        status: "EXPIRED",
        postedDocumentId: null,
        promotionErrorCode: Code.SYNC_PAYMENT_EXPIRED,
      })
      await audit(orgId, actorId, SYNC_AUDIT_EVENTS.CAPTURE_EXPIRED, capture.id, {
        entity: capture.entity,
      })
      return {
        captureId: capture.id,
        entity: "customer_payment",
        status: "EXPIRED",
        postedDocumentId: null,
        postedNumber: null,
        reason: message(Code.SYNC_PAYMENT_EXPIRED),
        reasonCode: Code.SYNC_PAYMENT_EXPIRED,
      }
    }

    // Fiscal period pre-check (Phase 3): fail early, before creating
    // a DRAFT payment that could never post.
    const period = await assertPeriodOpen(orgId, data.paymentDate)
    if (!period.ok) return markFailed(orgId, actorId, capture, period.code, period.reason)

    // Invoice-first: the payment service only allocates against POSTED invoices.
    if (!data.salesInvoiceId) {
      return markFailed(
        orgId,
        actorId,
        capture,
        Code.SYNC_VALIDATION_FAILED,
        "This payment capture names no invoice — allocate it online"
      )
    }
    let invoiceId = await repo.resolveServerId(orgId, "sales_invoice", data.salesInvoiceId)
    if (!invoiceId && deps.invoices) {
      // Fallback for ordinary online-created invoices: they have no
      // `change_log` row (only the sync module writes those), so the
      // lookup above cannot find them. Accept the named invoice only
      // when it exists in this org and is POSTED — the payment
      // service only allocates against POSTED invoices.
      const found = await deps.invoices.get(actorId, orgId, data.salesInvoiceId)
      if (found.success) {
        if (found.data.status === "POSTED") {
          invoiceId = found.data.id
        } else {
          return markFailed(
            orgId,
            actorId,
            capture,
            Code.SYNC_ENTITY_NOT_FOUND,
            "The invoice for this payment is not posted yet — promote the invoice first"
          )
        }
      } else if (found.error === "ROLE_PERMISSION_DENIED") {
        return markFailed(orgId, actorId, capture, found.error, found.msg ?? found.error)
      }
      // Any other failure (not found) falls through to the existing
      // SYNC_ENTITY_NOT_FOUND below.
    }
    if (!invoiceId) {
      return markFailed(
        orgId,
        actorId,
        capture,
        Code.SYNC_ENTITY_NOT_FOUND,
        "The invoice for this payment is not posted yet — promote the invoice first"
      )
    }

    // Quota: a payment for an invoice this sale captured offline is
    // part of that sale — it is counted once as the sale's `pos_sale`
    // unit when the invoice capture promotes, not as its own
    // customer-payment unit (DOCUMENT-QUOTAS.md, answer 3). A payment
    // against an ordinary online invoice is an independent document
    // and consumes `limit.customer_payments_per_month` as usual. The
    // named invoice is a sync capture exactly when a capture row
    // exists for its client id.
    const invoiceCapture = data.salesInvoiceId
      ? await repo.findCapture(orgId, "sales_invoice", data.salesInvoiceId)
      : null
    const created = await payments.create(actorId, orgId, {
      partyId: data.partyId,
      paymentDate: data.paymentDate,
      method: data.method,
      referenceNumber: data.referenceNumber ?? null,
      notes: data.notes ?? null,
      allocations: [{ salesInvoiceId: invoiceId, amountMinor: data.amountMinor }],
    }, invoiceCapture ? { skipQuota: true } : undefined)
    if (!created.success) {
      return markFailed(orgId, actorId, capture, created.error, created.msg ?? created.error)
    }
    const posted = await payments.post(actorId, orgId, created.data.id)
    if (!posted.success) {
      // DRAFT payment stays (visible online, deletable) — nothing
      // posted, no journal. A re-run creates a new DRAFT; the orphan
      // must be deleted online (see SPEC §7).
      return markFailed(orgId, actorId, capture, posted.error, posted.msg ?? posted.error)
    }
    return markPromoted(orgId, actorId, capture, posted.data, posted.data as unknown as Record<string, unknown>)
  }

  /* ── stock promotion: one transaction with the stock engine ──────── */

  const promoteStock = async (
    actorId: string,
    orgId: string,
    capture: SyncCapture
  ): Promise<PromotionResult> => {
    const patch = capture.payload as unknown as StockMovementCapturePatch
    const parsed = StockMovementCapturePatchSchema.safeParse(patch)
    if (!parsed.success) {
      return markFailed(
        orgId,
        actorId,
        capture,
        Code.SYNC_VALIDATION_FAILED,
        parsed.error.issues.map((i) => i.message).join("; ")
      )
    }
    const data = parsed.data
    const stock = requirePort(deps.stock)
    if (!stock) {
      return markFailed(
        orgId,
        actorId,
        capture,
        Code.SYNC_PROMOTION_FAILED,
        "Stock promotion is not wired on this server (stock port missing)"
      )
    }
    // Phase 3: resolve BOTH locations per line. One-side types use
    // the legacy single location; transfer needs both sides per line;
    // adjustment needs the patch-level direction (gain = to, loss =
    // from). Anything ambiguous fails visibly — never guessed.
    const resolved = resolveStockLines(data)
    if (!resolved.ok) {
      return markFailed(orgId, actorId, capture, resolved.code, resolved.reason)
    }

    // The stock engine does the locked-balance availability check
    // (STOCK_MOVEMENT_INSUFFICIENT_STOCK) and posts the movement,
    // the capture flip and the change_log row in ONE transaction:
    // a crash cannot leave a posted movement with a CAPTURED capture.
    const outcome = await repo.transaction(async (tx) => {
      const posted = await stock.post(
        actorId,
        orgId,
        {
          type: data.type,
          sourceType: "sync_capture",
          sourceId: capture.id,
          sourceRef: data.sourceRef ?? undefined,
          note: data.note ?? undefined,
          lines: resolved.lines.map((line) => ({
            itemId: line.itemId,
            batchId: line.batchId ?? null,
            fromLocationId: line.fromLocationId,
            toLocationId: line.toLocationId,
            quantity: line.quantity,
          })),
        },
        tx
      )
      if (!posted.success) {
        return { ok: false as const, error: posted.error, msg: posted.msg ?? posted.error }
      }
      const version = syncRules.nextServerVersion(
        await repo.latestVersion(orgId, "stock_movement", posted.data.id, tx)
      )
      await repo.updateCapturePromotion(
        orgId,
        capture.id,
        { status: "PROMOTED", postedDocumentId: posted.data.id, promotionErrorCode: null },
        tx
      )
      await repo.insertChange(
        {
          orgId,
          entity: "stock_movement",
          entityId: posted.data.id,
          clientEntityId: capture.entityId,
          serverEntityId: posted.data.id,
          op: "upsert",
          payload: { ...(posted.data as unknown as Record<string, unknown>), _captureId: capture.id, _captureStatus: "PROMOTED" },
          version,
          actorId,
          deviceId: null,
        },
        tx
      )
      return { ok: true as const, posted: posted.data, version }
    })
    if (!outcome.ok) {
      return markFailed(orgId, actorId, capture, outcome.error, outcome.msg)
    }
    await audit(orgId, actorId, SYNC_AUDIT_EVENTS.CAPTURE_PROMOTED, capture.id, {
      entity: capture.entity,
      postedDocumentId: outcome.posted.id,
    })
    return {
      captureId: capture.id,
      entity: "stock_movement",
      status: "PROMOTED",
      postedDocumentId: outcome.posted.id,
      // Stock movements carry no human number (the DTO has none) — the id is the reference.
      postedNumber: null,
    }
  }

  return {
    /**
     * POST /sync/captures/:captureId/promote. Idempotent: a PROMOTED
     * capture returns its original posted document id (duplicate,
     * never a second posting); a FAILED capture may be retried.
     * Corrections are reversing entries on the posted document only —
     * promotion never edits a posted row.
     *
     * Phase 3 — concurrency: the capture is claimed first
     * (status PROMOTING + a 15-minute lease, one atomic UPDATE ...
     * RETURNING). A second concurrent promote of the same capture
     * is refused with SYNC_PROMOTION_IN_FLIGHT (409) instead of
     * racing the saga; the notes-marker recovery is now the
     * crash-recovery path only, not the concurrency guard. A lease
     * that outlives its worker is stale and reclaimable via
     * recoverCapture.
     *
     * What promotion verifies (Phase 3, see SPEC §2b/§5):
     * - fiscal period open: explicit pre-check (SYNC_PERIOD_CLOSED)
     *   before the saga; the journal write enforces it again.
     * - duplicate invoice number: the invoice service retries the
     *   server number up to 5 times on a unique-number collision
     *   (insertWithNumber); a replay returns the original id.
     * - double-entry balance: checkJournalLines rejects unbalanced
     *   journals with JOURNAL_ENTRY_UNBALANCED at every post.
     * What it does NOT verify: a customer credit limit — no such
     * rule exists in the domain (no credit_limit field or check
     * anywhere, verified 2026-11-30), so promotion cannot invent
     * one. See SPEC §2b.
     */
    async promoteCapture(
      actorId: string,
      orgId: string,
      captureId: string
    ): Promise<Result<PromotionResult, SyncCode>> {
      const capture = await repo.findCaptureById(orgId, captureId)
      if (!capture) {
        return fail({ error: Code.SYNC_CAPTURE_NOT_FOUND, msg: message(Code.SYNC_CAPTURE_NOT_FOUND) })
      }
      if (capture.status === "PROMOTED" && capture.postedDocumentId) {
        // Replay: return the original posting id, never post twice.
        const change = await repo.findChangeByServerEntity(
          orgId,
          capture.entity as SyncEntity,
          capture.postedDocumentId
        )
        const payload = (change?.payload ?? {}) as Record<string, unknown>
        return ok({
          data: {
            captureId: capture.id,
            entity: capture.entity as PromotionResult["entity"],
            status: "PROMOTED",
            postedDocumentId: capture.postedDocumentId,
            postedNumber: (payload["number"] as string | undefined) ?? null,
          },
          msg: "Capture already promoted",
        })
      }
      if (capture.status === "VOIDED") {
        return ok({
          data: failedResult(capture, Code.SYNC_PROMOTION_FAILED, "This capture was voided and cannot be promoted"),
          msg: "Capture was voided",
        })
      }
      if (capture.status === "EXPIRED") {
        return ok({
          data: {
            captureId: capture.id,
            entity: capture.entity as PromotionResult["entity"],
            status: "EXPIRED",
            postedDocumentId: null,
            postedNumber: null,
            reason: message(Code.SYNC_PAYMENT_EXPIRED),
            reasonCode: Code.SYNC_PAYMENT_EXPIRED,
          },
          msg: "Capture expired",
        })
      }

      // A live lease means another promote is running: refuse, do
      // not race it. A stale lease is reclaimable by the claim below.
      if (capture.status === "PROMOTING") {
        const lease = capture.promotionLeaseExpiresAt
          ? new Date(capture.promotionLeaseExpiresAt)
          : null
        if (lease && lease.getTime() > Date.now()) {
          return fail({
            error: Code.SYNC_PROMOTION_IN_FLIGHT,
            msg: message(Code.SYNC_PROMOTION_IN_FLIGHT),
          })
        }
      }
      // Claim the capture for this attempt. The claim is atomic
      // (UPDATE ... WHERE status IN (CAPTURED, FAILED) AND lease
      // expired-or-null ... RETURNING): exactly one concurrent
      // promote wins. A lost race re-reads and reports IN_FLIGHT
      // (or the replay, if the winner already promoted it).
      if (capture.status === "CAPTURED" || capture.status === "FAILED" || capture.status === "PROMOTING") {
        const claimed = await repo.claimPromotion(
          orgId,
          capture.id,
          SYNC_PROMOTION_LEASE_SECONDS
        )
        if (!claimed) {
          const current = await repo.findCaptureById(orgId, captureId)
          if (current?.status === "PROMOTED" && current.postedDocumentId) {
            return ok({
              data: {
                captureId: current.id,
                entity: current.entity as PromotionResult["entity"],
                status: "PROMOTED",
                postedDocumentId: current.postedDocumentId,
                postedNumber: null,
              },
              msg: "Capture already promoted",
            })
          }
          return fail({
            error: Code.SYNC_PROMOTION_IN_FLIGHT,
            msg: message(Code.SYNC_PROMOTION_IN_FLIGHT),
          })
        }
      }
      let result: PromotionResult
      if (capture.entity === "sales_invoice") {
        result = await promoteInvoice(actorId, orgId, capture)
      } else if (capture.entity === "customer_payment") {
        result = await promotePayment(actorId, orgId, capture)
      } else if (capture.entity === "stock_movement") {
        result = await promoteStock(actorId, orgId, capture)
      } else {
        result = await markFailed(
          orgId,
          actorId,
          capture,
          Code.SYNC_PROMOTION_UNSUPPORTED,
          `Captures of entity "${capture.entity}" cannot be promoted`
        )
      }
      return ok({ data: result, msg: "Capture promotion processed" })
    },

    /**
     * POST /sync/captures/:captureId/recover (Phase 3). A promote
     * that crashed mid-saga leaves the capture PROMOTING with a
     * lease; the orphan DRAFTs it may have created stay visible
     * online and deletable, and the next promote reuses them via
     * the notes marker. Recover only clears a STALE lease (past
     * its expiry) back to FAILED so the capture can be retried —
     * it never deletes documents and never re-runs the saga.
     * A live lease is refused (IN_FLIGHT); any other status is
     * returned unchanged.
     */
    async recoverCapture(
      actorId: string,
      orgId: string,
      captureId: string
    ): Promise<Result<RecoverCaptureResponse, SyncCode>> {
      const capture = await repo.findCaptureById(orgId, captureId)
      if (!capture) {
        return fail({ error: Code.SYNC_CAPTURE_NOT_FOUND, msg: message(Code.SYNC_CAPTURE_NOT_FOUND) })
      }
      if (capture.status !== "PROMOTING") {
        return ok({
          data: {
            captureId: capture.id,
            entity: capture.entity as SyncEntity,
            status: capture.status as RecoverCaptureResponse["status"],
            reason: `Capture is ${capture.status} and holds no promotion lease`,
          },
          msg: "Capture holds no promotion lease",
        })
      }
      const lease = capture.promotionLeaseExpiresAt
        ? new Date(capture.promotionLeaseExpiresAt)
        : null
      if (lease && lease.getTime() > Date.now()) {
        return fail({
          error: Code.SYNC_PROMOTION_IN_FLIGHT,
          msg: message(Code.SYNC_PROMOTION_IN_FLIGHT),
        })
      }
      await repo.updateCapturePromotion(orgId, capture.id, {
        status: "FAILED",
        postedDocumentId: null,
        promotionErrorCode: Code.SYNC_PROMOTION_STALE_LEASE,
      })
      await audit(orgId, actorId, SYNC_AUDIT_EVENTS.CAPTURE_RECOVERED, capture.id, {
        entity: capture.entity,
      })
      return ok({
        data: {
          captureId: capture.id,
          entity: capture.entity as SyncEntity,
          status: "FAILED",
          reason: message(Code.SYNC_PROMOTION_STALE_LEASE),
          reasonCode: Code.SYNC_PROMOTION_STALE_LEASE,
        },
        msg: "Stale promotion lease cleared",
      })
    },
  }
}

export type PromotionService = ReturnType<typeof createPromotionService>

/**
 * Resolve the from/to locations of every stock capture line (Phase 3).
 * One-side types use the legacy single `locationId`; transfer lines
 * must carry BOTH sides; adjustment uses the patch-level `direction`
 * (gain = to-side, loss = from-side) with the line's single location.
 * The stock engine fills the counterparty side from the system
 * locations (resolveSides): transfer from=move_out/to=move_in,
 * adjustment gain/loss against the ADJUSTMENT location.
 */
function resolveStockLines(
  data: StockMovementCapturePatch
): (
  | {
      ok: true
      lines: {
        itemId: string
        batchId: string | null
        fromLocationId: string | null
        toLocationId: string | null
        quantity: string
      }[]
    }
  | { ok: false; code: string; reason: string }
) {
  const lines: {
    itemId: string
    batchId: string | null
    fromLocationId: string | null
    toLocationId: string | null
    quantity: string
  }[] = []
  for (const line of data.lines) {
    if (data.type === "transfer") {
      const from = line.fromLocationId ?? null
      const to = line.toLocationId ?? null
      if (!from || !to) {
        return {
          ok: false,
          code: Code.SYNC_VALIDATION_FAILED,
          reason: `Item ${line.itemId}: a transfer line needs both fromLocationId and toLocationId`,
        }
      }
      if (from === to) {
        return {
          ok: false,
          code: Code.SYNC_VALIDATION_FAILED,
          reason: `Item ${line.itemId}: a transfer cannot move stock to the same location`,
        }
      }
      lines.push({ itemId: line.itemId, batchId: line.batchId ?? null, fromLocationId: from, toLocationId: to, quantity: line.quantity })
      continue
    }
    if (data.type === "adjustment") {
      if (!data.direction) {
        return {
          ok: false,
          code: Code.SYNC_VALIDATION_FAILED,
          reason: `Item ${line.itemId}: an adjustment capture needs a direction ("gain" or "loss")`,
        }
      }
      const location = line.toLocationId ?? line.fromLocationId ?? line.locationId ?? null
      if (!location) {
        return {
          ok: false,
          code: Code.SYNC_VALIDATION_FAILED,
          reason: `Item ${line.itemId}: an adjustment line needs a location`,
        }
      }
      lines.push({
        itemId: line.itemId,
        batchId: line.batchId ?? null,
        fromLocationId: data.direction === "loss" ? location : null,
        toLocationId: data.direction === "gain" ? location : null,
        quantity: line.quantity,
      })
      continue
    }
    const side = (STOCK_PROMOTION_SIDES as Record<string, "from" | "to" | undefined>)[data.type]
    if (!side) {
      return {
        ok: false,
        code: Code.SYNC_PROMOTION_UNSUPPORTED,
        reason: `Stock movement type "${data.type}" cannot be promoted from an offline capture`,
      }
    }
    lines.push({
      itemId: line.itemId,
      batchId: line.batchId ?? null,
      fromLocationId: side === "from" ? (line.locationId ?? null) : null,
      toLocationId: side === "to" ? (line.locationId ?? null) : null,
      quantity: line.quantity,
    })
  }
  return { ok: true, lines }
}

/**
 * Match every capture line to an order line and check the captured
 * price snapshot against it. Quantities are compared in base units;
 * the capture unit must be the order line's unit (any other unit
 * needs a conversion factor the capture does not carry).
 */
function matchCaptureLines(
  data: SalesInvoiceCapturePatch,
  order: SalesOrderDto
): (
  | { ok: true; value: { captureLine: SalesInvoiceCapturePatch["lines"][number]; orderLine: SalesOrderDto["lines"][number] }[] }
  | { ok: false; code: string; reason: string }
) {
  const used = new Set<string>()
  const value: { captureLine: SalesInvoiceCapturePatch["lines"][number]; orderLine: SalesOrderDto["lines"][number] }[] = []
  for (const line of data.lines) {
    const orderLine = order.lines.find(
      (ol) => ol.itemId === line.itemId && !used.has(ol.id)
    )
    if (!orderLine) {
      return {
        ok: false,
        code: Code.SYNC_VALIDATION_FAILED,
        reason: `Item ${line.itemId} is not on the sales order`,
      }
    }
    used.add(orderLine.id)
    if (line.unitId !== orderLine.unitId) {
      return {
        ok: false,
        code: Code.SYNC_PROMOTION_UNSUPPORTED,
        reason: `Item ${line.itemId} was captured in a different unit than the order line — re-capture in the order unit`,
      }
    }
    if (syncRules.cmpMinor(line.unitPrice, orderLine.unitPrice) !== 0) {
      return {
        ok: false,
        code: Code.SYNC_PROMOTION_PRICE_MISMATCH,
        reason: `Item ${line.itemId}: captured price ${line.unitPrice} no longer matches the order price ${orderLine.unitPrice}`,
      }
    }
    if (
      line.taxRateBps !== undefined &&
      line.taxRateBps !== orderLine.taxRateBps
    ) {
      return {
        ok: false,
        code: Code.SYNC_PROMOTION_PRICE_MISMATCH,
        reason: `Item ${line.itemId}: captured tax rate ${line.taxRateBps} no longer matches the order tax rate ${orderLine.taxRateBps}`,
      }
    }
    if (
      line.discountAmount !== undefined &&
      syncRules.cmpMinor(line.discountAmount, orderLine.discountAmount) !== 0
    ) {
      return {
        ok: false,
        code: Code.SYNC_PROMOTION_PRICE_MISMATCH,
        reason: `Item ${line.itemId}: captured discount ${line.discountAmount} no longer matches the order discount ${orderLine.discountAmount}`,
      }
    }
    if (
      line.discountRateBps !== undefined &&
      line.discountRateBps !== orderLine.discountRateBps
    ) {
      return {
        ok: false,
        code: Code.SYNC_PROMOTION_PRICE_MISMATCH,
        reason: `Item ${line.itemId}: captured discount rate ${line.discountRateBps} no longer matches the order discount rate ${orderLine.discountRateBps}`,
      }
    }
    if (line.warehouseId && line.warehouseId !== orderLine.warehouseId) {
      return {
        ok: false,
        code: Code.SYNC_VALIDATION_FAILED,
        reason: `Item ${line.itemId}: captured warehouse does not match the order line warehouse`,
      }
    }
    const baseQty = syncRules.mulDecimal(line.quantity, orderLine.baseUnitFactor)
    if (syncRules.cmpDecimal(baseQty, orderLine.openToDeliverBaseQty) > 0) {
      return {
        ok: false,
        code: Code.SYNC_VALIDATION_FAILED,
        reason: `Item ${line.itemId}: captured quantity ${line.quantity} exceeds the open order quantity`,
      }
    }
    value.push({ captureLine: line, orderLine })
  }
  return { ok: true, value }
}
