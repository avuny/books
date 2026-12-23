import { describe, expect, it } from "vitest"
import { ACCOUNT_MAPPING_KEYS, ACCOUNTING_SOURCE_TYPES } from "./constants.js"
import { AccountingErrorCode as Err } from "./errors.js"
import {
  buildInventoryOpeningTemplate,
  buildPostingTemplate,
  type PostingTemplate,
  type PostingTemplateLine,
} from "./posting-templates.js"
import { PostBusinessEventSchema, type PostBusinessEventInput } from "./schemas.js"

const sourceId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a01"
const base = { sourceId, date: "2026-11-14" }

/** Parses through the real schema so the tests use exactly what the service receives. */
const event = (input: Record<string, unknown>): PostBusinessEventInput =>
  PostBusinessEventSchema.parse({ ...base, ...input })

const template = (input: Record<string, unknown>): PostingTemplate => {
  const result = buildPostingTemplate(event(input))
  if (!result.ok) throw new Error(result.msg)
  return result.template
}

const sum = (lines: PostingTemplateLine[], side: "debit" | "credit") =>
  lines.filter((l) => l.side === side).reduce((acc, l) => acc + l.amount, 0n)

const shape = (lines: PostingTemplateLine[]) =>
  lines.map((l) => `${l.side === "debit" ? "Dr" : "Cr"} ${l.mappingKey} ${l.amount}`)

describe("inventory opening template", () => {
  it("debits inventory and credits opening balance equity", () => {
    expect(shape(buildInventoryOpeningTemplate(500000n))).toEqual([
      "Dr INVENTORY_ASSET 500000",
      "Cr OPENING_BALANCE_EQUITY 500000",
    ])
  })
})

