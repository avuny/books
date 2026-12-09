import {
  ACCOUNTING_SOURCE_TYPES,
  type AccountMappingKey,
  type AccountingSourceType,
} from "./constants.js"
import { AccountingErrorCode } from "./errors.js"
import { parseMinorAmount } from "./rules.js"
import type { PostBusinessEventInput } from "./schemas.js"

/**
 * How each business event hits the books. A template names mapping KEYS, never accounts: the service
 * resolves each key to the organization's mapped account, then runs the ordinary journal checks.
 * Pure and exhaustive over PostBusinessEventInput (the compiler flags a new event without a template).
 */

export interface PostingTemplateLine {
  mappingKey: AccountMappingKey
  side: "debit" | "credit"
  amount: bigint
}

export interface PostingTemplate {
  sourceType: AccountingSourceType
  description: string
  lines: PostingTemplateLine[]
}

export type PostingTemplateResult =
  | { ok: true; template: PostingTemplate }
  | { ok: false; error: typeof AccountingErrorCode.ACCOUNTING_INVALID_AMOUNT; msg: string }

const cashOrBank = (method: "cash" | "bank"): AccountMappingKey => (method === "cash" ? "CASH" : "BANK")

const settlementKey = (s: "receivable" | "cash" | "bank"): AccountMappingKey =>
  s === "receivable" ? "ACCOUNTS_RECEIVABLE" : s === "cash" ? "CASH" : "BANK"

const dr = (mappingKey: AccountMappingKey, amount: bigint): PostingTemplateLine => ({
  mappingKey,
  side: "debit",
  amount,
})
const cr = (mappingKey: AccountMappingKey, amount: bigint): PostingTemplateLine => ({
  mappingKey,
  side: "credit",
  amount,
})

/** Dr Inventory, Cr Opening Balance Equity: opening stock is a starting position, not a purchase or a sale. */
export function buildInventoryOpeningTemplate(amount: bigint): PostingTemplateLine[] {
  return [dr("INVENTORY_ASSET", amount), cr("OPENING_BALANCE_EQUITY", amount)]
}

/**
 * Tax components of an event. With `taxLines` each component posts to its own mapping key; without
 * them the legacy single `taxMinor` posts to `fallbackKey` exactly as before (golden-tested).
 */
function taxComponents(
  event: { taxMinor: string; taxLines?: { mappingKey: AccountMappingKey; minor: string }[] },
  fallbackKey: AccountMappingKey,
  amt: (value: string) => bigint | null
): { key: AccountMappingKey; amount: bigint }[] | null {
  const raw = event.taxLines ?? [{ mappingKey: fallbackKey, minor: event.taxMinor }]
  const out: { key: AccountMappingKey; amount: bigint }[] = []
  for (const l of raw) {
    const a = amt(l.minor)
    if (a === null) return null
    out.push({ key: l.mappingKey, amount: a })
  }
  return out
}
const sum = (c: { amount: bigint }[]) => c.reduce((t, x) => t + x.amount, 0n)

