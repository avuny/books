import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { call, seedCatalog } from "../support/sales.ts"
import { copyLocale } from "../support/copy.ts"

/**
 * Finishing an abandoned quick sale from the history (#1589).
 *
 * #1549 made a quick sale post one document per request, so a tab closed mid-sale leaves a sale with some
 * documents posted and the rest missing. The idempotency key lived in that tab, so before this the only way
 * to finish such a sale was the API. The history row now offers Finish, which drives the remaining steps by
 * sale id.
 *
 * What this proves, and why each part matters:
 *  - the sale is abandoned after a committed step, so the order really exists and the rest does not;
 *  - the page that finishes it is a fresh one, with no idempotency key in it - the browser context the test
 *    opens has never seen the sale;
 *  - exactly one invoice exists afterwards, so resuming posted what was missing and nothing twice.
 */
const t = copyLocale("pos-sale", "en")

test.describe("quick sale: finish an abandoned sale from the history", () => {
  test("resumes a sale whose tab was closed and posts nothing twice", async ({ signedInPage: page, account, request }) => {
    const org = await createOrganization(request, account)
    const catalog = await seedCatalog(request, account, org.id)
    const [whole, fraction = ""] = catalog.sellingPrice.split(".")

    // Abandon after the order: the create prices and records, one advance posts the order, then the cashier
    // walks away with the sale PROCESSING and no tab holding its key.
    const created = await call<{ id: string; status: string; salesOrderId: string | null }>(
      request,
      account,
      "POST",
      `/posSale/organizations/${org.id}/pos-sales`,
      {
        idempotencyKey: `resume-${Date.now()}`,
        lines: [
          {
            itemId: catalog.itemId,
            quantity: "1",
            unitId: catalog.unitId,
            locationId: catalog.locationId,
            unitPrice: `${whole}${fraction.padEnd(2, "0").slice(0, 2)}`,
            discountAmount: "0",
            taxRateBps: 0,
          },
        ],
        paymentMethod: "CASH",
      }
    )
    const advanced = await call<{ id: string; status: string; salesOrderId: string | null }>(
      request,
      account,
      "POST",
      `/posSale/organizations/${org.id}/pos-sales/${created.id}/advance`,
      {}
    )
    expect(advanced.status).toBe("PROCESSING")
    expect(advanced.salesOrderId).toBeTruthy()

    // A fresh page, the way a cashier opens the till the next morning.
    await page.goto(`/organization/${org.id}/pos-sales`)
    const row = page.getByRole("row").filter({ hasText: t("ui.status.PROCESSING") })
    await expect(row).toHaveCount(1, { timeout: 30_000 })
    await row.getByRole("button", { name: t("ui.history.finish") }).click()

    // The row becomes the finished sale, with its receipt, and the Finish action is gone.
    const completed = page.getByRole("row").filter({ hasText: t("ui.status.COMPLETED") })
    await expect(completed).toHaveCount(1, { timeout: 30_000 })
    await expect(completed).toContainText("INV-")
    await expect(page.getByRole("button", { name: t("ui.history.finish") })).toHaveCount(0)

    // Nothing was posted twice: one invoice for the organization, and the order is the one that was posted
    // before the page ever opened.
    const invoices = await call<{ items: { id: string; salesOrderId?: string }[] }>(
      request,
      account,
      "GET",
      `/salesInvoice/organizations/${org.id}/sales-invoices`
    )
    expect(invoices.items).toHaveLength(1)

    // And the sale is finished for good: another advance changes nothing.
    const after = await call<{ status: string; salesOrderId: string | null }>(
      request,
      account,
      "POST",
      `/posSale/organizations/${org.id}/pos-sales/${created.id}/advance`,
      {}
    )
    expect(after.status).toBe("COMPLETED")
    expect(after.salesOrderId).toBe(advanced.salesOrderId)
  })
})
