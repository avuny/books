import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"

const t = copy("data-exchange")

// One real units export job through the API (create plus advance to READY), then the export
// history table filtered by data, status and created date. The org is fresh, so the export is
// the only row in its history.
test.describe("export history filters (real browser, real API, real database)", () => {
  test("the history can be filtered by data type, status and date range", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const headers = { authorization: `Bearer ${account.accessToken}` }
    const res = await request.post(
      `${API_URL}/api/dataExchange/organizations/${org.id}/data-exchange/exports`,
      { data: { entity: "unit", format: "csv" }, headers }
    )
    expect(res.ok(), await res.text()).toBe(true)
    const job = ((await res.json()) as { data: { id: string } }).data
    const advanced = await request.post(
      `${API_URL}/api/dataExchange/organizations/${org.id}/data-exchange/exports/${job.id}/advance`,
      { data: {}, headers }
    )
    expect(advanced.ok(), await advanced.text()).toBe(true)

    await page.goto(`/organization/${org.id}/data/export/history`)
    const rows = page.locator("tbody tr")
    // Full page load plus list fetch; allow more than the default 5s under CI load.
    await expect(rows).toHaveCount(1, { timeout: 15_000 })

    // Another data type: nothing matches.
    await page
      .getByLabel(t("export.filterEntity"), { exact: true })
      .selectOption({ label: "Customers" })
    await expect(page.getByText(t("export.emptyFiltered"))).toBeVisible({
      timeout: 15_000,
    })
    await expect(rows).toHaveCount(0)
    await page
      .getByLabel(t("export.filterEntity"), { exact: true })
      .selectOption({ label: "Units" })
    await expect(rows).toHaveCount(1)

    // Status: the export is ready, so Failed hides it and Ready shows it.
    await page
      .getByLabel(t("export.filterStatus"), { exact: true })
      .selectOption({ label: t("export.statuses.FAILED") })
    await expect(page.getByText(t("export.emptyFiltered"))).toBeVisible({
      timeout: 15_000,
    })
    await page
      .getByLabel(t("export.filterStatus"), { exact: true })
      .selectOption({ label: t("export.statuses.READY") })
    await expect(rows).toHaveCount(1)

    // Date range: a range that ended yesterday hides it, today's range shows it.
    const day = (offset: number) => {
      const d = new Date()
      d.setDate(d.getDate() + offset)
      const p = (n: number) => String(n).padStart(2, "0")
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    }
    await page
      .getByLabel(t("export.filterTo"), { exact: true })
      .fill(day(-1))
    await expect(page.getByText(t("export.emptyFiltered"))).toBeVisible({
      timeout: 15_000,
    })
    await page
      .getByLabel(t("export.filterTo"), { exact: true })
      .fill(day(1))
    await page
      .getByLabel(t("export.filterFrom"), { exact: true })
      .fill(day(0))
    await expect(rows).toHaveCount(1)

    // Clear filters.
    await page.getByRole("button", { name: t("export.filterClear") }).click()
    await expect(rows).toHaveCount(1)
  })
})

test.describe("export history entity labels (real browser, real API)", () => {
  // Owner decision 2026-12-05: entity labels rendered label.en in an Arabic session. The
  // language choice persists in localStorage (i18nextLng), as in dashboard-layouts.e2e.ts.
  test("an Arabic session sees Arabic entity labels in the history filter", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await page.addInitScript(() => {
      localStorage.setItem("i18nextLng", "ar")
    })
    await page.goto(`/organization/${org.id}/data/export/history`)
    // Exact match: "تحويلات الوحدات" (unit conversions, #571) also contains "الوحدات", so a
    // substring match finds two options and says nothing about which entity is labelled in Arabic.
    await expect(
      page.locator("#export-hist-entity option", { hasText: /^الوحدات$/ })
    ).toHaveCount(1, { timeout: 15_000 })
    await expect(
      page.locator("#export-hist-entity option", { hasText: "Units" })
    ).toHaveCount(0)
  })
})