describe("purchasing", () => {
  it("goods receipt: Dr Inventory, Cr GRNI", () => {
    const t0 = template({ event: "assembly_cost", amountMinor: "12500" })
    expect(t0.sourceType).toBe(ACCOUNTING_SOURCE_TYPES.ASSEMBLY_COST)
    expect(shape(t0.lines)).toEqual(["Dr INVENTORY_ASSET 12500", "Cr ASSEMBLY_COST_ABSORBED 12500"])

    const t = template({ event: "goods_receipt", goodsMinor: "100000" })
    expect(t.sourceType).toBe(ACCOUNTING_SOURCE_TYPES.GOODS_RECEIPT)
    expect(shape(t.lines)).toEqual(["Dr INVENTORY_ASSET 100000", "Cr GOODS_RECEIVED_NOT_INVOICED 100000"])
  })

  it("supplier invoice at the received value posts no variance", () => {
    const t = template({
      event: "supplier_invoice",
      receivedGoodsMinor: "100000",
      invoicedGoodsMinor: "100000",
      taxMinor: "14000",
    })
    expect(shape(t.lines)).toEqual([
      "Dr GOODS_RECEIVED_NOT_INVOICED 100000",
      "Dr INPUT_TAX 14000",
      "Cr ACCOUNTS_PAYABLE 114000",
    ])
  })

  it("supplier invoice above the receipt debits purchase price variance", () => {
    const t = template({
      event: "supplier_invoice",
      receivedGoodsMinor: "100000",
      invoicedGoodsMinor: "103000",
    })
    expect(shape(t.lines)).toEqual([
      "Dr GOODS_RECEIVED_NOT_INVOICED 100000",
      "Dr PURCHASE_PRICE_VARIANCE 3000",
      "Cr ACCOUNTS_PAYABLE 103000",
    ])
  })

  it("supplier invoice below the receipt credits purchase price variance", () => {
    const t = template({
      event: "supplier_invoice",
      receivedGoodsMinor: "100000",
      invoicedGoodsMinor: "97000",
    })
    expect(shape(t.lines)).toEqual([
      "Dr GOODS_RECEIVED_NOT_INVOICED 100000",
      "Cr PURCHASE_PRICE_VARIANCE 3000",
      "Cr ACCOUNTS_PAYABLE 97000",
    ])
  })

  it("purchase invoice: Dr Inventory, Dr Input Tax, Cr Accounts Payable", () => {
    const t = template({ event: "purchase_invoice", goodsMinor: "200000", taxMinor: "28000" })
    expect(shape(t.lines)).toEqual([
      "Dr INVENTORY_ASSET 200000",
      "Dr INPUT_TAX 28000",
      "Cr ACCOUNTS_PAYABLE 228000",
    ])
  })

  it("supplier return reverses inventory and input tax against payables", () => {
    const t = template({ event: "supplier_return", goodsMinor: "50000", taxMinor: "7000" })
    expect(shape(t.lines)).toEqual([
      "Dr ACCOUNTS_PAYABLE 57000",
      "Cr INVENTORY_ASSET 50000",
      "Cr INPUT_TAX 7000",
    ])
  })

  it("supplier return books the difference between the credit note and the stock cost to price variance", () => {
    const gain = template({ event: "supplier_return", goodsMinor: "50000", taxMinor: "7000", inventoryCostMinor: "46000" })
    expect(shape(gain.lines)).toEqual([
      "Dr ACCOUNTS_PAYABLE 57000",
      "Cr INVENTORY_ASSET 46000",
      "Cr PURCHASE_PRICE_VARIANCE 4000",
      "Cr INPUT_TAX 7000",
    ])
    const loss = template({ event: "supplier_return", goodsMinor: "50000", taxMinor: "7000", inventoryCostMinor: "53000" })
    expect(shape(loss.lines)).toEqual([
      "Dr ACCOUNTS_PAYABLE 57000",
      "Dr PURCHASE_PRICE_VARIANCE 3000",
      "Cr INVENTORY_ASSET 53000",
      "Cr INPUT_TAX 7000",
    ])
    const same = template({ event: "supplier_return", goodsMinor: "50000", taxMinor: "7000", inventoryCostMinor: "50000" })
    expect(shape(same.lines)).toEqual(["Dr ACCOUNTS_PAYABLE 57000", "Cr INVENTORY_ASSET 50000", "Cr INPUT_TAX 7000"])
  })

  it("supplier return of goods moves the cost from inventory back to goods received not invoiced", () => {
    const t = template({ event: "supplier_return_goods", inventoryCostMinor: "46000" })
    expect(t.sourceType).toBe(ACCOUNTING_SOURCE_TYPES.SUPPLIER_RETURN_GOODS)
    expect(shape(t.lines)).toEqual(["Dr GOODS_RECEIVED_NOT_INVOICED 46000", "Cr INVENTORY_ASSET 46000"])
  })

  it("supplier credit note debits payable, clears the goods received not invoiced debit and books the variance", () => {
    const gain = template({ event: "supplier_credit_note", goodsMinor: "50000", taxMinor: "7000", inventoryCostMinor: "46000" })
    expect(gain.sourceType).toBe(ACCOUNTING_SOURCE_TYPES.SUPPLIER_CREDIT_NOTE)
    expect(shape(gain.lines)).toEqual([
      "Dr ACCOUNTS_PAYABLE 57000",
      "Cr GOODS_RECEIVED_NOT_INVOICED 46000",
      "Cr PURCHASE_PRICE_VARIANCE 4000",
      "Cr INPUT_TAX 7000",
    ])
    const loss = template({ event: "supplier_credit_note", goodsMinor: "40000", taxMinor: "0", inventoryCostMinor: "46000" })
    expect(shape(loss.lines)).toEqual(["Dr ACCOUNTS_PAYABLE 40000", "Dr PURCHASE_PRICE_VARIANCE 6000", "Cr GOODS_RECEIVED_NOT_INVOICED 46000"])
  })

  it("supplier credit note reverses non-recoverable tax out of the expense and zero drops away", () => {
    const t = template({ event: "supplier_credit_note", goodsMinor: "50000", taxMinor: "7000", nonRecoverableTaxMinor: "2000", inventoryCostMinor: "50000" })
    expect(shape(t.lines)).toEqual([
      "Dr ACCOUNTS_PAYABLE 59000",
      "Cr GOODS_RECEIVED_NOT_INVOICED 50000",
      "Cr INPUT_TAX 7000",
      "Cr TAX_EXPENSE_NONRECOVERABLE 2000",
    ])
    const plain = template({ event: "supplier_credit_note", goodsMinor: "50000", taxMinor: "7000", nonRecoverableTaxMinor: "0", inventoryCostMinor: "50000" })
    expect(shape(plain.lines)).toEqual(["Dr ACCOUNTS_PAYABLE 57000", "Cr GOODS_RECEIVED_NOT_INVOICED 50000", "Cr INPUT_TAX 7000"])
  })

  it("supplier credit note reverses withholding against the payable account (#972)", () => {
    const t = template({ event: "supplier_credit_note", goodsMinor: "100000", taxMinor: "14000", withheldMinor: "5000", inventoryCostMinor: "100000" })
    expect(shape(t.lines)).toEqual([
      "Dr ACCOUNTS_PAYABLE 109000",
      "Dr WITHHOLDING_TAX_PAYABLE 5000",
      "Cr GOODS_RECEIVED_NOT_INVOICED 100000",
      "Cr INPUT_TAX 14000",
    ])
    const bad = buildPostingTemplate(event({ event: "supplier_credit_note", goodsMinor: "100", taxMinor: "14", withheldMinor: "115", inventoryCostMinor: "100" }))
    expect(bad).toMatchObject({ ok: false, error: Err.ACCOUNTING_INVALID_AMOUNT })
  })

  it("landed cost is capitalized or expensed", () => {
    expect(shape(template({ event: "landed_cost", amountMinor: "9000", capitalize: true }).lines)).toEqual([
      "Dr INVENTORY_ASSET 9000",
      "Cr ACCOUNTS_PAYABLE 9000",
    ])
    expect(shape(template({ event: "landed_cost", amountMinor: "9000", capitalize: false }).lines)).toEqual([
      "Dr DELIVERY_EXPENSE 9000",
      "Cr ACCOUNTS_PAYABLE 9000",
    ])
  })
})

