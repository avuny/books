import { execFileSync } from "node:child_process"
import type { APIRequestContext } from "@playwright/test"
import { createOrganization } from "./api.ts"
import type { Account } from "./api.ts"
import { seedDraftBill, seedDraftInvoice } from "./sales.ts"
import { API_URL, REPO_ROOT } from "./env.ts"

/**
 * One organization with posted data in every dashboard source: a posted journal (income 12,345.67),
 * a posted invoice and a posted vendor bill (both 400.00). Same steps as the populated and commerce specs.
 */
export async function populateDashboardOrg(
  request: APIRequestContext,
  account: Account
) {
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
  const headers = { authorization: `Bearer ${account.accessToken}` }
  const accounting = `${API_URL}/api/accounting/organizations/${org.id}`
  const mappings = await request.get(`${accounting}/account-mappings`, {
    headers,
  })
  const items = (await mappings.json()).data.items as {
    key: string
    accountId: string
  }[]
  const accountId = (key: string) => items.find((i) => i.key === key)!.accountId
  const entry = await request.post(`${accounting}/journal-entries`, {
    headers,
    data: {
      date: new Date().toISOString().slice(0, 10),
      description: "Dashboard matrix e2e",
      lines: [
        { accountId: accountId("CASH"), debit: "1234567" },
        { accountId: accountId("SALES_REVENUE"), credit: "1234567" },
      ],
    },
  })
  const entryId = (await entry.json()).data.id as string
  await request.post(`${accounting}/journal-entries/${entryId}/post`, {
    headers,
    data: {},
  })
  const invoice = await seedDraftInvoice(request, account, org.id)
  const bill = await seedDraftBill(request, account, org.id)
  await request.patch(
    `${API_URL}/api/vendorBill/organizations/${org.id}/vendor-bills/${bill.billId}`,
    { headers, data: { supplierInvoiceNumber: `SUP-${bill.billId}` } }
  )
  for (const path of [
    `/salesInvoice/organizations/${org.id}/sales-invoices/${invoice.invoiceId}/post`,
    `/vendorBill/organizations/${org.id}/vendor-bills/${bill.billId}/post`,
  ]) {
    const res = await request.post(`${API_URL}/api${path}`, {
      headers,
      data: {},
    })
    if (res.status() !== 200)
      throw new Error(`post ${path}: ${res.status()} ${await res.text()}`)
  }
  return org
}
