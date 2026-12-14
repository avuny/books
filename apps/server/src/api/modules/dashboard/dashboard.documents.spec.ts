import { describe, expect, it } from "vitest"
import {
  createDocumentHandlers,
  type DashboardDocuments,
} from "./dashboard.documents.js"
import { createDashboardService } from "./dashboard.service.js"
import type { WidgetContext } from "./dashboard.service.js"

const ctx = (granted: string[]): WidgetContext => ({
  orgId: "o",
  userId: "u",
  range: { preset: "this_month" },
  period: { from: "2026-11-01", to: "2026-11-29" },
  previous: { from: "2026-10-03", to: "2026-10-31" },
  today: "2026-11-29",
  currency: "EGP",
  compare: true,
  granted: granted as never,
})

const docs: DashboardDocuments = {
  postedInvoices: async (_o, p) =>
    p.from === "2026-11-01"
      ? { amount: 100000n, otherCurrencyCount: 1 }
      : { amount: 80000n, otherCurrencyCount: 0 },
  postedCreditNotes: async (_o, p) =>
    p.from === "2026-11-01"
      ? { amount: 10000n, otherCurrencyCount: 0 }
      : { amount: 0n, otherCurrencyCount: 0 },
  postedVendorBills: async () => ({ amount: 40000n, otherCurrencyCount: 2 }),
}
const data = async (p: Promise<{ success: boolean }>) => {
  const r = (await p) as { success: true; data: Record<string, unknown> }
  expect(r.success).toBe(true)
  return r.data
}

describe("sales and purchases widgets (documents)", () => {
  const h = createDocumentHandlers(docs)
  it("sales is net of credit notes when the caller may read them", async () => {
    expect(await data(h.sales(ctx(["read:sales-invoice", "read:sales-credit-note"])))).toMatchObject({
      value: "90000",
      previous: "80000",
      changeBp: "1250",
      basis: "net",
      otherCurrencyCount: 1,
    })
  })
  it("sales is gross and says so without credit note permission (AC15)", async () => {
    const d = await data(h.sales(ctx(["read:sales-invoice"])))
    expect(d).toMatchObject({ value: "100000", basis: "gross" })
  })
  it("purchases counts other currency documents without adding them", async () => {
    expect(await data(h.purchases(ctx(["read:vendor-bill"])))).toMatchObject({
      value: "40000",
      otherCurrencyCount: 2,
    })
  })
})

describe("optional permission keys", () => {
  const build = (held: string[]) =>
    createDashboardService({
      repository: {
        isOrgMember: async () => true,
        getModuleStates: async () => ({ core: "enabled", sales: "enabled" }) as never,
        getOrgSettings: async () => ({ currency: "EGP", timezone: "Africa/Cairo" }),
      },
      checker: { check: async (_s, key) => held.includes(key) },
      handlers: createDocumentHandlers(docs),
    })
  const q = { range: "this_month" as const, compare: true }
  it("the invoice key decides access, the credit note key only changes the basis", async () => {
    // The sales figure is money: since #1182 the widget also needs the financial grant, which every
    // positive case here holds, so what this case pins is still the invoice and credit note keys.
    const financial = "read_financial:accounting"
    const both = await build([financial, "read:sales-invoice", "read:sales-credit-note"]).getWidget("u", "o", "sales", q)
    const inv = await build([financial, "read:sales-invoice"]).getWidget("u", "o", "sales", q)
    const none = await build(["read:sales-credit-note"]).getWidget("u", "o", "sales", q)
    expect(both).toMatchObject({ success: true, data: { data: { basis: "net" } } })
    expect(inv).toMatchObject({ success: true, data: { data: { basis: "gross" } } })
    expect(none).toMatchObject({ success: false, error: "ROLE_PERMISSION_DENIED" })
    // The financial grant on its own never shows a document figure (#1182).
    const financialOnly = await build([financial]).getWidget("u", "o", "sales", q)
    expect(financialOnly).toMatchObject({ success: false, error: "ROLE_PERMISSION_DENIED" })
  })
})
