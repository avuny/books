import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copy } from "../support/copy.ts"

const t = copy("sales-invoice")

/**
 * #952: the invoices list create action used to be the quick sale entry, labelled from the pos-sale
 * namespace and landing on /pos-sales/new. An invoice is raised from a sales order, so the create
 * action leads there, and quick sale keeps its own labelled button.
 */
test.describe("sales invoice create action (real browser, real API, real database)", () => {
  test("the create action opens the invoice flow and never the quick sale screen", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await page.goto(`/organization/${org.id}/sales-invoices`)

    const create = page.getByRole("button", { name: t("ui.create") })
    await expect(create).toBeVisible()
    await create.click()

    await expect(page).toHaveURL(
      new RegExp(`/organization/${org.id}/sales-orders`)
    )
    await expect(page).not.toHaveURL(/pos-sales/)
  })

  test("quick sale stays reachable from its own button", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await page.goto(`/organization/${org.id}/sales-invoices`)

    const quick = page.getByRole("button", { name: t("ui.quickSale") })
    await expect(quick).toBeVisible()
    await quick.click()

    await expect(page).toHaveURL(
      new RegExp(`/organization/${org.id}/pos-sales/new`)
    )
  })
})
