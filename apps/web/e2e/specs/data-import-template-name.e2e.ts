import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, startUnitsImport } from "../support/data-import.ts"

const t = copy("data-exchange")

// The saved mapping's name is optional: left empty, the app generates "Import <entity> <date> <id>".
// The file is synthetic, built here.
test.describe("optional template name (real browser, real API, real database)", () => {
  test("a mapping is saved as a template with an empty name and gets a generated one", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const csv = ["name,symbol,type", `E2E Tpl ${id},tp${id},count`].join("\n")

    await startUnitsImport(page, org.id)
    await chooseFile(page, "units.csv", "text/csv", csv)
    await page.getByRole("button", { name: t("import.upload") }).click()
    for (const field of ["name", "symbol", "type"]) {
      await expect(page.locator(`#map-${field}`)).toHaveValue(field)
    }

    await expect(page.locator("#tpl-name")).toHaveValue("")
    await page
      .getByRole("button", { name: t("import.mapping.templates.save") })
      .click()
    await expect(
      page.getByText(t("import.mapping.templates.saved"))
    ).toBeVisible()
    await expect(
      page.getByText(/Import Units \d{4}-\d{2}-\d{2} [a-z0-9]{1,4}/)
    ).toBeVisible()
  })
})
