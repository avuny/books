import { sql } from "drizzle-orm"
import { check, date, foreignKey, index, integer, pgEnum, pgTable, text, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import {
    PURCHASE_RETURN_AGAINST,
    PURCHASE_RETURN_NOTES_MAX_LENGTH,
    PURCHASE_RETURN_REASON_MAX_LENGTH,
    PURCHASE_RETURN_STATUSES,
} from "@avuny/contracts/purchase-return"
import { conversionFactor, currency, matchesRegex, money, pk, quantity, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"
import { parties } from "../party/parties.js"
import { items } from "../item/item.js"
import { units } from "../item/unit.js"
import { warehouseLocations, warehouses } from "../warehouse/warehouse.js"
import { batches } from "../inventory/batch.js"
import { stockMovements } from "../inventory/stock-movement.js"
import { journalEntries } from "../accounting/journal-entries.js"
import { purchaseReceiptLines, purchaseReceipts } from "./purchase-receipt.js"

export const purchaseReturnStatusEnum = pgEnum("purchase_return_status", PURCHASE_RETURN_STATUSES)
export const purchaseReturnAgainstEnum = pgEnum("purchase_return_against", PURCHASE_RETURN_AGAINST)

const sqlNum = (n: number) => sql.raw(String(n))

/**
 * PURCHASE_RETURNS: goods sent back to the supplier against one posted purchase receipt. Posting takes the goods out of
 * stock at the engine cost (a purchase_return stock movement) and journals Dr goods received not invoiced / Cr inventory.
 * The supplier credit (accounts payable) is NOT posted here: a supplier credit note does that.
 * Flow: DRAFT, posted once, never edited or deleted after posting, only reversed (REVERSED with a reason).
 * Integrity: composite FKs to the receipt, supplier party, movement and journal in the same organization; unique number
 * per organization (PRT-000123); text lengths checked.
 * Not expressible here: that the party equals the receipt's party, status transitions, returnable quantity arithmetic.
 */
export const purchaseReturns = pgTable(
    "purchase_returns",
    {
        id: pk(),
        orgId: orgRef(),
        number: text("number").notNull(),
        purchaseReceiptId: uuid("purchase_receipt_id").notNull(),
        partyId: uuid("party_id").notNull(),
        returnDate: date("return_date").notNull(),
        reason: text("reason"),
        notes: text("notes"),
        status: purchaseReturnStatusEnum("status").notNull().default("DRAFT"),
        currency: currency("currency"),
        totalCost: money("total_cost").default(0),
        stockMovementId: uuid("stock_movement_id"),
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
        unique("ux_purchase_return_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_purchase_return_org_number").on(t.orgId, t.number),
        foreignKey({
            name: "fk_purchase_return_receipt",
            columns: [t.orgId, t.purchaseReceiptId],
            foreignColumns: [purchaseReceipts.orgId, purchaseReceipts.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_purchase_return_party",
            columns: [t.orgId, t.partyId],
            foreignColumns: [parties.orgId, parties.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_purchase_return_movement",
            columns: [t.orgId, t.stockMovementId],
            foreignColumns: [stockMovements.orgId, stockMovements.id],
        }).onDelete("set null"),
        foreignKey({
            name: "fk_purchase_return_journal",
            columns: [t.orgId, t.journalEntryId],
            foreignColumns: [journalEntries.orgId, journalEntries.id],
        }).onDelete("set null"),
        check("ck_purchase_return_number_fmt", matchesRegex(t.number, "^PRT-[0-9]{6,}$")),
        check(
            "ck_purchase_return_text_len",
            sql`(${t.reason} is null or char_length(${t.reason}) <= ${sqlNum(PURCHASE_RETURN_REASON_MAX_LENGTH)}) and (${t.notes} is null or char_length(${t.notes}) <= ${sqlNum(PURCHASE_RETURN_NOTES_MAX_LENGTH)}) and (${t.reverseReason} is null or char_length(${t.reverseReason}) <= ${sqlNum(PURCHASE_RETURN_REASON_MAX_LENGTH)})`
        ),
        index("ix_purchase_return_receipt").on(t.orgId, t.purchaseReceiptId),
        index("ix_purchase_return_status").on(t.orgId, t.status),
    ]
)
export type PurchaseReturn = typeof purchaseReturns.$inferSelect
export type NewPurchaseReturn = typeof purchaseReturns.$inferInsert

/**
 * PURCHASE_RETURN_LINES: quantity returned per receipt line, from one location, against the billed or unbilled part.
 * Flow: created and replaced with the parent while DRAFT; immutable after posting. `engine_cost_amount` is written at post.
 * Integrity: composite FKs to the parent, receipt line, item, warehouse location and optional batch in the same
 * organization; line_no unique per return; one row per receipt line and bucket per return; quantity positive.
 */
export const purchaseReturnLines = pgTable(
    "purchase_return_lines",
    {
        id: pk(),
        orgId: orgRef(),
        purchaseReturnId: uuid("purchase_return_id").notNull(),
        lineNo: integer("line_no").notNull(),
        purchaseReceiptLineId: uuid("purchase_receipt_line_id").notNull(),
        itemId: uuid("item_id").notNull(),
        warehouseId: uuid("warehouse_id").notNull(),
        locationId: uuid("location_id").notNull(),
        unitId: uuid("unit_id")
            .notNull()
            .references(() => units.id, { onDelete: "restrict" }),
        baseUnitFactorSnapshot: conversionFactor("base_unit_factor_snapshot"),
        quantity: quantity("quantity").notNull(),
        baseQuantity: quantity("base_quantity").notNull(),
        batchId: uuid("batch_id"),
        against: purchaseReturnAgainstEnum("against").notNull().default("UNBILLED"),
        engineCostAmount: money("engine_cost_amount").default(0),
        ...timestamps(),
    },
    (t) => [
        foreignKey({
            name: "fk_purchase_return_line_return",
            columns: [t.orgId, t.purchaseReturnId],
            foreignColumns: [purchaseReturns.orgId, purchaseReturns.id],
        }).onDelete("cascade"),
        foreignKey({
            name: "fk_purchase_return_line_receipt_line",
            columns: [t.orgId, t.purchaseReceiptLineId],
            foreignColumns: [purchaseReceiptLines.orgId, purchaseReceiptLines.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_purchase_return_line_item",
            columns: [t.orgId, t.itemId],
            foreignColumns: [items.orgId, items.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_purchase_return_line_warehouse",
            columns: [t.orgId, t.warehouseId],
            foreignColumns: [warehouses.orgId, warehouses.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_purchase_return_line_location",
            columns: [t.orgId, t.warehouseId, t.locationId],
            foreignColumns: [warehouseLocations.orgId, warehouseLocations.warehouseId, warehouseLocations.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_purchase_return_line_batch",
            columns: [t.orgId, t.itemId, t.batchId],
            foreignColumns: [batches.orgId, batches.itemId, batches.id],
        }).onDelete("restrict"),
        unique("ux_purchase_return_line_org_id").on(t.orgId, t.id),
        unique("ux_purchase_return_line_no").on(t.purchaseReturnId, t.lineNo),
        unique("ux_purchase_return_line_receipt_line").on(t.purchaseReturnId, t.purchaseReceiptLineId, t.against),
        check("ck_purchase_return_line_qty", sql`${t.quantity} > 0 and ${t.baseQuantity} > 0`),
        index("ix_purchase_return_line_receipt_line").on(t.orgId, t.purchaseReceiptLineId),
    ]
)
export type PurchaseReturnLine = typeof purchaseReturnLines.$inferSelect
export type NewPurchaseReturnLine = typeof purchaseReturnLines.$inferInsert
