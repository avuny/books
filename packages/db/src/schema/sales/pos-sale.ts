import { sql } from "drizzle-orm"
import { check, foreignKey, index, jsonb, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import {
    POS_SALE_ERROR_CODE_MAX_LENGTH,
    POS_SALE_IDEMPOTENCY_KEY_MAX_LENGTH,
    POS_SALE_IDEMPOTENCY_KEY_MIN_LENGTH,
    POS_SALE_REQUEST_HASH_LENGTH,
    POS_SALE_STATUSES,
    POS_SALE_STEPS,
    POS_SALE_TAX_STATUSES,
    type PosSaleResolvedRequest,
} from "@avuny/contracts/pos-sale"
import { pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"
import { parties } from "../party/parties.js"
import { salesOrders } from "./sales-order.js"
import { salesDeliveries } from "./sales-delivery.js"
import { salesInvoices } from "./sales-invoice.js"
import { customerPayments } from "./customer-payment.js"

export const posSaleStatusEnum = pgEnum("pos_sale_status", POS_SALE_STATUSES)
export const posSaleStepEnum = pgEnum("pos_sale_step", POS_SALE_STEPS)

const sqlNum = (n: number) => sql.raw(String(n))

/**
 * POS_SALES: one quick sale. Ties the sales order, delivery, invoice and payment that one idempotent request creates.
 * Flow: inserted PROCESSING with the client's idempotency key; each step stores its document id as it completes, so
 * a retry with the same key resumes at the first step without an id. COMPLETED when all four exist. FAILED keeps the
 * failed step and error code and can be retried. COMPENSATED only after a terminal failure, once posted documents
 * were reversed by reversal documents (history is never edited or deleted).
 * Integrity: unique idempotency key per organization; composite FKs to the customer party and each document in the
 * same organization; key and error code lengths checked.
 * Not expressible here: that every document belongs to the same sale, status transitions (service).
 */
export const posSales = pgTable(
    "pos_sales",
    {
        id: pk(),
        orgId: orgRef(),
        idempotencyKey: text("idempotency_key").notNull(),
        /** SHA-256 of the canonical request. The same key with a different request is a conflict, never a resume. */
        requestHash: text("request_hash").notNull(),
        status: posSaleStatusEnum("status").notNull().default("PROCESSING"),
        partyId: uuid("party_id").notNull(),
        salesOrderId: uuid("sales_order_id"),
        salesDeliveryId: uuid("sales_delivery_id"),
        salesInvoiceId: uuid("sales_invoice_id"),
        customerPaymentId: uuid("customer_payment_id"),
        failedStep: posSaleStepEnum("failed_step"),
        errorCode: text("error_code"),
        /**
         * TAX_RESOLVED when the sale's tax came from the organization's classification, TAX_NOT_CONFIGURED when the
         * organization has no tax configuration at all (#1041). The two are different facts, and neither means
         * "the tax came to zero".
         *
         * No default, deliberately: a code path that creates a sale without stating the status must fail rather
         * than be labelled not-configured by a default, which is a plausible-looking wrong value.
         *
         * TAX_UNKNOWN is history only. The migration backfills a sale as TAX_RESOLVED when its own invoice line
         * carries a tax code, which proves the classifier resolved one, and TAX_UNKNOWN otherwise, because a null
         * code cannot tell a sale that never consulted configuration from one the classifier answered as
         * not-configured. New code writes only RESOLVED or NOT_CONFIGURED.
         */
        taxStatus: text("tax_status").notNull(),
        /**
         * The request the sale was priced and classified from, written once when the row is created (#1549).
         * A quick sale runs one document step per request, so every step after the first resumes from this
         * instead of asking the client to send prices again: the server stays the price authority, and an
         * abandoned sale can still be resumed exactly as it was priced.
         */
        resolvedRequest: jsonb("resolved_request").$type<PosSaleResolvedRequest>(),
        /**
         * Lease held by the request that is running a step right now, so two tabs cannot post the same document
         * twice. Set when a step starts and cleared when it ends, which is what lets the next step of the same
         * client-driven sale start immediately instead of waiting out a lease (#1549).
         */
        claimedUntil: timestamp("claimed_until", { withTimezone: true, mode: "date" }),
        createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
        ...timestamps(),
    },
    (t) => [
        unique("ux_pos_sale_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_pos_sale_org_key").on(t.orgId, t.idempotencyKey),
        foreignKey({
            name: "fk_pos_sale_party",
            columns: [t.orgId, t.partyId],
            foreignColumns: [parties.orgId, parties.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_pos_sale_order",
            columns: [t.orgId, t.salesOrderId],
            foreignColumns: [salesOrders.orgId, salesOrders.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_pos_sale_delivery",
            columns: [t.orgId, t.salesDeliveryId],
            foreignColumns: [salesDeliveries.orgId, salesDeliveries.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_pos_sale_invoice",
            columns: [t.orgId, t.salesInvoiceId],
            foreignColumns: [salesInvoices.orgId, salesInvoices.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_pos_sale_payment",
            columns: [t.orgId, t.customerPaymentId],
            foreignColumns: [customerPayments.orgId, customerPayments.id],
        }).onDelete("restrict"),
        check(
            "ck_pos_sale_key_len",
            sql`char_length(${t.idempotencyKey}) between ${sqlNum(POS_SALE_IDEMPOTENCY_KEY_MIN_LENGTH)} and ${sqlNum(POS_SALE_IDEMPOTENCY_KEY_MAX_LENGTH)}`
        ),
        check("ck_pos_sale_hash_len", sql`char_length(${t.requestHash}) = ${sqlNum(POS_SALE_REQUEST_HASH_LENGTH)}`),
        check(
            "ck_pos_sale_error_len",
            sql`${t.errorCode} is null or char_length(${t.errorCode}) <= ${sqlNum(POS_SALE_ERROR_CODE_MAX_LENGTH)}`
        ),
        check("ck_pos_sale_failed_fields", sql`(${t.status} = 'FAILED') = (${t.failedStep} is not null)`),
        check(
            "ck_pos_sale_tax_status",
            sql`${t.taxStatus} in (${sql.raw(POS_SALE_TAX_STATUSES.map((v) => `'${v}'`).join(", "))})`
        ),
        index("ix_pos_sale_status").on(t.orgId, t.status, t.createdAt),
        index("ix_pos_sale_party").on(t.orgId, t.partyId, t.createdAt),
    ]
)
export type PosSale = typeof posSales.$inferSelect
export type NewPosSale = typeof posSales.$inferInsert

/**
 * POS_SALE_STEP_DOCUMENTS: the document each step of a quick sale is allowed to create (#1549 review).
 *
 * The row is written before the document is created and carries the id that document will have, so the
 * document's own primary key is what stops a second create for the same step. Without it the only record
 * of "this step already posted" was the id on `pos_sales`, and an invocation that died between the
 * document commit and that write left a sale that looked unposted: the retry posted a second document.
 * A retry now reads this row, asks for the same id, and either adopts the document that is there or
 * creates it with that id.
 *
 * Integrity: one row per sale and step; one row per document in the organization; both documents and
 * sale in the same organization; the sale's rows go with it.
 */
export const posSaleStepDocuments = pgTable(
    "pos_sale_step_documents",
    {
        id: pk(),
        orgId: orgRef(),
        posSaleId: uuid("pos_sale_id").notNull(),
        step: posSaleStepEnum("step").notNull(),
        /** The id the step's document is created with, fixed before the create. */
        documentId: uuid("document_id").notNull(),
        ...timestamps(),
    },
    (t) => [
        uniqueIndex("ux_pos_sale_step_document").on(t.posSaleId, t.step),
        uniqueIndex("ux_pos_sale_step_document_id").on(t.orgId, t.documentId),
        foreignKey({
            name: "fk_pos_sale_step_sale",
            columns: [t.orgId, t.posSaleId],
            foreignColumns: [posSales.orgId, posSales.id],
        }).onDelete("cascade"),
    ]
)
export type PosSaleStepDocument = typeof posSaleStepDocuments.$inferSelect
export type NewPosSaleStepDocument = typeof posSaleStepDocuments.$inferInsert
