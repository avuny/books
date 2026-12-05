import { sql } from "drizzle-orm"
import { check, date, foreignKey, index, integer, pgEnum, pgTable, text, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import {
    SALES_RETURN_CONDITIONS,
    SALES_RETURN_NOTES_MAX_LENGTH,
    SALES_RETURN_REASON_CODES,
    SALES_RETURN_REASON_MAX_LENGTH,
    SALES_RETURN_STATUSES,
} from "@avuny/contracts/sales-return"
import { conversionFactor, currency, matchesRegex, money, pk, quantity, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"
import { parties } from "../party/parties.js"
import { items } from "../item/item.js"
import { units } from "../item/unit.js"
import { warehouseLocations, warehouses } from "../warehouse/warehouse.js"
import { batches } from "../inventory/batch.js"
import { stockMovementLines, stockMovements } from "../inventory/stock-movement.js"
import { journalEntries } from "../accounting/journal-entries.js"
import { salesDeliveryLines, salesDeliveries } from "./sales-delivery.js"

export const salesReturnStatusEnum = pgEnum("sales_return_status", SALES_RETURN_STATUSES)
export const salesReturnConditionEnum = pgEnum("sales_return_condition", SALES_RETURN_CONDITIONS)
export const salesReturnReasonCodeEnum = pgEnum("sales_return_reason_code", SALES_RETURN_REASON_CODES)

const sqlNum = (n: number) => sql.raw(String(n))

/**
 * SALES_RETURNS: goods a customer sends back against one posted sales delivery. Posting puts the restocked goods
 * back into stock at the cost they left with (an inherited value in), writes off the rest, and journals the cost
 * back out of cost of goods sold. Money (revenue, tax, receivable) stays with the credit note: a return never
 * posts revenue.
 * Flow: DRAFT, posted once, never edited or deleted after posting, only reversed (REVERSED with a reason).
 * Integrity: composite FKs to the delivery, customer, movement and both journals in the same organization; unique
 * number per organization (SR-000123); a posted row always has posted_at; total cost is never negative.
 * `write_off_source_id` exists because a journal source is unique per (source type, source id): the restock entry
 * uses the return id and the write off entry uses this one (SPEC R24). It is never shown to a user.
 * Not expressible here: that the customer equals the delivery's customer, status transitions, returnable quantity
 * arithmetic and the batch cap (checked in the service under lock).
 */
export const salesReturns = pgTable(
    "sales_returns",
    {
        id: pk(),
        orgId: orgRef(),
        number: text("number").notNull(),
        salesDeliveryId: uuid("sales_delivery_id").notNull(),
        partyId: uuid("party_id").notNull(),
        customerNameSnapshot: text("customer_name_snapshot"),
        returnDate: date("return_date", { mode: "string" }).notNull(),
        notes: text("notes"),
        currency: currency("currency"),
        totalCostAmount: money("total_cost_amount").default(0),
        status: salesReturnStatusEnum("status").notNull().default("DRAFT"),
        stockMovementId: uuid("stock_movement_id"),
        journalEntryId: uuid("journal_entry_id"),
        writeOffJournalEntryId: uuid("write_off_journal_entry_id"),
        writeOffSourceId: uuid("write_off_source_id").notNull(),
        createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
        postedBy: uuid("posted_by").references(() => users.id, { onDelete: "set null" }),
        postedAt: timestamptz("posted_at"),
        reversedBy: uuid("reversed_by").references(() => users.id, { onDelete: "set null" }),
        reversedAt: timestamptz("reversed_at"),
        reverseReason: text("reverse_reason"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_sales_return_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_sales_return_org_number").on(t.orgId, t.number),
        foreignKey({
            name: "fk_sales_return_delivery",
            columns: [t.orgId, t.salesDeliveryId],
            foreignColumns: [salesDeliveries.orgId, salesDeliveries.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_sales_return_party",
            columns: [t.orgId, t.partyId],
            foreignColumns: [parties.orgId, parties.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_sales_return_movement",
            columns: [t.orgId, t.stockMovementId],
            foreignColumns: [stockMovements.orgId, stockMovements.id],
        }).onDelete("set null"),
        foreignKey({
            name: "fk_sales_return_journal",
            columns: [t.orgId, t.journalEntryId],
            foreignColumns: [journalEntries.orgId, journalEntries.id],
        }).onDelete("set null"),
        foreignKey({
            name: "fk_sales_return_write_off_journal",
            columns: [t.orgId, t.writeOffJournalEntryId],
            foreignColumns: [journalEntries.orgId, journalEntries.id],
        }).onDelete("set null"),
        check("ck_sales_return_number_fmt", matchesRegex(t.number, "^SR-[0-9]{6,}$")),
        check(
            "ck_sales_return_text_len",
            sql`(${t.notes} is null or char_length(${t.notes}) <= ${sqlNum(SALES_RETURN_NOTES_MAX_LENGTH)}) and (${t.reverseReason} is null or char_length(${t.reverseReason}) <= ${sqlNum(SALES_RETURN_REASON_MAX_LENGTH)})`
        ),
        check("ck_sales_return_total_cost", sql`${t.totalCostAmount} >= 0`),
        check("ck_sales_return_posted_at", sql`${t.status} = 'DRAFT' or ${t.postedAt} is not null`),
        index("ix_sales_return_delivery").on(t.orgId, t.salesDeliveryId),
        index("ix_sales_return_status").on(t.orgId, t.status),
        index("ix_sales_return_date").on(t.orgId, t.returnDate),
    ]
)
export type SalesReturn = typeof salesReturns.$inferSelect
export type NewSalesReturn = typeof salesReturns.$inferInsert

/**
 * SALES_RETURN_LINES: quantity returned per delivery line, with the condition and the reason, and the destination
 * for a restock. The item, unit and base factor are copied from the delivery line; cost is written at post.
 * Flow: created and replaced with the parent while DRAFT; immutable after posting.
 * Integrity: composite FKs to the parent, delivery line, item, unit, warehouse location and optional batch in the
 * same organization; line_no unique per return; quantity positive; a RESTOCK line has a destination and a
 * WRITE_OFF line has none.
 * Not expressible here: that the delivery line belongs to the return's delivery, the returnable cap (SPEC R4) and
 * the batch cap (R6). The service checks them under a lock on the delivery lines.
 */
export const salesReturnLines = pgTable(
    "sales_return_lines",
    {
        id: pk(),
        orgId: orgRef(),
        salesReturnId: uuid("sales_return_id").notNull(),
        lineNo: integer("line_no").notNull(),
        salesDeliveryLineId: uuid("sales_delivery_line_id").notNull(),
        itemId: uuid("item_id").notNull(),
        unitId: uuid("unit_id")
            .notNull()
            .references(() => units.id, { onDelete: "restrict" }),
        baseUnitFactorSnapshot: conversionFactor("base_unit_factor_snapshot"),
        quantity: quantity("quantity").notNull(),
        baseQuantity: quantity("base_quantity").notNull(),
        batchId: uuid("batch_id"),
        /**
         * The outbound allocation this line gives back: one movement line of the delivery's movement, which is
         * one batch slice (Q8, PHASE-2-DESIGN 2.2). A partial return names the slice, not just the delivery line,
         * because only the slice says which batch and which cost the units left with. Null on rows written
         * before allocation tracking; a delivery without it refuses a return rather than guessing.
         */
        stockMovementLineId: uuid("stock_movement_line_id"),
        condition: salesReturnConditionEnum("condition").notNull(),
        reasonCode: salesReturnReasonCodeEnum("reason_code").notNull(),
        reasonText: text("reason_text"),
        warehouseId: uuid("warehouse_id"),
        locationId: uuid("location_id"),
        costAmount: money("cost_amount").default(0),
        costEntryId: uuid("cost_entry_id"),
        ...timestamps(),
    },
    (t) => [
        foreignKey({
            name: "fk_sales_return_line_return",
            columns: [t.orgId, t.salesReturnId],
            foreignColumns: [salesReturns.orgId, salesReturns.id],
        }).onDelete("cascade"),
        foreignKey({
            name: "fk_sales_return_line_delivery_line",
            columns: [t.orgId, t.salesDeliveryLineId],
            foreignColumns: [salesDeliveryLines.orgId, salesDeliveryLines.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_sales_return_line_movement_line",
            columns: [t.orgId, t.stockMovementLineId],
            foreignColumns: [stockMovementLines.orgId, stockMovementLines.id],
        }).onDelete("restrict"),
        index("ix_sales_return_line_movement_line")
            .on(t.orgId, t.stockMovementLineId)
            .where(sql`${t.stockMovementLineId} is not null`),
        foreignKey({
            name: "fk_sales_return_line_item",
            columns: [t.orgId, t.itemId],
            foreignColumns: [items.orgId, items.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_sales_return_line_warehouse",
            columns: [t.orgId, t.warehouseId],
            foreignColumns: [warehouses.orgId, warehouses.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_sales_return_line_location",
            columns: [t.orgId, t.warehouseId, t.locationId],
            foreignColumns: [warehouseLocations.orgId, warehouseLocations.warehouseId, warehouseLocations.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_sales_return_line_batch",
            columns: [t.orgId, t.itemId, t.batchId],
            foreignColumns: [batches.orgId, batches.itemId, batches.id],
        }).onDelete("restrict"),
        unique("ux_sales_return_line_org_id").on(t.orgId, t.id),
        unique("ux_sales_return_line_no").on(t.salesReturnId, t.lineNo),
        check("ck_sales_return_line_qty", sql`${t.quantity} > 0 and ${t.baseQuantity} > 0`),
        check(
            "ck_sales_return_line_destination",
            sql`(${t.condition} = 'RESTOCK' and ${t.warehouseId} is not null and ${t.locationId} is not null) or (${t.condition} = 'WRITE_OFF' and ${t.warehouseId} is null and ${t.locationId} is null)`
        ),
        check(
            "ck_sales_return_line_text_len",
            sql`${t.reasonText} is null or char_length(${t.reasonText}) <= ${sqlNum(SALES_RETURN_REASON_MAX_LENGTH)}`
        ),
        index("ix_sales_return_line_delivery_line").on(t.orgId, t.salesDeliveryLineId),
    ]
)
export type SalesReturnLine = typeof salesReturnLines.$inferSelect
export type NewSalesReturnLine = typeof salesReturnLines.$inferInsert
