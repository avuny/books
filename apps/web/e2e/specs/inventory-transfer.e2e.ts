import type { Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { seedReceivedTransfer } from "../support/inventory-transfer.ts"

/**
 * #1339 (part of #1060): the inventory-transfer list and detail read warehouse names,
 * location codes and unit symbols through joins that take the same output column from two
 * tables. The server half — every joined column carries an explicit SQL output name, proven
 * on the generated SQL against a real database — landed with PR #1427. This spec is the
 * screen half the issue stayed open for: the same projections rendered, with source and
 * destination labels deliberately different, inspected as rendered output rather than
 * through a fake repository.
 *
 * The arrangement builds one RECEIVED transfer through the real API (see
 * `seedReceivedTransfer`): "Source Warehouse Alpha" to "Destination Warehouse Beta", bin
 * codes that differ, and a line entered in grams against a kilogram base unit. The list must
 * show both warehouse names on the route, and the detail must show each side's own name and
 * code — if a joined column shadowed its pair, one side would print the other's label.
 * Screenshots are attached per variant and are the evidence a person reads; the assertions
 * catch the shadowing directly.
 */
const desktop = { width: 1440, height: 900 }
const mobile = { width: 390, height: 844 }
/** First assertion after a navigation waits for the whole app to boot. */
const BOOT = { timeout: 30_000 }

const variants = [
  { name: "en-desktop", locale: "en", viewport: desktop },
  { name: "ar-desktop", locale: "ar", viewport: desktop },
  { name: "en-mobile", locale: "en", viewport: mobile },
  { name: "ar-mobile", locale: "ar", viewport: mobile },
] as const

async function attach(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
}

for (const v of variants) {
  const t =
    v.locale === "ar"
      ? copyLocale("inventory-transfer", "ar")
      : copy("inventory-transfer")

  test.describe(`inventory transfer labels, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ signedInPage: page }) => {
      await page.addInitScript(
        ([locale]) => {
          localStorage.setItem("i18nextLng", locale!)
        },
        [v.locale]
      )
    })

    test("list and detail show each side's own warehouse, bin and unit labels", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      test.setTimeout(180_000)
      const org = await createOrganization(request, account)
      const transfer = await seedReceivedTransfer(request, account, org.id)

      await page.goto(`/organization/${org.id}/inventory-transfers`)

      await expect(
        page.getByRole("heading", { level: 1, name: t("ui.title") })
      ).toBeVisible(BOOT)
      if (v.locale === "ar") {
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
      }

      // The list route carries both warehouse names, source first. The route text is
      // asserted whole, so a destination that shadowed the source (or the reverse) fails
      // here instead of passing on a substring. At phone width (#1559) the list is cards,
      // not a table, so there is no row role to locate: the card is a button named by
      // the transfer number, carrying the same route and status text.
      const isMobile = v.viewport.width < 768
      const route = `${transfer.sourceWarehouseName} → ${transfer.destinationWarehouseName}`
      let openDetail: () => Promise<void>
      if (isMobile) {
        const card = page.getByRole("button", {
          name: transfer.transferNumber,
        })
        await expect(card).toBeVisible()
        await expect(card.getByText(route, { exact: true })).toBeVisible()
        await expect(
          card.getByText(t("labels.status.RECEIVED"))
        ).toBeVisible()
        openDetail = () => card.click()
      } else {
        const row = page.getByRole("row", { name: transfer.transferNumber })
        await expect(row).toBeVisible()
        await expect(
          row.getByRole("cell", { name: route })
        ).toBeVisible()
        await expect(
          row.getByText(t("labels.status.RECEIVED"))
        ).toBeVisible()
        openDetail = () => row.click()
      }
      await attach(page, testInfo, `inventory-transfers-list-${v.name}`)

      // The detail names each side under its own label: From is the source warehouse, To
      // the destination, and neither prints the other's name.
      await openDetail()
      await expect(
        page.getByRole("heading", { level: 1, name: transfer.transferNumber })
      ).toBeVisible(BOOT)
      await expect(
        page.getByText(
          `${t("ui.details.from")}: ${transfer.sourceWarehouseName}`
        )
      ).toBeVisible()
      await expect(
        page.getByText(
          `${t("ui.details.to")}: ${transfer.destinationWarehouseName}`
        )
      ).toBeVisible()

      // The line keeps the two bin codes apart and shows the entered quantity in the
      // line's own unit (grams), not the item's base unit. At phone width (#1559) lines
      // are cards: both codes on one route line, quantities labelled, no row/cell roles.
      if (isMobile) {
        await expect(
          page.getByText(
            `${transfer.sourceLocationCode} → ${transfer.destinationLocationCode}`,
            { exact: true }
          )
        ).toBeVisible()
        // Scope to the visible rendering: the hidden desktop table carries the
        // same quantity cell in the DOM, so an unscoped getByText strict-mode
        // matches both the mobile card and that hidden cell.
        await expect(
          page
            .getByText(
              `${transfer.requestedQuantity} ${transfer.unitSymbol}`,
              { exact: true }
            )
            .filter({ visible: true })
        ).toBeVisible()
      } else {
        const lineRow = page.getByRole("row", {
          name: transfer.sourceLocationCode,
        })
        await expect(lineRow).toBeVisible()
        await expect(
          lineRow.getByRole("cell", {
            name: transfer.destinationLocationCode,
            exact: true,
          })
        ).toBeVisible()
        await expect(
          lineRow.getByRole("cell", {
            name: `${transfer.requestedQuantity} ${transfer.unitSymbol}`,
            exact: true,
          })
        ).toBeVisible()
      }
      await attach(page, testInfo, `inventory-transfer-detail-${v.name}`)
    })
  })
}
