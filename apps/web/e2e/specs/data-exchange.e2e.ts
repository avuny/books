import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copy } from "../support/copy.ts"

const t = copy("data-exchange")

// Smoke test for the import/export entry points: each page renders for the organization
// owner, shows its title and its main controls, and the history links navigate.
// It does not upload files or run an import.
test.describe("data exchange screens (real browser, real API, real database)", () => {
  test("the export page shows its title, the download button and a working history link", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await page.goto(`/organization/${org.id}/data/export`)

    await expect(
      page.getByRole("heading", { name: t("export.title") })
    ).toBeVisible()
    // The download button appears once a data type is chosen. Index 0 is the placeholder.
    await page.getByLabel(t("export.entity")).selectOption({ index: 1 })
    await expect(
      page.getByRole("button", { name: t("export.download") })
    ).toBeVisible()

    await page.getByRole("link", { name: t("export.history") }).click()
    await expect(page).toHaveURL(/\/data\/export\/history$/)
  })

  test("the import page shows its title and file chooser, and links to its history", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await page.goto(`/organization/${org.id}/data/import`)

    await expect(
      page.getByRole("heading", { name: t("import.title") })
    ).toBeVisible()
    await expect(page.locator('input[type="file"]')).toHaveCount(1)

    await page.getByRole("link", { name: t("import.history.title") }).click()
    await expect(page).toHaveURL(/\/data\/import\/history$/)
    await expect(page.getByText(t("import.history.empty"))).toBeVisible()
  })

  test("the package import page shows its title and ZIP chooser", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await page.goto(`/organization/${org.id}/data/import/package`)

    await expect(
      page.getByRole("heading", { name: t("package.title") })
    ).toBeVisible()
    await expect(page.getByLabel(t("package.file"))).toBeVisible()
  })
})
