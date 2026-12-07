import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { accounts } from "./accounts.js"

/**
 * PAYMENT_ACCOUNTS: ledger accounts an organization marked as a cash or bank account
 * (FEATURES-SPEC 5.2, feature.payment_accounts). Many are allowed. At most one is the default
 * receipt account (money in) and at most one the default payment account (money out).
 * Kinds: cash/bank are organisation-marked; clearing is system-managed provider clearing
 * (POS Card Clearing), never a default. Integrity: one row per account; the account belongs to the same organization (composite FK,
 * restrict, so a marked account cannot be deleted); the kind is cash or bank; the default
 * flags are unique per organization through partial unique indexes.
 * Not expressible here: that the account is an active, postable asset account (the service).
 */
export const paymentAccounts = pgTable(
  "payment_accounts",
  {
    id: pk(),
    orgId: orgRef(),
    accountId: uuid("account_id").notNull(),
    kind: text("kind").notNull(),
    isDefaultReceipt: boolean("is_default_receipt").notNull().default(false),
    isDefaultPayment: boolean("is_default_payment").notNull().default(false),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("ux_payment_account_org_account").on(t.orgId, t.accountId),
    uniqueIndex("ux_payment_account_default_receipt")
      .on(t.orgId)
      .where(sql`${t.isDefaultReceipt}`),
    uniqueIndex("ux_payment_account_default_payment")
      .on(t.orgId)
      .where(sql`${t.isDefaultPayment}`),
    foreignKey({
      name: "fk_payment_account_account",
      columns: [t.orgId, t.accountId],
      foreignColumns: [accounts.orgId, accounts.id],
    }).onDelete("restrict"),
    index("ix_payment_account_org").on(t.orgId),
    check("ck_payment_account_kind", sql`${t.kind} in ('cash', 'bank', 'clearing')`),
  ]
)
export type PaymentAccount = typeof paymentAccounts.$inferSelect
export type NewPaymentAccount = typeof paymentAccounts.$inferInsert
