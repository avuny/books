import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { chooseFile, fill, startUnitsImport } from "../support/data-import.ts"

const t = copy("data-exchange")

// The source of a file is detected from its column headers. The list of source systems stays
// out of the way unless detection is unsure or the user asks to change it. Files are synthetic.
test.describe("import source detection (real browser, real API, real database)", () => {
  test("a file with no recognizable source shows the list of sources", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await startUnitsImport(page, org.id)
    await chooseFile(
      page,
      "units.csv",
      "text/csv",
      "name,symbol,type\nA,a,count\n"
    )

    await expect(page.getByText(t("import.sourceUnsure"))).toBeVisible()
    await expect(page.locator("#import-source-system")).toBeVisible()
  })

  test("a detected source is named in one sentence and the list opens only on Change", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await page.goto(`/organization/${org.id}/data/import`)
    await page
      .getByLabel(t("import.entity"))
      .selectOption({ label: "Customers" })
    const csv = [
      "Display Name,Email ID,Mobile Phone,Billing Code,Taxable",
      "E2E Detect Customer,a@example.test,+10000000000,12345,true",
    ].join("\n")
    await chooseFile(page, "customers.csv", "text/csv", csv)

    await expect(
      page.getByText(
        fill(t("import.sourceLooksLike"), {
          system: t("import.sourceSystems.layout_2"),
        })
      )
    ).toBeVisible()
    // Detected: no list yet, only the Change action.
    await expect(page.locator("#import-source-system")).toHaveCount(0)
    await page
      .getByRole("button", {
        name: t("import.sourceChangeAction"),
        exact: true,
      })
      .click()
    await expect(page.locator("#import-source-system")).toBeVisible()
    await expect(page.locator("#import-source-system")).toHaveValue("layout_2")
  })
})
