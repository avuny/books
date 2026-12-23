import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { call, seedCatalog } from "../support/sales.ts"

/**
 * #1062 (batch of #1060): the supplier-credit-note repository joined tables that
 * share a `number` column without explicit output names, so a credit note could
 * print its bill or receipt number as its own number on this list. The journey
 * arranges, through the real API, a posted receipt, a posted bill, a posted billed
 * return and a draft credit note — four documents whose numbers all differ — then
 * reads the list screen: the Number column prints the note's own number, and the
 * pending section prints the return number and the receipt number in their own
 * columns. Screenshots en/ar, light/dark, attached for the PR artifact.
 */
test.describe("supplier credit note numbers (real browser, real API, real database)", () => {
  test("the list prints the note's own number, not its bill or receipt number", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    const c = await seedCatalog(request, account, org.id)
    const orgPath = c.org
    const today = new Date().toISOString().slice(0, 10)

    const vendor = await call<{ id: string }>(
      request,
      account,
      "POST",
      `/party${orgPath}/parties`,
      {
        roles: ["VENDOR"],
        partyType: "ORGANIZATION",
        displayName: `Vendor ${c.tag}`,
      }
    )
    const order = await call<{ id: string; lines: { id: string }[] }>(
      request,
      account,
      "POST",
      `/purchaseOrder${orgPath}/purchase-orders`,
      {
        partyId: vendor.id,
        orderDate: today,
        warehouseId: c.warehouseId,
        lines: [
          {
            itemId: c.itemId,
            locationId: c.locationId,
            unitId: c.unitId,
            orderedQty: "10",
            unitPrice: "100",
          },
        ],
      }
    )
    await call<unknown>(
      request,
      account,
      "POST",
      `/purchaseOrder${orgPath}/purchase-orders/${order.id}/confirm`
    )
    const receipt = await call<{
      id: string
      number: string
      lines: { id: string }[]
    }>(
      request,
      account,
      "POST",
      `/purchaseReceipt${orgPath}/purchase-orders/${order.id}/receipts`,
      {
        receiptDate: today,
        lines: [
          {
            purchaseOrderLineId: order.lines[0]!.id,
            unitId: c.unitId,
            locationId: c.locationId,
            receivedQty: "10",
            acceptedQty: "10",
            isDirect: true,
          },
        ],
      }
    )
    await call<unknown>(
      request,
      account,
      "POST",
      `/purchaseReceipt${orgPath}/purchase-receipts/${receipt.id}/post`
    )
    const bill = await call<{ id: string; number: string }>(
      request,
      account,
      "POST",
      `/vendorBill${orgPath}/vendor-bills/from-receipt`,
      {
        purchaseReceiptId: receipt.id,
        invoiceDate: today,
        supplierInvoiceNumber: "INV-1062",
      }
    )
    await call<unknown>(
      request,
      account,
      "POST",
      `/vendorBill${orgPath}/vendor-bills/${bill.id}/post`
    )
    const postedBill = await call<{ lines: { id: string }[] }>(
      request,
      account,
      "GET",
      `/vendorBill${orgPath}/vendor-bills/${bill.id}`
    )
    const purchaseReturn = await call<{ id: string; number: string }>(
      request,
      account,
      "POST",
      `/purchaseReturn${orgPath}/purchase-receipts/${receipt.id}/returns`,
      {
        returnDate: today,
        reason: "Damaged",
        lines: [
          {
            purchaseReceiptLineId: receipt.lines[0]!.id,
            locationId: c.locationId,
            quantity: "4",
            against: "BILLED",
          },
        ],
      }
    )
    const postedReturn = await call<{ lines: { id: string }[] }>(
      request,
      account,
      "POST",
      `/purchaseReturn${orgPath}/purchase-returns/${purchaseReturn.id}/post`
    )
    const note = await call<{ id: string; number: string }>(
      request,
      account,
      "POST",
      `/supplierCreditNote${orgPath}/supplier-credit-notes`,
      {
        creditDate: today,
        lines: [
          {
            purchaseReturnLineId: postedReturn.lines[0]!.id,
            vendorBillLineId: postedBill.lines[0]!.id,
            quantity: "4",
            creditValue: "400",
          },
        ],
      }
    )

    // The four document numbers are distinct values, so a collapsed column
    // cannot hide behind an equal value.
    const numbers = [
      note.number,
      receipt.number,
      purchaseReturn.number,
      bill.number,
    ]
    expect(new Set(numbers).size).toBe(4)

    for (const variant of [
      { name: "en-light", locale: "en", theme: "light" },
      { name: "en-dark", locale: "en", theme: "dark" },
      { name: "ar-light", locale: "ar", theme: "light" },
      { name: "ar-dark", locale: "ar", theme: "dark" },
    ] as const) {
      const variantPage = await page.context().newPage()
      await variantPage.setViewportSize({ width: 1280, height: 720 })
      await variantPage.addInitScript(
        ([token, locale, theme]) => {
          localStorage.setItem("accessToken", token)
          localStorage.setItem("i18nextLng", locale)
          localStorage.setItem("theme", theme)
        },
        [account.accessToken, variant.locale, variant.theme]
      )
      await variantPage.emulateMedia({ colorScheme: variant.theme })
      await variantPage.goto(`/organization/${org.id}/supplier-credit-notes`)
      // The Number column prints the note's own number.
      await expect(
        variantPage.getByText(note.number, { exact: true })
      ).toBeVisible()
      // The pending section prints the return and receipt numbers in their own
      // columns — neither collapsed into the other, neither standing in for
      // the note's number.
      await expect(
        variantPage.getByText(purchaseReturn.number, { exact: true })
      ).toBeVisible()
      await expect(
        variantPage.getByText(receipt.number, { exact: true })
      ).toBeVisible()
      await testInfo.attach(`supplier-credit-notes-list-${variant.name}`, {
        body: await variantPage.screenshot({ fullPage: true }),
        contentType: "image/png",
      })
      await variantPage.close()
    }
  })
})
