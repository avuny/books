import {
  RoleErrorCode,
  SALES_CREDIT_NOTE_AUDIT_EVENTS,
  SALES_CREDIT_NOTE_NUMBER_PAD,
  SALES_CREDIT_NOTE_NUMBER_PREFIX,
  SalesCreditNoteErrorCode as Err,
  salesCreditNoteTranslationsEn,
  splitCreditAmount,
  type ActivityLogAction,
  type CreateSalesCreditNoteInput,
  type RefundSalesCreditNoteInput,
  type ReverseSalesCreditNoteInput,
  type SalesCreditNoteDto,
  type SalesCreditNoteListResponse,
  type UpdateSalesCreditNoteInput,
} from "@avuny/contracts"
import type { Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { toSalesCreditNoteDto } from "./sales-credit-note.mapper.js"
import { SALES_CREDIT_NOTE_PERMISSIONS as P } from "./sales-credit-note.permissions.js"
import type { Code, SalesCreditNoteListFilter, SalesCreditNoteServiceDeps } from "./sales-credit-note.types.js"

const message = (code: Err) => salesCreditNoteTranslationsEn.errors[code]
const failWith = (code: Err) => fail({ error: code, msg: message(code) })

/** Thrown inside a posting transaction to roll everything back and report one code. */
class PostingAbort extends Error {
  constructor(readonly code: Err) {
    super(code)
  }
}

export const formatSalesCreditNoteNumber = (seq: number) =>
  `${SALES_CREDIT_NOTE_NUMBER_PREFIX}${String(seq).padStart(SALES_CREDIT_NOTE_NUMBER_PAD, "0")}`

export function createSalesCreditNoteService(deps: SalesCreditNoteServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: (typeof P)[keyof typeof P], orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  const forbidden = () =>
    fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

  const audit = (orgId: string, actorId: string, action: string, resourceId: string, metadata?: Record<string, unknown>) =>
    deps.activityLog.record({ orgId, actorId, action: action as ActivityLogAction, resourceId, metadata })

  const loadDto = async (orgId: string, id: string, tx?: Tx): Promise<Result<SalesCreditNoteDto, Code>> => {
    const row = await repo.findDetail(orgId, id, tx)
    if (!row) return failWith(Err.SALES_CREDIT_NOTE_NOT_FOUND)
    return ok({ data: toSalesCreditNoteDto(row) })
  }

  /** The invoice must be posted and cumulative credits must fit in the invoice total (#968: a paid invoice can be credited; the overpaid part is refundable, never a backdated payment reversal). */
  const checkAgainstInvoice = async (
    orgId: string,
    invoiceId: string,
    grossMinor: string,
    opts: { excludeCreditNoteId?: string; lock?: boolean },
    tx?: Tx
  ) => {
    const found = await repo.loadCreditableInvoice(orgId, invoiceId, opts, tx)
    if (!found) return failWith(Err.SALES_CREDIT_NOTE_INVOICE_NOT_FOUND)
    if (found.invoice.status !== "POSTED") return failWith(Err.SALES_CREDIT_NOTE_INVOICE_NOT_POSTED)
    const gross = BigInt(grossMinor)
    if (gross <= 0n) return failWith(Err.SALES_CREDIT_NOTE_AMOUNT_NOT_POSITIVE)
    const total = BigInt(found.invoice.totalAmount)
    const withheldTotal = BigInt(found.invoice.withheldAmount)
    // The credit amount is gross (net + tax, #972). Cumulative credits cannot exceed the invoice
    // total; payments no longer shrink the cap (#968), they make the credited part refundable instead.
    if (gross + BigInt(found.creditedAmount) > total) return failWith(Err.SALES_CREDIT_NOTE_EXCEEDS_OUTSTANDING)
    const { net, tax } = splitCreditAmount(String(found.invoice.taxAmount), String(found.invoice.totalAmount), grossMinor)
    // Draft estimate of the withheld share; posting replaces it with the snapshot share when one exists.
    const withheld = total > 0n ? (gross * withheldTotal * 2n + total) / (total * 2n) : 0n
    return ok({ data: { invoice: found.invoice, net: Number(net), tax: Number(tax), withheld: Number(withheld), total: Number(gross) } })
  }

  /** A note created from a return persists the link (#967) so return reversal is blocked while the note is live. */
  const checkReturnLink = async (orgId: string, returnId: string, invoicePartyId: string) => {
    const ret = await repo.findReturn(orgId, returnId)
    if (!ret) return failWith(Err.SALES_CREDIT_NOTE_RETURN_NOT_FOUND)
    if (ret.status !== "POSTED") return failWith(Err.SALES_CREDIT_NOTE_RETURN_NOT_POSTED)
    if (ret.partyId !== invoicePartyId) return failWith(Err.SALES_CREDIT_NOTE_RETURN_CUSTOMER_MISMATCH)
    return ok({ data: ret })
  }

  return {
    async create(actorId: string, orgId: string, input: CreateSalesCreditNoteInput): Promise<Result<SalesCreditNoteDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()
      const checked = await checkAgainstInvoice(orgId, input.salesInvoiceId, input.amountMinor, {})
      if (!checked.success) return checked
      if (input.salesReturnId) {
        const linked = await checkReturnLink(orgId, input.salesReturnId, checked.data.invoice.partyId)
        if (!linked.success) return linked
      }

      let createdId: string | null = null
      for (let attempt = 0; attempt < 5 && !createdId; attempt++) {
        const inserted = await repo.insert(orgId, {
          number: formatSalesCreditNoteNumber((await repo.maxNumberSuffix(orgId)) + 1),
          salesInvoiceId: input.salesInvoiceId,
          salesReturnId: input.salesReturnId ?? null,
          partyId: checked.data.invoice.partyId,
          customerNameSnapshot: checked.data.invoice.customerNameSnapshot ?? null,
          creditDate: input.creditDate,
          reason: input.reason,
          notes: input.notes ?? null,
          currency: checked.data.invoice.currency,
          netAmount: checked.data.net,
          taxAmount: checked.data.tax,
          withheldAmount: checked.data.withheld,
          refundedAmount: 0,
          totalAmount: checked.data.total,
          status: "DRAFT",
          createdBy: actorId,
        })
        if (inserted.ok) createdId = inserted.row.id
      }
      if (!createdId) return failWith(Err.SALES_CREDIT_NOTE_NUMBER_TAKEN)
      await audit(orgId, actorId, SALES_CREDIT_NOTE_AUDIT_EVENTS.CREATED, createdId)
      return loadDto(orgId, createdId)
    },

    async list(actorId: string, orgId: string, filter: SalesCreditNoteListFilter): Promise<Result<SalesCreditNoteListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const rows = await repo.list(orgId, filter)
      return ok({ data: { items: rows.map(toSalesCreditNoteDto) } })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<SalesCreditNoteDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      return loadDto(orgId, id)
    },

    async update(actorId: string, orgId: string, id: string, input: UpdateSalesCreditNoteInput): Promise<Result<SalesCreditNoteDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const current = await repo.findById(orgId, id)
      if (!current) return failWith(Err.SALES_CREDIT_NOTE_NOT_FOUND)
      if (current.status !== "DRAFT") return failWith(Err.SALES_CREDIT_NOTE_NOT_EDITABLE)

      const patch: Parameters<typeof repo.updateHeader>[2] = {}
      if (input.salesReturnId !== undefined) {
        if (input.salesReturnId) {
          const invoice = await repo.loadCreditableInvoice(orgId, current.salesInvoiceId, {})
          if (!invoice) return failWith(Err.SALES_CREDIT_NOTE_INVOICE_NOT_FOUND)
          const linked = await checkReturnLink(orgId, input.salesReturnId, invoice.invoice.partyId)
          if (!linked.success) return linked
        }
        patch.salesReturnId = input.salesReturnId ?? null
      }
      if (input.creditDate) patch.creditDate = input.creditDate
      if (input.reason) patch.reason = input.reason
      if (input.notes !== undefined) patch.notes = input.notes
      if (input.amountMinor) {
        const checked = await checkAgainstInvoice(orgId, current.salesInvoiceId, input.amountMinor, { excludeCreditNoteId: id })
        if (!checked.success) return checked
        patch.netAmount = checked.data.net
        patch.taxAmount = checked.data.tax
        patch.withheldAmount = checked.data.withheld
        patch.totalAmount = checked.data.total
      }
      await repo.updateHeader(orgId, id, patch)
      await audit(orgId, actorId, SALES_CREDIT_NOTE_AUDIT_EVENTS.UPDATED, id)
      return loadDto(orgId, id)
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden()
      const current = await repo.findById(orgId, id)
      if (!current) return failWith(Err.SALES_CREDIT_NOTE_NOT_FOUND)
      if (current.status !== "DRAFT") return failWith(Err.SALES_CREDIT_NOTE_NOT_DELETABLE)
      await repo.deleteById(orgId, id)
      await audit(orgId, actorId, SALES_CREDIT_NOTE_AUDIT_EVENTS.DELETED, id)
      return ok({ data: { id } })
    },

    /** DRAFT -> POSTED: Dr Sales Returns, Dr Output VAT, Cr Accounts Receivable, Cr Withholding Tax Receivable. The invoice is locked and re-checked first. */
    async post(actorId: string, orgId: string, id: string): Promise<Result<SalesCreditNoteDto, Code>> {
      if (!(await can(actorId, P.POST, orgId))) return forbidden()
      try {
        await repo.transaction(async (tx) => {
          const current = await repo.findById(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.SALES_CREDIT_NOTE_NOT_FOUND)
          if (current.status === "POSTED") throw new PostingAbort(Err.SALES_CREDIT_NOTE_ALREADY_POSTED)
          if (current.status !== "DRAFT") throw new PostingAbort(Err.SALES_CREDIT_NOTE_NOT_EDITABLE)

          const checked = await checkAgainstInvoice(orgId, current.salesInvoiceId, String(current.totalAmount), { excludeCreditNoteId: id, lock: true }, tx)
          if (!checked.success) throw new PostingAbort(checked.error as Err)

          // T9/#972: reverse the snapshot first so the journal carries the exact withheld share it reverses.
          // An invoice without snapshot rows is legacy: nothing is written and the header share stands.
          let withheld = BigInt(checked.data.withheld)
          if (deps.taxReversal) {
            const reversed = await deps.taxReversal.reverse(
              orgId,
              {
                originalId: checked.data.invoice.id,
                creditId: current.id,
                taxDate: current.creditDate,
                originalNetMinor: BigInt(checked.data.invoice.totalAmount) - BigInt(checked.data.invoice.taxAmount),
                creditNetMinor: BigInt(checked.data.net),
                creditTaxMinor: BigInt(checked.data.tax),
              },
              tx
            )
            if (!reversed.ok) throw new PostingAbort(Err.SALES_CREDIT_NOTE_TAX_REJECTED)
            if (reversed.written > 0) withheld = reversed.withheldMinor
          }
          const journal = await deps.accounting.postBusinessEvent(
            actorId,
            orgId,
            {
              event: "sale_return_revenue",
              netMinor: String(checked.data.net),
              taxMinor: String(checked.data.tax),
              withheldMinor: withheld.toString(),
              settlement: "receivable",
              sourceId: current.id,
              sourceRef: current.number,
              date: current.creditDate,
            },
            tx
          )
          if (!journal.success) throw new PostingAbort(Err.SALES_CREDIT_NOTE_POSTING_FAILED)
          await repo.updateHeader(
            orgId,
            id,
            {
              netAmount: checked.data.net,
              taxAmount: checked.data.tax,
              withheldAmount: Number(withheld),
              status: "POSTED",
              postedAt: new Date(),
              postedBy: actorId,
              journalEntryId: journal.data.id,
            },
            tx
          )
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code)
        throw err
      }
      await audit(orgId, actorId, SALES_CREDIT_NOTE_AUDIT_EVENTS.POSTED, id)
      return loadDto(orgId, id)
    },

    /**
     * Money back to the customer for a posted credit on a paid invoice (#968): Dr Accounts Receivable,
     * Cr Cash/Bank, dated the refund date. Refundable is what the customer paid beyond what they still
     * owe after credits, capped at this note's receivable share not yet refunded.
     */
    async refund(actorId: string, orgId: string, id: string, input: RefundSalesCreditNoteInput): Promise<Result<SalesCreditNoteDto, Code>> {
      if (!(await can(actorId, P.POST, orgId))) return forbidden()
      const amount = BigInt(input.amountMinor)
      if (amount <= 0n) return failWith(Err.SALES_CREDIT_NOTE_AMOUNT_NOT_POSITIVE)
      let replayed = false
      try {
        await repo.transaction(async (tx) => {
          const current = await repo.lockNote(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.SALES_CREDIT_NOTE_NOT_FOUND)
          if (current.status !== "POSTED") throw new PostingAbort(Err.SALES_CREDIT_NOTE_NOT_POSTED)
          // Idempotent retry (#968): the same key already posted this refund; return it, never pay twice.
          if (input.idempotencyKey) {
            const existing = await repo.findRefundJournal(orgId, input.idempotencyKey, tx)
            if (existing) {
              if (existing.sourceRef !== current.number || BigInt(existing.amount) !== amount) {
                throw new PostingAbort(Err.SALES_CREDIT_NOTE_POSTING_FAILED)
              }
              replayed = true
              return
            }
          }
          const found = await repo.loadCreditableInvoice(orgId, current.salesInvoiceId, { lock: true }, tx)
          if (!found) throw new PostingAbort(Err.SALES_CREDIT_NOTE_INVOICE_NOT_FOUND)
          const netDue = BigInt(found.invoice.totalAmount) - BigInt(found.invoice.withheldAmount)
          const creditedNet = BigInt(found.creditedAmount) - BigInt(found.creditedWithheldAmount)
          const refundableOnInvoice = BigInt(found.paidAmount) + creditedNet - netDue - BigInt(found.refundedAmount)
          const noteNet = BigInt(current.totalAmount) - BigInt(current.withheldAmount)
          const refundableOnNote = noteNet - BigInt(current.refundedAmount)
          const refundable = refundableOnInvoice < refundableOnNote ? refundableOnInvoice : refundableOnNote
          if (refundable <= 0n) throw new PostingAbort(Err.SALES_CREDIT_NOTE_NOT_REFUNDABLE)
          if (amount > refundable) throw new PostingAbort(Err.SALES_CREDIT_NOTE_REFUND_EXCEEDS)
          const journal = await deps.accounting.postBusinessEvent(
            actorId,
            orgId,
            {
              event: "customer_refund",
              amountMinor: amount.toString(),
              method: input.method,
              paymentAccountId: input.paymentAccountId,
              // One refund journal per operation; the note and invoice row locks and the refunded
              // column are what stop the total refunded exceeding the refundable amount. The
              // idempotency key, when given, is the journal source id the unique index guards.
              sourceId: input.idempotencyKey ?? globalThis.crypto.randomUUID(),
              sourceRef: current.number,
              date: input.refundDate,
            },
            tx
          )
          if (!journal.success) throw new PostingAbort(Err.SALES_CREDIT_NOTE_POSTING_FAILED)
          await repo.updateHeader(orgId, id, { refundedAmount: current.refundedAmount + Number(amount) }, tx)
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code)
        throw err
      }
      if (!replayed) {
        await audit(orgId, actorId, SALES_CREDIT_NOTE_AUDIT_EVENTS.REFUNDED, id, { amountMinor: input.amountMinor, method: input.method })
      }
      return loadDto(orgId, id)
    },

    /** POSTED -> REVERSED: the journal is reversed and the invoice owes the credited amount again. */
    async reverse(actorId: string, orgId: string, id: string, input: ReverseSalesCreditNoteInput): Promise<Result<SalesCreditNoteDto, Code>> {
      if (!(await can(actorId, P.REVERSE, orgId))) return forbidden()
      try {
        await repo.transaction(async (tx) => {
          const current = await repo.lockNote(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.SALES_CREDIT_NOTE_NOT_FOUND)
          if (current.status !== "POSTED") throw new PostingAbort(Err.SALES_CREDIT_NOTE_NOT_POSTED)
          // Money already went back to the customer (#968): reversing the credit would debit the
          // receivable twice. The refund journal would have to be reversed first.
          if (current.refundedAmount > 0) throw new PostingAbort(Err.SALES_CREDIT_NOTE_REFUNDED)
          if (current.journalEntryId) {
            const journal = await deps.accounting.reverseJournalEntry(
              actorId,
              orgId,
              current.journalEntryId,
              { description: `Reversal of ${current.number}` },
              tx
            )
            if (!journal.success) throw new PostingAbort(Err.SALES_CREDIT_NOTE_POSTING_FAILED)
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
      await audit(orgId, actorId, SALES_CREDIT_NOTE_AUDIT_EVENTS.REVERSED, id, { reason: input.reason })
      return loadDto(orgId, id)
    },
  }
}

export type SalesCreditNoteService = ReturnType<typeof createSalesCreditNoteService>
