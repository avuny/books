import {
  RoleErrorCode,
  VENDOR_BILL_AUDIT_EVENTS,
  VENDOR_BILL_NUMBER_PAD,
  VENDOR_BILL_NUMBER_PREFIX,
  VendorBillErrorCode as Err,
  cmpQty,
  computeBillLineTax,
  computeDueDate,
  computeMatchedValue,
  buildApAging,
  buildStatement,
  reconcileAmounts,
  isPositiveQty,
  mulQty,
  subQty,
  vendorBillTranslationsEn,
  type ActivityLogAction,
  type ApAgingResponse,
  type ApReconciliationResponse,
  type SupplierStatementResponse,
  type CreateVendorBillFromReceiptInput,
  type CreateVendorBillInput,
  type ReverseVendorBillInput,
  type UpdateVendorBillInput,
  type VendorBillDto,
  type VendorBillLineInput,
  type VendorBillListResponse,
} from "@avuny/contracts"
import type { Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { unitQtyFromBase } from "../unit-conversion/unit-conversion.rules.js"
import { toVendorBillDto } from "./vendor-bill.mapper.js"
import { VENDOR_BILL_PERMISSIONS as P } from "./vendor-bill.permissions.js"
import type {
  BillableReceiptLine,
  Code,
  NewBillLine,
  PaymentTermRef,
  VendorBillListFilter,
  VendorBillServiceDeps,
} from "./vendor-bill.types.js"

const message = (code: Err) => vendorBillTranslationsEn.errors[code]
const failWith = (code: Err) => fail({ error: code, msg: message(code) })

/** Thrown inside a posting transaction to roll everything back and report one code. */
class PostingAbort extends Error {
  constructor(readonly code: Err) {
    super(code)
  }
}

type BuiltBill = {
  lines: NewBillLine[]
  currency: string
  withheld: bigint
  nonRecoverable: bigint
  snapshot: readonly Record<string, unknown>[]
}

export const formatVendorBillNumber = (seq: number) =>
  `${VENDOR_BILL_NUMBER_PREFIX}${String(seq).padStart(VENDOR_BILL_NUMBER_PAD, "0")}`

const supplierErrors = {
  party_not_found: Err.VENDOR_BILL_SUPPLIER_NOT_FOUND,
  party_not_vendor: Err.VENDOR_BILL_SUPPLIER_NOT_VENDOR,
  party_inactive: Err.VENDOR_BILL_SUPPLIER_INACTIVE,
} as const

const unbilledBaseQty = (r: BillableReceiptLine) => {
  const left = subQty(subQty(r.line.acceptedBaseQty, r.billedBaseQty), r.returnedUnbilledBaseQty)
  return cmpQty(left, "0") > 0 ? left : "0"
}

export function createVendorBillService(deps: VendorBillServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: (typeof P)[keyof typeof P], orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  const forbidden = () =>
    fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

  const audit = (orgId: string, actorId: string, action: string, resourceId: string, metadata?: Record<string, unknown>) =>
    deps.activityLog.record({ orgId, actorId, action: action as ActivityLogAction, resourceId, metadata })

  const loadDto = async (orgId: string, id: string, tx?: Tx): Promise<Result<VendorBillDto, Code>> => {
    const detail = await repo.findDetail(orgId, id, tx)
    if (!detail) return failWith(Err.VENDOR_BILL_NOT_FOUND)
    return ok({ data: toVendorBillDto(detail.row, detail.lines) })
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
      if (!term) return failWith(Err.VENDOR_BILL_PAYMENT_TERM_NOT_FOUND)
    } else if (!input.dueDate) {
      term = await deps.paymentTerms.getDefault(orgId)
    }
    const dueDate = input.dueDate ?? (term ? computeDueDate(invoiceDate, term) : invoiceDate)
    if (dueDate < invoiceDate) return failWith(Err.VENDOR_BILL_DUE_DATE_BEFORE_INVOICE)
    return ok({ data: { term, dueDate } })
  }

  /** Validates bill lines against their receipt lines and builds the rows. Shared by create, update and post. */
  const buildLines = async (
    orgId: string,
    partyId: string,
    inputs: readonly VendorBillLineInput[],
    opts: { excludeBillId?: string; lock?: boolean; taxDate: string },
    tx?: Tx
  ): Promise<Result<BuiltBill, Code>> => {
    if (inputs.length === 0) return failWith(Err.VENDOR_BILL_NO_LINES)
    const ids = inputs.map((i) => i.purchaseReceiptLineId)
    if (new Set(ids).size !== ids.length) return failWith(Err.VENDOR_BILL_DUPLICATE_LINES)
    const rows = await repo.loadReceiptLines(orgId, ids, opts, tx)
    const byId = new Map(rows.map((r) => [r.line.id, r]))
    const built: NewBillLine[] = []
    const coded: { index: number; lineId: string; amountMinor: bigint; taxCodeId: string }[] = []
    let currency = ""
    for (const [i, input] of inputs.entries()) {
      const r = byId.get(input.purchaseReceiptLineId)
      if (!r) return failWith(Err.VENDOR_BILL_LINE_NOT_FOUND)
      if (r.receipt.status !== "POSTED") return failWith(Err.VENDOR_BILL_RECEIPT_NOT_POSTED)
      if (r.receipt.partyId !== partyId) return failWith(Err.VENDOR_BILL_RECEIPT_SUPPLIER_MISMATCH)
      if (!isPositiveQty(input.billedQty)) return failWith(Err.VENDOR_BILL_QUANTITY_NOT_POSITIVE)
      if (BigInt(input.netAmountMinor) <= 0n) return failWith(Err.VENDOR_BILL_AMOUNT_NOT_POSITIVE)
      const left = unbilledBaseQty(r)
      const multiplied = mulQty(input.billedQty, r.line.baseUnitFactorSnapshot)
      if (cmpQty(multiplied, left) > 0) return failWith(Err.VENDOR_BILL_EXCEEDS_UNBILLED)
      // #2066: the final remainder bills exactly, as on the sales side. A remainder that does not
      // divide evenly comes back truncated (2 base at a factor of 3 is 0.666666, multiplying back to
      // 1.999998), so when the quantity is that truncated remainder the line carries the whole
      // remainder in billedBaseQty and reaches fully billed. The remainder here is accepted minus
      // billed minus returned-unbilled. No tolerance, no variance line.
      const isFinalRemainder =
        cmpQty(multiplied, left) < 0 &&
        cmpQty(input.billedQty, unitQtyFromBase(left, r.line.baseUnitFactorSnapshot)) === 0
      const billedBase = isFinalRemainder ? left : multiplied
      currency ||= r.receipt.currency
      // A line carries a tax code or a legacy rate, never both (tax module T1).
      if (input.taxCodeId && input.taxRateBps > 0) return failWith(Err.VENDOR_BILL_TAX_CONFLICT)
      if (input.taxCodeId && !deps.tax) return failWith(Err.VENDOR_BILL_TAX_REJECTED)
      const tax = input.taxCodeId ? 0n : computeBillLineTax(input.netAmountMinor, input.taxRateBps)
      if (input.taxCodeId) coded.push({ index: i, lineId: String(i + 1), amountMinor: BigInt(input.netAmountMinor), taxCodeId: input.taxCodeId })
      built.push({
        taxCodeId: input.taxCodeId ?? null,
        taxRateVersionId: null,
        taxInputAmount: input.taxCodeId ? Number(input.netAmountMinor) : null,
        lineNo: i + 1,
        purchaseReceiptId: r.receipt.id,
        purchaseReceiptLineId: r.line.id,
        itemId: r.line.itemId,
        unitId: r.line.unitId,
        description: input.description?.trim() || null,
        baseUnitFactorSnapshot: r.line.baseUnitFactorSnapshot,
        billedQty: input.billedQty,
        billedBaseQty: billedBase,
        netAmount: Number(input.netAmountMinor),
        taxRateBps: input.taxRateBps,
        taxAmount: Number(tax),
        lineTotalAmount: Number(BigInt(input.netAmountMinor) + tax),
        matchedValue: Number(computeMatchedValue(billedBase, r.line.acceptedBaseQty, String(r.line.receiptValue))),
      })
    }
    let withheld = 0n
    let nonRecoverable = 0n
    let snapshot: readonly Record<string, unknown>[] = []
    if (coded.length > 0 && deps.tax) {
      const calc = await deps.tax.calculate(
        orgId,
        { taxDate: opts.taxDate, direction: "PURCHASES", lines: coded.map(({ lineId, amountMinor, taxCodeId }) => ({ lineId, amountMinor, taxCodeId })) },
        tx
      )
      if (!calc.ok) return failWith(Err.VENDOR_BILL_TAX_REJECTED)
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
      // Tax that cannot be recovered (T10) goes to expense, not to the input tax account.
      for (const row of snapshot) {
        if (row.recoverable === false && (row.behavior === "ADDED" || row.behavior === "INCLUDED")) nonRecoverable += BigInt(row.taxMinor as bigint | string)
      }
    }
    return ok({ data: { lines: built, currency, withheld, nonRecoverable, snapshot } })
  }

  /** Header amounts. Code lines carry their own tax; legacy lines carry the rate-in-basis-points tax. */
  const totalsOf = (lines: readonly NewBillLine[], withheld = 0n) => {
    let subtotal = 0n
    let tax = 0n
    let matched = 0n
    for (const l of lines) {
      subtotal += BigInt(l.netAmount ?? 0)
      tax += BigInt(l.taxAmount ?? 0)
      matched += BigInt(l.matchedValue ?? 0)
    }
    return {
      subtotalAmount: Number(subtotal),
      taxAmount: Number(tax),
      totalAmount: Number(subtotal + tax),
      receivedValue: Number(matched),
      withheldAmount: Number(withheld),
    }
  }

  class QuotaRefused extends Error {}

  /** Inserts the bill and its quota unit in one transaction, so a refused or failed create never consumes quota. */
  const insertWithNumber = async (
    orgId: string,
    values: Omit<Parameters<typeof repo.insertAggregate>[1], "number">,
    lines: readonly NewBillLine[]
  ): Promise<Result<string, Code>> => {
    const attempt = async (t: Tx | undefined): Promise<Result<string, Code>> => {
      for (let i = 0; i < 5; i++) {
        const inserted = await repo.insertAggregate(
          orgId,
          { ...values, number: formatVendorBillNumber((await repo.maxNumberSuffix(orgId, t)) + 1) },
          lines,
          t
        )
        if (inserted.ok) {
          if (deps.quota && t) {
            const q = await deps.quota.consume(t, { orgId, documentId: inserted.row.id })
            if (!q.ok) throw new QuotaRefused()
          }
          return ok({ data: inserted.row.id })
        }
        if (inserted.reason === "duplicate_invoice") return failWith(Err.VENDOR_BILL_DUPLICATE_SUPPLIER_INVOICE)
      }
      return failWith(Err.VENDOR_BILL_NUMBER_TAKEN)
    }
    try {
      return deps.quota ? await repo.transaction((t) => attempt(t)) : await attempt(undefined)
    } catch (err) {
      if (err instanceof QuotaRefused) return failWith(Err.VENDOR_BILL_LIMIT_REACHED)
      throw err
    }
  }

  const createFrom = async (
    actorId: string,
    orgId: string,
    partyId: string,
    input: { supplierInvoiceNumber?: string | null; invoiceDate: string; dueDate?: string | null; paymentTermId?: string | null; notes?: string | null },
    lineInputs: readonly VendorBillLineInput[]
  ): Promise<Result<VendorBillDto, Code>> => {
    const supplier = await deps.suppliers.assertActiveVendor(orgId, partyId)
    if (!supplier.ok) return failWith(supplierErrors[supplier.reason])
    const terms = await resolveTerms(orgId, input.invoiceDate, input)
    if (!terms.success) return terms
    const built = await buildLines(orgId, partyId, lineInputs, { taxDate: input.invoiceDate })
    if (!built.success) return built
    const { term, dueDate } = terms.data
    const created = await insertWithNumber(
      orgId,
      {
        partyId,
        supplierInvoiceNumber: input.supplierInvoiceNumber?.trim() || null,
        invoiceDate: input.invoiceDate,
        dueDate,
        paymentTermId: term?.id ?? null,
        paymentTermNameSnapshot: term?.name ?? null,
        paymentTermMethodSnapshot: term?.method ?? null,
        paymentTermDaysSnapshot: term?.days ?? null,
        currency: built.data.currency,
        ...totalsOf(built.data.lines, built.data.withheld),
        taxDate: input.invoiceDate,
        notes: input.notes ?? null,
        status: "DRAFT",
        createdBy: actorId,
      },
      built.data.lines
    )
    if (!created.success) return created
    await audit(orgId, actorId, VENDOR_BILL_AUDIT_EVENTS.CREATED, created.data)
    return loadDto(orgId, created.data)
  }

  return {
    async create(actorId: string, orgId: string, input: CreateVendorBillInput): Promise<Result<VendorBillDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()
      return createFrom(actorId, orgId, input.partyId, input, input.lines)
    },

    /** Bills what is still unbilled on one posted receipt, at the receipt value and the ordered tax rate. */
    async createFromReceipt(
      actorId: string,
      orgId: string,
      input: CreateVendorBillFromReceiptInput
    ): Promise<Result<VendorBillDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()
      const rows = await repo.loadReceiptForBilling(orgId, input.purchaseReceiptId)
      const first = rows[0]
      if (!first) return failWith(Err.VENDOR_BILL_RECEIPT_NOT_FOUND)
      if (first.receipt.status !== "POSTED") return failWith(Err.VENDOR_BILL_RECEIPT_NOT_POSTED)
      const lines: VendorBillLineInput[] = []
      for (const r of rows) {
        const left = unbilledBaseQty(r)
        if (!isPositiveQty(left)) continue
        // Bill in the receipt line's own unit: base quantity / factor, and the value pro rata to the accepted quantity.
        const factor = r.line.baseUnitFactorSnapshot
        const billedQty = cmpQty(left, r.line.acceptedBaseQty) === 0 ? r.line.acceptedQty : unitQtyFromBase(left, factor)
        const net = computeMatchedValue(left, r.line.acceptedBaseQty, String(r.line.receiptValue))
        if (net <= 0n) continue
        lines.push({ purchaseReceiptLineId: r.line.id, billedQty, netAmountMinor: String(net), taxRateBps: r.taxCodeId ? 0 : r.taxRateBps, taxCodeId: r.taxCodeId })
      }
      if (lines.length === 0) return failWith(Err.VENDOR_BILL_NOTHING_TO_BILL)
      return createFrom(actorId, orgId, first.receipt.partyId, input, lines)
    },

    async list(actorId: string, orgId: string, filter: VendorBillListFilter): Promise<Result<VendorBillListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const rows = await repo.list(orgId, filter)
      return ok({ data: { items: rows.map((r) => toVendorBillDto(r.row, r.lines)) } })
    },

    async apAging(actorId: string, orgId: string): Promise<Result<ApAgingResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const bills = await repo.postedBillsWithPaid(orgId)
      const asOf = new Date().toISOString().slice(0, 10)
      return ok({
        data: buildApAging(
          bills.map((b) => ({ id: b.id, number: b.number, partyId: b.partyId, partyName: b.partyName, currency: b.currency, dueDate: b.dueDate, outstanding: String(BigInt(b.total) - BigInt(b.paid) - BigInt(b.credited)) })),
          asOf
        ),
      })
    },

    async supplierStatement(actorId: string, orgId: string, q: { partyId: string; from?: string; to?: string }): Promise<Result<SupplierStatementResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const src = await repo.statementSource(orgId, q.partyId)
      if (!src) return failWith(Err.VENDOR_BILL_SUPPLIER_NOT_FOUND)
      const inRange = src.rows.filter((r) => !q.to || r.date <= q.to)
      const before = q.from ? inRange.filter((r) => r.date < q.from!) : []
      const opening = before.reduce((s, r) => s + (r.kind === "BILL" ? BigInt(r.amount) : -BigInt(r.amount)), 0n)
      const shown = q.from ? inRange.filter((r) => r.date >= q.from!) : inRange
      const { lines, closingBalance } = buildStatement(shown, String(opening))
      return ok({
        data: { partyId: q.partyId, partyName: src.partyName, currency: src.currency, from: q.from ?? null, to: q.to ?? null, openingBalance: String(opening), closingBalance, lines },
      })
    },

    async apReconciliation(actorId: string, orgId: string): Promise<Result<ApReconciliationResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const [apLedger, grniLedger, bills, openReceipts, unapplied] = await Promise.all([
        repo.ledgerCreditBalance(orgId, "ACCOUNTS_PAYABLE"),
        repo.ledgerCreditBalance(orgId, "GOODS_RECEIVED_NOT_INVOICED"),
        repo.postedBillsWithPaid(orgId),
        repo.openReceiptValue(orgId),
        repo.unappliedCreditTotal(orgId),
      ])
      // What is owed: open bills, less supplier credit notes not applied to any bill (the bill was already paid).
      const apSub = bills.reduce((s, b) => s + BigInt(b.total) - BigInt(b.paid) - BigInt(b.credited), 0n) - BigInt(unapplied)
      return ok({
        data: {
          accountsPayable: reconcileAmounts(apLedger, String(apSub)),
          goodsReceivedNotInvoiced: reconcileAmounts(grniLedger, openReceipts),
        },
      })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<VendorBillDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      return loadDto(orgId, id)
    },

    async update(actorId: string, orgId: string, id: string, input: UpdateVendorBillInput): Promise<Result<VendorBillDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.VENDOR_BILL_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.VENDOR_BILL_NOT_EDITABLE)

      const patch: Parameters<typeof repo.updateHeader>[2] = {}
      const invoiceDate = input.invoiceDate ?? current.row.invoiceDate
      if (input.invoiceDate) patch.invoiceDate = input.invoiceDate
      if (input.supplierInvoiceNumber !== undefined) patch.supplierInvoiceNumber = input.supplierInvoiceNumber?.trim() || null
      if (input.notes !== undefined) patch.notes = input.notes
      if (input.invoiceDate || input.dueDate !== undefined || input.paymentTermId !== undefined) {
        // A changed date or term recalculates the due date unless one is given.
        const terms = await resolveTerms(orgId, invoiceDate, {
          paymentTermId: input.paymentTermId !== undefined ? input.paymentTermId : current.row.paymentTermId,
          dueDate: input.dueDate !== undefined ? input.dueDate : input.paymentTermId === undefined && !input.invoiceDate ? current.row.dueDate : null,
        })
        if (!terms.success) return terms
        patch.dueDate = terms.data.dueDate
        patch.paymentTermId = terms.data.term?.id ?? null
        patch.paymentTermNameSnapshot = terms.data.term?.name ?? null
        patch.paymentTermMethodSnapshot = terms.data.term?.method ?? null
        patch.paymentTermDaysSnapshot = terms.data.term?.days ?? null
      }
      let newLines: NewBillLine[] | null = null
      if (input.lines) {
        const built = await buildLines(orgId, current.row.partyId, input.lines, { excludeBillId: id, taxDate: invoiceDate })
        if (!built.success) return built
        newLines = built.data.lines
        Object.assign(patch, totalsOf(newLines, built.data.withheld), { taxDate: invoiceDate })
      }

      let duplicate = false
      await repo.transaction(async (tx) => {
        const res = await repo.updateHeader(orgId, id, patch, tx)
        if (!res.ok) {
          duplicate = true
          return
        }
        if (newLines) await repo.replaceLines(orgId, id, newLines, tx)
      })
      if (duplicate) return failWith(Err.VENDOR_BILL_DUPLICATE_SUPPLIER_INVOICE)
      await audit(orgId, actorId, VENDOR_BILL_AUDIT_EVENTS.UPDATED, id)
      return loadDto(orgId, id)
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.VENDOR_BILL_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.VENDOR_BILL_NOT_DELETABLE)
      await repo.deleteById(orgId, id)
      await audit(orgId, actorId, VENDOR_BILL_AUDIT_EVENTS.DELETED, id)
      return ok({ data: { id } })
    },

    /**
     * DRAFT -> POSTED, atomically: clears GRNI for the goods received, books price variance and input tax, credits
     * Accounts Payable. Quantities are re-checked under a row lock on the receipt lines.
     */
    async post(actorId: string, orgId: string, id: string): Promise<Result<VendorBillDto, Code>> {
      if (!(await can(actorId, P.POST, orgId))) return forbidden()
      try {
        await repo.transaction(async (tx) => {
          const current = await repo.findAggregate(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.VENDOR_BILL_NOT_FOUND)
          if (current.row.status === "POSTED") throw new PostingAbort(Err.VENDOR_BILL_ALREADY_POSTED)
          if (current.row.status !== "DRAFT") throw new PostingAbort(Err.VENDOR_BILL_NOT_EDITABLE)
          if (!current.row.supplierInvoiceNumber?.trim()) throw new PostingAbort(Err.VENDOR_BILL_SUPPLIER_INVOICE_REQUIRED)
          if (current.lines.length === 0) throw new PostingAbort(Err.VENDOR_BILL_NO_LINES)

          const supplier = await deps.suppliers.assertActiveVendor(orgId, current.row.partyId, tx)
          if (!supplier.ok) throw new PostingAbort(supplierErrors[supplier.reason])

          const built = await buildLines(
            orgId,
            current.row.partyId,
            current.lines.map((l) => ({
              purchaseReceiptLineId: l.purchaseReceiptLineId,
              billedQty: l.billedQty,
              // A coded line is re-priced from the amount that was typed, not from the net the code derived.
              netAmountMinor: String(l.taxCodeId ? (l.taxInputAmount ?? l.netAmount) : l.netAmount),
              taxRateBps: l.taxCodeId ? 0 : l.taxRateBps,
              taxCodeId: l.taxCodeId,
              description: l.description,
            })),
            { excludeBillId: id, lock: true, taxDate: current.row.invoiceDate },
            tx
          )
          if (!built.success) throw new PostingAbort(built.error as Err)
          const totals = totalsOf(built.data.lines, built.data.withheld)
          if (totals.receivedValue <= 0 || totals.subtotalAmount <= 0) throw new PostingAbort(Err.VENDOR_BILL_POSTING_FAILED)

          const journal = await deps.accounting.postBusinessEvent(
            actorId,
            orgId,
            {
              event: "supplier_invoice",
              receivedGoodsMinor: String(totals.receivedValue),
              invoicedGoodsMinor: String(totals.subtotalAmount),
              taxMinor: String(BigInt(totals.taxAmount) - built.data.nonRecoverable),
              nonRecoverableTaxMinor: String(built.data.nonRecoverable),
              withheldMinor: String(totals.withheldAmount),
              sourceId: current.row.id,
              sourceRef: current.row.number,
              date: current.row.invoiceDate,
            },
            tx
          )
          if (!journal.success) throw new PostingAbort(Err.VENDOR_BILL_POSTING_FAILED)

          // Quantities may not have changed, but matched values are recomputed from the receipt at posting time.
          const inserted = await repo.replaceLines(orgId, id, built.data.lines, tx)
          if (built.data.snapshot.length > 0 && deps.tax) {
            // Tax module T5/T12: the immutable snapshot is written with the posting, keyed by the real line ids.
            const idByNo = new Map((inserted ?? []).map((r) => [String(r.lineNo), r.id]))
            const rows = built.data.snapshot.map((row) => ({ ...row, lineId: idByNo.get(String(row.lineId)) }))
            const written = await deps.tax.writeSnapshot(orgId, id, rows, tx)
            if (!written.ok) throw new PostingAbort(Err.VENDOR_BILL_TAX_REJECTED)
          }
          await repo.updateHeader(
            orgId,
            id,
            { ...totals, taxDate: current.row.invoiceDate, status: "POSTED", postedAt: new Date(), postedBy: actorId, journalEntryId: journal.data.id },
            tx
          )
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code)
        throw err
      }
      await audit(orgId, actorId, VENDOR_BILL_AUDIT_EVENTS.POSTED, id)
      return loadDto(orgId, id)
    },

    /** POSTED -> REVERSED: the journal is reversed and the quantities become billable again. */
    async reverse(actorId: string, orgId: string, id: string, input: ReverseVendorBillInput): Promise<Result<VendorBillDto, Code>> {
      if (!(await can(actorId, P.REVERSE, orgId))) return forbidden()
      try {
        await repo.transaction(async (tx) => {
          const current = await repo.findAggregate(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.VENDOR_BILL_NOT_FOUND)
          if (current.row.status !== "POSTED") throw new PostingAbort(Err.VENDOR_BILL_NOT_POSTED)
          if (await repo.hasPostedPayments(orgId, id, tx)) throw new PostingAbort(Err.VENDOR_BILL_HAS_PAYMENTS)
          if (await repo.hasCreditNoteAllocations(orgId, id, tx)) throw new PostingAbort(Err.VENDOR_BILL_HAS_CREDIT_NOTES)
          // Lock the receipt lines (same lock as return posting), then refuse when billed goods were sent back (PR19a).
          const lineRows = await repo.loadReceiptLines(orgId, current.lines.map((l) => l.purchaseReceiptLineId), { lock: true, excludeBillId: id }, tx)
          if (lineRows.some((r) => cmpQty(r.billedBaseQty, r.returnedBilledBaseQty) < 0)) {
            throw new PostingAbort(Err.VENDOR_BILL_HAS_RETURNS)
          }
          if (current.row.journalEntryId) {
            const journal = await deps.accounting.reverseJournalEntry(
              actorId,
              orgId,
              current.row.journalEntryId,
              { description: `Reversal of ${current.row.number}` },
              tx
            )
            if (!journal.success) throw new PostingAbort(Err.VENDOR_BILL_POSTING_FAILED)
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
      await audit(orgId, actorId, VENDOR_BILL_AUDIT_EVENTS.REVERSED, id, { reason: input.reason })
      return loadDto(orgId, id)
    },
  }
}

export type VendorBillService = ReturnType<typeof createVendorBillService>