describe("sales", () => {
  it("credit sale with tax and discount", () => {
    const t = template({
      event: "sale_revenue",
      grossRevenueMinor: "100000",
      discountMinor: "10000",
      taxMinor: "12600",
      settlement: "receivable",
    })
    expect(shape(t.lines)).toEqual([
      "Dr ACCOUNTS_RECEIVABLE 102600",
      "Dr SALES_DISCOUNTS 10000",
      "Cr SALES_REVENUE 100000",
      "Cr OUTPUT_TAX 12600",
    ])
  })

  it("settles straight into cash or bank", () => {
    const cash = template({ event: "sale_revenue", grossRevenueMinor: "500", settlement: "cash" })
    const bank = template({ event: "sale_revenue", grossRevenueMinor: "500", settlement: "bank" })
    expect(shape(cash.lines)).toEqual(["Dr CASH 500", "Cr SALES_REVENUE 500"])
    expect(shape(bank.lines)).toEqual(["Dr BANK 500", "Cr SALES_REVENUE 500"])
  })

  it("refuses a discount larger than the gross revenue", () => {
    const result = buildPostingTemplate(
      event({
        event: "sale_revenue",
        grossRevenueMinor: "1000",
        discountMinor: "1001",
        settlement: "cash",
      })
    )
    expect(result).toMatchObject({ ok: false, error: Err.ACCOUNTING_INVALID_AMOUNT })
  })

  it("cost of goods sold: Dr COGS, Cr Inventory", () => {
    expect(shape(template({ event: "sale_cost", costMinor: "60000" }).lines)).toEqual([
      "Dr COST_OF_GOODS_SOLD 60000",
      "Cr INVENTORY_ASSET 60000",
    ])
  })

  it("sales return revenue side", () => {
    const t = template({ event: "sale_return_revenue", netMinor: "20000", taxMinor: "2800", settlement: "cash" })
    expect(shape(t.lines)).toEqual(["Dr SALES_RETURNS 20000", "Dr OUTPUT_TAX 2800", "Cr CASH 22800"])
  })

  it("sales return reverses withholding against the receivable account (#972)", () => {
    const t = template({ event: "sale_return_revenue", netMinor: "100000", taxMinor: "14000", withheldMinor: "5000", settlement: "receivable" })
    expect(shape(t.lines)).toEqual([
      "Dr SALES_RETURNS 100000",
      "Dr OUTPUT_TAX 14000",
      "Cr ACCOUNTS_RECEIVABLE 109000",
      "Cr WITHHOLDING_TAX_RECEIVABLE 5000",
    ])
    const bad = buildPostingTemplate(event({ event: "sale_return_revenue", netMinor: "100", taxMinor: "14", withheldMinor: "115", settlement: "receivable" }))
    expect(bad).toMatchObject({ ok: false, error: Err.ACCOUNTING_INVALID_AMOUNT })
  })

  it("sales return stock side: restock vs write-off", () => {
    expect(shape(template({ event: "sale_return_inventory", costMinor: "12000", condition: "restock" }).lines)).toEqual([
      "Dr INVENTORY_ASSET 12000",
      "Cr COST_OF_GOODS_SOLD 12000",
    ])
    expect(shape(template({ event: "sale_return_inventory", costMinor: "12000", condition: "write_off" }).lines)).toEqual([
      "Dr INVENTORY_WRITE_OFF 12000",
      "Cr COST_OF_GOODS_SOLD 12000",
    ])
  })
})

