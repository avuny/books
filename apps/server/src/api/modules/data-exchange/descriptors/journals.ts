import { JournalLineInputSchema } from "@avuny/contracts"
import { makeDescriptor, money, t } from "./make.js"

const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "")

/**
 * One row is one journal line; rows with the same entry number make one DRAFT entry. Posting is
 * never part of import. Debits must equal credits per entry; that is checked when the entry is made.
 */
const rowSchema = {
  safeParse(row: unknown) {
    const r = row as Record<string, unknown>
    const issues: { path: PropertyKey[]; message: string }[] = []
    if (blank(r.documentKey)) issues.push({ path: ["documentKey"], message: "Entry number is required" })
    if (blank(r.date) || !/^\d{4}-\d{2}-\d{2}$/.test(String(r.date).trim())) issues.push({ path: ["date"], message: "Use YYYY-MM-DD" })
    const line = {
      accountId: r.accountId,
      debit: blank(r.debit) ? undefined : String(r.debit).trim(),
      credit: blank(r.credit) ? undefined : String(r.credit).trim(),
      description: blank(r.lineDescription) ? undefined : r.lineDescription,
    }
    const parsed = JournalLineInputSchema.safeParse(line)
    if (!parsed.success) for (const i of parsed.error.issues) issues.push({ path: i.path, message: i.message })
    else {
      const d = BigInt(parsed.data.debit)
      const c = BigInt(parsed.data.credit)
      if (d > 0n && c > 0n) issues.push({ path: ["credit"], message: "Use debit or credit, not both" })
      if (d === 0n && c === 0n) issues.push({ path: ["debit"], message: "Debit or credit must be greater than zero" })
    }
    if (issues.length > 0) return { success: false as const, error: { issues } }
    return { success: true as const, data: row }
  },
}

export const journalEntriesDescriptor = makeDescriptor({
  key: "journal_entry",
  label: { en: "Journal entries (drafts)", ar: "قيود اليومية (مسودات)" },
  permissions: { create: "create:accounting", update: "update:accounting" },
  targets: [
    t("documentKey", "Entry number", "رقم القيد", "text", true),
    t("date", "Date", "التاريخ", "date", true),
    t("description", "Description", "الوصف", "text"),
    t("accountId", "Account", "الحساب", "ref", true),
    money(t("debit", "Debit", "مدين", "integer"), "amount"),
    money(t("credit", "Credit", "دائن", "integer"), "amount"),
    t("lineDescription", "Line description", "وصف السطر", "text"),
  ].map((f) => ({ ...f, exportable: false })),
  naturalKey: ["documentKey"],
  group: true,
  references: [{ field: "accountId", entity: "accounting" }],
  schema: rowSchema,
})
