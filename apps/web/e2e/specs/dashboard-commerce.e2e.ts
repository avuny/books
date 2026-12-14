import { execFileSync } from "node:child_process"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { seedDraftBill, seedDraftInvoice } from "../support/sales.ts"
import { API_URL, REPO_ROOT } from "../support/env.ts"

test("posted invoice and bill populate dashboard sales, purchases and aging cards", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  test.setTimeout(90_000)
  const org = await createOrganization(request, account)
  execFileSync(
    "pnpm",
    [
      "--filter",
      "@avuny/books-server",
      "exec",
      "tsx",
      "src/api/test-support/dashboard-e2e-fixture.ts",
      org.id,
    ],
    { cwd: REPO_ROOT, stdio: "pipe" }
  )
  const invoice = await seedDraftInvoice(request, account, org.id)
  const bill = await seedDraftBill(request, account, org.id)
  const headers = { authorization: `Bearer ${account.accessToken}` }
  const supplierReference = await request.patch(
    `${API_URL}/api/vendorBill/organizations/${org.id}/vendor-bills/${bill.billId}`,
    {
      headers,
      data: { supplierInvoiceNumber: `SUP-${bill.billId}` },
    }
  )
  expect(supplierReference.status()).toBe(200)
  for (const path of [
    `/salesInvoice/organizations/${org.id}/sales-invoices/${invoice.invoiceId}/post`,
    `/vendorBill/organizations/${org.id}/vendor-bills/${bill.billId}/post`,
  ]) {
    const response = await request.post(`${API_URL}/api${path}`, {
      headers,
      data: {},
    })
    expect(response.status(), await response.text()).toBe(200)
  }
  const base = `${API_URL}/api/dashboard/organizations/${org.id}/widgets`
  for (const [id, field] of [
    ["sales", "value"],
    ["purchases", "value"],
    ["receivables", "total"],
    ["payables", "total"],
  ] as const) {
    const response = await request.get(`${base}/${id}`, { headers })
    expect(response.status()).toBe(200)
    expect((await response.json()).data.data[field]).toBe("40000")
  }
  const ready = page.waitForResponse(
    (r) =>
      r.url().includes(`/dashboard/organizations/${org.id}/widgets/sales?`) &&
      r.status() === 200,
    { timeout: 20_000 }
  )
  await page.goto(`/organization/${org.id}`)
  await ready
  await page.waitForLoadState("networkidle")
  await expect(
    page.locator('[data-state="loading"], [data-state="error"]')
  ).toHaveCount(0)
  for (const id of ["sales", "purchases", "receivables", "payables"]) {
    const card = page.getByTestId(
      `${["sales", "purchases"].includes(id) ? "kpi" : "widget"}-${id}`
    )
    await expect(card).toContainText("400.00")
    await testInfo.attach(`commerce-${id}`, {
      body: await card.screenshot({ animations: "disabled" }),
      contentType: "image/png",
    })
  }
  for (const id of ["attention", "recent_activity"]) {
    const card = page.getByTestId(`widget-${id}`)
    await expect(card).toHaveAttribute("data-state", "ready")
    await testInfo.attach(`commerce-${id}`, {
      body: await card.screenshot({ animations: "disabled" }),
      contentType: "image/png",
    })
  }
})
