import { afterEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { PosSaleReceipt } from "@avuny/contracts"

import { resources } from "../../i18n/resources"

type Locale = "en" | "ar"

// The receipt follows the page direction and prints in Arabic too, so an English-only proof would leave an Arabic
// sale showing a raw key or an English fallback. The mock resolves keys through the shipped resources for that.
const state = vi.hoisted(() => ({ locale: "en" as "en" | "ar" }))

function translate(locale: Locale, key: string): string {
  let node: unknown = resources[locale]["pos-sale"]
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null) return key
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === "string" ? node : key
}

const taxLabel = (locale: Locale) => translate(locale, "ui.receipt.tax")
/** The tax amount row, as the label and amount sit in one flex row. */
const taxRow = (locale: Locale) => `>${taxLabel(locale)}<`

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => translate(state.locale, key),
    i18n: {
      dir: () => (state.locale === "ar" ? "rtl" : "ltr"),
      language: state.locale,
    },
  }),
}))

import { ReceiptView } from "./receipt"

function receipt(overrides: Partial<PosSaleReceipt> = {}): PosSaleReceipt {
  return {
    saleId: "sale-1",
    organizationName: "Test Org",
    invoiceNumber: "INV-1",
    date: "2026-12-12",
    createdAt: "2026-12-12T10:00:00.000Z",
    customerName: null,
    isWalkIn: true,
    currency: "EGP",
    lines: [
      {
        itemName: "Item",
        unitSymbol: null,
        quantity: "1",
        unitPrice: "10000",
        discountAmount: "0",
        taxRateBps: 0,
        lineTotal: "10000",
      },
    ],
    subtotal: "10000",
    discountAmount: "0",
    taxAmount: "0",
    total: "10000",
    taxStatus: "TAX_RESOLVED",
    paymentMethod: "CASH",
    paymentNumber: null,
    ...overrides,
  }
}

afterEach(() => {
  state.locale = "en"
})

describe("ReceiptView tax status", () => {
  // #1041: a sale written before the status existed, whose stored evidence cannot say whether a classification
  // happened. The receipt says so; it must never claim the organization had no configuration.
  it("prints the not-recorded line, not the not-configured one, for a sale whose status is history only", () => {
    const html = renderToString(
      <ReceiptView receipt={receipt({ taxStatus: "TAX_UNKNOWN" })} />
    )
    expect(html).toContain(translate("en", "ui.receipt.taxStatusUnknown"))
    expect(html).not.toContain(translate("en", "ui.receipt.taxNotConfigured"))
  })

  it("prints the Arabic not-recorded line on an Arabic receipt", () => {
    state.locale = "ar"
    const html = renderToString(
      <ReceiptView receipt={receipt({ taxStatus: "TAX_UNKNOWN" })} />
    )
    expect(html).toContain(translate("ar", "ui.receipt.taxStatusUnknown"))
    expect(html).not.toContain("ui.receipt.taxStatusUnknown")
  })

  // #1041: the printed receipt must say when tax was never configured, so a zero tax line is never read as a sale
  // whose tax was calculated and came to nothing.
  it("prints the not-configured status and no amount when the organization has no tax configuration", () => {
    const html = renderToString(
      <ReceiptView receipt={receipt({ taxStatus: "TAX_NOT_CONFIGURED" })} />
    )
    expect(html).toContain(translate("en", "ui.receipt.taxNotConfigured"))
    expect(html).not.toContain(taxRow("en"))
  })

  // A resolved zero is an answer, not an absence: the classifier looked and found a zero rate, so the receipt
  // prints neither a status nor an amount. This is the case that keeps the status line meaning "never configured".
  it("prints neither a status nor an amount when the classification resolved to zero", () => {
    const html = renderToString(
      <ReceiptView
        receipt={receipt({ taxStatus: "TAX_RESOLVED", taxAmount: "0" })}
      />
    )
    expect(html).not.toContain(translate("en", "ui.receipt.taxNotConfigured"))
    expect(html).not.toContain(taxRow("en"))
  })

  it("prints the amount and no status when the classification resolved to a configured rate", () => {
    const html = renderToString(
      <ReceiptView
        receipt={receipt({
          taxStatus: "TAX_RESOLVED",
          taxAmount: "1400",
          total: "11400",
        })}
      />
    )
    expect(html).toContain(taxRow("en"))
    expect(html).not.toContain(translate("en", "ui.receipt.taxNotConfigured"))
  })

  it("prints the Arabic status, not a raw key, on an Arabic receipt", () => {
    state.locale = "ar"
    const html = renderToString(
      <ReceiptView receipt={receipt({ taxStatus: "TAX_NOT_CONFIGURED" })} />
    )
    expect(html).toContain(translate("ar", "ui.receipt.taxNotConfigured"))
    expect(html).not.toContain("ui.receipt.taxNotConfigured")
  })
})

// #1502: the unit line sits under the item name, where a reader looks for the price. It is price then unit, and
// without an explicit direction it inherits the surrounding Arabic paragraph's, which prints the unit first so the
// number under the item name reads as a different price. The direction is the fix; the order assertion keeps a
// refactor from dropping it.
const unitLine = (html: string) =>
  html.match(
    /<div class="text-\[10px\] opacity-80"[^>]*>([\s\S]*?)<\/div>/
  )?.[0] ?? ""
/** The unit line's text, with React's text-node comments removed. Arabic prints its own decimal separator. */
const unitLineText = (html: string) =>
  (
    html.match(
      /<div class="text-\[10px\] opacity-80"[^>]*>([\s\S]*?)<\/div>/
    )?.[1] ?? ""
  ).replace(/<!--[\s\S]*?-->/g, "")

const withUnit = (unitSymbol: string) =>
  receipt({
    lines: [
      {
        itemName: "Item",
        unitSymbol,
        quantity: "1",
        unitPrice: "10000",
        discountAmount: "0",
        taxRateBps: 0,
        lineTotal: "10000",
      },
    ],
  })

describe("ReceiptView unit line", () => {
  it("prints the unit line in its own left-to-right direction on an Arabic receipt", () => {
    state.locale = "ar"
    const html = renderToString(<ReceiptView receipt={withUnit("kg")} />)
    expect(unitLine(html)).toContain('dir="ltr"')
  })

  it("prints the price before the unit in both directions", () => {
    const en = unitLineText(
      renderToString(<ReceiptView receipt={withUnit("kg")} />)
    )
    state.locale = "ar"
    const ar = unitLineText(
      renderToString(<ReceiptView receipt={withUnit("kg")} />)
    )
    for (const text of [en, ar]) {
      expect(text).toMatch(/^[\d\u0660-\u0669\u066B.,]+\s*\/\s*kg$/)
    }
  })
})
