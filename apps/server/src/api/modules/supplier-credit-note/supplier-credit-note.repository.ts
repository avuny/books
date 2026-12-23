import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"
import {
  items,
  journalEntries,
  journalEntryLines,
  parties,
  purchaseReceiptLines,
  purchaseReceipts,
  purchaseReturnLines,
  purchaseReturns,
  supplierCreditNoteAllocations,
  supplierCreditNoteLines,
  supplierCreditNotes,
  vendorBillLines,
  vendorBills,
  vendorPaymentAllocations,
  vendorPayments,
  type DB,
  type Tx,
} from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"
import type { CreditedSoFar, SupplierCreditNoteDetail, SupplierCreditNoteRepository } from "./supplier-credit-note.types.js"

/**
 * #1062 (batch of #1060): every column taken from a joined table carries an explicit
 * output name. Without the aliases the detail-line select returns two columns called
 * `number` (purchase return, vendor bill), the head select returns the note's own
 * `number` beside the receipt's, and the pending-credits select returns the return's
 * beside the receipt's, so a consumer reading rows by label cannot tell one document's
 * number from another's — a credit note can print its bill or receipt number as its
 * own. Exported so the integration test can assert the aliases in the generated SQL.
 */
export const supplierCreditNoteDetailLineSelect = {
  line: supplierCreditNoteLines,
  itemName: sql<string | null>`${items.name}`.as("item_name"),
  returnNumber: sql<string | null>`${purchaseReturns.number}`.as("purchase_return_number"),
  billNumber: sql<string | null>`${vendorBills.number}`.as("vendor_bill_number"),
}

export const supplierCreditNoteAllocationSelect = {
  alloc: supplierCreditNoteAllocations,
  billNumber: sql<string | null>`${vendorBills.number}`.as("vendor_bill_number"),
}

export const supplierCreditNoteHeadSelect = {
  note: supplierCreditNotes,
  partyName: sql<string | null>`${parties.displayName}`.as("party_name"),
  receiptNumber: sql<string | null>`${purchaseReceipts.number}`.as("purchase_receipt_number"),
}

export const pendingSupplierCreditSelect = {
  returnId: sql<string>`${purchaseReturns.id}`.as("purchase_return_id"),
  returnNumber: sql<string>`${purchaseReturns.number}`.as("purchase_return_number"),
  returnDate: sql<string>`${purchaseReturns.returnDate}`.as("purchase_return_date"),
  currency: sql<string>`${purchaseReturns.currency}`.as("purchase_return_currency"),
  partyId: sql<string>`${purchaseReturns.partyId}`.as("party_id"),
  partyName: sql<string | null>`${parties.displayName}`.as("party_name"),
  receiptId: sql<string>`${purchaseReturns.purchaseReceiptId}`.as("purchase_receipt_id"),
  receiptNumber: sql<string | null>`${purchaseReceipts.number}`.as("purchase_receipt_number"),
  cost: sql<string>`sum(${purchaseReturnLines.engineCostAmount})::text`.as("returned_cost"),
  credited: sql<string>`coalesce(sum((select coalesce(sum(l.engine_cost_amount), 0) from ${supplierCreditNoteLines} l join ${supplierCreditNotes} n on n.org_id = l.org_id and n.id = l.supplier_credit_note_id where l.org_id = ${purchaseReturnLines.orgId} and l.purchase_return_line_id = ${purchaseReturnLines.id} and n.status = 'POSTED')), 0)::text`.as("credited_cost"),
}

const NUMBER_UNIQUE = "ux_supplier_credit_note_org_number"
const REFERENCE_UNIQUE = "ux_supplier_credit_note_reference"

