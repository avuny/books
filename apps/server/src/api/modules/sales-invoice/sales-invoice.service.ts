import {
  RoleErrorCode,
  SALES_INVOICE_AUDIT_EVENTS,
  SALES_INVOICE_NUMBER_PAD,
  SALES_INVOICE_NUMBER_PREFIX,
  SALES_INVOICE_SOURCE_TYPE,
  SalesInvoiceErrorCode as Err,
  addQty,
  buildArAging,
  buildCustomerStatement,
  reconcileReceivable,
  cmpQty,
  computeDueDate,
  computeInvoiceLineTax,
  computeInvoiceTotals,
  computeLineAmounts,
  isPositiveQty,
  mulQty,
  prorateAmount,
  salesInvoiceTranslationsEn,
  subQty,
  type ActivityLogAction,
  type ArAgingResponse,
  type ArReconciliationResponse,
  type CustomerStatementResponse,
  type CreateSalesInvoiceFromDeliveryInput,
  type CreateSalesInvoiceInput,
  type CreateSalesReceiptInput,
  type InvoiceableDeliveryLineDto,
  type InvoiceableOrderLinesDto,
  type SalesReceiptDto,
  type ReverseSalesInvoiceInput,
  type SalesInvoiceDto,
  type SalesInvoiceLineInput,
  type SalesInvoiceListResponse,
  type UpdateSalesInvoiceInput,
  type PermissionKey,
} from "@avuny/contracts"
import type { Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { unitQtyFromBase } from "../unit-conversion/unit-conversion.rules.js"
import { toSalesInvoiceDto } from "./sales-invoice.mapper.js"
import { SALES_INVOICE_PERMISSIONS as P } from "./sales-invoice.permissions.js"
import type {
  Code,
  InvoiceableDeliveryLine,
  NewInvoiceLine,
  PaymentTermRef,
  SalesInvoiceListFilter,
  SalesInvoiceServiceDeps,
} from "./sales-invoice.types.js"

const message = (code: Err) => salesInvoiceTranslationsEn.errors[code]
const failWith = (code: Err) => fail({ error: code, msg: message(code) })

/** Thrown inside a posting transaction to roll everything back and report one code. */
type BuiltLines = { lines: NewInvoiceLine[]; withheld: bigint; snapshot: readonly Record<string, unknown>[] }

class PostingAbort extends Error {
  constructor(readonly code: Err) {
    super(code)
  }
}

export const formatSalesInvoiceNumber = (seq: number) =>
  `${SALES_INVOICE_NUMBER_PREFIX}${String(seq).padStart(SALES_INVOICE_NUMBER_PAD, "0")}`

const customerErrors = {
  party_not_found: Err.SALES_INVOICE_CUSTOMER_NOT_FOUND,
  party_not_customer: Err.SALES_INVOICE_CUSTOMER_NOT_CUSTOMER,
  party_inactive: Err.SALES_INVOICE_CUSTOMER_INACTIVE,
} as const

/** Delivered base quantity that no posted invoice has billed yet. */
const uninvoicedBaseQty = (r: InvoiceableDeliveryLine) => {
  const left = subQty(r.line.baseQuantity, r.invoicedBaseQty)
  return cmpQty(left, "0") > 0 ? left : "0"
}

export function createSalesInvoiceService(deps: SalesInvoiceServiceDeps) {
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

  const loadDto = async (orgId: string, id: string, tx?: Tx): Promise<Result<SalesInvoiceDto, Code>> => {
    const detail = await repo.findDetail(orgId, id, tx)
    if (!detail) return failWith(Err.SALES_INVOICE_NOT_FOUND)
    return ok({ data: toSalesInvoiceDto(detail.row, detail.lines) })
  }

  /** Resolves the payment term (given, else the organization default) and the due date. */
  const resolveTerms = async (
    orgId: string,
    invoiceDate: string,
    input: { paymentTermId?: string | null; dueDate?: string | null }
  ): Promise<Result<{ term: PaymentTermRef | null; dueDate: string }, Code>> => {
    let term: PaymentTermRef | null = null
    if (input.paymentTermId) {
      term = await deps.paymentTerms.get(orgId, input.paymentTermId)
      if (!term) return failWith(Err.SALES_INVOICE_PAYMENT_TERM_NOT_FOUND)
    } else if (!input.dueDate) {
      term = await deps.paymentTerms.getDefault(orgId)
    }
    const dueDate = input.dueDate ?? (term ? computeDueDate(invoiceDate, term) : invoiceDate)
    if (dueDate < invoiceDate) return failWith(Err.SALES_INVOICE_DUE_DATE_BEFORE_INVOICE)
    return ok({ data: { term, dueDate } })
  }

  /**
   * Validates invoice lines against their delivery lines and builds the rows. Shared by create, update and post.
   * Price, discount and tax rate come from the order line, pro-rated by the invoiced base quantity.
   */
  const buildLines = async (
    orgId: string,
    salesOrderId: string,
    inputs: readonly SalesInvoiceLineInput[],
    opts: { excludeInvoiceId?: string; lock?: boolean; taxDate: string },
    tx?: Tx
  ): Promise<Result<BuiltLines, Code>> => {
    if (inputs.length === 0) return failWith(Err.SALES_INVOICE_NO_LINES)
    const ids = inputs.map((i) => i.salesDeliveryLineId)
    if (new Set(ids).size !== ids.length) return failWith(Err.SALES_INVOICE_DUPLICATE_LINES)
    const rows = await repo.loadDeliveryLines(orgId, ids, opts, tx)
    const byId = new Map(rows.map((r) => [r.line.id, r]))
    const built: NewInvoiceLine[] = []
    const coded: { index: number; lineId: string; amountMinor: bigint; taxCodeId: string }[] = []
    for (const [i, input] of inputs.entries()) {
      const r = byId.get(input.salesDeliveryLineId)
      if (!r) return failWith(Err.SALES_INVOICE_LINE_NOT_FOUND)
      if (r.delivery.status !== "POSTED") return failWith(Err.SALES_INVOICE_DELIVERY_NOT_POSTED)
      if (r.delivery.salesOrderId !== salesOrderId) return failWith(Err.SALES_INVOICE_DELIVERY_ORDER_MISMATCH)
      if (!isPositiveQty(input.quantity)) return failWith(Err.SALES_INVOICE_QUANTITY_NOT_POSITIVE)
      const left = uninvoicedBaseQty(r)
      const multiplied = mulQty(input.quantity, r.line.baseUnitFactorSnapshot)
      if (cmpQty(multiplied, left) > 0) return failWith(Err.SALES_INVOICE_EXCEEDS_UNINVOICED)
      // #2066: the final remainder bills exactly. A remainder that does not divide evenly comes back
      // from the picker truncated (2 base at a factor of 3 is 0.666666, multiplying back to 1.999998),
      // so the exactness lives in baseQuantity: when the quantity is that truncated remainder, the
      // line carries the whole remainder and reaches fully invoiced. No tolerance, no variance line;
      // every other quantity keeps the multiplied figure and today's refusals.
      const isFinalRemainder =
        cmpQty(multiplied, left) < 0 &&
        cmpQty(input.quantity, unitQtyFromBase(left, r.line.baseUnitFactorSnapshot)) === 0
      const baseQty = isFinalRemainder ? left : multiplied
      const o = r.orderLine
      const net = prorateAmount(String(o.lineNetAmount), baseQty, o.orderedBaseQty)
      const discount = prorateAmount(String(o.discountAmount), baseQty, o.orderedBaseQty)
      const tax = computeInvoiceLineTax(String(net), o.taxRateBps)
      if (o.taxCodeId) {
        // The tax module prices the code line. The base is the order line's price basis (gross of any
        // included tax), pro-rated by the quantity this invoice bills.
        if (!deps.tax) return failWith(Err.SALES_INVOICE_TAX_REJECTED)
        const basis = computeLineAmounts(o.orderedQty, String(o.unitPrice), String(o.discountAmount))
        const amountMinor = prorateAmount(String(basis.gross - basis.discount), baseQty, o.orderedBaseQty)
        coded.push({ index: i, lineId: String(i + 1), amountMinor, taxCodeId: o.taxCodeId })
      }
      built.push({
        // Carried from the order line, never recomputed: the invoice says what the order said (#1390).
        documentTaxStatus: o.documentTaxStatus,
        taxCodeId: o.taxCodeId ?? null,
        taxRateVersionId: null,
        lineNo: i + 1,
        salesOrderLineId: o.id,
        salesDeliveryId: r.delivery.id,
        salesDeliveryLineId: r.line.id,
        itemId: r.line.itemId,
        unitId: r.line.unitId,
        description: input.description?.trim() || null,
        baseUnitFactorSnapshot: r.line.baseUnitFactorSnapshot,
        quantity: input.quantity,
        baseQuantity: baseQty,
        unitPrice: o.unitPrice,
        discountAmount: Number(discount),
        netAmount: Number(net),
        taxRateBps: o.taxRateBps,
        taxAmount: Number(tax),
        lineTotalAmount: Number(net + tax),
      })
    }
    let withheld = 0n
    let snapshot: readonly Record<string, unknown>[] = []
    if (coded.length > 0 && deps.tax) {
      const calc = await deps.tax.calculate(
        orgId,
        { taxDate: opts.taxDate, direction: "SALES", lines: coded.map(({ lineId, amountMinor, taxCodeId }) => ({ lineId, amountMinor, taxCodeId })) },
        tx
      )
      if (!calc.ok) return failWith(Err.SALES_INVOICE_TAX_REJECTED)
      snapshot = calc.snapshot
      for (const r of calc.lines) {
        const c = coded.find((x) => x.lineId === r.lineId)!
        const l = built[c.index]!
        l.netAmount = Number(r.netMinor)
        l.taxAmount = Number(r.taxMinor)
        l.lineTotalAmount = Number(r.grossMinor)
        l.taxRateVersionId = r.rateVersionId
        withheld += r.withheldMinor
      }
    }
    return ok({ data: { lines: built, withheld, snapshot } })
  }

  /** Header amounts. Code lines carry their own tax; legacy lines keep the rate-in-basis-points rounding. */
  const totalsOf = (lines: readonly NewInvoiceLine[], withheld = 0n) => {
    const legacy = lines.filter((l) => !l.taxCodeId)
    const t = computeInvoiceTotals(
      legacy.map((l) => ({ netMinor: String(l.netAmount), discountMinor: String(l.discountAmount), taxRateBps: l.taxRateBps ?? 0 }))
    )
    let subtotal = t.subtotal
    let discount = t.discount
    let tax = t.tax
    for (const l of lines.filter((x) => x.taxCodeId)) {
      subtotal += BigInt(l.netAmount ?? 0)
      discount += BigInt(l.discountAmount ?? 0)
      tax += BigInt(l.taxAmount ?? 0)
    }
    return {
      subtotalAmount: Number(subtotal),
      discountAmount: Number(discount),
      taxAmount: Number(tax),
      totalAmount: Number(subtotal + tax),
      withheldAmount: Number(withheld),
    }
  }

  class QuotaRefused extends Error {}
  type Opts = { skipQuota?: boolean; id?: string }

  /**
   * Inserts the invoice and, unless it is an internal one (POS sale), its quota unit in one transaction,
   * so a refused or failed create never consumes quota (DOCUMENT-QUOTAS.md, rule 8).
   */
  /**
   * Inserts the draft and, unless it is an internal one (POS sale), its quota unit in one transaction, so a
   * refused or failed create never consumes quota (DOCUMENT-QUOTAS.md, rule 8).
   *
   * A draft is created with no number (#2145): the number is taken when the invoice is issued, in `post`.
   * That is what makes the sequence a sequence - a draft that is deleted never held a number, so the next
   * invoice cannot inherit one, and the retry this used to need for a taken number goes with it.
   */
  const insertDraft = async (
    orgId: string,
    values: Omit<Parameters<typeof repo.insertAggregate>[1], "number">,
    lines: readonly NewInvoiceLine[],
    opts: Opts = {}
  ): Promise<Result<string, Code>> => {
    const attempt = async (t: Tx | undefined): Promise<string | null> => {
      const inserted = await repo.insertAggregate(
        orgId,
        { ...values, ...(opts.id ? { id: opts.id } : {}), number: null },
        lines,
        t
      )
      if (inserted.ok) {
        if (deps.quota && t && !opts.skipQuota) {
          const q = await deps.quota.consume(t, { orgId, documentId: inserted.row.id })
          if (!q.ok) throw new QuotaRefused()
        }
        return inserted.row.id
      }
      return null
    }
    try {
      const id = deps.quota && !opts.skipQuota ? await repo.transaction((t) => attempt(t)) : await attempt(undefined)
      return id ? ok({ data: id }) : failWith(Err.SALES_INVOICE_NUMBER_TAKEN)
    } catch (err) {
      if (err instanceof QuotaRefused) return failWith(Err.SALES_INVOICE_LIMIT_REACHED)
      throw err
    }
  }

  const createFor = async (
    actorId: string,
    orgId: string,
    salesOrderId: string,
    input: { invoiceDate: string; dueDate?: string | null; paymentTermId?: string | null; notes?: string | null },
    lineInputs: readonly SalesInvoiceLineInput[],
    opts: Opts = {}
  ): Promise<Result<SalesInvoiceDto, Code>> => {
    const order = await repo.findOrder(orgId, salesOrderId)
    if (!order) return failWith(Err.SALES_INVOICE_SALES_ORDER_NOT_FOUND)
    if (order.status === "CANCELLED" || order.status === "DRAFT") return failWith(Err.SALES_INVOICE_SALES_ORDER_CANCELLED)
    const customer = await deps.customers.assertActiveCustomer(orgId, order.partyId)
    if (!customer.ok) return failWith(customerErrors[customer.reason])
    const terms = await resolveTerms(orgId, input.invoiceDate, input)
    if (!terms.success) return terms
    const built = await buildLines(orgId, salesOrderId, lineInputs, { taxDate: input.invoiceDate })
    if (!built.success) return built
    const { term, dueDate } = terms.data
    const created = await insertDraft(
      orgId,
      {
        salesOrderId,
        partyId: order.partyId,
        customerNameSnapshot: await repo.customerName(orgId, order.partyId),
        invoiceDate: input.invoiceDate,
        dueDate,
        paymentTermId: term?.id ?? null,
        paymentTermNameSnapshot: term?.name ?? null,
        paymentTermMethodSnapshot: term?.method ?? null,
        paymentTermDaysSnapshot: term?.days ?? null,
        currency: order.currency,
        ...totalsOf(built.data.lines, built.data.withheld),
        taxDate: input.invoiceDate,
        notes: input.notes ?? null,
        status: "DRAFT",
        createdBy: actorId,
      },
      built.data.lines,
      opts
    )
    if (!created.success) return created
    await audit(orgId, actorId, SALES_INVOICE_AUDIT_EVENTS.CREATED, created.data)
    return loadDto(orgId, created.data)
  }

  return {
    async create(actorId: string, orgId: string, input: CreateSalesInvoiceInput): Promise<Result<SalesInvoiceDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden(P.CREATE)
      return createFor(actorId, orgId, input.salesOrderId, input, input.lines)
    },

    /**
     * What is still uninvoiced across all posted deliveries of one order, in each delivery line's own unit.
     * Reads only; the picker turns a selection into a normal create-invoice request, which re-checks everything.
     */
    async listInvoiceableLines(
      actorId: string,
      orgId: string,
      salesOrderId: string
    ): Promise<Result<InvoiceableOrderLinesDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden(P.CREATE)
      const order = await repo.findOrder(orgId, salesOrderId)
      if (!order) return failWith(Err.SALES_INVOICE_SALES_ORDER_NOT_FOUND)
      const rows = await repo.loadOrderForInvoicing(orgId, salesOrderId)
      const lines: InvoiceableDeliveryLineDto[] = []
      for (const r of rows) {
        const left = uninvoicedBaseQty(r)
        if (!isPositiveQty(left)) continue
        lines.push({
          salesDeliveryId: r.delivery.id,
          salesDeliveryNumber: r.delivery.number,
          salesDeliveryLineId: r.line.id,
          lineNo: r.line.lineNo,
          itemId: r.line.itemId,
          itemName: r.itemName,
          unitId: r.line.unitId,
          unitSymbol: r.unitSymbol,
          deliveredQuantity: r.line.quantity,
          uninvoicedQuantity:
            cmpQty(left, r.line.baseQuantity) === 0 ? r.line.quantity : unitQtyFromBase(left, r.line.baseUnitFactorSnapshot),
        })
      }
      return ok({ data: { salesOrderId: order.id, salesOrderNumber: order.number, currency: order.currency, lines } })
    },

    /** Invoices what is still uninvoiced on one posted delivery, at the order's agreed prices. */
    async createFromDelivery(
      actorId: string,
      orgId: string,
      deliveryId: string,
      input: CreateSalesInvoiceFromDeliveryInput,
      opts: Opts = {}
    ): Promise<Result<SalesInvoiceDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden(P.CREATE)
      const rows = await repo.loadDeliveryForInvoicing(orgId, deliveryId)
      const first = rows[0]
      if (!first) return failWith(Err.SALES_INVOICE_DELIVERY_NOT_FOUND)
      if (first.delivery.status !== "POSTED") return failWith(Err.SALES_INVOICE_DELIVERY_NOT_POSTED)
      const lines: SalesInvoiceLineInput[] = []
      for (const r of rows) {
        const left = uninvoicedBaseQty(r)
        if (!isPositiveQty(left)) continue
        // Invoice in the delivery line's own unit.
        const quantity =
          cmpQty(left, r.line.baseQuantity) === 0 ? r.line.quantity : unitQtyFromBase(left, r.line.baseUnitFactorSnapshot)
        lines.push({ salesDeliveryLineId: r.line.id, quantity })
      }
      if (lines.length === 0) return failWith(Err.SALES_INVOICE_NOTHING_TO_INVOICE)
      return createFor(actorId, orgId, first.delivery.salesOrderId, input, lines, opts)
    },

    /**
     * Sales receipt: invoice a posted delivery, post the invoice, and record a posted payment for the full
     * total. Each step is its own transaction, so a failed payment reverses the posted invoice again.
     */
    async receiptFromDelivery(
      actorId: string,
      orgId: string,
      deliveryId: string,
      input: CreateSalesReceiptInput
    ): Promise<Result<SalesReceiptDto, Code>> {
      const payments = deps.payments
      if (!payments) return failWith(Err.SALES_INVOICE_RECEIPT_PAYMENT_FAILED)
      const created = await this.createFromDelivery(actorId, orgId, deliveryId, {
        invoiceDate: input.invoiceDate,
        dueDate: input.invoiceDate,
        notes: input.notes,
      })
      if (!created.success) return created
      const posted = await this.post(actorId, orgId, created.data.id)
      if (!posted.success) {
        await this.delete(actorId, orgId, created.data.id)
        return posted
      }
      const invoice = posted.data
      const rollback = async () => {
        const reversed = await this.reverse(actorId, orgId, invoice.id, { reason: "Sales receipt payment failed" })
        // A failed reversal leaves a POSTED unpaid invoice behind, so surface that failure
        // instead of the receipt-payment code, whose message says the invoice was reversed.
        if (!reversed.success) return reversed
        return failWith(Err.SALES_INVOICE_RECEIPT_PAYMENT_FAILED)
      }
      const draft = await payments.create(actorId, orgId, {
        partyId: invoice.partyId,
        paymentDate: input.invoiceDate,
        method: input.method,
        referenceNumber: input.referenceNumber ?? null,
        // A posted invoice always carries its number (#2145); the fallback only keeps the note from reading "null".
        notes: `Sales receipt ${invoice.number ?? ""}`.trim(),
        allocations: [{ salesInvoiceId: invoice.id, amountMinor: invoice.netDue }],
      }, { skipQuota: true })
      if (!draft.success) return rollback()
      const paid = await payments.post(actorId, orgId, draft.data.id)
      if (!paid.success) {
        await payments.delete(actorId, orgId, draft.data.id)
        return rollback()
      }
      const refreshed = await loadDto(orgId, invoice.id)
      if (!refreshed.success) return refreshed
      return ok({ data: { invoice: refreshed.data, payment: paid.data } })
    },

    async list(actorId: string, orgId: string, filter: SalesInvoiceListFilter): Promise<Result<SalesInvoiceListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden(P.READ)
      const rows = await repo.list(orgId, filter)
      return ok({ data: { items: rows.map((r) => toSalesInvoiceDto(r.row, r.lines)) } })
    },

    async arAging(actorId: string, orgId: string): Promise<Result<ArAgingResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden(P.READ)
      const invoices = await repo.postedInvoicesWithPaid(orgId)
      const asOf = new Date().toISOString().slice(0, 10)
      return ok({
        data: buildArAging(
          invoices.map((i) => ({ id: i.id, number: i.number, partyId: i.partyId, partyName: i.partyName, currency: i.currency, dueDate: i.dueDate, outstanding: String(BigInt(i.total) - BigInt(i.paid)) })),
          asOf
        ),
      })
    },

    async customerStatement(actorId: string, orgId: string, q: { partyId: string; from?: string; to?: string }): Promise<Result<CustomerStatementResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden(P.READ)
      const src = await repo.statementSource(orgId, q.partyId)
      if (!src) return failWith(Err.SALES_INVOICE_CUSTOMER_NOT_FOUND)
      const inRange = src.rows.filter((r) => !q.to || r.date <= q.to)
      const before = q.from ? inRange.filter((r) => r.date < q.from!) : []
      const opening = before.reduce((sum, r) => sum + (r.kind === "INVOICE" ? BigInt(r.amount) : -BigInt(r.amount)), 0n)
      const shown = q.from ? inRange.filter((r) => r.date >= q.from!) : inRange
      const { lines, closingBalance } = buildCustomerStatement(shown, String(opening))
      return ok({
        data: { partyId: q.partyId, partyName: src.partyName, currency: src.currency, from: q.from ?? null, to: q.to ?? null, openingBalance: String(opening), closingBalance, lines },
      })
    },

    async arReconciliation(actorId: string, orgId: string): Promise<Result<ArReconciliationResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden(P.READ)
      const [ledger, invoices] = await Promise.all([repo.ledgerDebitBalance(orgId, "ACCOUNTS_RECEIVABLE"), repo.postedInvoicesWithPaid(orgId)])
      const sub = invoices.reduce((sum, i) => sum + BigInt(i.total) - BigInt(i.paid), 0n)
      return ok({ data: { accountsReceivable: reconcileReceivable(ledger, String(sub)) } })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<SalesInvoiceDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden(P.READ)
      return loadDto(orgId, id)
    },

    async update(actorId: string, orgId: string, id: string, input: UpdateSalesInvoiceInput): Promise<Result<SalesInvoiceDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden(P.UPDATE)
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.SALES_INVOICE_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.SALES_INVOICE_NOT_EDITABLE)

      const patch: Parameters<typeof repo.updateHeader>[2] = {}
      const invoiceDate = input.invoiceDate ?? current.row.invoiceDate
      if (input.invoiceDate) patch.invoiceDate = input.invoiceDate
      if (input.notes !== undefined) patch.notes = input.notes
      if (input.invoiceDate || input.dueDate !== undefined || input.paymentTermId !== undefined) {
        // A changed date or term recalculates the due date unless one is given.
        const terms = await resolveTerms(orgId, invoiceDate, {
          paymentTermId: input.paymentTermId !== undefined ? input.paymentTermId : current.row.paymentTermId,
          dueDate:
            input.dueDate !== undefined ? input.dueDate : input.paymentTermId === undefined && !input.invoiceDate ? current.row.dueDate : null,
        })
        if (!terms.success) return terms
        patch.dueDate = terms.data.dueDate
        patch.paymentTermId = terms.data.term?.id ?? null
        patch.paymentTermNameSnapshot = terms.data.term?.name ?? null
        patch.paymentTermMethodSnapshot = terms.data.term?.method ?? null
        patch.paymentTermDaysSnapshot = terms.data.term?.days ?? null
      }
      let newLines: NewInvoiceLine[] | null = null
      if (input.lines) {
        const built = await buildLines(orgId, current.row.salesOrderId, input.lines, { excludeInvoiceId: id, taxDate: invoiceDate })
        if (!built.success) return built
        newLines = built.data.lines
        Object.assign(patch, totalsOf(newLines, built.data.withheld), { taxDate: invoiceDate })
      }

      await repo.transaction(async (tx) => {
        await repo.updateHeader(orgId, id, patch, tx)
        if (newLines) await repo.replaceLines(orgId, id, newLines, tx)
      })
      await audit(orgId, actorId, SALES_INVOICE_AUDIT_EVENTS.UPDATED, id)
      return loadDto(orgId, id)
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden(P.DELETE)
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.SALES_INVOICE_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.SALES_INVOICE_NOT_DELETABLE)
      await repo.deleteById(orgId, id)
      await audit(orgId, actorId, SALES_INVOICE_AUDIT_EVENTS.DELETED, id)
      return ok({ data: { id } })
    },

    /**
     * DRAFT -> POSTED, atomically: Dr Accounts Receivable, Cr Sales Revenue (and discount), Cr Output VAT. Stock and
     * cost of goods sold are untouched. Quantities are re-checked under a row lock on the delivery lines, and the
     * order lines' invoiced counters move.
     */
    async post(actorId: string, orgId: string, id: string): Promise<Result<SalesInvoiceDto, Code>> {
      if (!(await can(actorId, P.POST, orgId))) return forbidden(P.POST)
      try {
        await repo.transaction(async (tx) => {
          const current = await repo.findAggregate(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.SALES_INVOICE_NOT_FOUND)
          if (current.row.status === "POSTED") throw new PostingAbort(Err.SALES_INVOICE_ALREADY_POSTED)
          if (current.row.status !== "DRAFT") throw new PostingAbort(Err.SALES_INVOICE_NOT_EDITABLE)
          if (current.lines.length === 0) throw new PostingAbort(Err.SALES_INVOICE_NO_LINES)

          const order = await repo.findOrder(orgId, current.row.salesOrderId, tx)
          if (!order) throw new PostingAbort(Err.SALES_INVOICE_SALES_ORDER_NOT_FOUND)
          if (order.status === "CANCELLED") throw new PostingAbort(Err.SALES_INVOICE_SALES_ORDER_CANCELLED)
          const customer = await deps.customers.assertActiveCustomer(orgId, current.row.partyId, tx)
          if (!customer.ok) throw new PostingAbort(customerErrors[customer.reason])

          const built = await buildLines(
            orgId,
            current.row.salesOrderId,
            current.lines.map((l) => ({ salesDeliveryLineId: l.salesDeliveryLineId, quantity: l.quantity, description: l.description })),
            { excludeInvoiceId: id, lock: true, taxDate: current.row.invoiceDate },
            tx
          )
          if (!built.success) throw new PostingAbort(built.error as Err)
          const totals = totalsOf(built.data.lines, built.data.withheld)
          if (totals.subtotalAmount + totals.discountAmount <= 0) throw new PostingAbort(Err.SALES_INVOICE_POSTING_FAILED)

          // #2145: the number is taken here, at issue, from the organization's counter inside this transaction.
          // A draft created before this change already carries one and keeps it: a number a document was created
          // with is never swapped underneath it. A draft created now carries none, so a deleted draft cannot hand
          // its number to the next invoice.
          const number = current.row.number ?? formatSalesInvoiceNumber(await repo.nextNumber(orgId, tx))

          const journal = await deps.accounting.postBusinessEvent(
            actorId,
            orgId,
            {
              event: "sale_revenue",
              grossRevenueMinor: String(totals.subtotalAmount + totals.discountAmount),
              discountMinor: String(totals.discountAmount),
              taxMinor: String(totals.taxAmount),
              withheldMinor: String(totals.withheldAmount),
              settlement: "receivable",
              sourceId: current.row.id,
              sourceRef: number,
              date: current.row.invoiceDate,
            },
            tx
          )
          if (!journal.success) throw new PostingAbort(Err.SALES_INVOICE_POSTING_FAILED)

          // Order line counters: invoiced base quantity grows by what this invoice bills.
          const orderLines = await deps.orders.lockLines(orgId, current.row.salesOrderId, tx)
          for (const ol of orderLines) {
            const billed = built.data.lines.filter((l) => l.salesOrderLineId === ol.id)
            if (billed.length === 0) continue
            const add = billed.reduce((s, l) => addQty(s, l.baseQuantity as string), "0")
            await deps.orders.setLineCounters(orgId, ol.id, { invoicedBaseQty: addQty(ol.invoicedBaseQty, add) }, tx)
          }

          const inserted = await repo.replaceLines(orgId, id, built.data.lines, tx)
          if (built.data.snapshot.length > 0 && deps.tax) {
            // Tax module T5/T12: the immutable snapshot is written with the posting, keyed by the real line ids.
            const idByNo = new Map(inserted.map((r) => [String(r.lineNo), r.id]))
            const rows = built.data.snapshot.map((row) => ({ ...row, lineId: idByNo.get(String(row.lineId)) }))
            const written = await deps.tax.writeSnapshot(orgId, id, rows, tx)
            if (!written.ok) throw new PostingAbort(Err.SALES_INVOICE_TAX_REJECTED)
          }
          await repo.updateHeader(
            orgId,
            id,
            { ...totals, number, taxDate: current.row.invoiceDate, status: "POSTED", postedAt: new Date(), postedBy: actorId, journalEntryId: journal.data.id },
            tx
          )
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code)
        throw err
      }
      await audit(orgId, actorId, SALES_INVOICE_AUDIT_EVENTS.POSTED, id)
      return loadDto(orgId, id)
    },

    /** POSTED -> REVERSED: the journal is reversed and the quantities become invoiceable again. */
    async reverse(actorId: string, orgId: string, id: string, input: ReverseSalesInvoiceInput): Promise<Result<SalesInvoiceDto, Code>> {
      if (!(await can(actorId, P.REVERSE, orgId))) return forbidden(P.REVERSE)
      try {
        await repo.transaction(async (tx) => {
          const current = await repo.findAggregate(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.SALES_INVOICE_NOT_FOUND)
          if (current.row.status !== "POSTED") throw new PostingAbort(Err.SALES_INVOICE_NOT_POSTED)
          if (await repo.hasPostedPayments(orgId, id, tx)) throw new PostingAbort(Err.SALES_INVOICE_HAS_PAYMENTS)
          if (await repo.hasPostedCreditNotes(orgId, id, tx)) throw new PostingAbort(Err.SALES_INVOICE_HAS_CREDIT_NOTES)
          if (current.row.journalEntryId) {
            const journal = await deps.accounting.reverseJournalEntry(
              actorId,
              orgId,
              current.row.journalEntryId,
              { description: `Reversal of ${current.row.number}` },
              tx
            )
            if (!journal.success) throw new PostingAbort(Err.SALES_INVOICE_POSTING_FAILED)
          }
          const orderLines = await deps.orders.lockLines(orgId, current.row.salesOrderId, tx)
          for (const ol of orderLines) {
            const billed = current.lines.filter((l) => l.salesOrderLineId === ol.id)
            if (billed.length === 0) continue
            const sub = billed.reduce((s, l) => addQty(s, l.baseQuantity), "0")
            const next = subQty(ol.invoicedBaseQty, sub)
            await deps.orders.setLineCounters(orgId, ol.id, { invoicedBaseQty: cmpQty(next, "0") < 0 ? "0" : next }, tx)
          }
          await repo.updateHeader(
            orgId,
            id,
            { status: "REVERSED", reversedAt: new Date(), reversedBy: actorId, reverseReason: input.reason },
            tx
          )
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code)
        throw err
      }
      await audit(orgId, actorId, SALES_INVOICE_AUDIT_EVENTS.REVERSED, id, { reason: input.reason })
      return loadDto(orgId, id)
    },
  }
}

export const SALES_INVOICE_SOURCE = SALES_INVOICE_SOURCE_TYPE
export type SalesInvoiceService = ReturnType<typeof createSalesInvoiceService>
