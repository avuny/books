import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { call, seedDraftBill } from "../support/sales.ts"
import { copy } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"
import { settled } from "../support/ui.ts"

const t = copy("vendor-bill")
const tp = copy("vendor-payment")

test.describe("vendor bill payment (real browser, real API, real database)", () => {
  test("recording a payment refreshes the bill's paid figure and payment status on the same screen, with no reload", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    const seed = await seedDraftBill(request, account, org.id)
    // The server refuses to post a bill without the supplier's invoice number, so the arrange gives it
    // one; posting is not what this spec is about.
    const patched = await request.patch(
      `${API_URL}/api/vendorBill/organizations/${org.id}/vendor-bills/${seed.billId}`,
      {
        headers: { authorization: `Bearer ${account.accessToken}` },
        data: { supplierInvoiceNumber: `SUP-${seed.billId.slice(0, 8)}` },
      }
    )
    if (!patched.ok()) {
      throw new Error(
        `patch supplierInvoiceNumber: ${patched.status()} ${await patched.text()}`
      )
    }
    await call<unknown>(
      request,
      account,
      "POST",
      `/vendorBill/organizations/${org.id}/vendor-bills/${seed.billId}/post`
    )

    await page.goto(`/organization/${org.id}/vendor-bills/${seed.billId}`)
    const heading = page.getByRole("heading", {
      level: 1,
      name: seed.billNumber,
    })
    await expect(heading).toBeVisible()

    // The status chips sit next to the bill number in the header.
    const header = heading.locator("..")
    const field = (label: string) =>
      page
        .locator("dl > div")
        .filter({ has: page.locator("dt", { hasText: label }) })
        .locator("dd")
    const paid = field(t("ui.paid"))
    const outstanding = field(t("ui.outstanding"))

    // Posted with nothing paid, and the page says exactly that.
    await expect(header).toContainText(tp("labels.paymentStatus.UNPAID"))
    await expect(paid).toContainText("0.00")
    const amount = (await outstanding.innerText())
      .split(" ")[0]!
      .trim()
      .replace(/,/g, "")

    // Nothing below reloads the document, so a figure that changes has come from a refetch (#1651).
    let loads = 0
    page.on("load", () => {
      loads += 1
    })

    await page.getByRole("button", { name: t("ui.payDialog.open") }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    await dialog
      .getByRole("textbox", { name: t("ui.payDialog.amount") })
      .fill(amount)
    await settled(dialog)
    await testInfo.attach("payment-dialog", {
      body: await page.screenshot({}),
      contentType: "image/png",
    })
    await dialog
      .getByRole("button", { name: t("ui.payDialog.confirm") })
      .click()
    await expect(dialog).toHaveCount(0)

    // The screen follows the subledger without the page being revisited: the paid figure, the
    // outstanding figure and the payment status all move, and the pay action is gone.
    await expect(paid).toContainText(amount)
    await expect(outstanding).toContainText("0.00")
    await expect(header).toContainText(tp("labels.paymentStatus.PAID"))
    await expect(header).not.toContainText(tp("labels.paymentStatus.UNPAID"))
    await expect(
      page.getByRole("button", { name: t("ui.payDialog.open") })
    ).toHaveCount(0)
    await testInfo.attach("bill-paid-without-reload", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    })
    expect(loads, "the bill detail must not reload to show the payment").toBe(0)
  })
})