export function createSupplierCreditNoteRepository({ db }: { db: DB }): SupplierCreditNoteRepository {
  const ex = (tx?: Tx) => tx ?? db

  const insertLines = async (
    exec: DB | Tx,
    orgId: string,
    supplierCreditNoteId: string,
    lines: Parameters<SupplierCreditNoteRepository["replaceLines"]>[2]
  ) => {
    if (lines.length === 0) return
    await exec.insert(supplierCreditNoteLines).values(lines.map((l) => ({ ...l, orgId, supplierCreditNoteId })))
  }

  const withDetail = async (
    exec: DB | Tx,
    orgId: string,
    head: { note: typeof supplierCreditNotes.$inferSelect; partyName: string | null; receiptNumber: string | null }
  ): Promise<SupplierCreditNoteDetail> => {
    const lines = await exec
      .select(supplierCreditNoteDetailLineSelect)
      .from(supplierCreditNoteLines)
      .leftJoin(items, and(eq(items.orgId, supplierCreditNoteLines.orgId), eq(items.id, supplierCreditNoteLines.itemId)))
      .leftJoin(
        purchaseReturnLines,
        and(eq(purchaseReturnLines.orgId, supplierCreditNoteLines.orgId), eq(purchaseReturnLines.id, supplierCreditNoteLines.purchaseReturnLineId))
      )
      .leftJoin(
        purchaseReturns,
        and(eq(purchaseReturns.orgId, purchaseReturnLines.orgId), eq(purchaseReturns.id, purchaseReturnLines.purchaseReturnId))
      )
      .leftJoin(vendorBills, and(eq(vendorBills.orgId, supplierCreditNoteLines.orgId), eq(vendorBills.id, supplierCreditNoteLines.vendorBillId)))
      .where(and(eq(supplierCreditNoteLines.orgId, orgId), eq(supplierCreditNoteLines.supplierCreditNoteId, head.note.id)))
      .orderBy(asc(supplierCreditNoteLines.lineNo))
    const allocations = await exec
      .select(supplierCreditNoteAllocationSelect)
      .from(supplierCreditNoteAllocations)
      .leftJoin(
        vendorBills,
        and(eq(vendorBills.orgId, supplierCreditNoteAllocations.orgId), eq(vendorBills.id, supplierCreditNoteAllocations.vendorBillId))
      )
      .where(and(eq(supplierCreditNoteAllocations.orgId, orgId), eq(supplierCreditNoteAllocations.supplierCreditNoteId, head.note.id)))
      .orderBy(asc(vendorBills.number))
    return {
      row: { ...head.note, partyName: head.partyName, purchaseReceiptNumber: head.receiptNumber },
      lines: lines.map((r) => ({ ...r.line, itemName: r.itemName, purchaseReturnNumber: r.returnNumber, vendorBillNumber: r.billNumber })),
      allocations: allocations.map((r) => ({ ...r.alloc, vendorBillNumber: r.billNumber })),
    }
  }

  const headSelect = (exec: DB | Tx) =>
    exec
      .select(supplierCreditNoteHeadSelect)
      .from(supplierCreditNotes)
      .leftJoin(parties, and(eq(parties.orgId, supplierCreditNotes.orgId), eq(parties.id, supplierCreditNotes.partyId)))
      .leftJoin(
        purchaseReceipts,
        and(eq(purchaseReceipts.orgId, supplierCreditNotes.orgId), eq(purchaseReceipts.id, supplierCreditNotes.purchaseReceiptId))
      )

  const uniqueReason = (err: unknown): "number_taken" | "reference_taken" | null =>
    isUniqueViolation(err, NUMBER_UNIQUE) ? "number_taken" : isUniqueViolation(err, REFERENCE_UNIQUE) ? "reference_taken" : null

  return {
    async transaction(fn) {
      return db.transaction(fn)
    },

    async maxNumberSuffix(orgId, tx) {
      const [r] = await ex(tx)
        .select({ max: sql<string | null>`max(substring(${supplierCreditNotes.number} from 5)::bigint)` })
        .from(supplierCreditNotes)
        .where(eq(supplierCreditNotes.orgId, orgId))
      return Number(r?.max ?? 0)
    },

    async insertAggregate(orgId, values, lines, tx) {
      const exec = ex(tx)
      try {
        const [row] = await exec
          .insert(supplierCreditNotes)
          .values({ ...values, orgId })
          .returning()
        await insertLines(exec, orgId, row!.id, lines)
        return { ok: true, row: row! }
      } catch (err) {
        const reason = uniqueReason(err)
        if (reason) return { ok: false, reason }
        throw err
      }
    },

    async findAggregate(orgId, id, tx) {
      const exec = ex(tx)
      const [row] = await exec
        .select()
        .from(supplierCreditNotes)
        .where(and(eq(supplierCreditNotes.orgId, orgId), eq(supplierCreditNotes.id, id)))
        .limit(1)
      if (!row) return null
      const lines = await exec
        .select()
        .from(supplierCreditNoteLines)
        .where(and(eq(supplierCreditNoteLines.orgId, orgId), eq(supplierCreditNoteLines.supplierCreditNoteId, id)))
        .orderBy(asc(supplierCreditNoteLines.lineNo))
      return { row, lines }
    },

    async findDetail(orgId, id, tx) {
      const exec = ex(tx)
      const [head] = await headSelect(exec)
        .where(and(eq(supplierCreditNotes.orgId, orgId), eq(supplierCreditNotes.id, id)))
        .limit(1)
      return head ? withDetail(exec, orgId, head) : null
    },

    async list(orgId, filter) {
      const heads = await headSelect(db)
        .where(
          and(
            eq(supplierCreditNotes.orgId, orgId),
            filter.partyId ? eq(supplierCreditNotes.partyId, filter.partyId) : undefined,
            filter.receiptId ? eq(supplierCreditNotes.purchaseReceiptId, filter.receiptId) : undefined
          )
        )
        .orderBy(desc(supplierCreditNotes.createdAt), desc(supplierCreditNotes.id))
      const out: SupplierCreditNoteDetail[] = []
      for (const h of heads) out.push(await withDetail(db, orgId, h))
      return out
    },

    async updateHeader(orgId, id, patch, tx) {
      try {
        const [row] = await ex(tx)
          .update(supplierCreditNotes)
          .set(patch)
          .where(and(eq(supplierCreditNotes.orgId, orgId), eq(supplierCreditNotes.id, id)))
          .returning()
        return { ok: true, row: row ?? null }
      } catch (err) {
        if (isUniqueViolation(err, REFERENCE_UNIQUE)) return { ok: false, reason: "reference_taken" }
        throw err
      }
    },

    async replaceLines(orgId, id, lines, tx) {
      const exec = ex(tx)
      await exec
        .delete(supplierCreditNoteLines)
        .where(and(eq(supplierCreditNoteLines.orgId, orgId), eq(supplierCreditNoteLines.supplierCreditNoteId, id)))
      await insertLines(exec, orgId, id, lines)
    },

    async setLineAmounts(orgId, lineId, patch, tx) {
      await ex(tx)
        .update(supplierCreditNoteLines)
        .set(patch)
        .where(and(eq(supplierCreditNoteLines.orgId, orgId), eq(supplierCreditNoteLines.id, lineId)))
    },

    async replaceAllocations(orgId, id, allocations, tx) {
      const exec = ex(tx)
      await exec
        .delete(supplierCreditNoteAllocations)
        .where(and(eq(supplierCreditNoteAllocations.orgId, orgId), eq(supplierCreditNoteAllocations.supplierCreditNoteId, id)))
      if (allocations.length === 0) return
      await exec.insert(supplierCreditNoteAllocations).values(allocations.map((a) => ({ ...a, orgId, supplierCreditNoteId: id })))
    },

    async deleteById(orgId, id, tx) {
      await ex(tx).delete(supplierCreditNotes).where(and(eq(supplierCreditNotes.orgId, orgId), eq(supplierCreditNotes.id, id)))
    },

    async lockReceipt(orgId, receiptId, tx) {
      const [r] = await tx
        .select({ id: purchaseReceipts.id })
        .from(purchaseReceipts)
        .where(and(eq(purchaseReceipts.orgId, orgId), eq(purchaseReceipts.id, receiptId)))
        .limit(1)
      if (!r) return false
      await tx
        .select({ id: purchaseReceiptLines.id })
        .from(purchaseReceiptLines)
        .where(and(eq(purchaseReceiptLines.orgId, orgId), eq(purchaseReceiptLines.purchaseReceiptId, receiptId)))
        .orderBy(asc(purchaseReceiptLines.lineNo))
        .for("update")
      return true
    },

    async loadReturnLines(orgId, ids, tx) {
      if (ids.length === 0) return []
      const rows = await ex(tx)
        .select({ line: purchaseReturnLines, ret: purchaseReturns })
        .from(purchaseReturnLines)
        .innerJoin(
          purchaseReturns,
          and(eq(purchaseReturns.orgId, purchaseReturnLines.orgId), eq(purchaseReturns.id, purchaseReturnLines.purchaseReturnId))
        )
        .where(and(eq(purchaseReturnLines.orgId, orgId), inArray(purchaseReturnLines.id, [...ids])))
      return rows.map(({ line, ret }) => ({
        id: line.id,
        returnId: ret.id,
        returnNumber: ret.number,
        returnStatus: ret.status,
        returnDate: ret.returnDate,
        partyId: ret.partyId,
        receiptId: ret.purchaseReceiptId,
        currency: ret.currency,
        receiptLineId: line.purchaseReceiptLineId,
        itemId: line.itemId,
        unitId: line.unitId,
        baseUnitFactorSnapshot: line.baseUnitFactorSnapshot,
        against: line.against,
        quantity: line.quantity,
        baseQuantity: line.baseQuantity,
        engineCostAmount: Number(line.engineCostAmount),
      }))
    },

    async loadBillLines(orgId, ids, tx) {
      if (ids.length === 0) return []
      const rows = await ex(tx)
        .select({ line: vendorBillLines, bill: vendorBills })
        .from(vendorBillLines)
        .innerJoin(vendorBills, and(eq(vendorBills.orgId, vendorBillLines.orgId), eq(vendorBills.id, vendorBillLines.vendorBillId)))
        .where(and(eq(vendorBillLines.orgId, orgId), inArray(vendorBillLines.id, [...ids])))
      return rows.map(({ line, bill }) => ({
        id: line.id,
        billId: bill.id,
        billNumber: bill.number,
        billStatus: bill.status,
        partyId: bill.partyId,
        receiptLineId: line.purchaseReceiptLineId,
        billedBaseQty: line.billedBaseQty,
        netAmount: Number(line.netAmount),
        taxRateBps: line.taxRateBps,
        billSubtotalAmount: Number(bill.subtotalAmount),
        billWithheldAmount: Number(bill.withheldAmount),
      }))
    },

    async creditedSoFar(orgId, returnLineIds, billLineIds, excludeNoteId, tx) {
      const exec = ex(tx)
      const out: CreditedSoFar = { byReturnLine: new Map(), byBillLine: new Map() }
      const posted = and(
        eq(supplierCreditNotes.orgId, orgId),
        eq(supplierCreditNotes.status, "POSTED"),
        excludeNoteId ? sql`${supplierCreditNotes.id} <> ${excludeNoteId}` : undefined
      )
      const join = and(
        eq(supplierCreditNotes.orgId, supplierCreditNoteLines.orgId),
        eq(supplierCreditNotes.id, supplierCreditNoteLines.supplierCreditNoteId)
      )
      if (returnLineIds.length > 0) {
        const rows = await exec
          .select({ id: supplierCreditNoteLines.purchaseReturnLineId, qty: sql<string>`sum(${supplierCreditNoteLines.baseQuantity})::text` })
          .from(supplierCreditNoteLines)
          .innerJoin(supplierCreditNotes, join)
          .where(and(posted, inArray(supplierCreditNoteLines.purchaseReturnLineId, [...returnLineIds])))
          .groupBy(supplierCreditNoteLines.purchaseReturnLineId)
        for (const r of rows) out.byReturnLine.set(r.id, r.qty)
      }
      if (billLineIds.length > 0) {
        const rows = await exec
          .select({
            id: supplierCreditNoteLines.vendorBillLineId,
            qty: sql<string>`sum(${supplierCreditNoteLines.baseQuantity})::text`,
            value: sql<string>`sum(${supplierCreditNoteLines.creditValue})::text`,
            tax: sql<string>`sum(${supplierCreditNoteLines.taxAmount})::text`,
          })
          .from(supplierCreditNoteLines)
          .innerJoin(supplierCreditNotes, join)
          .where(and(posted, inArray(supplierCreditNoteLines.vendorBillLineId, [...billLineIds])))
          .groupBy(supplierCreditNoteLines.vendorBillLineId)
        for (const r of rows) out.byBillLine.set(r.id, { baseQty: r.qty, value: BigInt(r.value), tax: BigInt(r.tax) })
      }
      return out
    },

    async pendingCredits(orgId, filter) {
      const billed = await db
        .select(pendingSupplierCreditSelect)
        .from(purchaseReturnLines)
        .innerJoin(
          purchaseReturns,
          and(eq(purchaseReturns.orgId, purchaseReturnLines.orgId), eq(purchaseReturns.id, purchaseReturnLines.purchaseReturnId))
        )
        .leftJoin(parties, and(eq(parties.orgId, purchaseReturns.orgId), eq(parties.id, purchaseReturns.partyId)))
        .leftJoin(
          purchaseReceipts,
          and(eq(purchaseReceipts.orgId, purchaseReturns.orgId), eq(purchaseReceipts.id, purchaseReturns.purchaseReceiptId))
        )
        .where(
          and(
            eq(purchaseReturnLines.orgId, orgId),
            eq(purchaseReturnLines.against, "BILLED"),
            eq(purchaseReturns.status, "POSTED"),
            filter.partyId ? eq(purchaseReturns.partyId, filter.partyId) : undefined
          )
        )
        .groupBy(
          purchaseReturns.id,
          purchaseReturns.number,
          purchaseReturns.returnDate,
          purchaseReturns.currency,
          purchaseReturns.partyId,
          parties.displayName,
          purchaseReturns.purchaseReceiptId,
          purchaseReceipts.number
        )
        .orderBy(asc(purchaseReturns.returnDate), asc(purchaseReturns.number))
      return billed.map((r) => ({
        partyId: r.partyId,
        partyName: r.partyName,
        purchaseReceiptId: r.receiptId,
        purchaseReceiptNumber: r.receiptNumber,
        purchaseReturnId: r.returnId,
        purchaseReturnNumber: r.returnNumber,
        returnDate: r.returnDate,
        currency: r.currency,
        returnedCost: BigInt(r.cost),
        creditedCost: BigInt(r.credited),
      }))
    },

    async lockBillOutstanding(orgId, billIds, tx) {
      const out = new Map<string, bigint>()
      if (billIds.length === 0) return out
      const ids = [...billIds]
      const bills = await tx
        .select({ id: vendorBills.id, total: sql<string>`(${vendorBills.totalAmount} - ${vendorBills.withheldAmount})::text` })
        .from(vendorBills)
        .where(and(eq(vendorBills.orgId, orgId), inArray(vendorBills.id, ids)))
        .orderBy(asc(vendorBills.id))
        .for("update")
      const paid = await tx
        .select({ id: vendorPaymentAllocations.vendorBillId, amount: sql<string>`sum(${vendorPaymentAllocations.allocatedAmount})::text` })
        .from(vendorPaymentAllocations)
        .innerJoin(
          vendorPayments,
          and(eq(vendorPayments.orgId, vendorPaymentAllocations.orgId), eq(vendorPayments.id, vendorPaymentAllocations.vendorPaymentId))
        )
        .where(and(eq(vendorPaymentAllocations.orgId, orgId), inArray(vendorPaymentAllocations.vendorBillId, ids), eq(vendorPayments.status, "POSTED")))
        .groupBy(vendorPaymentAllocations.vendorBillId)
      const credited = await tx
        .select({ id: supplierCreditNoteAllocations.vendorBillId, amount: sql<string>`sum(${supplierCreditNoteAllocations.allocatedAmount})::text` })
        .from(supplierCreditNoteAllocations)
        .innerJoin(
          supplierCreditNotes,
          and(eq(supplierCreditNotes.orgId, supplierCreditNoteAllocations.orgId), eq(supplierCreditNotes.id, supplierCreditNoteAllocations.supplierCreditNoteId))
        )
        .where(and(eq(supplierCreditNoteAllocations.orgId, orgId), inArray(supplierCreditNoteAllocations.vendorBillId, ids), eq(supplierCreditNotes.status, "POSTED")))
        .groupBy(supplierCreditNoteAllocations.vendorBillId)
      const sum = (rows: { id: string; amount: string }[], id: string) => BigInt(rows.find((r) => r.id === id)?.amount ?? "0")
      for (const b of bills) {
        const left = BigInt(b.total) - sum(paid, b.id) - sum(credited, b.id)
        out.set(b.id, left > 0n ? left : 0n)
      }
      return out
    },

    async lockNote(orgId, id, tx) {
      const [row] = await tx
        .select()
        .from(supplierCreditNotes)
        .where(and(eq(supplierCreditNotes.orgId, orgId), eq(supplierCreditNotes.id, id)))
        .limit(1)
        .for("update")
      return row ?? null
    },

    async loadBillForApply(orgId, billId, tx) {
      const [row] = await tx
        .select({ id: vendorBills.id, partyId: vendorBills.partyId, status: vendorBills.status, currency: vendorBills.currency })
        .from(vendorBills)
        .where(and(eq(vendorBills.orgId, orgId), eq(vendorBills.id, billId)))
        .limit(1)
      return row ?? null
    },

    async addAllocation(orgId, id, vendorBillId, allocatedAmount, tx) {
      await tx
        .insert(supplierCreditNoteAllocations)
        .values({ orgId, supplierCreditNoteId: id, vendorBillId, allocatedAmount })
        .onConflictDoUpdate({
          target: [supplierCreditNoteAllocations.supplierCreditNoteId, supplierCreditNoteAllocations.vendorBillId],
          set: { allocatedAmount: sql`${supplierCreditNoteAllocations.allocatedAmount} + ${allocatedAmount}` },
        })
    },

    async findRefundJournal(orgId, sourceId, tx) {
      const [row] = await tx
        .select({
          sourceRef: journalEntries.sourceRef,
          amount: sql<string>`coalesce(sum(${journalEntryLines.debit}), 0)::text`,
        })
        .from(journalEntries)
        .innerJoin(
          journalEntryLines,
          and(eq(journalEntryLines.orgId, journalEntries.orgId), eq(journalEntryLines.journalEntryId, journalEntries.id))
        )
        .where(
          and(
            eq(journalEntries.orgId, orgId),
            eq(journalEntries.sourceType, "supplier_refund"),
            eq(journalEntries.sourceId, sourceId),
            eq(journalEntries.status, "POSTED"),
            sql`${journalEntries.reversalOfId} is null`
          )
        )
        .groupBy(journalEntries.sourceRef)
      return row ? { sourceRef: row.sourceRef, amount: Number(row.amount) } : null
    },
  }
}
