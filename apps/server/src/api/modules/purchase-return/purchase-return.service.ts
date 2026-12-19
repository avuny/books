import {
  PURCHASE_RETURN_AUDIT_EVENTS,
  PURCHASE_RETURN_NUMBER_PAD,
  PURCHASE_RETURN_NUMBER_PREFIX,
  PURCHASE_RETURN_SOURCE_TYPE,
  PurchaseReturnErrorCode as Err,
  RoleErrorCode,
  addQty,
  cmpQty,
  isPositiveQty,
  mulQty,
  purchaseReturnTranslationsEn,
  subQty,
  type ActivityLogAction,
  type CreatePurchaseReturnInput,
  type PurchaseReturnDto,
  type PurchaseReturnLineInput,
  type PurchaseReturnRefusal,
  type PurchaseReturnListResponse,
  type ReturnableResponse,
  type ReversePurchaseReturnInput,
  type UpdatePurchaseReturnInput,
} from "@avuny/contracts"
import type { PurchaseReceiptLine, Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { toPurchaseReturnDto } from "./purchase-return.mapper.js"
import { PURCHASE_RETURN_PERMISSIONS as P } from "./purchase-return.permissions.js"
import type { Code, NewReturnLine, PurchaseReturnServiceDeps, ReceiptLineQuantities } from "./purchase-return.types.js"

const message = (code: Err) => purchaseReturnTranslationsEn.errors[code]

/**
 * The figures a refusal was decided on, as the server counted them (#1652).
 *
 * The message the client shows is the translated code message and carries no number, so the number travels
 * beside it: the screen renders what the server enforced, from the same locked read, instead of asking the
 * returnable endpoint again a moment later and showing a different figure. The request log keeps the
 * sentence, because that is what a person reading logs is looking for.
 */
const refusalLogLine = (code: Err, r: PurchaseReturnRefusal) =>
  `${message(code)} [${r.against} line ${r.purchaseReceiptLineId}: requested ${r.requestedBaseQty}; ` +
  `billed ${r.billedRemainingBaseQty} and unbilled ${r.unbilledRemainingBaseQty} remain]`

const failWith = (code: Err, refusal?: PurchaseReturnRefusal) =>
  fail({
    error: code,
    msg: refusal ? refusalLogLine(code, refusal) : message(code),
    meta: refusal ? { refusal } : undefined,
  })

/** Thrown inside a posting transaction to roll everything back and report one code. */
class PostingAbort extends Error {
  constructor(readonly code: Err, readonly refusal?: PurchaseReturnRefusal) {
    super(code)
  }
}

export const formatPurchaseReturnNumber = (seq: number) =>
  `${PURCHASE_RETURN_NUMBER_PREFIX}${String(seq).padStart(PURCHASE_RETURN_NUMBER_PAD, "0")}`

const positive = (q: string) => (cmpQty(q, "0") > 0 ? q : "0")

/**
 * What a receipt line can still return, split by bucket (spec PR4, PR16).
 * Unbilled: accepted - billed - returned unbilled (the same figure vendor billing treats as billable).
 * Billed: billed - returned billed.
 */
export function returnableBuckets(q: ReceiptLineQuantities) {
  return {
    unbilled: positive(subQty(subQty(q.accepted, q.billed), q.returnedUnbilled)),
    billed: positive(subQty(q.billed, q.returnedBilled)),
  }
}

export function createPurchaseReturnService(deps: PurchaseReturnServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: (typeof P)[keyof typeof P], orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  const forbidden = () =>
    fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

  const audit = (orgId: string, actorId: string, action: string, resourceId: string, metadata?: Record<string, unknown>) =>
    deps.activityLog.record({ orgId, actorId, action: action as ActivityLogAction, resourceId, metadata })

  const loadDto = async (orgId: string, id: string, tx?: Tx): Promise<Result<PurchaseReturnDto, Code>> => {
    const detail = await repo.findDetail(orgId, id, tx)
    if (!detail) return failWith(Err.PURCHASE_RETURN_NOT_FOUND)
    return ok({ data: toPurchaseReturnDto(detail.row, detail.lines) })
  }

  /** Turns the typed lines into rows: item, unit, factor and batch come from the receipt line, never from the caller. */
  const buildLines = async (
    orgId: string,
    receiptLines: readonly PurchaseReceiptLine[],
    inputs: readonly PurchaseReturnLineInput[]
  ): Promise<Result<NewReturnLine[], Code>> => {
    const seen = new Set<string>()
    const built: NewReturnLine[] = []
    for (const [i, input] of inputs.entries()) {
      const rl = receiptLines.find((l) => l.id === input.purchaseReceiptLineId)
      if (!rl) return failWith(Err.PURCHASE_RETURN_LINE_NOT_ON_RECEIPT)
      const key = `${rl.id}:${input.against}`
      if (seen.has(key)) return failWith(Err.PURCHASE_RETURN_DUPLICATE_LINES)
      seen.add(key)
      if (!isPositiveQty(input.quantity)) return failWith(Err.PURCHASE_RETURN_QUANTITY_NOT_POSITIVE)
      const location = await repo.findLocation(orgId, input.locationId)
      if (!location || !location.isStockable) return failWith(Err.PURCHASE_RETURN_LOCATION_INVALID)
      built.push({
        lineNo: i + 1,
        purchaseReceiptLineId: rl.id,
        itemId: rl.itemId,
        warehouseId: location.warehouseId,
        locationId: location.id,
        unitId: rl.unitId,
        baseUnitFactorSnapshot: rl.baseUnitFactorSnapshot,
        quantity: input.quantity,
        baseQuantity: mulQty(input.quantity, rl.baseUnitFactorSnapshot),
        batchId: rl.batchId ?? null,
        against: input.against,
        engineCostAmount: 0,
      })
    }
    return ok({ data: built })
  }

  return {
    async createForReceipt(
      actorId: string,
      orgId: string,
      receiptId: string,
      input: CreatePurchaseReturnInput
    ): Promise<Result<PurchaseReturnDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()
      const receipt = await repo.loadReceipt(orgId, receiptId, { lock: false })
      if (!receipt) return failWith(Err.PURCHASE_RETURN_RECEIPT_NOT_FOUND)
      if (receipt.row.status !== "POSTED") return failWith(Err.PURCHASE_RETURN_RECEIPT_NOT_POSTED)
      if (input.returnDate < receipt.row.receiptDate) return failWith(Err.PURCHASE_RETURN_DATE_BEFORE_RECEIPT)
      if (input.lines.length === 0) return failWith(Err.PURCHASE_RETURN_NO_LINES)
      const built = await buildLines(orgId, receipt.lines, input.lines)
      if (!built.success) return built

      let createdId: string | null = null
      for (let attempt = 0; attempt < 5 && !createdId; attempt++) {
        const inserted = await repo.insertAggregate(
          orgId,
          {
            number: formatPurchaseReturnNumber((await repo.maxNumberSuffix(orgId)) + 1),
            purchaseReceiptId: receiptId,
            partyId: receipt.row.partyId,
            returnDate: input.returnDate,
            reason: input.reason ?? null,
            notes: input.notes ?? null,
            status: "DRAFT",
            currency: receipt.row.currency,
            totalCost: 0,
            createdBy: actorId,
          },
          built.data
        )
        if (inserted.ok) createdId = inserted.row.id
      }
      if (!createdId) return failWith(Err.PURCHASE_RETURN_NUMBER_TAKEN)
      await audit(orgId, actorId, PURCHASE_RETURN_AUDIT_EVENTS.CREATED, createdId)
      return loadDto(orgId, createdId)
    },

    async listByReceipt(actorId: string, orgId: string, receiptId: string): Promise<Result<PurchaseReturnListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      if (!(await repo.loadReceipt(orgId, receiptId, { lock: false }))) return failWith(Err.PURCHASE_RETURN_RECEIPT_NOT_FOUND)
      const rows = await repo.listByReceipt(orgId, receiptId)
      return ok({ data: { items: rows.map((r) => toPurchaseReturnDto(r.row, r.lines)) } })
    },

    async get(actorId: string, orgId: string, id: string): Promise<Result<PurchaseReturnDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      return loadDto(orgId, id)
    },

    /** Returnable base quantity per receipt line, billed and unbilled (spec PR4, PR16). Informational: post checks again under lock. */
    async returnable(actorId: string, orgId: string, receiptId: string): Promise<Result<ReturnableResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const receipt = await repo.loadReceipt(orgId, receiptId, { lock: false })
      if (!receipt) return failWith(Err.PURCHASE_RETURN_RECEIPT_NOT_FOUND)
      if (receipt.row.status !== "POSTED") return failWith(Err.PURCHASE_RETURN_RECEIPT_NOT_POSTED)
      const q = await repo.quantities(orgId, receipt.lines.map((l) => l.id), null)
      const lines = receipt.lines
        .filter((l) => isPositiveQty(l.acceptedBaseQty))
        .map((l) => {
          const buckets = returnableBuckets(q.get(l.id) ?? { accepted: l.acceptedBaseQty, billed: "0", returnedUnbilled: "0", returnedBilled: "0" })
          return {
            purchaseReceiptLineId: l.id,
            itemId: l.itemId,
            unitId: l.unitId,
            baseUnitFactor: l.baseUnitFactorSnapshot,
            acceptedBaseQty: l.acceptedBaseQty,
            unbilledReturnableBaseQty: buckets.unbilled,
            billedReturnableBaseQty: buckets.billed,
          }
        })
      return ok({ data: { lines } })
    },

    async update(actorId: string, orgId: string, id: string, input: UpdatePurchaseReturnInput): Promise<Result<PurchaseReturnDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.PURCHASE_RETURN_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.PURCHASE_RETURN_NOT_EDITABLE)
      const receipt = await repo.loadReceipt(orgId, current.row.purchaseReceiptId, { lock: false })
      if (!receipt) return failWith(Err.PURCHASE_RETURN_RECEIPT_NOT_FOUND)
      if (input.returnDate && input.returnDate < receipt.row.receiptDate) return failWith(Err.PURCHASE_RETURN_DATE_BEFORE_RECEIPT)

      let newLines: NewReturnLine[] | null = null
      if (input.lines) {
        const built = await buildLines(orgId, receipt.lines, input.lines)
        if (!built.success) return built
        newLines = built.data
      }
      const patch: Parameters<typeof repo.updateHeader>[2] = {}
      if (input.returnDate) patch.returnDate = input.returnDate
      if (input.reason !== undefined) patch.reason = input.reason
      if (input.notes !== undefined) patch.notes = input.notes
      await repo.transaction(async (tx) => {
        if (Object.keys(patch).length > 0) await repo.updateHeader(orgId, id, patch, tx)
        if (newLines) await repo.replaceLines(orgId, id, newLines, tx)
      })
      await audit(orgId, actorId, PURCHASE_RETURN_AUDIT_EVENTS.UPDATED, id)
      return loadDto(orgId, id)
    },

    async delete(actorId: string, orgId: string, id: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden()
      const current = await repo.findAggregate(orgId, id)
      if (!current) return failWith(Err.PURCHASE_RETURN_NOT_FOUND)
      if (current.row.status !== "DRAFT") return failWith(Err.PURCHASE_RETURN_NOT_DELETABLE)
      await repo.deleteById(orgId, id)
      await audit(orgId, actorId, PURCHASE_RETURN_AUDIT_EVENTS.DELETED, id)
      return ok({ data: { id } })
    },

    /**
     * DRAFT -> POSTED, atomically (spec PR11 to PR15): the goods leave stock at the engine cost (WAC pool value, or the
     * FIFO layers of the returned receipt line and no others), and the journal moves that cost from inventory to goods
     * received not invoiced. The whole thing rolls back on any failure.
     * Lock order: receipt lines (FOR UPDATE, shared with vendor billing and receipt reversal), then cost records.
     */
    async post(actorId: string, orgId: string, id: string): Promise<Result<PurchaseReturnDto, Code>> {
      if (!(await can(actorId, P.POST, orgId))) return forbidden()
      try {
        await repo.transaction(async (tx) => {
          const current = await repo.findAggregate(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.PURCHASE_RETURN_NOT_FOUND)
          if (current.row.status === "POSTED") throw new PostingAbort(Err.PURCHASE_RETURN_ALREADY_POSTED)
          if (current.row.status !== "DRAFT") throw new PostingAbort(Err.PURCHASE_RETURN_NOT_POSTED)
          if (current.lines.length === 0) throw new PostingAbort(Err.PURCHASE_RETURN_NO_LINES)

          const receipt = await repo.loadReceipt(orgId, current.row.purchaseReceiptId, { lock: true }, tx)
          if (!receipt) throw new PostingAbort(Err.PURCHASE_RETURN_RECEIPT_NOT_FOUND)
          if (receipt.row.status !== "POSTED") throw new PostingAbort(Err.PURCHASE_RETURN_RECEIPT_NOT_POSTED)
          if (current.row.returnDate < receipt.row.receiptDate) throw new PostingAbort(Err.PURCHASE_RETURN_DATE_BEFORE_RECEIPT)

          // Returnable quantity as it is now, with the receipt lines locked: bills and returns that posted since the draft count.
          const q = await repo.quantities(orgId, current.lines.map((l) => l.purchaseReceiptLineId), id, tx)
          for (const l of current.lines) {
            const qty = q.get(l.purchaseReceiptLineId)
            if (!qty) throw new PostingAbort(Err.PURCHASE_RETURN_LINE_NOT_ON_RECEIPT)
            const buckets = returnableBuckets(qty)
            const bucket = l.against === "BILLED" ? buckets.billed : buckets.unbilled
            if (cmpQty(l.baseQuantity, bucket) > 0) {
              const total = addQty(buckets.billed, buckets.unbilled)
              /**
               * #1652: three different problems used to share two codes, and the one that fired was the
               * one that named nothing. A line asked to return against BILLED while nothing is billed
               * *and posted* is not the user's arithmetic: the bill exists but has not been posted, and
               * the billed bucket counts only posted bills. Say so, and name what is actually available.
               */
              const refusal: PurchaseReturnRefusal = {
                purchaseReceiptLineId: l.purchaseReceiptLineId,
                against: l.against,
                requestedBaseQty: l.baseQuantity,
                billedRemainingBaseQty: buckets.billed,
                unbilledRemainingBaseQty: buckets.unbilled,
              }
              /**
               * #1652 review: "post the vendor bill first" is only true when nothing is billed at all. A line whose
               * billed quantity is already used up by returns also leaves the billed bucket at zero, and telling that
               * person to post a bill that is already posted sends them to look for a bill that exists. That case falls
               * through to the ordinary refusal, whose figures say what is actually left.
               */
              if (l.against === "BILLED" && cmpQty(qty.billed, "0") === 0 && cmpQty(l.baseQuantity, total) <= 0) {
                throw new PostingAbort(Err.PURCHASE_RETURN_BILLED_NOT_POSTED, refusal)
              }
              if (cmpQty(bucket, "0") > 0 && cmpQty(l.baseQuantity, total) <= 0) {
                throw new PostingAbort(Err.PURCHASE_RETURN_LINE_PARTLY_BILLED, refusal)
              }
              throw new PostingAbort(Err.PURCHASE_RETURN_EXCEEDS_RETURNABLE, refusal)
            }
          }

          // The movement line of the receipt that put each returned line's goods in (the FIFO layers hang on it).
          const receiptMovementLineId = new Map<string, string>()
          if (receipt.row.stockMovementId) {
            const movementLines = await repo.findMovementLines(orgId, receipt.row.stockMovementId, tx)
            const accepted = receipt.lines.filter((l) => isPositiveQty(l.acceptedBaseQty))
            for (const [i, l] of accepted.entries()) {
              const ml = movementLines.find((m) => m.lineNo === i + 1)
              if (ml) receiptMovementLineId.set(l.id, ml.id)
            }
          }

          const moved = await deps.stockMovement.post(
            actorId,
            orgId,
            {
              type: "purchase_return",
              sourceType: PURCHASE_RETURN_SOURCE_TYPE,
              sourceId: current.row.id,
              sourceRef: current.row.number,
              postedAt: new Date(`${current.row.returnDate}T00:00:00.000Z`).toISOString(),
              currency: current.row.currency,
              lines: current.lines.map((l) => ({
                itemId: l.itemId,
                batchId: l.batchId ?? undefined,
                fromLocationId: l.locationId,
                quantity: l.baseQuantity,
              })),
            },
            tx,
            { reportCosted: true }
          )
          if (!moved.success) {
            throw new PostingAbort(
              moved.error === "STOCK_MOVEMENT_INSUFFICIENT_STOCK" ? Err.PURCHASE_RETURN_STOCK_NOT_AVAILABLE : Err.PURCHASE_RETURN_POSTING_FAILED
            )
          }
          const movementLines = [...moved.data.lines].sort((a, b) => a.lineNo - b.lineNo)

          let totalCost = 0n
          for (const [i, l] of current.lines.entries()) {
            const out = movementLines[i]
            if (!out) throw new PostingAbort(Err.PURCHASE_RETURN_POSTING_FAILED)
            let cost: bigint
            if (await repo.isWeightedAverage(orgId, l.itemId, tx)) {
              // The pool is global: the engine already costed this line at the pool average.
              const v = moved.data.costedOutByLineId?.[out.id]
              if (v === undefined) throw new PostingAbort(Err.PURCHASE_RETURN_POSTING_FAILED)
              cost = BigInt(v)
            } else {
              const sourceLine = receiptMovementLineId.get(l.purchaseReceiptLineId)
              if (!sourceLine) throw new PostingAbort(Err.PURCHASE_RETURN_LAYER_UNAVAILABLE)
              const { taken, uncoveredQty } = await deps.costing.consumeLayersOfSourceLine(
                { orgId, sourceMovementLineId: sourceLine, qty: l.baseQuantity, outgoingMovementLineId: out.id },
                tx
              )
              // Never fall back to other receipts' layers: a short quantity fails the whole post (decision 2).
              if (isPositiveQty(uncoveredQty)) throw new PostingAbort(Err.PURCHASE_RETURN_LAYER_UNAVAILABLE)
              cost = taken.reduce((n, t) => n + BigInt(t.value), 0n)
            }
            totalCost += cost
            await repo.setLineCost(orgId, l.id, Number(cost), tx)
          }

          let journalEntryId: string | null = null
          if (totalCost > 0n) {
            const journal = await deps.accounting.postBusinessEvent(
              actorId,
              orgId,
              {
                event: "supplier_return_goods",
                inventoryCostMinor: totalCost.toString(),
                sourceId: current.row.id,
                sourceRef: current.row.number,
                date: current.row.returnDate,
              },
              tx
            )
            if (!journal.success) throw new PostingAbort(Err.PURCHASE_RETURN_POSTING_FAILED)
            journalEntryId = journal.data.id
          }

          await repo.updateHeader(
            orgId,
            id,
            { status: "POSTED", postedAt: new Date(), postedBy: actorId, stockMovementId: moved.data.id, journalEntryId, totalCost: Number(totalCost) },
            tx
          )
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code, err.refusal)
        throw err
      }
      await audit(orgId, actorId, PURCHASE_RETURN_AUDIT_EVENTS.POSTED, id)
      return loadDto(orgId, id)
    },

    /**
     * POSTED -> REVERSED, atomically (spec PR17, PR18): the goods come back at the recorded cost (FIFO allocations are
     * restored, a WAC value is put back by the engine) and the journal is reversed.
     */
    async reverse(actorId: string, orgId: string, id: string, input: ReversePurchaseReturnInput): Promise<Result<PurchaseReturnDto, Code>> {
      if (!(await can(actorId, P.REVERSE, orgId))) return forbidden()
      try {
        await repo.transaction(async (tx) => {
          const current = await repo.findAggregate(orgId, id, tx)
          if (!current) throw new PostingAbort(Err.PURCHASE_RETURN_NOT_FOUND)
          if (current.row.status !== "POSTED") throw new PostingAbort(Err.PURCHASE_RETURN_NOT_POSTED)
          // Same lock as post, vendor billing and receipt reversal.
          await repo.loadReceipt(orgId, current.row.purchaseReceiptId, { lock: true }, tx)
          if (await repo.hasPostedCreditNotes(orgId, id, tx)) throw new PostingAbort(Err.PURCHASE_RETURN_HAS_DOWNSTREAM)

          if (current.row.stockMovementId) {
            const original = await repo.findMovementLines(orgId, current.row.stockMovementId, tx)
            const reversed = await deps.stockMovement.reverse(
              actorId,
              orgId,
              current.row.stockMovementId,
              { note: `Reversal of ${current.row.number}` },
              tx
            )
            if (!reversed.success) throw new PostingAbort(Err.PURCHASE_RETURN_STOCK_ALREADY_USED)
            for (const l of current.lines) {
              if (await repo.isWeightedAverage(orgId, l.itemId, tx)) continue
              const out = original.find((m) => m.lineNo === l.lineNo)
              if (!out) throw new PostingAbort(Err.PURCHASE_RETURN_POSTING_FAILED)
              await deps.costing.restoreAllocationsOfLine(orgId, out.id, tx)
            }
          }
          if (current.row.journalEntryId) {
            const journal = await deps.accounting.reverseJournalEntry(
              actorId,
              orgId,
              current.row.journalEntryId,
              { description: `Reversal of ${current.row.number}` },
              tx
            )
            if (!journal.success) throw new PostingAbort(Err.PURCHASE_RETURN_POSTING_FAILED)
          }
          await repo.updateHeader(
            orgId,
            id,
            { status: "REVERSED", reversedAt: new Date(), reversedBy: actorId, reverseReason: input.reason },
            tx
          )
        })
      } catch (err) {
        if (err instanceof PostingAbort) return failWith(err.code, err.refusal)
        throw err
      }
      await audit(orgId, actorId, PURCHASE_RETURN_AUDIT_EVENTS.REVERSED, id, { reason: input.reason })
      return loadDto(orgId, id)
    },
  }
}

export type PurchaseReturnService = ReturnType<typeof createPurchaseReturnService>