export function buildPostingTemplate(event: PostBusinessEventInput): PostingTemplateResult {
  const invalid = (msg: string): PostingTemplateResult => ({
    ok: false,
    error: AccountingErrorCode.ACCOUNTING_INVALID_AMOUNT,
    msg,
  })
  const amt = (value: string): bigint | null => parseMinorAmount(value)
  const done = (
    sourceType: AccountingSourceType,
    description: string,
    lines: PostingTemplateLine[]
  ): PostingTemplateResult => ({
    ok: true,
    template: { sourceType, description, lines: lines.filter((l) => l.amount > 0n) },
  })

  switch (event.event) {
    case "goods_receipt": {
      const goods = amt(event.goodsMinor)
      if (goods === null) return invalid("Invalid goods amount")
      return done(ACCOUNTING_SOURCE_TYPES.GOODS_RECEIPT, "Goods receipt", [
        dr("INVENTORY_ASSET", goods),
        cr("GOODS_RECEIVED_NOT_INVOICED", goods),
      ])
    }

    case "supplier_invoice": {
      const received = amt(event.receivedGoodsMinor)
      const invoiced = amt(event.invoicedGoodsMinor)
      const comps = taxComponents(event, "INPUT_TAX", amt)
      if (received === null || invoiced === null || comps === null) return invalid("Invalid invoice amount")
      const tax = sum(comps)
      const nonRecoverable = amt(event.nonRecoverableTaxMinor ?? "0")
      const withheld = amt(event.withheldMinor ?? "0")
      if (nonRecoverable === null || withheld === null) return invalid("Invalid tax amount")
      const total = invoiced + tax + nonRecoverable
      if (withheld > total) return invalid("The withheld amount cannot exceed the invoice total")
      const variance = invoiced - received
      return done(ACCOUNTING_SOURCE_TYPES.SUPPLIER_INVOICE, "Supplier invoice", [
        dr("GOODS_RECEIVED_NOT_INVOICED", received),
        dr("PURCHASE_PRICE_VARIANCE", variance > 0n ? variance : 0n),
        cr("PURCHASE_PRICE_VARIANCE", variance < 0n ? -variance : 0n),
        ...comps.map((c) => dr(c.key, c.amount)),
        dr("TAX_EXPENSE_NONRECOVERABLE", nonRecoverable),
        cr("ACCOUNTS_PAYABLE", total - withheld),
        cr("WITHHOLDING_TAX_PAYABLE", withheld),
      ])
    }

    case "purchase_invoice": {
      const goods = amt(event.goodsMinor)
      const comps = taxComponents(event, "INPUT_TAX", amt)
      if (goods === null || comps === null) return invalid("Invalid purchase amount")
      const tax = sum(comps)
      return done(ACCOUNTING_SOURCE_TYPES.PURCHASE_INVOICE, "Purchase invoice", [
        dr("INVENTORY_ASSET", goods),
        ...comps.map((c) => dr(c.key, c.amount)),
        cr("ACCOUNTS_PAYABLE", goods + tax),
      ])
    }

    case "supplier_return": {
      const goods = amt(event.goodsMinor)
      const comps = taxComponents(event, "INPUT_TAX", amt)
      const stock = event.inventoryCostMinor === undefined ? goods : amt(event.inventoryCostMinor)
      if (goods === null || comps === null || stock === null) return invalid("Invalid return amount")
      const tax = sum(comps)
      // Credit note above the stock cost: the extra is a gain (Cr PPV). Below: a loss (Dr PPV).
      const variance = goods - stock
      return done(ACCOUNTING_SOURCE_TYPES.SUPPLIER_RETURN, "Supplier return", [
        dr("ACCOUNTS_PAYABLE", goods + tax),
        dr("PURCHASE_PRICE_VARIANCE", variance < 0n ? -variance : 0n),
        cr("INVENTORY_ASSET", stock),
        cr("PURCHASE_PRICE_VARIANCE", variance > 0n ? variance : 0n),
        ...comps.map((c) => cr(c.key, c.amount)),
      ])
    }

    case "supplier_return_goods": {
      const cost = amt(event.inventoryCostMinor)
      if (cost === null) return invalid("Invalid return amount")
      return done(ACCOUNTING_SOURCE_TYPES.SUPPLIER_RETURN_GOODS, "Supplier return (goods)", [
        dr("GOODS_RECEIVED_NOT_INVOICED", cost),
        cr("INVENTORY_ASSET", cost),
      ])
    }

    case "supplier_credit_note": {
      const goods = amt(event.goodsMinor)
      const comps = taxComponents(event, "INPUT_TAX", amt)
      const cost = amt(event.inventoryCostMinor)
      if (goods === null || comps === null || cost === null) return invalid("Invalid credit note amount")
      const nonRecoverable = amt(event.nonRecoverableTaxMinor ?? "0")
      const withheld = amt(event.withheldMinor ?? "0")
      if (nonRecoverable === null || withheld === null) return invalid("Invalid tax amount")
      const tax = sum(comps)
      if (withheld > goods + tax + nonRecoverable) return invalid("The withheld amount cannot exceed the credit total")
      // Credit above the cost taken out of stock: the extra is a gain (Cr PPV). Below: a loss (Dr PPV).
      const variance = goods - cost
      return done(ACCOUNTING_SOURCE_TYPES.SUPPLIER_CREDIT_NOTE, "Supplier credit note", [
        dr("ACCOUNTS_PAYABLE", goods + tax + nonRecoverable - withheld),
        dr("WITHHOLDING_TAX_PAYABLE", withheld),
        dr("PURCHASE_PRICE_VARIANCE", variance < 0n ? -variance : 0n),
        cr("GOODS_RECEIVED_NOT_INVOICED", cost),
        cr("PURCHASE_PRICE_VARIANCE", variance > 0n ? variance : 0n),
        ...comps.map((c) => cr(c.key, c.amount)),
        cr("TAX_EXPENSE_NONRECOVERABLE", nonRecoverable),
      ])
    }

    case "assembly_cost": {
      const amount = amt(event.amountMinor)
      if (amount === null) return invalid("Invalid assembly cost amount")
      return done(ACCOUNTING_SOURCE_TYPES.ASSEMBLY_COST, "Assembly additional cost", [
        dr("INVENTORY_ASSET", amount),
        cr("ASSEMBLY_COST_ABSORBED", amount),
      ])
    }

    case "landed_cost": {
      const cost = amt(event.amountMinor)
      if (cost === null) return invalid("Invalid cost amount")
      return done(ACCOUNTING_SOURCE_TYPES.LANDED_COST, "Landed cost", [
        dr(event.capitalize ? "INVENTORY_ASSET" : "DELIVERY_EXPENSE", cost),
        cr("ACCOUNTS_PAYABLE", cost),
      ])
    }

    case "sale_revenue": {
      const gross = amt(event.grossRevenueMinor)
      const discount = amt(event.discountMinor)
      const comps = taxComponents(event, "OUTPUT_TAX", amt)
      if (gross === null || discount === null || comps === null) return invalid("Invalid sale amount")
      const tax = sum(comps)
      const withheld = amt(event.withheldMinor ?? "0")
      if (withheld === null) return invalid("Invalid withheld amount")
      if (discount > gross) return invalid("The discount cannot exceed the gross revenue")
      if (withheld > gross - discount + tax) return invalid("The withheld amount cannot exceed the invoice total")
      return done(ACCOUNTING_SOURCE_TYPES.SALE_REVENUE, "Sale", [
        dr(settlementKey(event.settlement), gross - discount + tax - withheld),
        dr("WITHHOLDING_TAX_RECEIVABLE", withheld),
        dr("SALES_DISCOUNTS", discount),
        cr("SALES_REVENUE", gross),
        ...comps.map((c) => cr(c.key, c.amount)),
      ])
    }

    case "sale_cost": {
      const cost = amt(event.costMinor)
      if (cost === null) return invalid("Invalid cost amount")
      return done(ACCOUNTING_SOURCE_TYPES.SALE_COST, "Cost of goods sold", [
        dr("COST_OF_GOODS_SOLD", cost),
        cr("INVENTORY_ASSET", cost),
      ])
    }

    case "sale_return_revenue": {
      const net = amt(event.netMinor)
      const comps = taxComponents(event, "OUTPUT_TAX", amt)
      const withheld = amt(event.withheldMinor ?? "0")
      if (net === null || comps === null || withheld === null) return invalid("Invalid return amount")
      const tax = sum(comps)
      if (withheld > net + tax) return invalid("The withheld amount cannot exceed the credit total")
      return done(ACCOUNTING_SOURCE_TYPES.SALE_RETURN_REVENUE, "Sales return", [
        dr("SALES_RETURNS", net),
        ...comps.map((c) => dr(c.key, c.amount)),
        cr(settlementKey(event.settlement), net + tax - withheld),
        cr("WITHHOLDING_TAX_RECEIVABLE", withheld),
      ])
    }

    case "sale_return_inventory": {
      const cost = amt(event.costMinor)
      if (cost === null) return invalid("Invalid cost amount")
      return done(ACCOUNTING_SOURCE_TYPES.SALE_RETURN_INVENTORY, "Returned goods", [
        dr(event.condition === "restock" ? "INVENTORY_ASSET" : "INVENTORY_WRITE_OFF", cost),
        cr("COST_OF_GOODS_SOLD", cost),
      ])
    }

    case "inventory_adjustment": {
      const value = amt(event.amountMinor)
      if (value === null) return invalid("Invalid adjustment amount")
      const lines: Record<typeof event.kind, PostingTemplateLine[]> = {
        shortage: [dr("INVENTORY_SHRINKAGE", value), cr("INVENTORY_ASSET", value)],
        damage: [dr("INVENTORY_WRITE_OFF", value), cr("INVENTORY_ASSET", value)],
        value_decrease: [dr("INVENTORY_VALUATION_ADJUSTMENT", value), cr("INVENTORY_ASSET", value)],
        value_increase: [dr("INVENTORY_ASSET", value), cr("INVENTORY_VALUATION_ADJUSTMENT", value)],
      }
      return done(ACCOUNTING_SOURCE_TYPES.INVENTORY_ADJUSTMENT, "Inventory adjustment", lines[event.kind])
    }

    case "customer_payment": {
      const paid = amt(event.amountMinor)
      if (paid === null) return invalid("Invalid payment amount")
      return done(ACCOUNTING_SOURCE_TYPES.CUSTOMER_PAYMENT, "Customer payment", [
        dr(cashOrBank(event.method), paid),
        cr("ACCOUNTS_RECEIVABLE", paid),
      ])
    }

    case "supplier_payment": {
      const paid = amt(event.amountMinor)
      if (paid === null) return invalid("Invalid payment amount")
      return done(ACCOUNTING_SOURCE_TYPES.SUPPLIER_PAYMENT, "Supplier payment", [
        dr("ACCOUNTS_PAYABLE", paid),
        cr(cashOrBank(event.method), paid),
      ])
    }

    case "customer_refund": {
      const refunded = amt(event.amountMinor)
      if (refunded === null) return invalid("Invalid refund amount")
      return done(ACCOUNTING_SOURCE_TYPES.CUSTOMER_REFUND, "Customer refund", [
        dr("ACCOUNTS_RECEIVABLE", refunded),
        cr(cashOrBank(event.method), refunded),
      ])
    }

    case "supplier_refund": {
      const refunded = amt(event.amountMinor)
      if (refunded === null) return invalid("Invalid refund amount")
      return done(ACCOUNTING_SOURCE_TYPES.SUPPLIER_REFUND, "Supplier refund", [
        dr(cashOrBank(event.method), refunded),
        cr("ACCOUNTS_PAYABLE", refunded),
      ])
    }

    case "customer_advance": {
      const paid = amt(event.amountMinor)
      if (paid === null) return invalid("Invalid advance amount")
      return done(ACCOUNTING_SOURCE_TYPES.CUSTOMER_ADVANCE, "Customer advance", [
        dr(cashOrBank(event.method), paid),
        cr("CUSTOMER_ADVANCES", paid),
      ])
    }

    case "supplier_advance": {
      const paid = amt(event.amountMinor)
      if (paid === null) return invalid("Invalid advance amount")
      return done(ACCOUNTING_SOURCE_TYPES.SUPPLIER_ADVANCE, "Supplier advance", [
        dr("SUPPLIER_ADVANCES", paid),
        cr(cashOrBank(event.method), paid),
      ])
    }

    case "expense_claim_approved": {
      const amount = amt(event.amountMinor)
      if (amount === null) return invalid("Invalid claim amount")
      return done(ACCOUNTING_SOURCE_TYPES.EXPENSE_CLAIM_APPROVED, "Expense claim approved", [
        dr(event.expenseMappingKey, amount),
        cr("EXPENSE_CLAIMS_PAYABLE", amount),
      ])
    }

    case "expense_reimbursement": {
      const paid = amt(event.amountMinor)
      if (paid === null) return invalid("Invalid reimbursement amount")
      return done(ACCOUNTING_SOURCE_TYPES.EXPENSE_REIMBURSEMENT, "Expense reimbursement", [
        dr("EXPENSE_CLAIMS_PAYABLE", paid),
        cr(cashOrBank(event.method), paid),
      ])
    }

    case "employee_advance_given": {
      const paid = amt(event.amountMinor)
      if (paid === null) return invalid("Invalid advance amount")
      return done(ACCOUNTING_SOURCE_TYPES.EMPLOYEE_ADVANCE_GIVEN, "Employee advance given", [
        dr("EMPLOYEE_ADVANCES", paid),
        cr(cashOrBank(event.method), paid),
      ])
    }

    case "employee_advance_settled": {
      const amount = amt(event.amountMinor)
      if (amount === null) return invalid("Invalid settlement amount")
      return done(ACCOUNTING_SOURCE_TYPES.EMPLOYEE_ADVANCE_SETTLED, "Employee advance settled", [
        dr(event.expenseMappingKey, amount),
        cr("EMPLOYEE_ADVANCES", amount),
      ])
    }

    case "employee_advance_recovered": {
      const recovered = amt(event.amountMinor)
      if (recovered === null) return invalid("Invalid recovery amount")
      return done(ACCOUNTING_SOURCE_TYPES.EMPLOYEE_ADVANCE_RECOVERED, "Employee advance recovered", [
        dr(cashOrBank(event.method), recovered),
        cr("EMPLOYEE_ADVANCES", recovered),
      ])
    }

    case "employee_loan_disbursed": {
      const paid = amt(event.amountMinor)
      if (paid === null) return invalid("Invalid loan amount")
      return done(ACCOUNTING_SOURCE_TYPES.EMPLOYEE_LOAN_DISBURSED, "Employee loan disbursed", [
        dr("EMPLOYEE_LOANS", paid),
        cr(cashOrBank(event.method), paid),
      ])
    }
  }
}
