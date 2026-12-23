import {
  SUPPLIER_CREDIT_NOTE_AUDIT_EVENTS,
  SUPPLIER_CREDIT_NOTE_NUMBER_PAD,
  SUPPLIER_CREDIT_NOTE_NUMBER_PREFIX,
  SupplierCreditNoteErrorCode as Err,
  RoleErrorCode,
  cmpQty,
  isPositiveQty,
  mulQty,
  supplierCreditNoteTranslationsEn,
  type ActivityLogAction,
  type ApplySupplierCreditNoteInput,
  type CreateSupplierCreditNoteInput,
  type RefundSupplierCreditNoteInput,
  type ReverseSupplierCreditNoteInput,
  type SupplierCreditNoteDto,
  type SupplierCreditNoteLineInput,
  type PendingSupplierCreditListResponse,
  type SupplierCreditNoteListResponse,
  type UpdateSupplierCreditNoteInput,
} from "@avuny/contracts"
import type { Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { toSupplierCreditNoteDto } from "./supplier-credit-note.mapper.js"
import { SUPPLIER_CREDIT_NOTE_PERMISSIONS as P } from "./supplier-credit-note.permissions.js"
import type {
  BillLineFacts,
  Code,
  NewCreditNoteLine,
  ReturnLineFacts,
  SupplierCreditNoteServiceDeps,
} from "./supplier-credit-note.types.js"

const message = (code: Err) => supplierCreditNoteTranslationsEn.errors[code]
const failWith = (code: Err) => fail({ error: code, msg: message(code) })

/** Thrown inside a posting transaction to roll everything back and report one code. */
class PostingAbort extends Error {
  constructor(readonly code: Err) {
    super(code)
  }
}

export const formatSupplierCreditNoteNumber = (seq: number) =>
  `${SUPPLIER_CREDIT_NOTE_NUMBER_PREFIX}${String(seq).padStart(SUPPLIER_CREDIT_NOTE_NUMBER_PAD, "0")}`

const SCALE = 12
/** A decimal quantity string as an integer scaled by 10^12, for exact proportional maths. */
export const scaleQty = (q: string): bigint => {
  const [i = "0", f = ""] = q.split(".")
  return BigInt(i) * 10n ** BigInt(SCALE) + BigInt(f.padEnd(SCALE, "0").slice(0, SCALE))
}

/** floor(amount * part / whole) in BigInt. */
export const proRata = (amount: bigint, part: bigint, whole: bigint): bigint => (whole === 0n ? 0n : (amount * part) / whole)

/** Tax on a net credit at the bill line's rate, rounded half up (the same rule the bill used). */
export const taxOf = (net: bigint, rateBps: number): bigint => (net * BigInt(rateBps) + 5_000n) / 10_000n

export interface PricedLine {
  input: SupplierCreditNoteLineInput
  ret: ReturnLineFacts
  bill: BillLineFacts
  baseQuantity: string
  creditValue: bigint
  taxAmount: bigint
  engineCost: bigint
  /** Part of `taxAmount` that the bill expensed as non-recoverable (T10). Zero for legacy lines. */
  nonRecoverableTax: bigint
  /** Withholding reversed by this line (#972). Snapshot share, or legacy header share when no snapshot exists. */
  withheldTax: bigint
}

export function createSupplierCreditNoteService(deps: SupplierCreditNoteServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: (typeof P)[keyof typeof P], orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  const forbidden = () =>
    fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

  const audit = (orgId: string, actorId: string, action: string, resourceId: string, metadata?: Record<string, unknown>) =>
    deps.activityLog.record({ orgId, actorId, action: action as ActivityLogAction, resourceId, metadata })

  const loadDto = async (orgId: string, id: string, tx?: Tx): Promise<Result<SupplierCreditNoteDto, Code>> => {
    const detail = await repo.findDetail(orgId, id, tx)
    if (!detail) return failWith(Err.SUPPLIER_CREDIT_NOTE_NOT_FOUND)
    return ok({ data: toSupplierCreditNoteDto(detail) })
  }

  /**
   * Checks the lines against their returns and bills and prices them. `strict` (post) also demands POSTED returns and
   * bills and applies the cumulative limits against what POSTED credit notes already took; a draft only needs the
   * documents to exist and to belong together, so it can be saved before the return is posted.
   * Limits (owner decision Q4): quantity per return line, and cumulative net value per bill line
   * floor(billed net * cumulative credited qty / billed qty).
   */
  const priceLines = async (
    orgId: string,
    inputs: readonly SupplierCreditNoteLineInput[],
    opts: { strict: boolean; excludeNoteId: string | null; creditDate?: string },
    tx?: Tx
  ): Promise<Result<{ priced: PricedLine[]; taxRows: readonly Record<string, unknown>[]; partyId: string; receiptId: string; currency: string }, Code>> => {
    if (inputs.length === 0) return failWith(Err.SUPPLIER_CREDIT_NOTE_NO_LINES)
    const seen = new Set<string>()
    for (const l of inputs) {
      const key = `${l.purchaseReturnLineId}:${l.vendorBillLineId}`
      if (seen.has(key)) return failWith(Err.SUPPLIER_CREDIT_NOTE_DUPLICATE_LINES)
      seen.add(key)
      if (!isPositiveQty(l.quantity)) return failWith(Err.SUPPLIER_CREDIT_NOTE_QUANTITY_NOT_POSITIVE)
      if (BigInt(l.creditValue) <= 0n) return failWith(Err.SUPPLIER_CREDIT_NOTE_VALUE_NOT_POSITIVE)
    }
    const returnIds = [...new Set(inputs.map((l) => l.purchaseReturnLineId))]
    const billIds = [...new Set(inputs.map((l) => l.vendorBillLineId))]
    const returnLines = new Map((await repo.loadReturnLines(orgId, returnIds, tx)).map((r) => [r.id, r]))
    const billLines = new Map((await repo.loadBillLines(orgId, billIds, tx)).map((b) => [b.id, b]))
    for (const id of returnIds) if (!returnLines.has(id)) return failWith(Err.SUPPLIER_CREDIT_NOTE_RETURN_NOT_FOUND)
    for (const id of billIds) if (!billLines.has(id)) return failWith(Err.SUPPLIER_CREDIT_NOTE_BILL_LINE_INVALID)

    const first = returnLines.get(returnIds[0]!)!
    for (const r of returnLines.values()) {
      if (r.receiptId !== first.receiptId || r.partyId !== first.partyId) return failWith(Err.SUPPLIER_CREDIT_NOTE_MIXED_RECEIPTS)
      if (r.against !== "BILLED") return failWith(Err.SUPPLIER_CREDIT_NOTE_RETURN_NOT_BILLED)
      if (opts.strict && r.returnStatus !== "POSTED") return failWith(Err.SUPPLIER_CREDIT_NOTE_RETURN_NOT_POSTED)
      if (opts.creditDate && opts.creditDate < r.returnDate) return failWith(Err.SUPPLIER_CREDIT_NOTE_DATE_BEFORE_RETURN)
    }
    for (const l of inputs) {
      const r = returnLines.get(l.purchaseReturnLineId)!
      const b = billLines.get(l.vendorBillLineId)!
      if (b.receiptLineId !== r.receiptLineId || b.partyId !== r.partyId) return failWith(Err.SUPPLIER_CREDIT_NOTE_BILL_LINE_INVALID)
      if (opts.strict && b.billStatus !== "POSTED") return failWith(Err.SUPPLIER_CREDIT_NOTE_BILL_LINE_INVALID)
    }

    // Always read what POSTED notes took: cumulative tax rounding needs prior credited net and tax even for a draft preview.
    const before = await repo.creditedSoFar(orgId, returnIds, billIds, opts.excludeNoteId, tx)
    const returnedUsed = new Map<string, bigint>()
    const billUsedQty = new Map<string, bigint>()
    const billUsedValue = new Map<string, bigint>()
    const costUsedQty = new Map<string, bigint>()
    const billUsedTax = new Map<string, bigint>()
    const priced: PricedLine[] = []
    for (const l of inputs) {
      const r = returnLines.get(l.purchaseReturnLineId)!
      const b = billLines.get(l.vendorBillLineId)!
      const baseQuantity = mulQty(l.quantity, r.baseUnitFactorSnapshot)
      const q = scaleQty(baseQuantity)
      const value = BigInt(l.creditValue)

      const priorReturn = returnedUsed.get(r.id) ?? scaleQty(before?.byReturnLine.get(r.id) ?? "0")
      const cumReturn = priorReturn + q
      if (opts.strict && cmpQty(baseQuantity, "0") > 0 && cumReturn > scaleQty(r.baseQuantity)) {
        return failWith(Err.SUPPLIER_CREDIT_NOTE_EXCEEDS_RETURNED)
      }
      returnedUsed.set(r.id, cumReturn)

      const priorBill = before?.byBillLine.get(b.id)
      const cumBillQty = (billUsedQty.get(b.id) ?? scaleQty(priorBill?.baseQty ?? "0")) + q
      const cumBillValue = (billUsedValue.get(b.id) ?? priorBill?.value ?? 0n) + value
      if (opts.strict) {
        const billedQty = scaleQty(b.billedBaseQty)
        if (cumBillQty > billedQty || cumBillValue > proRata(BigInt(b.netAmount), cumBillQty, billedQty)) {
          return failWith(Err.SUPPLIER_CREDIT_NOTE_EXCEEDS_BILLED_VALUE)
        }
      }
      billUsedQty.set(b.id, cumBillQty)
      billUsedValue.set(b.id, cumBillValue)

      // Engine cost of the credited goods: the return line's cost pro rata, with cumulative rounding.
      const costBefore = costUsedQty.get(r.id) ?? priorReturn
      const whole = scaleQty(r.baseQuantity)
      const cost = proRata(BigInt(r.engineCostAmount), costBefore + q, whole) - proRata(BigInt(r.engineCostAmount), costBefore, whole)
      costUsedQty.set(r.id, costBefore + q)

      // Legacy line tax also rounds cumulatively: target tax on cumulative credited value minus tax
      // already taken. No floor at zero (option B, #964): a line already over-credited reverses the
      // excess on this credit, matching the snapshot path in reverseLineTax.
      const priorTax = billUsedTax.get(b.id) ?? priorBill?.tax ?? 0n
      const taxAmount = taxOf(cumBillValue, b.taxRateBps) - priorTax
      billUsedTax.set(b.id, priorTax + taxAmount)
      // Legacy fallback (#972): a bill with no tax snapshot still booked withholding on its header, so the
      // credited share is proportional to credited net over the bill subtotal. Snapshot lines replace it below.
      const legacyWithheld =
        b.billSubtotalAmount > 0 && b.billWithheldAmount > 0
          ? (value * BigInt(b.billWithheldAmount) * 2n + BigInt(b.billSubtotalAmount)) / (BigInt(b.billSubtotalAmount) * 2n)
          : 0n
      priced.push({ input: l, ret: r, bill: b, baseQuantity, creditValue: value, taxAmount, engineCost: cost, nonRecoverableTax: 0n, withheldTax: legacyWithheld })
    }
    // T9: a bill line with a tax snapshot credits its share of that snapshot, never a recalculation. A legacy line keeps taxOf.
    // Prior fields are per bill line from POSTED notes; several shares of one bill line in this same
    // note accumulate inside previewLineReversal, so cumulative rounding spans the whole note.
    let taxRows: readonly Record<string, unknown>[] = []
    if (deps.taxReversal && priced.length > 0) {
      const previewed = await deps.taxReversal.preview(
        orgId,
        priced.map((p, i) => ({
          key: String(i),
          originalId: p.bill.billId,
          lineId: p.bill.id,
          originalNetMinor: BigInt(p.bill.netAmount),
          creditNetMinor: p.creditValue,
          priorCreditNetMinor: before.byBillLine.get(p.bill.id)?.value ?? 0n,
          priorCreditedTaxMinor: before.byBillLine.get(p.bill.id)?.tax ?? 0n,
        })),
        tx
      )
      if (!previewed.ok) return failWith(Err.SUPPLIER_CREDIT_NOTE_TAX_REJECTED)
      for (const [i, p] of priced.entries()) {
        const share = previewed.lines.get(String(i))
        if (!share) continue
        p.taxAmount = share.recoverableMinor + share.nonRecoverableMinor
        p.nonRecoverableTax = share.nonRecoverableMinor
        p.withheldTax = share.withheldMinor
      }
      taxRows = previewed.rows
    }
    return ok({ data: { priced, taxRows, partyId: first.partyId, receiptId: first.receiptId, currency: first.currency } })
  }

  const toRows = (priced: readonly PricedLine[]): NewCreditNoteLine[] =>
    priced.map((p, i) => ({
      lineNo: i + 1,
      purchaseReturnLineId: p.ret.id,
      vendorBillId: p.bill.billId,
      vendorBillLineId: p.bill.id,
      itemId: p.ret.itemId,
      unitId: p.ret.unitId,
      baseUnitFactorSnapshot: p.ret.baseUnitFactorSnapshot,
      quantity: p.input.quantity,
      baseQuantity: p.baseQuantity,
      creditValue: Number(p.creditValue),
      taxRateBps: p.bill.taxRateBps,
      taxAmount: Number(p.taxAmount),
      lineTotalAmount: Number(p.creditValue + p.taxAmount),
      engineCostAmount: Number(p.engineCost),
    }))

  const totals = (priced: readonly PricedLine[]) => {
    const subtotal = priced.reduce((n, p) => n + p.creditValue, 0n)
    const tax = priced.reduce((n, p) => n + p.taxAmount, 0n)
    const cost = priced.reduce((n, p) => n + p.engineCost, 0n)
    const nonRecoverable = priced.reduce((n, p) => n + p.nonRecoverableTax, 0n)
    const withheld = priced.reduce((n, p) => n + p.withheldTax, 0n)
    return { subtotal, tax, cost, nonRecoverable, withheld }
  }

  return {
    async create(actorId: string, orgId: string, input: CreateSupplierCreditNoteInput): Promise<Result<SupplierCreditNoteDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()
      const checked = await priceLines(orgId, input.lines, { strict: false, excludeNoteId: null, creditDate: input.creditDate })
      if (!checked.success) return checked
      const { priced, partyId, receiptId, currency } = checked.data
      const t = totals(priced)

      let createdId: string | null = null
      for (let attempt = 0; attempt < 5 && !createdId; attempt++) {
        const inserted = await repo.insertAggregate(
          orgId,
          {
            number: formatSupplierCreditNoteNumber((await repo.maxNumberSuffix(orgId)) + 1),
            partyId,
            purchaseReceiptId: receiptId,
            creditDate: input.creditDate,
            supplierReference: input.supplierReference || null,
            reason: input.reason ?? null,
            notes: input.notes ?? null,
            status: "DRAFT",
            currency,
            subtotalAmount: Number(t.subtotal),
            taxAmount: Number(t.tax),
            totalAmount: Number(t.subtotal + t.tax),
            withheldAmount: Number(t.withheld),
            engineCostAmount: Number(t.cost),
            allocatedAmount: 0,
            refundedAmount: 0,
            unappliedAmount: 0,
            createdBy: actorId,
          },
          toRows(priced)
        )
        if (inserted.ok) createdId = inserted.row.id
        else if (inserted.reason === "reference_taken") return failWith(Err.SUPPLIER_CREDIT_NOTE_REFERENCE_TAKEN)
      }
      if (!createdId) return failWith(Err.SUPPLIER_CREDIT_NOTE_NUMBER_TAKEN)
      await audit(orgId, actorId, SUPPLIER_CREDIT_NOTE_AUDIT_EVENTS.CREATED, createdId)
      return loadDto(orgId, createdId)
    },

    async list(actorId: string, orgId: string, filter: { partyId?: string; receiptId?: string }): Promise<Result<SupplierCreditNoteListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const rows = await repo.list(orgId, filter)
      return ok({ data: { items: rows.map(toSupplierCreditNoteDto) } })
    },

    /** Pending supplier credit per posted return (owner, Nov 30: traceable by supplier and original return). */
    async pending(actorId: string, orgId: string, filter: { partyId?: string }): Promise<Result<PendingSupplierCreditListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const rows = await repo.pendingCredits(orgId, filter)
      const items = rows
        .map((r) => ({ r, pending: r.returnedCost - r.creditedCost }))
        .filter((x) => x.pending > 0n)
        .map(({ r, pending }) => ({
          partyId: r.partyId,
          partyName: r.partyName,
          purchaseReceiptId: r.purchaseReceiptId,
          purchaseReceiptNumber: r.purchaseReceiptNumber,
          purchaseReturnId: r.purchaseReturnId,
          purchaseReturnNumber: r.purchaseReturnNumber,
          returnDate: r.returnDate,
          currency: r.currency,
          returnedCostAmount: r.returnedCost.toString(),
          creditedCostAmount: r.creditedCost.toString(),
          pendingCostAmount: pending.toString(),
        }))
      const total = items.reduce((n, i) => n + BigInt(i.pendingCostAmount), 0n)
      return ok({ data: { items, totalPendingCostAmount: total.toString() } })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<SupplierCreditNoteDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      return loadDto(orgId, id)
    },

    async update(actorId: string, orgId: string, id: string, input: UpdateSupplierCreditNoteInput): Promise<Result<SupplierCreditNoteDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.SUPPLIER_CREDIT_NOTE_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.SUPPLIER_CREDIT_NOTE_NOT_EDITABLE)

      const patch: Parameters<typeof repo.updateHeader>[2] = {}
      if (input.creditDate) patch.creditDate = input.creditDate
      if (input.supplierReference !== undefined) patch.supplierReference = input.supplierReference || null
      if (input.reason !== undefined) patch.reason = input.reason
      if (input.notes !== undefined) patch.notes = input.notes

      let rows: NewCreditNoteLine[] | null = null
      const lineInputs: SupplierCreditNoteLineInput[] =
        input.lines ??
        current.lines.map((l) => ({
          purchaseReturnLineId: l.purchaseReturnLineId,
          vendorBillLineId: l.vendorBillLineId,
          quantity: l.quantity,
          creditValue: String(l.creditValue),
        }))
      const checked = await priceLines(orgId, lineInputs, { strict: false, excludeNoteId: id, creditDate: input.creditDate ?? current.row.creditDate })
      if (!checked.success) return checked
      if (checked.data.receiptId !== current.row.purchaseReceiptId) return failWith(Err.SUPPLIER_CREDIT_NOTE_MIXED_RECEIPTS)
      if (input.lines) rows = toRows(checked.data.priced)
      const t = totals(checked.data.priced)
      patch.subtotalAmount = Number(t.subtotal)
      patch.taxAmount = Number(t.tax)
      patch.totalAmount = Number(t.subtotal + t.tax)
      patch.withheldAmount = Number(t.withheld)
      patch.engineCostAmount = Number(t.cost)

      let taken = false
      await repo.transaction(async (tx) => {
        const r = await repo.updateHeader(orgId, id, patch, tx)
        if (!r.ok) {
          taken = true
          return
        }
        if (rows) await repo.replaceLines(orgId, id, rows, tx)
      })
      if (taken) return failWith(Err.SUPPLIER_CREDIT_NOTE_REFERENCE_TAKEN)
      await audit(orgId, actorId, SUPPLIER_CREDIT_NOTE_AUDIT_EVENTS.UPDATED, id)
      return loadDto(orgId, id)
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.SUPPLIER_CREDIT_NOTE_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.SUPPLIER_CREDIT_NOTE_NOT_DELETABLE)
      await repo.deleteById(orgId, id)
      await audit(orgId, actorId, SUPPLIER_CREDIT_NOTE_AUDIT_EVENTS.DELETED, id)
      return ok({ data: { id } })
    },

    /**
     * DRAFT -> POSTED, atomically. Under the receipt lock (shared with returns, bills and receipt reversal) the lines are
     * priced again against what POSTED notes already took, the credit is applied to the original bills' outstanding
     * (owner decision Q1; the rest is unapplied supplier credit, Q2), and the journal clears GRNI, reduces AP, reverses
     * input tax and books price variance. Any failure rolls everything back.
     */
    async post(actorId: string, orgId: string, id: string): Promise<Result<SupplierCreditNoteDto, Code>> {
      if (!(await can(actorId, P.POST, orgId))) return forbidden()
      try {
        await repo.transaction(async (tx) => {
          const current = await repo.findAggregate(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_NOT_FOUND)
          if (current.row.status === "POSTED") throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_ALREADY_POSTED)
          if (current.row.status !== "DRAFT") throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_NOT_POSTED)
          if (current.lines.length === 0) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_NO_LINES)
          if (!(await repo.lockReceipt(orgId, current.row.purchaseReceiptId, tx))) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_RETURN_NOT_FOUND)

          const checked = await priceLines(
            orgId,
            current.lines.map((l) => ({
              purchaseReturnLineId: l.purchaseReturnLineId,
              vendorBillLineId: l.vendorBillLineId,
              quantity: l.quantity,
              creditValue: String(l.creditValue),
            })),
            { strict: true, excludeNoteId: id, creditDate: current.row.creditDate },
            tx
          )
          if (!checked.success) throw new PostingAbort(checked.error as Err)
          const { priced } = checked.data
          const t = totals(priced)
          const total = t.subtotal + t.tax

          // Apply to the original bills, oldest bill number first, up to each bill's outstanding.
          // Allocations settle the payable only: the withheld share reverses against withholding payable (#972).
          const perBill = new Map<string, bigint>()
          for (const p of priced) perBill.set(p.bill.billId, (perBill.get(p.bill.billId) ?? 0n) + p.creditValue + p.taxAmount - p.withheldTax)
          const outstanding = await repo.lockBillOutstanding(orgId, [...perBill.keys()], tx)
          const allocations: { vendorBillId: string; allocatedAmount: number }[] = []
          let allocated = 0n
          for (const [billId, credit] of perBill) {
            const open = outstanding.get(billId) ?? 0n
            const apply = credit < open ? credit : open
            if (apply > 0n) {
              allocations.push({ vendorBillId: billId, allocatedAmount: Number(apply) })
              allocated += apply
            }
          }

          for (const [i, p] of priced.entries()) {
            const line = current.lines[i]!
            await repo.setLineAmounts(
              orgId,
              line.id,
              { taxAmount: Number(p.taxAmount), lineTotalAmount: Number(p.creditValue + p.taxAmount), engineCostAmount: Number(p.engineCost) },
              tx
            )
          }

          const journal = await deps.accounting.postBusinessEvent(
            actorId,
            orgId,
            {
              event: "supplier_credit_note",
              goodsMinor: t.subtotal.toString(),
              // Recoverable input tax only; the non-recoverable part goes back to the expense it was booked to (T10).
              taxMinor: (t.tax - t.nonRecoverable).toString(),
              nonRecoverableTaxMinor: t.nonRecoverable.toString(),
              withheldMinor: t.withheld.toString(),
              inventoryCostMinor: t.cost.toString(),
              sourceId: current.row.id,
              sourceRef: current.row.number,
              date: current.row.creditDate,
            },
            tx
          )
          if (!journal.success) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_POSTING_FAILED)
          if (deps.taxReversal && checked.data.taxRows.length > 0) {
            const written = await deps.taxReversal.write(orgId, { creditId: id, taxDate: current.row.creditDate, rows: checked.data.taxRows }, tx)
            if (!written.ok) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_TAX_REJECTED)
          }

          await repo.replaceAllocations(orgId, id, allocations, tx)
          const upd = await repo.updateHeader(
            orgId,
            id,
            {
              status: "POSTED",
              postedAt: new Date(),
              postedBy: actorId,
              journalEntryId: journal.data.id,
              subtotalAmount: Number(t.subtotal),
              taxAmount: Number(t.tax),
              totalAmount: Number(total),
              withheldAmount: Number(t.withheld),
              engineCostAmount: Number(t.cost),
              allocatedAmount: Number(allocated),
              unappliedAmount: Number(total - t.withheld - allocated),
            },
            tx
          )
          if (!upd.ok) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_REFERENCE_TAKEN)
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code)
        throw err
      }
      await audit(orgId, actorId, SUPPLIER_CREDIT_NOTE_AUDIT_EVENTS.POSTED, id)
      return loadDto(orgId, id)
    },

    /**
     * Apply unapplied supplier credit to another open bill of the same supplier (#968). No journal: the
     * credit already debited AP when it posted; the allocation lowers the target bill's outstanding.
     */
    async apply(actorId: string, orgId: string, id: string, input: ApplySupplierCreditNoteInput): Promise<Result<SupplierCreditNoteDto, Code>> {
      if (!(await can(actorId, P.POST, orgId))) return forbidden()
      const amount = BigInt(input.amountMinor)
      if (amount <= 0n) return failWith(Err.SUPPLIER_CREDIT_NOTE_VALUE_NOT_POSITIVE)
      try {
        await repo.transaction(async (tx) => {
          const note = await repo.lockNote(orgId, id, tx)
          if (!note) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_NOT_FOUND)
          if (note.status !== "POSTED") throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_NOT_POSTED)
          if (BigInt(note.unappliedAmount) <= 0n) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_NO_UNAPPLIED)
          if (amount > BigInt(note.unappliedAmount)) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_EXCEEDS_UNAPPLIED)
          const bill = await repo.loadBillForApply(orgId, input.vendorBillId, tx)
          if (!bill || bill.status !== "POSTED" || bill.partyId !== note.partyId || bill.currency !== note.currency) {
            throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_APPLY_BILL_INVALID)
          }
          const outstanding = (await repo.lockBillOutstanding(orgId, [bill.id], tx)).get(bill.id) ?? 0n
          if (amount > outstanding) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_EXCEEDS_BILL_OUTSTANDING)
          await repo.addAllocation(orgId, id, bill.id, Number(amount), tx)
          await repo.updateHeader(
            orgId,
            id,
            { allocatedAmount: note.allocatedAmount + Number(amount), unappliedAmount: note.unappliedAmount - Number(amount) },
            tx
          )
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code)
        throw err
      }
      await audit(orgId, actorId, SUPPLIER_CREDIT_NOTE_AUDIT_EVENTS.APPLIED, id, { vendorBillId: input.vendorBillId, amountMinor: input.amountMinor })
      return loadDto(orgId, id)
    },

    /**
     * The supplier pays back unapplied credit (#968): Dr Cash/Bank, Cr Accounts Payable, dated the refund
     * date. The settled part moves from unapplied to refunded_amount, keeping the header invariant
     * (allocated + withheld + refunded + unapplied = total) and AP reconciliation tying.
     */
    async refund(actorId: string, orgId: string, id: string, input: RefundSupplierCreditNoteInput): Promise<Result<SupplierCreditNoteDto, Code>> {
      if (!(await can(actorId, P.POST, orgId))) return forbidden()
      const amount = BigInt(input.amountMinor)
      if (amount <= 0n) return failWith(Err.SUPPLIER_CREDIT_NOTE_VALUE_NOT_POSITIVE)
      let replayed = false
      try {
        await repo.transaction(async (tx) => {
          const note = await repo.lockNote(orgId, id, tx)
          if (!note) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_NOT_FOUND)
          if (note.status !== "POSTED") throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_NOT_POSTED)
          // Idempotent retry (#968): the same key already posted this refund; return it, never pay twice.
          if (input.idempotencyKey) {
            const existing = await repo.findRefundJournal(orgId, input.idempotencyKey, tx)
            if (existing) {
              if (existing.sourceRef !== note.number || BigInt(existing.amount) !== amount) {
                throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_POSTING_FAILED)
              }
              replayed = true
              return
            }
          }
          if (BigInt(note.unappliedAmount) <= 0n) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_NO_UNAPPLIED)
          if (amount > BigInt(note.unappliedAmount)) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_EXCEEDS_UNAPPLIED)
          const journal = await deps.accounting.postBusinessEvent(
            actorId,
            orgId,
            {
              event: "supplier_refund",
              amountMinor: amount.toString(),
              method: input.method,
              paymentAccountId: input.paymentAccountId,
              // One refund journal per operation; the note row lock and the unapplied decrement in this
              // same transaction are what stop the total refunded exceeding the unapplied credit. The
              // idempotency key, when given, is the journal source id the unique index guards.
              sourceId: input.idempotencyKey ?? globalThis.crypto.randomUUID(),
              sourceRef: note.number,
              date: input.refundDate,
            },
            tx
          )
          if (!journal.success) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_POSTING_FAILED)
          await repo.updateHeader(
            orgId,
            id,
            { refundedAmount: note.refundedAmount + Number(amount), unappliedAmount: note.unappliedAmount - Number(amount) },
            tx
          )
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code)
        throw err
      }
      if (!replayed) {
        await audit(orgId, actorId, SUPPLIER_CREDIT_NOTE_AUDIT_EVENTS.REFUNDED, id, { amountMinor: input.amountMinor, method: input.method })
      }
      return loadDto(orgId, id)
    },

    /** POSTED -> REVERSED, atomically: the journal is reversed and the bill allocations are released. */
    async reverse(actorId: string, orgId: string, id: string, input: ReverseSupplierCreditNoteInput): Promise<Result<SupplierCreditNoteDto, Code>> {
      if (!(await can(actorId, P.REVERSE, orgId))) return forbidden()
      try {
        await repo.transaction(async (tx) => {
          const locked = await repo.lockNote(orgId, id, tx)
          if (!locked) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_NOT_FOUND)
          const current = await repo.findAggregate(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_NOT_FOUND)
          if (current.row.status !== "POSTED") throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_NOT_POSTED)
          // A refunded part settled in cash (#968): money already came back, so reversing the credit
          // would credit AP twice. Applied parts release fine.
          if (locked.refundedAmount > 0) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_SETTLED)
          await repo.lockReceipt(orgId, current.row.purchaseReceiptId, tx)
          if (current.row.journalEntryId) {
            const journal = await deps.accounting.reverseJournalEntry(
              actorId,
              orgId,
              current.row.journalEntryId,
              { description: `Reversal of ${current.row.number}` },
              tx
            )
            if (!journal.success) throw new PostingAbort(Err.SUPPLIER_CREDIT_NOTE_POSTING_FAILED)
          }
          await repo.replaceAllocations(orgId, id, [], tx)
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
      await audit(orgId, actorId, SUPPLIER_CREDIT_NOTE_AUDIT_EVENTS.REVERSED, id, { reason: input.reason })
      return loadDto(orgId, id)
    },
  }
}

export type SupplierCreditNoteService = ReturnType<typeof createSupplierCreditNoteService>
