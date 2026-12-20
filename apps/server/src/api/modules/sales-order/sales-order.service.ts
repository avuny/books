import {
  SALES_ORDER_AUDIT_EVENTS,
  SALES_ORDER_DEFAULT_RESERVATION_POLICY,
  SALES_ORDER_RESERVATION_SOURCE_TYPE,
  SALES_ORDER_MAX_MINOR_AMOUNT,
  SALES_ORDER_NUMBER_PAD,
  SALES_ORDER_NUMBER_PREFIX,
  SalesOrderErrorCode as Err,
  RoleErrorCode,
  computeLineAmounts,
  isPositiveQty,
  mulQty,
  salesOrderTranslationsEn,
  subQty,
  sumLineAmounts,
  openToDeliverBaseQty,
  type ConfirmSalesOrderInput,
  type ActivityLogAction,
  type CancelSalesOrderInput,
  type CloseSalesOrderInput,
  type CreateSalesOrderInput,
  type SalesOrderDto,
  type SalesOrderLineInput,
  type SalesOrderNumberPreviewDto,
  type SalesOrderOffsetListQuery,
  type SalesOrderOffsetListResponse,
  type UpdateSalesOrderInput,
  type PermissionKey,
} from "@avuny/contracts"

type LineAmounts = ReturnType<typeof computeLineAmounts>
import type { Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { toListItemDto, toSalesOrderDto } from "./sales-order.mapper.js"
import { SALES_ORDER_PERMISSIONS as P } from "./sales-order.permissions.js"
import { itemUnitKey, locationKey } from "./sales-order.types.js"
import type {
  Code,
  NewLine,
  PaymentTermRef,
  SalesOrderServiceDeps,
} from "./sales-order.types.js"

const message = (code: Err) => salesOrderTranslationsEn.errors[code]
const failWith = (code: Err) => fail({ error: code, msg: message(code) })

export const formatSalesOrderNumber = (seq: number) =>
  `${SALES_ORDER_NUMBER_PREFIX}${String(seq).padStart(SALES_ORDER_NUMBER_PAD, "0")}`

const LOCATION_ERRORS = {
  warehouse_not_found: Err.SALES_ORDER_WAREHOUSE_NOT_FOUND,
  warehouse_not_physical: Err.SALES_ORDER_WAREHOUSE_NOT_PHYSICAL,
  location_not_found: Err.SALES_ORDER_LOCATION_NOT_FOUND,
  location_not_in_warehouse: Err.SALES_ORDER_LOCATION_NOT_IN_WAREHOUSE,
  location_not_stockable: Err.SALES_ORDER_LOCATION_NOT_STOCKABLE,
  location_blocked: Err.SALES_ORDER_LOCATION_BLOCKED,
} as const

const ITEM_ERRORS = {
  item_not_found: Err.SALES_ORDER_ITEM_NOT_FOUND,
  item_inactive: Err.SALES_ORDER_ITEM_INACTIVE,
  item_not_stocked: Err.SALES_ORDER_ITEM_NOT_STOCKED,
  unit_not_in_collection: Err.SALES_ORDER_UNIT_NOT_IN_COLLECTION,
} as const

const CUSTOMER_ERRORS = {
  party_not_found: Err.SALES_ORDER_PARTY_NOT_FOUND,
  party_not_customer: Err.SALES_ORDER_PARTY_NOT_CUSTOMER,
  party_inactive: Err.SALES_ORDER_PARTY_INACTIVE,
} as const

/** Thrown inside the confirm transaction so a refused tax calculation rolls the reservation back too. */
class TaxRefused extends Error {}
const runConfirm = async <T>(fn: () => Promise<T>): Promise<T | "tax"> => {
  try {
    return await fn()
  } catch (err) {
    if (err instanceof TaxRefused) return "tax"
    throw err
  }
}

const todayIn = (timezone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date())

export function createSalesOrderService(deps: SalesOrderServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: (typeof P)[keyof typeof P], orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  /**
   * Names the permission that was refused (#1855). A cashier's quick sale fails deep inside a step, and the caller
   * only ever saw ROLE_PERMISSION_DENIED; the action is known here, so it goes in the message the POS route surfaces.
   */
  const forbidden = (action: PermissionKey) =>
    fail({
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
      msg: `You do not have permission to perform this action (missing ${action})`,
    })

  const audit = (orgId: string, actorId: string, action: string, resourceId: string, metadata?: Record<string, unknown>) =>
    deps.activityLog.record({ orgId, actorId, action: action as ActivityLogAction, resourceId, metadata })

  const loadDto = async (orgId: string, id: string, tx?: Tx): Promise<Result<SalesOrderDto, Code>> => {
    const detail = await repo.findDetail(orgId, id, tx)
    if (!detail) return failWith(Err.SALES_ORDER_NOT_FOUND)
    return ok({ data: toSalesOrderDto(detail.row, detail.lines) })
  }

  const statusError = (status: string): Err =>
    status === "CANCELLED"
      ? Err.SALES_ORDER_ALREADY_CANCELLED
      : status === "CLOSED"
        ? Err.SALES_ORDER_ALREADY_CLOSED
        : Err.SALES_ORDER_ALREADY_CONFIRMED

  /** Validates every line against the catalog and warehouse rules and computes stored amounts. */
  const buildLines = async (
    orgId: string,
    headerWarehouseId: string | null | undefined,
    inputs: readonly SalesOrderLineInput[],
    taxDate: string,
    tx?: Tx
  ): Promise<Result<{ lines: NewLine[]; subtotal: bigint; discount: bigint; tax: bigint; total: bigint; withheld: bigint }, Code>> => {
    const lines: NewLine[] = []
    // The classifier answers per line (#1396): it reads the item's tax class and its category's, so a line
    // that is unmapped while the organization is configured is refused here instead of being written as an
    // untaxed line. A line's own taxability is taxCodeId plus taxRateBps; this column is not a statement
    // about it.
    //
    // Asked once for the whole document (#1573): the rules and the "has any active tax code" answer are read
    // per document and the classes for every item in one query, so this adds no round trips per line.
    const lineTaxByItem = await deps.taxClassification.resolveLines(
      orgId,
      taxDate,
      inputs.map((l) => l.itemId)
    )
    const amounts: LineAmounts[] = []
    const coded: { index: number; lineId: string; amountMinor: bigint; taxCodeId: string }[] = []
    // One round trip per port for the whole document instead of two per line (#1573): the order step of a
    // quick sale was costing about six subrequests per line, which is what capped a basket at two lines.
    const warehouseOf = (input: SalesOrderLineInput) => input.warehouseId ?? headerWarehouseId ?? null
    const locationAnswers = await deps.locations.validateMany(
      orgId,
      inputs.flatMap((input) => {
        const warehouseId = warehouseOf(input)
        return warehouseId ? [{ warehouseId, locationId: input.locationId }] : []
      }),
      tx
    )
    const itemAnswers = await deps.items.resolveMany(
      orgId,
      inputs.map((input) => ({ itemId: input.itemId, unitId: input.unitId })),
      tx
    )
    for (const [i, input] of inputs.entries()) {
      const warehouseId = warehouseOf(input)
      if (!warehouseId) return failWith(Err.SALES_ORDER_WAREHOUSE_REQUIRED)

      const loc = locationAnswers.get(locationKey(warehouseId, input.locationId)) ?? {
        ok: false as const,
        reason: "location_not_found" as const,
      }
      if (!loc.ok) return failWith(LOCATION_ERRORS[loc.reason])

      const unit = itemAnswers.get(itemUnitKey(input.itemId, input.unitId)) ?? {
        ok: false as const,
        reason: "item_not_found" as const,
      }
      if (!unit.ok) return failWith(ITEM_ERRORS[unit.reason])

      const lineTax = lineTaxByItem.get(input.itemId)
      // The port answers for every item it was given; if it ever does not, refuse the order with the tax
      // refusal rather than let a missing entry become a 500 out of create.
      if (lineTax === undefined) return failWith(Err.SALES_ORDER_TAX_REJECTED)
      if (lineTax.kind === "INVALID") return failWith(lineTax.code)
      const documentTaxStatus =
        lineTax.kind === "TAXED" ? "TAX_RESOLVED" : "TAX_NOT_CONFIGURED"

      const discountRateBps = input.discountRateBps ?? 0
      const taxRateBps = input.taxRateBps ?? 0
      // A line carries a tax code or a legacy rate, never both (tax module M1).
      if (input.taxCodeId && taxRateBps > 0) return failWith(Err.SALES_ORDER_TAX_CONFLICT)
      if (input.taxCodeId && !deps.tax) return failWith(Err.SALES_ORDER_TAX_REJECTED)
      if (discountRateBps > 0 && BigInt(input.discountAmount ?? "0") > 0n) {
        return failWith(Err.SALES_ORDER_DISCOUNT_CONFLICT)
      }
      const amount = computeLineAmounts(input.orderedQty, input.unitPrice, input.discountAmount ?? "0", {
        discountRateBps,
        taxRateBps,
      })
      if (amount.discount > amount.gross) return failWith(Err.SALES_ORDER_DISCOUNT_EXCEEDS_LINE)
      const max = BigInt(SALES_ORDER_MAX_MINOR_AMOUNT)
      if (amount.gross > max || amount.total > max) return failWith(Err.SALES_ORDER_AMOUNT_OUT_OF_RANGE)
      amounts.push(amount)
      if (input.taxCodeId) {
        coded.push({ index: i, lineId: String(i + 1), amountMinor: amount.gross - amount.discount, taxCodeId: input.taxCodeId })
      }

      lines.push({
        documentTaxStatus,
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
        requestedDeliveryDate: input.requestedDeliveryDate ?? null,
        notes: input.notes ?? null,
      })
    }
    let withheld = 0n
    if (coded.length > 0 && deps.tax) {
      const calc = await deps.tax.calculate(
        orgId,
        { taxDate, direction: "SALES", lines: coded.map(({ lineId, amountMinor, taxCodeId }) => ({ lineId, amountMinor, taxCodeId })) },
        tx
      )
      if (!calc.ok) return failWith(Err.SALES_ORDER_TAX_REJECTED)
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
        if (amount.total > BigInt(SALES_ORDER_MAX_MINOR_AMOUNT)) return failWith(Err.SALES_ORDER_AMOUNT_OUT_OF_RANGE)
      }
    }
    const sum = sumLineAmounts(amounts)
    if (sum.subtotal > BigInt(SALES_ORDER_MAX_MINOR_AMOUNT) || sum.total > BigInt(SALES_ORDER_MAX_MINOR_AMOUNT)) return failWith(Err.SALES_ORDER_AMOUNT_OUT_OF_RANGE)
    return ok({ data: { lines, subtotal: sum.subtotal, discount: sum.discount, tax: sum.tax, total: sum.total, withheld } })
  }

  const resolvePaymentTerm = async (
    orgId: string,
    paymentTermId: string | null | undefined,
    tx?: Tx
  ): Promise<Result<PaymentTermRef | null, Code>> => {
    if (!paymentTermId) return ok({ data: await deps.paymentTerms.getDefault(orgId) })
    const term = await deps.paymentTerms.get(orgId, paymentTermId, tx)
    if (!term) return failWith(Err.SALES_ORDER_PAYMENT_TERM_NOT_FOUND)
    if (!term.isActive) return failWith(Err.SALES_ORDER_PAYMENT_TERM_INACTIVE)
    return ok({ data: term })
  }

  const termSnapshot = (t: PaymentTermRef | null) => ({
    paymentTermId: t?.id ?? null,
    paymentTermNameSnapshot: t?.name ?? null,
    paymentTermMethodSnapshot: t?.method ?? null,
    paymentTermDaysSnapshot: t?.days ?? null,
  })

  const assertCustomer = async (orgId: string, partyId: string, tx?: Tx) => {
    const r = await deps.customers.assertActiveCustomer(orgId, partyId, tx)
    return r.ok ? null : failWith(CUSTOMER_ERRORS[r.reason])
  }

  return {
    async numberPreview(actorId: string, orgId: string): Promise<Result<SalesOrderNumberPreviewDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden(P.READ)
      const settings = await deps.orgSettings.get(orgId)
      const next = (await repo.maxNumberSuffix(orgId)) + 1
      return ok({
        data: {
          number: formatSalesOrderNumber(next),
          today: todayIn(settings?.timezone ?? "UTC"),
          currency: settings?.currency ?? "USD",
        },
      })
    },

    async list(
      actorId: string,
      orgId: string,
      query: SalesOrderOffsetListQuery
    ): Promise<Result<SalesOrderOffsetListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden(P.READ)
      const { rows, total } = await repo.list(orgId, query)
      return ok({ data: { items: rows.map(toListItemDto), page: query.page, pageSize: query.pageSize, total } })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<SalesOrderDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden(P.READ)
      return loadDto(orgId, id)
    },

    /**
     * Create a DRAFT sales order. `opts.tx` (Phase 2, offline sync):
     * when the caller supplies a transaction, every read and the
     * insert run inside it and this method does NOT audit (the
     * caller owns the transaction and the audit trail) — that is
     * what lets the sync service commit the order, the idempotency
     * claim and the change_log write atomically, closing the crash
     * window that could double-create an order on retry. Without
     * `opts.tx` the behaviour is exactly as before: reads and the
     * insert run on the pool connection and the creation is audited
     * here. The number-retry loop is safe inside a supplied tx:
     * insertAggregate catches the unique-number violation and
     * returns `number_taken` instead of throwing.
     */
    async create(
      actorId: string,
      orgId: string,
      input: CreateSalesOrderInput,
      opts?: { tx?: Tx; skipQuota?: boolean; id?: string }
    ): Promise<Result<SalesOrderDto, Code>> {
      const tx = opts?.tx
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden(P.CREATE)
      if (input.lines.length === 0) return failWith(Err.SALES_ORDER_NO_LINES)

      const customerFailure = await assertCustomer(orgId, input.partyId, tx)
      if (customerFailure) return customerFailure
      const term = await resolvePaymentTerm(orgId, input.paymentTermId, tx)
      if (!term.success) return term
      const built = await buildLines(orgId, input.warehouseId, input.lines, input.orderDate, tx)
      if (!built.success) return built
      const settings = await deps.orgSettings.get(orgId)
      if (!settings) return failWith(Err.SALES_ORDER_CURRENCY_MISMATCH)

      const { lines, subtotal, discount, tax, total, withheld } = built.data
      // The document and its quota unit are written in one transaction, so a refused or failed
      // create never consumes quota (DOCUMENT-QUOTAS.md, rule 8). A caller-supplied tx is reused.
      class QuotaRefused extends Error {}
      const insertWithQuota = async (t: Tx | undefined): Promise<string | null> => {
        let id: string | null = null
        for (let attempt = 0; attempt < 5 && !id; attempt++) {
          const number = formatSalesOrderNumber((await repo.maxNumberSuffix(orgId, t)) + 1)
          const inserted = await repo.insertAggregate(
            orgId,
            {
              // A quick sale derives the document id from the sale and the step, so a retry that lost the
              // recording adopts this row instead of posting a second one (#1549 review). Absent for every
              // other caller, and then the column default mints the id exactly as before.
              ...(opts?.id ? { id: opts.id } : {}),
              number,
              partyId: input.partyId,
              orderDate: input.orderDate,
              requestedDeliveryDate: input.requestedDeliveryDate ?? null,
              ...termSnapshot(term.data),
              currency: settings.currency,
              warehouseId: input.warehouseId ?? null,
              customerReference: input.customerReference ?? null,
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
        if (id && deps.quota && t && !opts?.skipQuota) {
          const q = await deps.quota.consume(t, { orgId, documentId: id })
          if (!q.ok) throw new QuotaRefused()
        }
        return id
      }
      let created: string | null
      try {
        // A supplied tx gets a savepoint, so a refusal undoes only this document, not the caller's work.
        created = tx
          ? await tx.transaction((sp) => insertWithQuota(sp as Tx))
          : deps.quota && !opts?.skipQuota
            ? await repo.transaction((t) => insertWithQuota(t))
            : await insertWithQuota(undefined)
      } catch (err) {
        if (err instanceof QuotaRefused) return failWith(Err.SALES_ORDER_LIMIT_REACHED)
        throw err
      }
      if (!created) return failWith(Err.SALES_ORDER_NUMBER_TAKEN)

      // With a supplied tx the caller audits (its transaction is
      // still open — this audit would otherwise land outside it).
      if (!tx) await audit(orgId, actorId, SALES_ORDER_AUDIT_EVENTS.CREATED, created)
      return loadDto(orgId, created, tx)
    },

    async update(
      actorId: string,
      orgId: string,
      id: string,
      input: UpdateSalesOrderInput
    ): Promise<Result<SalesOrderDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden(P.UPDATE)
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.SALES_ORDER_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.SALES_ORDER_NOT_EDITABLE)

      const partyId = input.partyId ?? current.row.partyId
      if (input.partyId) {
        const f = await assertCustomer(orgId, partyId)
        if (f) return f
      }
      const header: Parameters<typeof repo.updateHeader>[2] = {}
      if (input.partyId) header.partyId = input.partyId
      if (input.orderDate) header.orderDate = input.orderDate
      if (input.requestedDeliveryDate !== undefined) header.requestedDeliveryDate = input.requestedDeliveryDate
      if (input.customerReference !== undefined) header.customerReference = input.customerReference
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
      await audit(orgId, actorId, SALES_ORDER_AUDIT_EVENTS.UPDATED, id)
      return loadDto(orgId, id)
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden(P.DELETE)
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.SALES_ORDER_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.SALES_ORDER_NOT_DELETABLE)
      await repo.deleteById(orgId, id)
      await audit(orgId, actorId, SALES_ORDER_AUDIT_EVENTS.DELETED, id)
      return ok({ data: { id } })
    },

    async confirm(
      actorId: string,
      orgId: string,
      id: string,
      input: ConfirmSalesOrderInput = { policy: SALES_ORDER_DEFAULT_RESERVATION_POLICY }
    ): Promise<Result<SalesOrderDto, Code>> {
      if (!(await can(actorId, P.CONFIRM, orgId))) return forbidden(P.CONFIRM)
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.SALES_ORDER_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(statusError(current.row.status))
      if (current.lines.length === 0) return failWith(Err.SALES_ORDER_NO_LINES)

      // Re-validate: the customer, term, items and locations may have changed since the draft was saved.
      const customerFailure = await assertCustomer(orgId, current.row.partyId)
      if (customerFailure) return customerFailure
      const term = await resolvePaymentTerm(orgId, current.row.paymentTermId)
      if (!term.success) return term
      // Batched for the same reason as the draft build (#1573): a confirm used to cost two round trips
      // per line, and it runs inside the same request that created the document.
      const locationAnswers = await deps.locations.validateMany(
        orgId,
        current.lines.map((line) => ({ warehouseId: line.warehouseId, locationId: line.locationId }))
      )
      const itemAnswers = await deps.items.resolveMany(
        orgId,
        current.lines.map((line) => ({ itemId: line.itemId, unitId: line.unitId }))
      )
      for (const line of current.lines) {
        const loc = locationAnswers.get(locationKey(line.warehouseId, line.locationId)) ?? {
          ok: false as const,
          reason: "location_not_found" as const,
        }
        if (!loc.ok) return failWith(LOCATION_ERRORS[loc.reason])
        const unit = itemAnswers.get(itemUnitKey(line.itemId, line.unitId)) ?? {
          ok: false as const,
          reason: "item_not_found" as const,
        }
        if (!unit.ok) return failWith(ITEM_ERRORS[unit.reason])
      }
      const settings = await deps.orgSettings.get(orgId)
      const today = todayIn(settings?.timezone ?? "UTC")

      // One transaction: reserve stock, write the line counters, flip the status. Any failure rolls all back.
      const outcome = await runConfirm(() => repo.transaction(async (tx) => {
        const reserved = await deps.reservations.reserve(
          orgId,
          {
            sourceType: SALES_ORDER_RESERVATION_SOURCE_TYPE,
            sourceId: id,
            sourceRef: current.row.number,
            createdBy: actorId,
            policy: input.policy,
            today,
            lines: current.lines.map((l) => ({
              sourceLineId: l.id,
              itemId: l.itemId,
              warehouseId: l.warehouseId,
              locationId: l.locationId,
              needBaseQty: openToDeliverBaseQty(l),
            })),
          },
          tx
        )
        if (!reserved.ok) return reserved
        for (const r of reserved.lines) {
          await repo.setLineCounters(orgId, r.sourceLineId, { reservedBaseQty: r.reservedBaseQty }, tx)
        }
        // Tax module: re-stamp coded lines at the order date and write the immutable snapshot (T5, T12).
        let taxPatch: Parameters<typeof repo.updateHeader>[2] = {}
        const codedLines = current.lines.filter((l) => l.taxCodeId)
        if (codedLines.length > 0) {
          if (!deps.tax) throw new TaxRefused()
          const calc = await deps.tax.calculate(
            orgId,
            {
              taxDate: current.row.orderDate,
              direction: "SALES",
              lines: codedLines.map((l) => ({ lineId: l.id, amountMinor: (() => { const a = computeLineAmounts(l.orderedQty, String(l.unitPrice), String(l.discountAmount)); return a.gross - a.discount })(), taxCodeId: l.taxCodeId! })),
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
          taxPatch = { taxAmount: Number(tax), totalAmount: Number(total), subtotalAmount: Number(total - tax) + current.row.discountAmount, withheldAmount: Number(withheld), taxDate: current.row.orderDate }
        }
        await repo.updateHeader(
          orgId,
          id,
          { status: "CONFIRMED", confirmedAt: new Date(), confirmedBy: actorId, ...termSnapshot(term.data), ...taxPatch },
          tx
        )
        return reserved
      }))
      if (outcome === "tax") return failWith(Err.SALES_ORDER_TAX_REJECTED)
      if (!outcome.ok) return failWith(Err.SALES_ORDER_INSUFFICIENT_STOCK)
      await audit(orgId, actorId, SALES_ORDER_AUDIT_EVENTS.CONFIRMED, id, { policy: input.policy })
      return loadDto(orgId, id)
    },

    async close(
      actorId: string,
      orgId: string,
      id: string,
      input: CloseSalesOrderInput
    ): Promise<Result<SalesOrderDto, Code>> {
      if (!(await can(actorId, P.CLOSE, orgId))) return forbidden(P.CLOSE)
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.SALES_ORDER_NOT_FOUND)
      const { status } = current.row
      if (status === "CLOSED") return failWith(Err.SALES_ORDER_ALREADY_CLOSED)
      if (status === "CANCELLED") return failWith(Err.SALES_ORDER_ALREADY_CANCELLED)
      if (status === "DRAFT") return failWith(Err.SALES_ORDER_NOT_OPEN)

      // Close drops the remaining demand: the undelivered quantity is cancelled and its reservation released.
      await repo.transaction(async (tx) => {
        await deps.reservations.release(orgId, SALES_ORDER_RESERVATION_SOURCE_TYPE, id, tx)
        for (const l of current.lines) {
          const open = openToDeliverBaseQty(l)
          await repo.setLineCounters(
            orgId,
            l.id,
            {
              reservedBaseQty: "0",
              ...(isPositiveQty(open) ? { cancelledBaseQty: subQty(subQty(l.orderedBaseQty, l.deliveredBaseQty), "0") } : {}),
            },
            tx
          )
        }
        await repo.updateHeader(
          orgId,
          id,
          { status: "CLOSED", closeReason: input.reason, closedAt: new Date(), closedBy: actorId },
          tx
        )
      })
      await audit(orgId, actorId, SALES_ORDER_AUDIT_EVENTS.CLOSED, id, { reason: input.reason })
      return loadDto(orgId, id)
    },

    async cancel(
      actorId: string,
      orgId: string,
      id: string,
      input: CancelSalesOrderInput
    ): Promise<Result<SalesOrderDto, Code>> {
      if (!(await can(actorId, P.CANCEL, orgId))) return forbidden(P.CANCEL)
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.SALES_ORDER_NOT_FOUND)
      const { status } = current.row
      if (status === "CLOSED") return failWith(Err.SALES_ORDER_ALREADY_CLOSED)
      if (status === "CANCELLED") return failWith(Err.SALES_ORDER_ALREADY_CANCELLED)

      if (status !== "DRAFT") {
        const delivered = current.lines.some((l) => isPositiveQty(l.deliveredBaseQty))
        if (delivered || (await repo.hasDeliveries(orgId, id))) return failWith(Err.SALES_ORDER_HAS_FULFILLMENT)
      }

      await repo.transaction(async (tx) => {
        if (status !== "DRAFT") {
          await deps.reservations.release(orgId, SALES_ORDER_RESERVATION_SOURCE_TYPE, id, tx)
          for (const l of current.lines) {
            await repo.setLineCounters(orgId, l.id, { reservedBaseQty: "0", cancelledBaseQty: l.orderedBaseQty }, tx)
          }
        }
        await repo.updateHeader(
          orgId,
          id,
          { status: "CANCELLED", cancelledAt: new Date(), cancelledBy: actorId, closeReason: input.reason ?? null },
          tx
        )
      })
      await audit(orgId, actorId, SALES_ORDER_AUDIT_EVENTS.CANCELLED, id, { reason: input.reason ?? null })
      return loadDto(orgId, id)
    },
  }
}

export type SalesOrderService = ReturnType<typeof createSalesOrderService>