describe("inventory adjustments", () => {
  it.each([
    ["shortage", "Dr INVENTORY_SHRINKAGE 7000", "Cr INVENTORY_ASSET 7000"],
    ["damage", "Dr INVENTORY_WRITE_OFF 7000", "Cr INVENTORY_ASSET 7000"],
    ["value_decrease", "Dr INVENTORY_VALUATION_ADJUSTMENT 7000", "Cr INVENTORY_ASSET 7000"],
    ["value_increase", "Dr INVENTORY_ASSET 7000", "Cr INVENTORY_VALUATION_ADJUSTMENT 7000"],
  ])("%s", (kind, debit, credit) => {
    const t = template({ event: "inventory_adjustment", kind, amountMinor: "7000" })
    expect(shape(t.lines)).toEqual([debit, credit])
    expect(t.sourceType).toBe(ACCOUNTING_SOURCE_TYPES.INVENTORY_ADJUSTMENT)
  })
})

describe("payments and advances", () => {
  it("customer payment: Dr Cash/Bank, Cr Receivable", () => {
    expect(shape(template({ event: "customer_payment", amountMinor: "800", method: "cash" }).lines)).toEqual([
      "Dr CASH 800",
      "Cr ACCOUNTS_RECEIVABLE 800",
    ])
    expect(shape(template({ event: "customer_payment", amountMinor: "800", method: "bank" }).lines)).toEqual([
      "Dr BANK 800",
      "Cr ACCOUNTS_RECEIVABLE 800",
    ])
  })

  it("supplier payment: Dr Payable, Cr Cash/Bank", () => {
    expect(shape(template({ event: "supplier_payment", amountMinor: "900", method: "bank" }).lines)).toEqual([
      "Dr ACCOUNTS_PAYABLE 900",
      "Cr BANK 900",
    ])
  })

  it("customer refund: Dr Receivable, Cr Cash/Bank (#968)", () => {
    expect(shape(template({ event: "customer_refund", amountMinor: "800", method: "bank" }).lines)).toEqual([
      "Dr ACCOUNTS_RECEIVABLE 800",
      "Cr BANK 800",
    ])
  })

  it("supplier refund: Dr Cash/Bank, Cr Payable (#968)", () => {
    expect(shape(template({ event: "supplier_refund", amountMinor: "900", method: "cash" }).lines)).toEqual([
      "Dr CASH 900",
      "Cr ACCOUNTS_PAYABLE 900",
    ])
  })

  it("customer advance: Dr Cash/Bank, Cr Customer Advances", () => {
    expect(shape(template({ event: "customer_advance", amountMinor: "300", method: "cash" }).lines)).toEqual([
      "Dr CASH 300",
      "Cr CUSTOMER_ADVANCES 300",
    ])
  })

  it("supplier advance: Dr Supplier Advances, Cr Cash/Bank", () => {
    expect(shape(template({ event: "supplier_advance", amountMinor: "300", method: "bank" }).lines)).toEqual([
      "Dr SUPPLIER_ADVANCES 300",
      "Cr BANK 300",
    ])
  })
})

