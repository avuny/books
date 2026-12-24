import {
  RoleErrorCode,
  CUSTOMER_PAYMENT_AUDIT_EVENTS,
  CUSTOMER_PAYMENT_NUMBER_PAD,
  CUSTOMER_PAYMENT_NUMBER_PREFIX,
  CustomerPaymentErrorCode as Err,
  sumAllocations,
  customerPaymentTranslationsEn,
  type ActivityLogAction,
  type CreateCustomerPaymentInput,
  type ReverseCustomerPaymentInput,
  type UpdateCustomerPaymentInput,
  type CustomerPaymentAllocationInput,
  type CustomerPaymentDto,
  type CustomerPaymentListResponse,
  type PermissionKey,
} from "@avuny/contracts"
import type { Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { toCustomerPaymentDto } from "./customer-payment.mapper.js"
import { CUSTOMER_PAYMENT_PERMISSIONS as P } from "./customer-payment.permissions.js"
import type { Code, NewAllocation, CustomerPaymentListFilter, CustomerPaymentServiceDeps } from "./customer-payment.types.js"

const message = (code: Err) => customerPaymentTranslationsEn.errors[code]
const failWith = (code: Err) => fail({ error: code, msg: message(code) })

/** Thrown inside a posting transaction to roll everything back and report one code. */
class PostingAbort extends Error {
  constructor(readonly code: Err) {
    super(code)
  }
}

export const formatCustomerPaymentNumber = (seq: number) =>
  `${CUSTOMER_PAYMENT_NUMBER_PREFIX}${String(seq).padStart(CUSTOMER_PAYMENT_NUMBER_PAD, "0")}`

const customerErrors = {
  party_not_found: Err.CUSTOMER_PAYMENT_CUSTOMER_NOT_FOUND,
  party_not_customer: Err.CUSTOMER_PAYMENT_CUSTOMER_NOT_CUSTOMER,
  party_inactive: Err.CUSTOMER_PAYMENT_CUSTOMER_INACTIVE,
} as const

export function createCustomerPaymentService(deps: CustomerPaymentServiceDeps) {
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

  const loadDto = async (orgId: string, id: string, tx?: Tx): Promise<Result<CustomerPaymentDto, Code>> => {
    const detail = await repo.findDetail(orgId, id, tx)
    if (!detail) return failWith(Err.CUSTOMER_PAYMENT_NOT_FOUND)
    return ok({ data: toCustomerPaymentDto(detail.row, detail.allocations) })
  }

  /** Checks every allocation against its invoice: posted, same customer, within the outstanding amount. */
  const buildAllocations = async (
    orgId: string,
    partyId: string,
    inputs: readonly CustomerPaymentAllocationInput[],
    opts: { excludePaymentId?: string; lock?: boolean },
    tx?: Tx
  ): Promise<Result<{ allocations: NewAllocation[]; amount: number; currency: string }, Code>> => {
    if (inputs.length === 0) return failWith(Err.CUSTOMER_PAYMENT_NO_ALLOCATIONS)
    const ids = inputs.map((i) => i.salesInvoiceId)
    if (new Set(ids).size !== ids.length) return failWith(Err.CUSTOMER_PAYMENT_DUPLICATE_INVOICES)
    const rows = await repo.loadPayableInvoices(orgId, ids, opts, tx)
    const byId = new Map(rows.map((r) => [r.invoice.id, r]))
    const built: NewAllocation[] = []
    let currency = ""
    for (const input of inputs) {
      const r = byId.get(input.salesInvoiceId)
      if (!r) return failWith(Err.CUSTOMER_PAYMENT_INVOICE_NOT_FOUND)
      if (r.invoice.status !== "POSTED") return failWith(Err.CUSTOMER_PAYMENT_INVOICE_NOT_POSTED)
      if (r.invoice.partyId !== partyId) return failWith(Err.CUSTOMER_PAYMENT_INVOICE_CUSTOMER_MISMATCH)
      const amount = BigInt(input.amountMinor)
      if (amount <= 0n) return failWith(Err.CUSTOMER_PAYMENT_AMOUNT_NOT_POSITIVE)
      if (amount > BigInt(r.invoice.totalAmount) - BigInt(r.invoice.withheldAmount) - BigInt(r.paidAmount)) return failWith(Err.CUSTOMER_PAYMENT_EXCEEDS_OUTSTANDING)
      currency ||= r.invoice.currency
      built.push({ salesInvoiceId: r.invoice.id, allocatedAmount: Number(amount) })
    }
    return ok({ data: { allocations: built, amount: Number(sumAllocations(inputs)), currency } })
  }

  return {
    async create(
      actorId: string,
      orgId: string,
      input: CreateCustomerPaymentInput,
      opts?: { skipQuota?: boolean; id?: string }
    ): Promise<Result<CustomerPaymentDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden(P.CREATE)
      const customer = await deps.customers.assertActiveCustomer(orgId, input.partyId)
      if (!customer.ok) return failWith(customerErrors[customer.reason])
      const built = await buildAllocations(orgId, input.partyId, input.allocations, {})
      if (!built.success) return built
      if (input.paymentAccountId && deps.paymentAccounts) {
        const valid = await deps.paymentAccounts.validate(orgId, {
          accountId: input.paymentAccountId,
          method: input.method,
        })
        if (!valid.ok) return failWith(Err.CUSTOMER_PAYMENT_PAYMENT_ACCOUNT_INVALID)
      }

      // The payment and its quota unit are written in one transaction, so a refused or failed
      // create never consumes quota (DOCUMENT-QUOTAS.md, rule 8).
      class QuotaRefused extends Error {}
      const insertWithQuota = async (t: Tx | undefined): Promise<string | null> => {
        let id: string | null = null
        for (let attempt = 0; attempt < 5 && !id; attempt++) {
          const inserted = await repo.insertAggregate(
            orgId,
            {
              ...(opts?.id ? { id: opts.id } : {}),
              number: formatCustomerPaymentNumber((await repo.maxNumberSuffix(orgId, t)) + 1),
              partyId: input.partyId,
              paymentDate: input.paymentDate,
              method: input.method,
              referenceNumber: input.referenceNumber?.trim() || null,
              paymentAccountId: input.paymentAccountId ?? null,
              currency: built.data.currency,
              amount: built.data.amount,
              notes: input.notes ?? null,
              status: "DRAFT",
              createdBy: actorId,
            },
            built.data.allocations,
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
      let createdId: string | null
      try {
        createdId =
          deps.quota && !opts?.skipQuota
            ? await repo.transaction((t) => insertWithQuota(t))
            : await insertWithQuota(undefined)
      } catch (err) {
        if (err instanceof QuotaRefused) return failWith(Err.CUSTOMER_PAYMENT_LIMIT_REACHED)
        throw err
      }
      if (!createdId) return failWith(Err.CUSTOMER_PAYMENT_NUMBER_TAKEN)
      await audit(orgId, actorId, CUSTOMER_PAYMENT_AUDIT_EVENTS.CREATED, createdId)
      return loadDto(orgId, createdId)
    },

    async list(actorId: string, orgId: string, filter: CustomerPaymentListFilter): Promise<Result<CustomerPaymentListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden(P.READ)
      const rows = await repo.list(orgId, filter)
      return ok({ data: { items: rows.map((r) => toCustomerPaymentDto(r.row, r.allocations)) } })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<CustomerPaymentDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden(P.READ)
      return loadDto(orgId, id)
    },

    async update(actorId: string, orgId: string, id: string, input: UpdateCustomerPaymentInput): Promise<Result<CustomerPaymentDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden(P.UPDATE)
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.CUSTOMER_PAYMENT_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.CUSTOMER_PAYMENT_NOT_EDITABLE)

      const patch: Parameters<typeof repo.updateHeader>[2] = {}
      if (input.paymentDate) patch.paymentDate = input.paymentDate
      if (input.method) patch.method = input.method
      if (input.referenceNumber !== undefined) patch.referenceNumber = input.referenceNumber?.trim() || null
      if (input.notes !== undefined) patch.notes = input.notes
      if (input.paymentAccountId !== undefined) patch.paymentAccountId = input.paymentAccountId
      const effectiveAccountId =
        input.paymentAccountId !== undefined
          ? input.paymentAccountId
          : current.row.paymentAccountId
      if (effectiveAccountId && deps.paymentAccounts) {
        const valid = await deps.paymentAccounts.validate(orgId, {
          accountId: effectiveAccountId,
          method: input.method ?? current.row.method,
        })
        if (!valid.ok) return failWith(Err.CUSTOMER_PAYMENT_PAYMENT_ACCOUNT_INVALID)
      }
      let newAllocations: NewAllocation[] | null = null
      if (input.allocations) {
        const built = await buildAllocations(orgId, current.row.partyId, input.allocations, { excludePaymentId: id })
        if (!built.success) return built
        newAllocations = built.data.allocations
        patch.amount = built.data.amount
        patch.currency = built.data.currency
      }
      await repo.transaction(async (tx) => {
        if (Object.keys(patch).length > 0) await repo.updateHeader(orgId, id, patch, tx)
        if (newAllocations) await repo.replaceAllocations(orgId, id, newAllocations, tx)
      })
      await audit(orgId, actorId, CUSTOMER_PAYMENT_AUDIT_EVENTS.UPDATED, id)
      return loadDto(orgId, id)
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden(P.DELETE)
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.CUSTOMER_PAYMENT_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.CUSTOMER_PAYMENT_NOT_DELETABLE)
      await repo.deleteById(orgId, id)
      await audit(orgId, actorId, CUSTOMER_PAYMENT_AUDIT_EVENTS.DELETED, id)
      return ok({ data: { id } })
    },

    /** DRAFT -> POSTED: Dr Cash or Bank by method, Cr Accounts Receivable. Invoices are locked and re-checked first. */
    async post(actorId: string, orgId: string, id: string): Promise<Result<CustomerPaymentDto, Code>> {
      if (!(await can(actorId, P.POST, orgId))) return forbidden(P.POST)
      try {
        await repo.transaction(async (tx) => {
          const current = await repo.findAggregate(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.CUSTOMER_PAYMENT_NOT_FOUND)
          if (current.row.status === "POSTED") throw new PostingAbort(Err.CUSTOMER_PAYMENT_ALREADY_POSTED)
          if (current.row.status !== "DRAFT") throw new PostingAbort(Err.CUSTOMER_PAYMENT_NOT_EDITABLE)
          const customer = await deps.customers.assertActiveCustomer(orgId, current.row.partyId, tx)
          if (!customer.ok) throw new PostingAbort(customerErrors[customer.reason])

          const built = await buildAllocations(
            orgId,
            current.row.partyId,
            current.allocations.map((a) => ({ salesInvoiceId: a.salesInvoiceId, amountMinor: String(a.allocatedAmount) })),
            { excludePaymentId: id, lock: true },
            tx
          )
          if (!built.success) throw new PostingAbort(built.error as Err)
          if (built.data.amount <= 0) throw new PostingAbort(Err.CUSTOMER_PAYMENT_AMOUNT_NOT_POSITIVE)

          const journal = await deps.accounting.postBusinessEvent(
            actorId,
            orgId,
            {
              event: "customer_payment",
              amountMinor: String(built.data.amount),
              method: current.row.method,
              ...(current.row.paymentAccountId ? { paymentAccountId: current.row.paymentAccountId } : {}),
              sourceId: current.row.id,
              sourceRef: current.row.number,
              date: current.row.paymentDate,
            },
            tx
          )
          if (!journal.success) throw new PostingAbort(Err.CUSTOMER_PAYMENT_POSTING_FAILED)
          await repo.updateHeader(
            orgId,
            id,
            { amount: built.data.amount, status: "POSTED", postedAt: new Date(), postedBy: actorId, journalEntryId: journal.data.id },
            tx
          )
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code)
        throw err
      }
      await audit(orgId, actorId, CUSTOMER_PAYMENT_AUDIT_EVENTS.POSTED, id)
      return loadDto(orgId, id)
    },

    /** POSTED -> REVERSED: the journal is reversed and the invoices owe the amount again. */
    async reverse(actorId: string, orgId: string, id: string, input: ReverseCustomerPaymentInput): Promise<Result<CustomerPaymentDto, Code>> {
      if (!(await can(actorId, P.REVERSE, orgId))) return forbidden(P.REVERSE)
      try {
        await repo.transaction(async (tx) => {
          const current = await repo.findAggregate(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.CUSTOMER_PAYMENT_NOT_FOUND)
          if (current.row.status !== "POSTED") throw new PostingAbort(Err.CUSTOMER_PAYMENT_NOT_POSTED)
          if (current.row.journalEntryId) {
            const journal = await deps.accounting.reverseJournalEntry(
              actorId,
              orgId,
              current.row.journalEntryId,
              { description: `Reversal of ${current.row.number}` },
              tx
            )
            if (!journal.success) throw new PostingAbort(Err.CUSTOMER_PAYMENT_POSTING_FAILED)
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
      await audit(orgId, actorId, CUSTOMER_PAYMENT_AUDIT_EVENTS.REVERSED, id, { reason: input.reason })
      return loadDto(orgId, id)
    },
  }
}

export type CustomerPaymentService = ReturnType<typeof createCustomerPaymentService>
