import { expect, test } from "../fixtures.ts"
import { createOrganization, uniqueId } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import {
  chooseFile,
  startUnitsImport,
  uploadAndMap,
} from "../support/data-import.ts"

const t = copy("data-exchange")

// One real units import, then the history table filtered by data, status and created date.
// The file is synthetic, built here.
test.describe("import history filters (real browser, real API, real database)", () => {
  test("the history can be filtered by data type, status and date range", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const id = uniqueId().slice(-6)
    const csv = ["name,symbol,type", `E2E Hist ${id},hs${id},count`].join("\n")

    await startUnitsImport(page, org.id)
    await chooseFile(page, `hist-${id}.csv`, "text/csv", csv)
    await uploadAndMap(page, 1)
    await page.getByRole("checkbox", { name: t("import.run.confirm") }).check()
    await page.getByRole("button", { name: t("import.run.start") }).click()
    await expect(page.getByText(t("import.run.done"))).toBeVisible({
      timeout: 30_000,
    })

    await page.goto(`/organization/${org.id}/data/import/history`)
    const row = page.getByText(`hist-${id}.csv`)
    // Full page load plus list fetch; allow more than the default 5s under CI load.
    await expect(row).toBeVisible({ timeout: 15_000 })

    // Another data type: nothing matches.
    await page
      .getByLabel(t("import.history.filterEntity"), { exact: true })
      .selectOption({ label: "Customers" })
    await expect(page.getByText(t("import.history.emptyFiltered"))).toBeVisible(
      { timeout: 15_000 }
    )
    await page
      .getByLabel(t("import.history.filterEntity"), { exact: true })
      .selectOption({ label: "Units" })
    await expect(row).toBeVisible()

    // Status: the job completed, so Failed hides it and Completed shows it.
    await page
      .getByLabel(t("import.history.filterStatus"), { exact: true })
      .selectOption({ label: t("import.history.statuses.FAILED") })
    await expect(page.getByText(t("import.history.emptyFiltered"))).toBeVisible(
      { timeout: 15_000 }
    )
    await page
      .getByLabel(t("import.history.filterStatus"), { exact: true })
      .selectOption({ label: t("import.history.statuses.COMPLETED") })
    await expect(row).toBeVisible()

    // Date range: a range that ended yesterday hides it, today's range shows it.
    const day = (offset: number) => {
      const d = new Date()
      d.setDate(d.getDate() + offset)
      const p = (n: number) => String(n).padStart(2, "0")
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    }
    await page
      .getByLabel(t("import.history.filterTo"), { exact: true })
      .fill(day(-1))
    await expect(page.getByText(t("import.history.emptyFiltered"))).toBeVisible(
      { timeout: 15_000 }
    )
    await page
      .getByLabel(t("import.history.filterTo"), { exact: true })
      .fill(day(1))
    await page
      .getByLabel(t("import.history.filterFrom"), { exact: true })
      .fill(day(0))
    await expect(row).toBeVisible()

    // Clear filters.
    await page
      .getByRole("button", { name: t("import.history.filterClear") })
      .click()
    await expect(row).toBeVisible()
  })

  test("the filters live in the URL: a shared link and a reload keep them, a bad value is ignored (#951)", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const history = `/organization/${org.id}/data/import/history`
    const status = page.getByLabel(t("import.history.filterStatus"), {
      exact: true,
    })

    // A link carrying a filter opens filtered.
    await page.goto(`${history}?status=FAILED`)
    await expect(status).toHaveValue("FAILED", { timeout: 15_000 })
    await expect(page.getByText(t("import.history.emptyFiltered"))).toBeVisible(
      { timeout: 15_000 }
    )

    // A reload keeps it.
    await page.reload()
    await expect(status).toHaveValue("FAILED", { timeout: 15_000 })

    // Changing a filter writes it to the URL; clearing removes it.
    await status.selectOption({ label: t("import.history.statuses.COMPLETED") })
    await expect(page).toHaveURL(/status=COMPLETED/)
    await page
      .getByRole("button", { name: t("import.history.filterClear") })
      .click()
    await expect(page).not.toHaveURL(/status=/)

    // A value that is not a status is dropped, and the list opens unfiltered.
    await page.goto(`${history}?status=NOPE`)
    await expect(status).toHaveValue("", { timeout: 15_000 })
    await expect(page.getByText(t("import.history.emptyFiltered"))).toHaveCount(
      0
    )
  })
})