describe("hr expenses (issue #470, ACCOUNTING.md §3.4)", () => {
  it("expense claim approved: Dr expense account of the category, Cr Expense Claims Payable", () => {
    expect(
      shape(template({ event: "expense_claim_approved", amountMinor: "500", expenseMappingKey: "GENERAL_EXPENSES" }).lines),
    ).toEqual(["Dr GENERAL_EXPENSES 500", "Cr EXPENSE_CLAIMS_PAYABLE 500"])
    expect(
      shape(template({ event: "expense_claim_approved", amountMinor: "500", expenseMappingKey: "SALARIES" }).lines),
    ).toEqual(["Dr SALARIES 500", "Cr EXPENSE_CLAIMS_PAYABLE 500"])
  })

  it("expense reimbursement: Dr Expense Claims Payable, Cr Cash/Bank", () => {
    expect(shape(template({ event: "expense_reimbursement", amountMinor: "500", method: "cash" }).lines)).toEqual([
      "Dr EXPENSE_CLAIMS_PAYABLE 500",
      "Cr CASH 500",
    ])
  })

  it("employee advance given: Dr Employee Advances, Cr Cash/Bank", () => {
    expect(shape(template({ event: "employee_advance_given", amountMinor: "700", method: "bank" }).lines)).toEqual([
      "Dr EMPLOYEE_ADVANCES 700",
      "Cr BANK 700",
    ])
  })

  it("employee advance settled: Dr expense account of the category, Cr Employee Advances", () => {
    expect(
      shape(template({ event: "employee_advance_settled", amountMinor: "200", expenseMappingKey: "GENERAL_EXPENSES" }).lines),
    ).toEqual(["Dr GENERAL_EXPENSES 200", "Cr EMPLOYEE_ADVANCES 200"])
  })

  it("employee advance recovered: Dr Cash/Bank, Cr Employee Advances", () => {
    expect(shape(template({ event: "employee_advance_recovered", amountMinor: "200", method: "cash" }).lines)).toEqual([
      "Dr CASH 200",
      "Cr EMPLOYEE_ADVANCES 200",
    ])
  })

  it("employee loan disbursed: Dr Employee Loans, Cr Cash/Bank", () => {
    expect(shape(template({ event: "employee_loan_disbursed", amountMinor: "900", method: "bank" }).lines)).toEqual([
      "Dr EMPLOYEE_LOANS 900",
      "Cr BANK 900",
    ])
  })
})

describe("every template", () => {
  const events: Record<string, unknown>[] = [
    { event: "goods_receipt", goodsMinor: "100" },
    { event: "supplier_invoice", receivedGoodsMinor: "100", invoicedGoodsMinor: "130", taxMinor: "10" },
    { event: "supplier_invoice", receivedGoodsMinor: "100", invoicedGoodsMinor: "70", taxMinor: "10" },
    { event: "purchase_invoice", goodsMinor: "100", taxMinor: "14" },
    { event: "supplier_return", goodsMinor: "100", taxMinor: "14" },
    { event: "supplier_return_goods", inventoryCostMinor: "100" },
    { event: "supplier_credit_note", goodsMinor: "100", inventoryCostMinor: "90", taxMinor: "14" },
    { event: "landed_cost", amountMinor: "100", capitalize: true },
    { event: "sale_revenue", grossRevenueMinor: "100", discountMinor: "10", taxMinor: "13", settlement: "receivable" },
    { event: "sale_cost", costMinor: "100" },
    { event: "sale_return_revenue", netMinor: "100", taxMinor: "14", settlement: "bank" },
    { event: "sale_return_inventory", costMinor: "100", condition: "restock" },
    { event: "inventory_adjustment", kind: "shortage", amountMinor: "100" },
    { event: "customer_payment", amountMinor: "100", method: "cash" },
    { event: "supplier_payment", amountMinor: "100", method: "cash" },
    { event: "customer_advance", amountMinor: "100", method: "cash" },
    { event: "supplier_advance", amountMinor: "100", method: "cash" },
    { event: "customer_refund", amountMinor: "100", method: "cash" },
    { event: "supplier_refund", amountMinor: "100", method: "cash" },
    { event: "assembly_cost", amountMinor: "100" },
    { event: "expense_claim_approved", amountMinor: "100", expenseMappingKey: "GENERAL_EXPENSES" },
    { event: "expense_reimbursement", amountMinor: "100", method: "cash" },
    { event: "employee_advance_given", amountMinor: "100", method: "bank" },
    { event: "employee_advance_settled", amountMinor: "100", expenseMappingKey: "GENERAL_EXPENSES" },
    { event: "employee_advance_recovered", amountMinor: "100", method: "cash" },
    { event: "employee_loan_disbursed", amountMinor: "100", method: "bank" },
  ]

  it.each(events.map((e) => [String(e.event), e] as const))("%s balances and uses real mapping keys", (_name, e) => {
    const t = template(e)
    expect(t.lines.length).toBeGreaterThanOrEqual(2)
    expect(sum(t.lines, "debit")).toBe(sum(t.lines, "credit"))
    for (const l of t.lines) {
      expect(l.amount > 0n).toBe(true)
      expect((ACCOUNT_MAPPING_KEYS as readonly string[]).includes(l.mappingKey)).toBe(true)
    }
  })

  it("covers every event the schema accepts", () => {
    const covered = new Set(events.map((e) => e.event))
    const accepted = PostBusinessEventSchema.options.map((o) => o.shape.event.value)
    for (const name of accepted) expect(covered.has(name)).toBe(true)
  })
})

