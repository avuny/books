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

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => translate(state.locale, key),
    i18n: { dir: () => (state.locale === "ar" ? "rtl" : "ltr"), language: state.locale },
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
    const html = renderToString(<ReceiptView receipt={receipt({ taxStatus: "TAX_UNKNOWN" })} />)
    expect(html).toContain(translate("en", "ui.receipt.taxStatusUnknown"))
    expect(html).not.toContain(translate("en", "ui.receipt.taxNotConfigured"))
  })

  it("prints the Arabic not-recorded line on an Arabic receipt", () => {
    state.locale = "ar"
    const html = renderToString(<ReceiptView receipt={receipt({ taxStatus: "TAX_UNKNOWN" })} />)
    expect(html).toContain(translate("ar", "ui.receipt.taxStatusUnknown"))
    expect(html).not.toContain("ui.receipt.taxStatusUnknown")
  })
})
