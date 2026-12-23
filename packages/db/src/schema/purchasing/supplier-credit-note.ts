import { sql } from "drizzle-orm"
import { check, date, foreignKey, index, integer, pgEnum, pgTable, text, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import {
    SUPPLIER_CREDIT_NOTE_MAX_MINOR_AMOUNT,
    SUPPLIER_CREDIT_NOTE_NOTES_MAX_LENGTH,
    SUPPLIER_CREDIT_NOTE_REASON_MAX_LENGTH,
    SUPPLIER_CREDIT_NOTE_REFERENCE_MAX_LENGTH,
    SUPPLIER_CREDIT_NOTE_STATUSES,
} from "@avuny/contracts/supplier-credit-note"
import { conversionFactor, currency, matchesRegex, money, pk, quantity, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"
import { parties } from "../party/parties.js"
import { items } from "../item/item.js"
import { units } from "../item/unit.js"
import { journalEntries } from "../accounting/journal-entries.js"
import { purchaseReceipts } from "./purchase-receipt.js"
import { purchaseReturnLines } from "./purchase-return.js"
import { vendorBillLines, vendorBills } from "./vendor-bill.js"

export const supplierCreditNoteStatusEnum = pgEnum("supplier_credit_note_status", SUPPLIER_CREDIT_NOTE_STATUSES)

const sqlNum = (n: number) => sql.raw(String(n))

/**
 * SUPPLIER_CREDIT_NOTES: the supplier's credit for goods that were billed and then returned. Posting debits accounts
 * payable (credit plus tax), credits goods received not invoiced (the engine cost the return took out), books the price
 * difference to purchase price variance and credits input tax.
 * Flow: DRAFT, posted once, never edited or deleted after posting, only reversed (REVERSED with a reason).
 * `allocated_amount` is applied to bills (see supplier_credit_note_allocations); `withheld_amount` reverses
 * withholding; `refunded_amount` is paid back by the supplier (#968); `unapplied_amount` is the rest (the bill was
 * already paid): a supplier credit that can later be applied or refunded. All are written at post and
 * total_amount = allocated + withheld + refunded + unapplied.
 * Integrity: composite FKs to receipt, supplier party and journal in the same organization; unique number per
 * organization (SCN-000123); unique supplier reference per supplier among non-reversed notes; amounts bounded.
 * Not expressible here: that every line belongs to a return of this receipt, status transitions, credit limits.
 */
export const supplierCreditNotes = pgTable(
    "supplier_credit_notes",
    {
        id: pk(),
        orgId: orgRef(),
        number: text("number").notNull(),
        partyId: uuid("party_id").notNull(),
        purchaseReceiptId: uuid("purchase_receipt_id").notNull(),
        creditDate: date("credit_date", { mode: "string" }).notNull(),
        supplierReference: text("supplier_reference"),
        reason: text("reason"),
        notes: text("notes"),
        status: supplierCreditNoteStatusEnum("status").notNull().default("DRAFT"),
        currency: currency("currency"),
        subtotalAmount: money("subtotal_amount").default(0),
        taxAmount: money("tax_amount").default(0),
        totalAmount: money("total_amount").default(0),
        /** Withholding reversed by this credit (#972), applied to the withholding payable, never to a bill. */
        withheldAmount: money("withheld_amount").default(0),
        engineCostAmount: money("engine_cost_amount").default(0),
        allocatedAmount: money("allocated_amount").default(0),
        /** Paid back by the supplier against the unapplied credit (#968). */
        refundedAmount: money("refunded_amount").default(0),
        unappliedAmount: money("unapplied_amount").default(0),
        journalEntryId: uuid("journal_entry_id"),
        createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
        postedBy: uuid("posted_by").references(() => users.id, { onDelete: "set null" }),
        postedAt: timestamptz("posted_at"),
        reversedBy: uuid("reversed_by").references(() => users.id, { onDelete: "set null" }),
        reversedAt: timestamptz("reversed_at"),
        reverseReason: text("reverse_reason"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_supplier_credit_note_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_supplier_credit_note_org_number").on(t.orgId, t.number),
        uniqueIndex("ux_supplier_credit_note_reference")
            .on(t.orgId, t.partyId, sql`lower(${t.supplierReference})`)
            .where(sql`${t.supplierReference} is not null and ${t.status} <> 'REVERSED'`),
        foreignKey({
            name: "fk_supplier_credit_note_receipt",
            columns: [t.orgId, t.purchaseReceiptId],
            foreignColumns: [purchaseReceipts.orgId, purchaseReceipts.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_supplier_credit_note_party",
            columns: [t.orgId, t.partyId],
            foreignColumns: [parties.orgId, parties.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_supplier_credit_note_journal",
            columns: [t.orgId, t.journalEntryId],
            foreignColumns: [journalEntries.orgId, journalEntries.id],
        }).onDelete("set null"),
        check("ck_supplier_credit_note_number_fmt", matchesRegex(t.number, "^SCN-[0-9]{6,}$")),
        check(
            "ck_supplier_credit_note_text_len",
            sql`(${t.supplierReference} is null or char_length(${t.supplierReference}) <= ${sqlNum(SUPPLIER_CREDIT_NOTE_REFERENCE_MAX_LENGTH)}) and (${t.reason} is null or char_length(${t.reason}) <= ${sqlNum(SUPPLIER_CREDIT_NOTE_REASON_MAX_LENGTH)}) and (${t.notes} is null or char_length(${t.notes}) <= ${sqlNum(SUPPLIER_CREDIT_NOTE_NOTES_MAX_LENGTH)}) and (${t.reverseReason} is null or char_length(${t.reverseReason}) <= ${sqlNum(SUPPLIER_CREDIT_NOTE_REASON_MAX_LENGTH)})`
        ),
        check(
            "ck_supplier_credit_note_amount_max",
            sql`${t.subtotalAmount} between 0 and ${sqlNum(SUPPLIER_CREDIT_NOTE_MAX_MINOR_AMOUNT)} and ${t.taxAmount} between 0 and ${sqlNum(SUPPLIER_CREDIT_NOTE_MAX_MINOR_AMOUNT)} and ${t.totalAmount} between 0 and ${sqlNum(SUPPLIER_CREDIT_NOTE_MAX_MINOR_AMOUNT)} and ${t.engineCostAmount} between 0 and ${sqlNum(SUPPLIER_CREDIT_NOTE_MAX_MINOR_AMOUNT)}`
        ),
        check("ck_supplier_credit_note_total", sql`${t.totalAmount} = ${t.subtotalAmount} + ${t.taxAmount}`),
        check(
            "ck_supplier_credit_note_applied",
            sql`${t.allocatedAmount} >= 0 and ${t.unappliedAmount} >= 0 and ${t.refundedAmount} >= 0 and ${t.withheldAmount} between 0 and ${t.totalAmount} and ${t.allocatedAmount} + ${t.withheldAmount} + ${t.refundedAmount} + ${t.unappliedAmount} = ${t.totalAmount} or ${t.status} = 'DRAFT'`
        ),
        index("ix_supplier_credit_note_party").on(t.orgId, t.partyId),
        index("ix_supplier_credit_note_receipt").on(t.orgId, t.purchaseReceiptId),
        index("ix_supplier_credit_note_status").on(t.orgId, t.status),
    ]
)
export type SupplierCreditNote = typeof supplierCreditNotes.$inferSelect
export type NewSupplierCreditNote = typeof supplierCreditNotes.$inferInsert

/**
 * SUPPLIER_CREDIT_NOTE_LINES: credited quantity and net value of one returned billed line, tied to the posted bill line
 * that billed the goods (tax rate and the credit limit come from it). `engine_cost_amount` is the share of the return
 * line's engine cost for the credited quantity, written at post.
 * Flow: created and replaced with the parent while DRAFT; immutable after posting.
 * Integrity: composite FKs to the parent, return line, bill line, bill and item in the same organization; line_no unique
 * per note; one row per return line and bill line per note; quantity and value positive.
 */
export const supplierCreditNoteLines = pgTable(
    "supplier_credit_note_lines",
    {
        id: pk(),
        orgId: orgRef(),
        supplierCreditNoteId: uuid("supplier_credit_note_id").notNull(),
        lineNo: integer("line_no").notNull(),
        purchaseReturnLineId: uuid("purchase_return_line_id").notNull(),
        vendorBillId: uuid("vendor_bill_id").notNull(),
        vendorBillLineId: uuid("vendor_bill_line_id").notNull(),
        itemId: uuid("item_id").notNull(),
        unitId: uuid("unit_id")
            .notNull()
            .references(() => units.id, { onDelete: "restrict" }),
        baseUnitFactorSnapshot: conversionFactor("base_unit_factor_snapshot"),
        quantity: quantity("quantity").notNull(),
        baseQuantity: quantity("base_quantity").notNull(),
        creditValue: money("credit_value").default(0),
        taxRateBps: integer("tax_rate_bps").notNull().default(0),
        taxAmount: money("tax_amount").default(0),
        lineTotalAmount: money("line_total_amount").default(0),
        engineCostAmount: money("engine_cost_amount").default(0),
        ...timestamps(),
    },
    (t) => [
        foreignKey({
            name: "fk_supplier_credit_note_line_note",
            columns: [t.orgId, t.supplierCreditNoteId],
            foreignColumns: [supplierCreditNotes.orgId, supplierCreditNotes.id],
        }).onDelete("cascade"),
        foreignKey({
            name: "fk_supplier_credit_note_line_return_line",
            columns: [t.orgId, t.purchaseReturnLineId],
            foreignColumns: [purchaseReturnLines.orgId, purchaseReturnLines.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_supplier_credit_note_line_bill",
            columns: [t.orgId, t.vendorBillId],
            foreignColumns: [vendorBills.orgId, vendorBills.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_supplier_credit_note_line_bill_line",
            columns: [t.orgId, t.vendorBillLineId],
            foreignColumns: [vendorBillLines.orgId, vendorBillLines.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_supplier_credit_note_line_item",
            columns: [t.orgId, t.itemId],
            foreignColumns: [items.orgId, items.id],
        }).onDelete("restrict"),
        unique("ux_supplier_credit_note_line_no").on(t.supplierCreditNoteId, t.lineNo),
        unique("ux_supplier_credit_note_line_pair").on(t.supplierCreditNoteId, t.purchaseReturnLineId, t.vendorBillLineId),
        check("ck_supplier_credit_note_line_qty", sql`${t.quantity} > 0 and ${t.baseQuantity} > 0`),
        check(
            "ck_supplier_credit_note_line_amount",
            sql`${t.creditValue} between 1 and ${sqlNum(SUPPLIER_CREDIT_NOTE_MAX_MINOR_AMOUNT)} and ${t.taxAmount} between 0 and ${sqlNum(SUPPLIER_CREDIT_NOTE_MAX_MINOR_AMOUNT)} and ${t.lineTotalAmount} = ${t.creditValue} + ${t.taxAmount} and ${t.engineCostAmount} between 0 and ${sqlNum(SUPPLIER_CREDIT_NOTE_MAX_MINOR_AMOUNT)}`
        ),
        index("ix_supplier_credit_note_line_return_line").on(t.orgId, t.purchaseReturnLineId),
        index("ix_supplier_credit_note_line_bill_line").on(t.orgId, t.vendorBillLineId),
    ]
)
export type SupplierCreditNoteLine = typeof supplierCreditNoteLines.$inferSelect
export type NewSupplierCreditNoteLine = typeof supplierCreditNoteLines.$inferInsert

/**
 * SUPPLIER_CREDIT_NOTE_ALLOCATIONS: how much of a POSTED credit note reduces the outstanding amount of one bill.
 * Written at post, deleted when the note is reversed. Whatever is not allocated stays on the note as unapplied credit.
 * Integrity: composite FKs to the note and the bill in the same organization; one row per note and bill; amount positive.
 */
export const supplierCreditNoteAllocations = pgTable(
    "supplier_credit_note_allocations",
    {
        id: pk(),
        orgId: orgRef(),
        supplierCreditNoteId: uuid("supplier_credit_note_id").notNull(),
        vendorBillId: uuid("vendor_bill_id").notNull(),
        allocatedAmount: money("allocated_amount").default(0),
        ...timestamps(),
    },
    (t) => [
        foreignKey({
            name: "fk_supplier_credit_note_alloc_note",
            columns: [t.orgId, t.supplierCreditNoteId],
            foreignColumns: [supplierCreditNotes.orgId, supplierCreditNotes.id],
        }).onDelete("cascade"),
        foreignKey({
            name: "fk_supplier_credit_note_alloc_bill",
            columns: [t.orgId, t.vendorBillId],
            foreignColumns: [vendorBills.orgId, vendorBills.id],
        }).onDelete("restrict"),
        unique("ux_supplier_credit_note_alloc").on(t.supplierCreditNoteId, t.vendorBillId),
        check("ck_supplier_credit_note_alloc_amount", sql`${t.allocatedAmount} between 1 and ${sqlNum(SUPPLIER_CREDIT_NOTE_MAX_MINOR_AMOUNT)}`),
        index("ix_supplier_credit_note_alloc_bill").on(t.orgId, t.vendorBillId),
    ]
)
export type SupplierCreditNoteAllocation = typeof supplierCreditNoteAllocations.$inferSelect
