import { describe, expect, it } from "vitest"
import { coerceTypedCells, t } from "./descriptors/make.js"
import { accountsDescriptor, paymentTermsDescriptor, warehousesDescriptor } from "./descriptors/simple.js"

describe("coerceTypedCells", () => {
  it("coerces integer and boolean cells keyed on the target type", () => {
    const targets = [
      t("days", "Days", "الأيام", "integer"),
      t("isActive", "Active", "نشط", "boolean"),
      t("posting", "Posting", "الترحيل", "boolean"),
    ]
    const row: Record<string, unknown> = {
      days: "30",
      isActive: "true",
      posting: "No",
    }
    coerceTypedCells(targets, row)
    expect(row).toEqual({ days: 30, isActive: true, posting: false })
  })

  it("leaves decimal, text, enum, date, ref and blank cells alone (decimals stay canonical text)", () => {
    const targets = [
      t("rate", "Rate", "المعدل", "decimal"),
      t("name", "Name", "الاسم", "text"),
      t("method", "Method", "الطريقة", "enum"),
      t("days", "Days", "الأيام", "integer"),
      t("isActive", "Active", "نشط", "boolean"),
    ]
    const row: Record<string, unknown> = {
      rate: "2.5",
      name: "Net 30",
      method: "NET_DAYS",
      days: " ",
      isActive: "",
    }
    coerceTypedCells(targets, row)
    expect(row).toEqual({ rate: "2.5", name: "Net 30", method: "NET_DAYS", days: " ", isActive: "" })
  })

  it("keeps an unparseable value as the string the file held, so the schema error names it", () => {
    const targets = [t("days", "Days", "الأيام", "integer"), t("isActive", "Active", "نشط", "boolean")]
    const row: Record<string, unknown> = { days: "thirty", isActive: "maybe" }
    coerceTypedCells(targets, row)
    expect(row).toEqual({ days: "thirty", isActive: "maybe" })
  })

  it("does not touch values that are already typed", () => {
    const targets = [t("days", "Days", "الأيام", "integer")]
    const row: Record<string, unknown> = { days: 45 }
    coerceTypedCells(targets, row)
    expect(row.days).toBe(45)
  })
})

describe("descriptor validate accepts typed string cells (#479)", () => {
  it("payment term: days and isActive import from strings", () => {
    const row: Record<string, unknown> = { name: "Net 30", days: "30", isActive: "true" }
    coerceTypedCells(paymentTermsDescriptor.targets, row)
    const checked = paymentTermsDescriptor.validate(row)
    expect(checked.ok).toBe(true)
    if (checked.ok) {
      // The create schema strips keys it does not declare (isActive); the typed cell is what matters.
      const value = checked.value as { days: number }
      expect(value.days).toBe(30)
    }
  })

  it("warehouse: createDefaultLocation imports from a string", () => {
    const row: Record<string, unknown> = { code: "WH1", name: "Main", createDefaultLocation: "true" }
    coerceTypedCells(warehousesDescriptor.targets, row)
    const checked = warehousesDescriptor.validate(row)
    expect(checked.ok).toBe(true)
  })

  it("account: allowPosting imports from a string", () => {
    const row: Record<string, unknown> = { code: "6100", name: "Rent", type: "EXPENSE", allowPosting: "false" }
    coerceTypedCells(accountsDescriptor.targets, row)
    const checked = accountsDescriptor.validate(row)
    expect(checked.ok).toBe(true)
    if (checked.ok) {
      const value = checked.value as { allowPosting: boolean }
      expect(value.allowPosting).toBe(false)
    }
  })

  it("an invalid typed cell is still rejected with the field named", () => {
    const row: Record<string, unknown> = { name: "Net X", days: "thirty" }
    coerceTypedCells(paymentTermsDescriptor.targets, row)
    const checked = paymentTermsDescriptor.validate(row)
    expect(checked.ok).toBe(false)
    if (!checked.ok) expect(checked.issues[0]?.field).toBe("days")
  })
})
