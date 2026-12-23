import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { call } from "../support/sales.ts"
import { seedAbandonedPosSale } from "../support/pos.ts"
import { copyLocale } from "../support/copy.ts"

/**
 * Cancelling a quick sale from the register (#1677).
 *
 * #1613 shipped the whole server side - the cancel route, the reversal, the CANCELLED status, the terminal-status
 * guard - and the release note told cashiers they could cancel a sale from the register. There was no control: a
 * PROCESSING row offered Finish and nothing else, and `useCancelPosSale` had no caller. This drives the control.
 *
 * What this proves, and why each part matters:
 *  - the row offers Cancel on a sale that is still in flight, which is the missing control itself;
 *  - the press asks first, so a cashier cannot cancel a sale with one stray click;
 *  - after the press the row reads Cancelled and offers nothing, because a cancelled sale is finished;
 *  - the sale's documents really were reversed, checked from the API rather than the screen: the order it posted
 *    is CANCELLED, and no invoice or payment exists behind it.
 */
const t = copyLocale("pos-sale", "en")

test.describe("quick sale: cancel from the register", () => {
  test("cancels a processing sale from its history row, after asking", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const seeded = await seedAbandonedPosSale(request, account, org.id)

    // The sale is PROCESSING with its order posted, and no invoice or payment behind it yet.
    const before = await call<{ items: { id: string; status: string }[] }>(
      request,
      account,
      "GET",
      `/posSale/organizations/${org.id}/pos-sales`
    )
    expect(before.items.find((s) => s.id === seeded.saleId)?.status).toBe(
      "PROCESSING"
    )
    // The order the seed's one advance posted; the list endpoint does not carry it.
    const orderId = seeded.salesOrderId

    await page.goto(`/organization/${org.id}/pos-sales`)
    const row = page
      .getByRole("row")
      .filter({ hasText: t("ui.status.PROCESSING") })
    await expect(row).toHaveCount(1, { timeout: 30_000 })

    // The control the issue says is missing.
    const cancel = row.getByRole("button", { name: t("ui.history.cancel") })
    await expect(cancel).toBeVisible({ timeout: 30_000 })

    // It asks before it acts: the dialog says what cancelling does, and nothing has happened yet.
    await cancel.click()
    await expect(page.getByRole("dialog")).toContainText(
      t("ui.cancelSale.body"),
      { timeout: 30_000 }
    )
    const stillProcessing = await call<{
      items: { id: string; status: string }[]
    }>(request, account, "GET", `/posSale/organizations/${org.id}/pos-sales`)
    expect(
      stillProcessing.items.find((s) => s.id === seeded.saleId)?.status
    ).toBe("PROCESSING")

    await page.getByRole("button", { name: t("ui.cancelSale.confirm") }).click()

    // The row is the cancelled sale, and it offers nothing: no Finish, no Cancel, no receipt to reprint.
    const cancelled = page
      .getByRole("row")
      .filter({ hasText: t("ui.status.CANCELLED") })
    await expect(cancelled).toHaveCount(1, { timeout: 30_000 })
    await expect(
      cancelled.getByRole("button", { name: t("ui.history.cancel") })
    ).toHaveCount(0)
    await expect(
      cancelled.getByRole("button", { name: t("ui.history.finish") })
    ).toHaveCount(0)
    await expect(
      cancelled.getByRole("button", { name: t("ui.history.reprint") })
    ).toHaveCount(0)

    // #1625 ruling: the label says the documents were reversed (the row filter above reads it from the locale),
    // and the total is muted and struck - history, not a live figure.
    await expect(cancelled.getByRole("cell").nth(3)).toHaveClass(/line-through/)
    await expect(cancelled.getByRole("cell").nth(3)).toHaveClass(
      /text-muted-foreground/
    )

    // And the sale really is cancelled on the server, not just on the screen.
    const after = await call<{ items: { id: string; status: string }[] }>(
      request,
      account,
      "GET",
      `/posSale/organizations/${org.id}/pos-sales`
    )
    expect(after.items.find((s) => s.id === seeded.saleId)?.status).toBe(
      "CANCELLED"
    )

    // The order it had posted is reversed, which is the part a screen cannot show.
    const orders = await call<{ items: { id: string; status: string }[] }>(
      request,
      account,
      "GET",
      `/salesOrder/organizations/${org.id}/sales-orders`
    )
    expect(orders.items.find((o) => o.id === orderId)?.status).toBe("CANCELLED")

    // Nothing was invoiced or paid for a sale that never completed.
    const invoices = await call<{ items: unknown[] }>(
      request,
      account,
      "GET",
      `/salesInvoice/organizations/${org.id}/sales-invoices`
    )
    expect(invoices.items).toHaveLength(0)
    const payments = await call<{ items: unknown[] }>(
      request,
      account,
      "GET",
      `/customerPayment/organizations/${org.id}/customer-payments`
    )
    expect(payments.items).toHaveLength(0)

    // A second cancel is the same answer, not an error: a cashier who presses twice must not see a failure.
    const repeat = await call<{ status: string }>(
      request,
      account,
      "POST",
      `/posSale/organizations/${org.id}/pos-sales/${seeded.saleId}/cancel`,
      {}
    )
    expect(repeat.status).toBe("CANCELLED")
  })
})