describe("taxLines (tax module T5)", () => {
  const sale = { event: "sale_revenue", grossRevenueMinor: "100000", discountMinor: "0", settlement: "receivable" }

  it("one OUTPUT_TAX component posts exactly like the legacy taxMinor path", () => {
    const legacy = template({ ...sale, taxMinor: "14000" })
    const lines = template({ ...sale, taxLines: [{ mappingKey: "OUTPUT_TAX", minor: "14000" }] })
    expect(shape(lines.lines)).toEqual(shape(legacy.lines))
  })

  it("posts one line per component to its own key and balances", () => {
    const t = template({
      ...sale,
      taxLines: [
        { mappingKey: "OUTPUT_TAX", minor: "14000" },
        { mappingKey: "TAX_PAYABLE_OTHER", minor: "500" },
      ],
    })
    expect(shape(t.lines)).toEqual([
      "Dr ACCOUNTS_RECEIVABLE 114500",
      "Cr SALES_REVENUE 100000",
      "Cr OUTPUT_TAX 14000",
      "Cr TAX_PAYABLE_OTHER 500",
    ])
    expect(sum(t.lines, "debit")).toBe(sum(t.lines, "credit"))
  })

  it("drops zero components", () => {
    const t = template({
      ...sale,
      taxLines: [
        { mappingKey: "OUTPUT_TAX", minor: "14000" },
        { mappingKey: "TAX_PAYABLE_OTHER", minor: "0" },
      ],
    })
    expect(shape(t.lines)).not.toContain("Cr TAX_PAYABLE_OTHER 0")
    expect(t.lines.some((l) => l.mappingKey === "TAX_PAYABLE_OTHER")).toBe(false)
  })

  it("purchase side: input tax and non-recoverable tax each debit their own key", () => {
    const legacy = template({ event: "purchase_invoice", goodsMinor: "1000", taxMinor: "140" })
    const split = template({
      event: "purchase_invoice",
      goodsMinor: "1000",
      taxLines: [{ mappingKey: "INPUT_TAX", minor: "140" }],
    })
    expect(shape(split.lines)).toEqual(shape(legacy.lines))
    const mixed = template({
      event: "purchase_invoice",
      goodsMinor: "1000",
      taxLines: [
        { mappingKey: "INPUT_TAX", minor: "100" },
        { mappingKey: "TAX_EXPENSE_NONRECOVERABLE", minor: "40" },
      ],
    })
    expect(shape(mixed.lines)).toEqual([
      "Dr INVENTORY_ASSET 1000",
      "Dr INPUT_TAX 100",
      "Dr TAX_EXPENSE_NONRECOVERABLE 40",
      "Cr ACCOUNTS_PAYABLE 1140",
    ])
  })

  it("returns reverse each component on the opposite side", () => {
    const t = template({
      event: "sale_return_revenue",
      netMinor: "1000",
      settlement: "bank",
      taxLines: [
        { mappingKey: "OUTPUT_TAX", minor: "140" },
        { mappingKey: "TAX_PAYABLE_OTHER", minor: "5" },
      ],
    })
    expect(shape(t.lines)).toEqual([
      "Dr SALES_RETURNS 1000",
      "Dr OUTPUT_TAX 140",
      "Dr TAX_PAYABLE_OTHER 5",
      "Cr BANK 1145",
    ])
  })

  it("the new mapping keys are appended after the existing ones", () => {
    const tail = ACCOUNT_MAPPING_KEYS.slice(-8)
    expect(tail).toEqual([
      "WITHHOLDING_TAX_RECEIVABLE",
      "WITHHOLDING_TAX_PAYABLE",
      "TAX_PAYABLE_OTHER",
      "TAX_EXPENSE_NONRECOVERABLE",
      "INCOME_TAX_PAYABLE_EMPLOYEES",
      "EMPLOYEE_ADVANCES",
      "EMPLOYEE_LOANS",
      "EXPENSE_CLAIMS_PAYABLE",
    ])
  })
})

