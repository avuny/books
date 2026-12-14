import {
  PURCHASE_ORDER_AUDIT_EVENTS,
  PURCHASE_ORDER_MAX_MINOR_AMOUNT,
  PURCHASE_ORDER_NUMBER_PAD,
  PURCHASE_ORDER_NUMBER_PREFIX,
  PurchaseOrderErrorCode as Err,
  RoleErrorCode,
  addQty,
  computeLineAmounts,
  isPositiveQty,
  mulQty,
  purchaseOrderTranslationsEn,
  subQty,
  sumLineAmounts,
  unshippedBaseQty,
  type ActivityLogAction,
  type CancelPurchaseOrderInput,
  type ClosePurchaseOrderInput,
  type CreatePurchaseOrderInput,
  type PurchaseOrderDto,
  type PurchaseOrderLineInput,
  type PurchaseOrderNumberPreviewDto,
  type PurchaseOrderOffsetListQuery,
  type PurchaseOrderOffsetListResponse,
  type UpdatePurchaseOrderInput,
} from "@avuny/contracts"
type LineAmounts = ReturnType<typeof computeLineAmounts>

import type { Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { toListItemDto, toPurchaseOrderDto } from "./purchase-order.mapper.js"
import { PURCHASE_ORDER_PERMISSIONS as P } from "./purchase-order.permissions.js"
import type {
  Code,
  NewLine,
  PaymentTermRef,
  PurchaseOrderServiceDeps,
} from "./purchase-order.types.js"
import type { InboundDelta } from "../inventory-projection/index.js"

const message = (code: Err) => purchaseOrderTranslationsEn.errors[code]
const failWith = (code: Err) => fail({ error: code, msg: message(code) })

/** Thrown inside the confirm transaction so a refused tax calculation rolls the status change back too. */
class TaxRefused extends Error {}

export const formatPurchaseOrderNumber = (seq: number) =>
  `${PURCHASE_ORDER_NUMBER_PREFIX}${String(seq).padStart(PURCHASE_ORDER_NUMBER_PAD, "0")}`

const LOCATION_ERRORS = {
  warehouse_not_found: Err.PURCHASE_ORDER_WAREHOUSE_NOT_FOUND,
  warehouse_not_physical: Err.PURCHASE_ORDER_WAREHOUSE_NOT_PHYSICAL,
  location_not_found: Err.PURCHASE_ORDER_LOCATION_NOT_FOUND,
  location_not_in_warehouse: Err.PURCHASE_ORDER_LOCATION_NOT_IN_WAREHOUSE,
  location_not_stockable: Err.PURCHASE_ORDER_LOCATION_NOT_STOCKABLE,
  location_blocked: Err.PURCHASE_ORDER_LOCATION_BLOCKED,
} as const

const ITEM_ERRORS = {
  item_not_found: Err.PURCHASE_ORDER_ITEM_NOT_FOUND,
  item_inactive: Err.PURCHASE_ORDER_ITEM_INACTIVE,
  item_not_stocked: Err.PURCHASE_ORDER_ITEM_NOT_STOCKED,
  unit_not_in_collection: Err.PURCHASE_ORDER_UNIT_NOT_IN_COLLECTION,
} as const

const SUPPLIER_ERRORS = {
  party_not_found: Err.PURCHASE_ORDER_PARTY_NOT_FOUND,
  party_not_vendor: Err.PURCHASE_ORDER_PARTY_NOT_VENDOR,
  party_inactive: Err.PURCHASE_ORDER_PARTY_INACTIVE,
} as const

const todayIn = (timezone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date())

export function createPurchaseOrderService(deps: PurchaseOrderServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: (typeof P)[keyof typeof P], orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  const forbidden = () =>
    fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

  const audit = (orgId: string, actorId: string, action: string, resourceId: string, metadata?: Record<string, unknown>) =>
    deps.activityLog.record({ orgId, actorId, action: action as ActivityLogAction, resourceId, metadata })

  const loadDto = async (orgId: string, id: string, tx?: Tx): Promise<Result<PurchaseOrderDto, Code>> => {
    const detail = await repo.findDetail(orgId, id, tx)
    if (!detail) return failWith(Err.PURCHASE_ORDER_NOT_FOUND)
    return ok({ data: toPurchaseOrderDto(detail.row, detail.lines) })
  }

  const statusError = (status: string): Err =>
    status === "CANCELLED"
      ? Err.PURCHASE_ORDER_ALREADY_CANCELLED
      : status === "CLOSED"
        ? Err.PURCHASE_ORDER_ALREADY_CLOSED
        : Err.PURCHASE_ORDER_ALREADY_CONFIRMED

  /** Validates every line against the catalog and warehouse rules and computes stored amounts. */
  const buildLines = async (
    orgId: string,
    headerWarehouseId: string | null | undefined,
    inputs: readonly PurchaseOrderLineInput[],
    taxDate: string,
    tx?: Tx
  ): Promise<Result<{ lines: NewLine[]; subtotal: bigint; discount: bigint; tax: bigint; total: bigint; withheld: bigint }, Code>> => {
    const lines: NewLine[] = []
    const amounts: LineAmounts[] = []
    const coded: { index: number; lineId: string; amountMinor: bigint; taxCodeId: string }[] = []
    for (const [i, input] of inputs.entries()) {
      const warehouseId = input.warehouseId ?? headerWarehouseId
      if (!warehouseId) return failWith(Err.PURCHASE_ORDER_WAREHOUSE_REQUIRED)

      const loc = await deps.locations.validate(orgId, warehouseId, input.locationId, tx)
      if (!loc.ok) return failWith(LOCATION_ERRORS[loc.reason])

      const unit = await deps.items.resolve(orgId, input.itemId, input.unitId, tx)
      if (!unit.ok) return failWith(ITEM_ERRORS[unit.reason])

      const discountRateBps = input.discountRateBps ?? 0
      const taxRateBps = input.taxRateBps ?? 0
      // A line carries a tax code or a legacy rate, never both (tax module M4).
      if (input.taxCodeId && taxRateBps > 0) return failWith(Err.PURCHASE_ORDER_TAX_CONFLICT)
      if (input.taxCodeId && !deps.tax) return failWith(Err.PURCHASE_ORDER_TAX_REJECTED)
      if (discountRateBps > 0 && BigInt(input.discountAmount ?? "0") > 0n) {
        return failWith(Err.PURCHASE_ORDER_DISCOUNT_CONFLICT)
      }
      const amount = computeLineAmounts(input.orderedQty, input.unitPrice, input.discountAmount ?? "0", {
        discountRateBps,
        taxRateBps,
      })
      if (amount.discount > amount.gross) return failWith(Err.PURCHASE_ORDER_DISCOUNT_EXCEEDS_LINE)
      const max = BigInt(PURCHASE_ORDER_MAX_MINOR_AMOUNT)
      if (amount.gross > max || amount.total > max) return failWith(Err.PURCHASE_ORDER_AMOUNT_OUT_OF_RANGE)
      amounts.push(amount)
      if (input.taxCodeId) {
        coded.push({ index: i, lineId: String(i + 1), amountMinor: amount.gross - amount.discount, taxCodeId: input.taxCodeId })
      }

      lines.push({
        taxCodeId: input.taxCodeId ?? null,
        taxRateVersionId: null,
        lineNo: i + 1,
        itemId: input.itemId,
        descriptionSnapshot: input.description ?? null,
        warehouseId,
        locationId: input.locationId,
        unitId: input.unitId,
        baseUnitFactorSnapshot: unit.factor,
        factorSource: unit.factorSource,
        factorFromUnitId: unit.derivedFrom?.fromUnitId ?? null,
        factorToUnitId: unit.derivedFrom?.toUnitId ?? null,
        orderedQty: input.orderedQty,
        orderedBaseQty: mulQty(input.orderedQty, unit.factor),
        unitPrice: Number(input.unitPrice),
        discountAmount: Number(amount.discount),
        discountRateBps,
        taxRateBps,
        lineNetAmount: Number(amount.net),
        taxAmount: Number(amount.tax),
        lineTotalAmount: Number(amount.total),
        expectedDeliveryDate: input.expectedDeliveryDate ?? null,
        notes: input.notes ?? null,
      })
    }
    let withheld = 0n
    if (coded.length > 0 && deps.tax) {
      const calc = await deps.tax.calculate(
        orgId,
        { taxDate, direction: "PURCHASES", lines: coded.map(({ lineId, amountMinor, taxCodeId }) => ({ lineId, amountMinor, taxCodeId })) },
        tx
      )
      if (!calc.ok) return failWith(Err.PURCHASE_ORDER_TAX_REJECTED)
      for (const r of calc.lines) {
        const c = coded.find((x) => x.lineId === r.lineId)!
        const base: LineAmounts = amounts[c.index]!
        // Inclusive codes lower the net; the stored subtotal stays gross of discount minus the net it implies.
        const amount: LineAmounts = { gross: r.netMinor + base.discount, discount: base.discount, net: r.netMinor, tax: r.taxMinor, total: r.grossMinor }
        amounts[c.index] = amount
        const l = lines[c.index]!
        l.lineNetAmount = Number(amount.net)
        l.taxAmount = Number(amount.tax)
        l.lineTotalAmount = Number(amount.total)
        l.taxRateVersionId = r.rateVersionId
        withheld += r.withheldMinor
        if (amount.total > BigInt(PURCHASE_ORDER_MAX_MINOR_AMOUNT)) return failWith(Err.PURCHASE_ORDER_AMOUNT_OUT_OF_RANGE)
      }
    }
    const sum = sumLineAmounts(amounts)
    if (sum.subtotal > BigInt(PURCHASE_ORDER_MAX_MINOR_AMOUNT) || sum.total > BigInt(PURCHASE_ORDER_MAX_MINOR_AMOUNT)) return failWith(Err.PURCHASE_ORDER_AMOUNT_OUT_OF_RANGE)
    return ok({ data: { lines, subtotal: sum.subtotal, discount: sum.discount, tax: sum.tax, total: sum.total, withheld } })
  }

  const resolvePaymentTerm = async (
    orgId: string,
    paymentTermId: string | null | undefined,
    tx?: Tx
  ): Promise<Result<PaymentTermRef | null, Code>> => {
    if (!paymentTermId) return ok({ data: await deps.paymentTerms.getDefault(orgId) })
    const term = await deps.paymentTerms.get(orgId, paymentTermId, tx)
    if (!term) return failWith(Err.PURCHASE_ORDER_PAYMENT_TERM_NOT_FOUND)
    if (!term.isActive) return failWith(Err.PURCHASE_ORDER_PAYMENT_TERM_INACTIVE)
    return ok({ data: term })
  }

  const termSnapshot = (t: PaymentTermRef | null) => ({
    paymentTermId: t?.id ?? null,
    paymentTermNameSnapshot: t?.name ?? null,
    paymentTermMethodSnapshot: t?.method ?? null,
    paymentTermDaysSnapshot: t?.days ?? null,
  })

  const assertSupplier = async (orgId: string, partyId: string, tx?: Tx) => {
    const r = await deps.suppliers.assertActiveVendor(orgId, partyId, tx)
    return r.ok ? null : failWith(SUPPLIER_ERRORS[r.reason])
  }

  return {
    async numberPreview(actorId: string, orgId: string): Promise<Result<PurchaseOrderNumberPreviewDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const settings = await deps.orgSettings.get(orgId)
      const next = (await repo.maxNumberSuffix(orgId)) + 1
      return ok({
        data: {
          number: formatPurchaseOrderNumber(next),
          today: todayIn(settings?.timezone ?? "UTC"),
          currency: settings?.currency ?? "USD",
        },
      })
    },

    async list(
      actorId: string,
      orgId: string,
      query: PurchaseOrderOffsetListQuery
    ): Promise<Result<PurchaseOrderOffsetListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const { rows, total } = await repo.list(orgId, query)
      return ok({ data: { items: rows.map(toListItemDto), page: query.page, pageSize: query.pageSize, total } })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<PurchaseOrderDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      return loadDto(orgId, id)
    },

    async create(
      actorId: string,
      orgId: string,
      input: CreatePurchaseOrderInput
    ): Promise<Result<PurchaseOrderDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()
      if (input.lines.length === 0) return failWith(Err.PURCHASE_ORDER_NO_LINES)

      const supplierFailure = await assertSupplier(orgId, input.partyId)
      if (supplierFailure) return supplierFailure
      const term = await resolvePaymentTerm(orgId, input.paymentTermId)
      if (!term.success) return term
      const built = await buildLines(orgId, input.warehouseId, input.lines, input.orderDate)
      if (!built.success) return built
      const settings = await deps.orgSettings.get(orgId)
      if (!settings) return failWith(Err.PURCHASE_ORDER_CURRENCY_MISMATCH)

      const { lines, subtotal, discount, tax, total, withheld } = built.data
      // The document and its quota unit are written in one transaction, so a refused or failed
      // create never consumes quota (DOCUMENT-QUOTAS.md, rule 8).
      class QuotaRefused extends Error {}
      const insertWithQuota = async (t: Tx | undefined): Promise<string | null> => {
        let id: string | null = null
        for (let attempt = 0; attempt < 5 && !id; attempt++) {
          const number = formatPurchaseOrderNumber((await repo.maxNumberSuffix(orgId, t)) + 1)
          const inserted = await repo.insertAggregate(
            orgId,
            {
              number,
              partyId: input.partyId,
              orderDate: input.orderDate,
              expectedDeliveryDate: input.expectedDeliveryDate ?? null,
              ...termSnapshot(term.data),
              currency: settings.currency,
              warehouseId: input.warehouseId ?? null,
              supplierReference: input.supplierReference ?? null,
              notes: input.notes ?? null,
              status: "DRAFT",
              subtotalAmount: Number(subtotal),
              discountAmount: Number(discount),
              taxAmount: Number(tax),
              totalAmount: Number(total),
              withheldAmount: Number(withheld),
              taxDate: input.orderDate,
              createdBy: actorId,
            },
            lines,
            t
          )
          if (inserted.ok) id = inserted.row.id
        }
        if (id && deps.quota && t) {
          const q = await deps.quota.consume(t, { orgId, documentId: id })
          if (!q.ok) throw new QuotaRefused()
        }
        return id
      }
      let created: string | null
      try {
        created = deps.quota
          ? await repo.transaction((t) => insertWithQuota(t))
          : await insertWithQuota(undefined)
      } catch (err) {
        if (err instanceof QuotaRefused) return failWith(Err.PURCHASE_ORDER_LIMIT_REACHED)
        throw err
      }
      if (!created) return failWith(Err.PURCHASE_ORDER_NUMBER_TAKEN)

      await audit(orgId, actorId, PURCHASE_ORDER_AUDIT_EVENTS.CREATED, created)
      return loadDto(orgId, created)
    },

    async update(
      actorId: string,
      orgId: string,
      id: string,
      input: UpdatePurchaseOrderInput
    ): Promise<Result<PurchaseOrderDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.PURCHASE_ORDER_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.PURCHASE_ORDER_NOT_EDITABLE)

      const partyId = input.partyId ?? current.row.partyId
      if (input.partyId) {
        const f = await assertSupplier(orgId, partyId)
        if (f) return f
      }
      const header: Parameters<typeof repo.updateHeader>[2] = {}
      if (input.partyId) header.partyId = input.partyId
      if (input.orderDate) header.orderDate = input.orderDate
      if (input.expectedDeliveryDate !== undefined) header.expectedDeliveryDate = input.expectedDeliveryDate
      if (input.supplierReference !== undefined) header.supplierReference = input.supplierReference
      if (input.notes !== undefined) header.notes = input.notes
      if (input.warehouseId !== undefined) header.warehouseId = input.warehouseId
      if (input.paymentTermId !== undefined) {
        const term = await resolvePaymentTerm(orgId, input.paymentTermId)
        if (!term.success) return term
        Object.assign(header, termSnapshot(term.data))
      }

      let newLines: NewLine[] | null = null
      if (input.lines) {
        const warehouseId = input.warehouseId === undefined ? current.row.warehouseId : input.warehouseId
        const built = await buildLines(orgId, warehouseId, input.lines, input.orderDate ?? current.row.orderDate)
        if (!built.success) return built
        newLines = built.data.lines
        header.subtotalAmount = Number(built.data.subtotal)
        header.discountAmount = Number(built.data.discount)
        header.taxAmount = Number(built.data.tax)
        header.totalAmount = Number(built.data.total)
        header.withheldAmount = Number(built.data.withheld)
        header.taxDate = input.orderDate ?? current.row.orderDate
      }

      await repo.transaction(async (tx) => {
        if (Object.keys(header).length > 0) await repo.updateHeader(orgId, id, header, tx)
        if (newLines) await repo.replaceLines(orgId, id, newLines, tx)
      })
      await audit(orgId, actorId, PURCHASE_ORDER_AUDIT_EVENTS.UPDATED, id)
      return loadDto(orgId, id)
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.PURCHASE_ORDER_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.PURCHASE_ORDER_NOT_DELETABLE)
      await repo.deleteById(orgId, id)
      await audit(orgId, actorId, PURCHASE_ORDER_AUDIT_EVENTS.DELETED, id)
      return ok({ data: { id } })
    },

    async confirm(actorId: string, orgId: string, id: string): Promise<Result<PurchaseOrderDto, Code>> {
      if (!(await can(actorId, P.CONFIRM, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.PURCHASE_ORDER_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(statusError(current.row.status))
      if (current.lines.length === 0) return failWith(Err.PURCHASE_ORDER_NO_LINES)

      // Re-validate: the supplier, term, items and locations may have changed since the draft was saved.
      const supplierFailure = await assertSupplier(orgId, current.row.partyId)
      if (supplierFailure) return supplierFailure
      const term = await resolvePaymentTerm(orgId, current.row.paymentTermId)
      if (!term.success) return term
      for (const line of current.lines) {
        const loc = await deps.locations.validate(orgId, line.warehouseId, line.locationId)
        if (!loc.ok) return failWith(LOCATION_ERRORS[loc.reason])
        const unit = await deps.items.resolve(orgId, line.itemId, line.unitId)
        if (!unit.ok) return failWith(ITEM_ERRORS[unit.reason])
      }

      const deltas: InboundDelta[] = current.lines.map((l) => ({
        itemId: l.itemId,
        warehouseId: l.warehouseId,
        locationId: l.locationId,
        onOrderDelta: l.orderedBaseQty,
      }))
      try {
        await repo.transaction(async (tx) => {
          // Tax module: re-stamp coded lines at the order date and write the immutable snapshot (T5, T12).
          let taxPatch: Parameters<typeof repo.updateHeader>[2] = {}
          const codedLines = current.lines.filter((l) => l.taxCodeId)
          if (codedLines.length > 0) {
            if (!deps.tax) throw new TaxRefused()
            const calc = await deps.tax.calculate(
              orgId,
              {
                taxDate: current.row.orderDate,
                direction: "PURCHASES",
                lines: codedLines.map((l) => ({
                  lineId: l.id,
                  amountMinor: (() => {
                    const a = computeLineAmounts(l.orderedQty, String(l.unitPrice), String(l.discountAmount))
                    return a.gross - a.discount
                  })(),
                  taxCodeId: l.taxCodeId!,
                })),
              },
              tx
            )
            if (!calc.ok) throw new TaxRefused()
            const written = await deps.tax.writeSnapshot(orgId, id, calc.snapshot, tx)
            if (!written.ok) throw new TaxRefused()
            let withheld = 0n
            let tax = BigInt(current.row.taxAmount)
            let total = BigInt(current.row.totalAmount)
            for (const r of calc.lines) {
              const l = codedLines.find((x) => x.id === r.lineId)!
              tax += r.taxMinor - BigInt(l.taxAmount)
              total += r.grossMinor - BigInt(l.lineTotalAmount)
              await repo.setLineTax(
                orgId,
                l.id,
                { lineNetAmount: Number(r.netMinor), taxAmount: Number(r.taxMinor), lineTotalAmount: Number(r.grossMinor), taxRateVersionId: r.rateVersionId },
                tx
              )
              withheld += r.withheldMinor
            }
            taxPatch = {
              taxAmount: Number(tax),
              totalAmount: Number(total),
              subtotalAmount: Number(total - tax) + current.row.discountAmount,
              withheldAmount: Number(withheld),
              taxDate: current.row.orderDate,
            }
          }
          await repo.updateHeader(
            orgId,
            id,
            { status: "CONFIRMED", confirmedAt: new Date(), confirmedBy: actorId, ...termSnapshot(term.data), ...taxPatch },
            tx
          )
          await deps.projection.applyInboundDeltas(orgId, deltas, tx)
        })
      } catch (err) {
        if (err instanceof TaxRefused) return failWith(Err.PURCHASE_ORDER_TAX_REJECTED)
        throw err
      }
      await audit(orgId, actorId, PURCHASE_ORDER_AUDIT_EVENTS.CONFIRMED, id)
      return loadDto(orgId, id)
    },

    async close(
      actorId: string,
      orgId: string,
      id: string,
      input: ClosePurchaseOrderInput
    ): Promise<Result<PurchaseOrderDto, Code>> {
      if (!(await can(actorId, P.CLOSE, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.PURCHASE_ORDER_NOT_FOUND)
      const { status } = current.row
      if (status === "CLOSED") return failWith(Err.PURCHASE_ORDER_ALREADY_CLOSED)
      if (status === "CANCELLED") return failWith(Err.PURCHASE_ORDER_ALREADY_CANCELLED)
      if (status === "DRAFT" || status === "RECEIVED") return failWith(Err.PURCHASE_ORDER_NOT_OPEN)

      // Release what was never shipped: it stops counting as on order.
      const releases = current.lines
        .map((l) => ({ line: l, qty: unshippedBaseQty(l) }))
        .filter((r) => isPositiveQty(r.qty))
      await repo.transaction(async (tx) => {
        for (const { line, qty } of releases) {
          await repo.setLineCancelled(orgId, line.id, addQty(line.cancelledBaseQty, qty), tx)
        }
        await deps.projection.applyInboundDeltas(
          orgId,
          releases.map(({ line, qty }) => ({
            itemId: line.itemId,
            warehouseId: line.warehouseId,
            locationId: line.locationId,
            onOrderDelta: subQty("0", qty),
          })),
          tx
        )
        await repo.updateHeader(
          orgId,
          id,
          { status: "CLOSED", closeReason: input.reason, closedAt: new Date(), closedBy: actorId },
          tx
        )
      })
      await audit(orgId, actorId, PURCHASE_ORDER_AUDIT_EVENTS.CLOSED, id, { reason: input.reason })
      return loadDto(orgId, id)
    },

    async cancel(
      actorId: string,
      orgId: string,
      id: string,
      input: CancelPurchaseOrderInput
    ): Promise<Result<PurchaseOrderDto, Code>> {
      if (!(await can(actorId, P.CANCEL, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.PURCHASE_ORDER_NOT_FOUND)
      const { status } = current.row
      if (status === "CLOSED") return failWith(Err.PURCHASE_ORDER_ALREADY_CLOSED)
      if (status === "CANCELLED") return failWith(Err.PURCHASE_ORDER_ALREADY_CANCELLED)

      if (status !== "DRAFT") {
        const active = current.lines.some((l) => isPositiveQty(l.shippedBaseQty) || isPositiveQty(l.receivedBaseQty))
        if (active || (await repo.hasShipments(orgId, id))) return failWith(Err.PURCHASE_ORDER_HAS_FULFILLMENT)
      }

      // Computed before any write so the release always uses the counters this request read.
      const releases: InboundDelta[] =
        status === "DRAFT"
          ? []
          : current.lines
              .filter((l) => isPositiveQty(subQty(l.orderedBaseQty, l.cancelledBaseQty)))
              .map((l) => ({
                itemId: l.itemId,
                warehouseId: l.warehouseId,
                locationId: l.locationId,
                onOrderDelta: subQty("0", subQty(l.orderedBaseQty, l.cancelledBaseQty)),
              }))

      await repo.transaction(async (tx) => {
        if (status !== "DRAFT") {
          for (const l of current.lines) await repo.setLineCancelled(orgId, l.id, l.orderedBaseQty, tx)
          await deps.projection.applyInboundDeltas(orgId, releases, tx)
        }
        await repo.updateHeader(
          orgId,
          id,
          { status: "CANCELLED", cancelledAt: new Date(), cancelledBy: actorId, closeReason: input.reason ?? null },
          tx
        )
      })
      await audit(orgId, actorId, PURCHASE_ORDER_AUDIT_EVENTS.CANCELLED, id, { reason: input.reason ?? null })
      return loadDto(orgId, id)
    },
  }
}

export type PurchaseOrderService = ReturnType<typeof createPurchaseOrderService>
