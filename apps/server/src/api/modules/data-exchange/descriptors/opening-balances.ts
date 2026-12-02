import { z } from "@avuny/zod"
import { makeDescriptor, money, t } from "./make.js"

const minor = z.string().trim().regex(/^\d{1,15}$/, "Expected a whole number of minor units").transform((v) => v)

/**
 * One row is one account position. Posting is not row by row: the whole file becomes one journal
 * entry through `postOpeningBalances`, after a preview and a typed confirmation, so this entity has
 * no row writer. Debit and credit are minor units (the smallest currency unit).
 */
const RowSchema = z
  .object({
    accountId: z.string().min(1),
    debit: minor.default("0"),
    credit: minor.default("0"),
  })
  .superRefine((v, ctx) => {
    if (!/^\d+$/.test(v.debit) || !/^\d+$/.test(v.credit)) return
    const d = BigInt(v.debit)
    const c = BigInt(v.credit)
    if (d > 0n && c > 0n) ctx.addIssue({ code: "custom", path: ["credit"], message: "Use debit or credit, not both" })
    if (d === 0n && c === 0n) ctx.addIssue({ code: "custom", path: ["debit"], message: "Debit or credit must be greater than zero" })
  })

export const openingBalancesDescriptor = makeDescriptor({
  key: "opening_balance",
  label: { en: "Opening balances", ar: "الأرصدة الافتتاحية" },
  permissions: { create: "create:accounting", update: "update:accounting" },
  targets: [
    t("accountId", "Account", "الحساب", "ref", true),
    money(t("debit", "Debit", "مدين", "integer"), "amount"),
    money(t("credit", "Credit", "دائن", "integer"), "amount"),
  ].map((f) => ({ ...f, exportable: false })),
  naturalKey: ["accountId"],
  references: [{ field: "accountId", entity: "accounting" }],
  schema: RowSchema,
})