describe("customer withholding on sale_revenue (tax module M1)", () => {
  const sale = {
    event: "sale_revenue",
    grossRevenueMinor: "100000",
    discountMinor: "0",
    settlement: "receivable",
    taxLines: [{ mappingKey: "OUTPUT_TAX", minor: "14000" }],
  }

  it("books the withheld part to the withholding asset and the rest to the receivable", () => {
    const t = template({ ...sale, withheldMinor: "1000" })
    expect(shape(t.lines)).toEqual([
      "Dr ACCOUNTS_RECEIVABLE 113000",
      "Dr WITHHOLDING_TAX_RECEIVABLE 1000",
      "Cr SALES_REVENUE 100000",
      "Cr OUTPUT_TAX 14000",
    ])
    expect(sum(t.lines, "debit")).toBe(sum(t.lines, "credit"))
  })

  it("no withholding posts exactly like before", () => {
    const withZero = template({ ...sale, withheldMinor: "0" })
    const without = template(sale)
    expect(shape(withZero.lines)).toEqual(shape(without.lines))
    expect(shape(without.lines)).toEqual(["Dr ACCOUNTS_RECEIVABLE 114000", "Cr SALES_REVENUE 100000", "Cr OUTPUT_TAX 14000"])
  })

  it("refuses a withheld amount above the invoice total", () => {
    const result = buildPostingTemplate(event({ ...sale, withheldMinor: "114001" }))
    expect(result.ok).toBe(false)
  })
})

describe("supplier invoice tax: non-recoverable tax and withholding (tax module M3)", () => {
  const bill = {
    event: "supplier_invoice",
    receivedGoodsMinor: "100000",
    invoicedGoodsMinor: "100000",
    taxLines: [{ mappingKey: "INPUT_TAX", minor: "10000" }],
  }

  it("withholding is credited to the payable account of the authority, not to the supplier", () => {
    const t = template({ ...bill, withheldMinor: "5000" })
    expect(shape(t.lines)).toEqual([
      "Dr GOODS_RECEIVED_NOT_INVOICED 100000",
      "Dr INPUT_TAX 10000",
      "Cr ACCOUNTS_PAYABLE 105000",
      "Cr WITHHOLDING_TAX_PAYABLE 5000",
    ])
    expect(sum(t.lines, "debit")).toBe(sum(t.lines, "credit"))
  })

  it("non-recoverable tax is expensed and still owed to the supplier", () => {
    const t = template({ ...bill, taxLines: [], nonRecoverableTaxMinor: "2000" })
    expect(shape(t.lines)).toEqual([
      "Dr GOODS_RECEIVED_NOT_INVOICED 100000",
      "Dr TAX_EXPENSE_NONRECOVERABLE 2000",
      "Cr ACCOUNTS_PAYABLE 102000",
    ])
  })

  it("no withholding and no non-recoverable tax posts exactly like before", () => {
    const withZero = template({ ...bill, withheldMinor: "0", nonRecoverableTaxMinor: "0" })
    expect(shape(withZero.lines)).toEqual(shape(template(bill).lines))
    expect(shape(template(bill).lines)).toEqual([
      "Dr GOODS_RECEIVED_NOT_INVOICED 100000",
      "Dr INPUT_TAX 10000",
      "Cr ACCOUNTS_PAYABLE 110000",
    ])
  })

  it("refuses a withheld amount above the bill total", () => {
    expect(buildPostingTemplate(event({ ...bill, withheldMinor: "110001" })).ok).toBe(false)
  })
})
