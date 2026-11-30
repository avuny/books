import {
  CustomerPaymentCapturePatchSchema,
  SalesInvoiceCapturePatchSchema,
  StockMovementCapturePatchSchema,
  SYNC_AUDIT_EVENTS,
  SyncErrorCode as Code,
  syncTranslationsEn,
  type CustomerPaymentCapturePatch,
  type PromotionResult,
  type SalesInvoiceCapturePatch,
  type StockMovementCapturePatch,
  type SyncEntity,
} from "@avuny/contracts/sync"
import type { SalesOrderDto } from "@avuny/contracts/sales-order"
import type { SyncCapture } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { syncRules } from "./sync.rules.js"
import type {
  ActivityLog,
  DeliveryPort,
  InvoicePort,
  PaymentPort,
  SalesOrderPort,
  StockPort,
  SyncRepository,
} from "./sync.types.js"

type SyncCode = Code | "ROLE_PERMISSION_DENIED"

const message = (code: Code) => syncTranslationsEn.errors[code]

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
 * Stock promotion only supports movement types whose real side is
 * unambiguous from the capture's single location: the counterparty
 * side is filled from the system locations by the stock engine
 * (see stock-movement rules `SIDES`). `transfer` needs BOTH sides
 * and `adjustment` needs a direction (gain = to, loss = from) —
 * neither is in the capture schema, so those captures cannot be
 * promoted until the schema gains it (Phase 3). They fail visibly
 * instead of guessing a direction.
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
}

export function createPromotionService(deps: PromotionDeps) {
  const repo = deps.repository

  const audit = (
    orgId: string,
    actorId: string,
    action: (typeof SYNC_AUDIT_EVENTS)[keyof typeof SYNC_AUDIT_EVENTS],
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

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

  /** Flip to PROMOTED + write the change_log row in ONE transaction, then audit. The flip is what makes a replay return the original posting id. */
  const markPromoted = async (
    orgId: string,
    actorId: string,
    capture: SyncCapture,
    posted: { id: string; number?: string | null },
    payload: Record<string, unknown>
  ): Promise<PromotionResult> => {
    const version = syncRules.nextServerVersion(
      await repo.latestVersion(orgId, capture.entity as SyncEntity, posted.id)
    )
    await repo.transaction(async (tx) => {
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
        return markPromoted(orgId, actorId, capture, mine, mine as unknown as Record<string, unknown>)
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
        return markPromoted(orgId, actorId, capture, posted.data, posted.data as unknown as Record<string, unknown>)
      }
    }

    // 6. Create from the posted delivery (order's agreed prices) and post (journal + double-entry balance).
    const created = await invoices.createFromDelivery(actorId, orgId, deliveryId, {
      invoiceDate: data.invoiceDate,
      dueDate: data.dueDate ?? null,
      paymentTermId: data.paymentTermId ?? null,
      notes: withMarker(data.notes, capture.id),
    })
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
    return markPromoted(orgId, actorId, capture, posted.data, posted.data as unknown as Record<string, unknown>)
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
    const invoiceId = await repo.resolveServerId(orgId, "sales_invoice", data.salesInvoiceId)
    if (!invoiceId) {
      return markFailed(
        orgId,
        actorId,
        capture,
        Code.SYNC_ENTITY_NOT_FOUND,
        "The invoice for this payment is not posted yet — promote the invoice first"
      )
    }

    const created = await payments.create(actorId, orgId, {
      partyId: data.partyId,
      paymentDate: data.paymentDate,
      method: data.method,
      referenceNumber: data.referenceNumber ?? null,
      notes: data.notes ?? null,
      allocations: [{ salesInvoiceId: invoiceId, amountMinor: data.amountMinor }],
    })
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
    const side = (STOCK_PROMOTION_SIDES as Record<string, "from" | "to" | undefined>)[data.type]
    if (!side) {
      // transfer (needs both sides) and adjustment (needs a
      // direction) cannot be promoted from a single-location capture.
      return markFailed(
        orgId,
        actorId,
        capture,
        Code.SYNC_PROMOTION_UNSUPPORTED,
        `Stock movement type "${data.type}" cannot be promoted from an offline capture (transfer needs both sides, adjustment needs a direction)`
      )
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
          sourceRef: data.sourceRef ?? null,
          note: data.note ?? null,
          lines: data.lines.map((line) => ({
            itemId: line.itemId,
            batchId: line.batchId ?? null,
            ...(side === "from"
              ? { fromLocationId: line.locationId ?? null, toLocationId: null }
              : { fromLocationId: null, toLocationId: line.locationId ?? null }),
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
     * What is NOT verified here (no such check was found in the
     * domain services): a customer credit limit, and a fiscal-period
     * open check. Promotion relies on the invoice/payment post
     * steps' journal (double-entry balance) and the delivery post's
     * locked-balance stock check. See SPEC §7.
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
  }
}

export type PromotionService = ReturnType<typeof createPromotionService>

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
