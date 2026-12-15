import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copy } from "../support/copy.ts"

const t = copy("dashboard")

test("dashboard widget failures show retry rather than plausible zeros, and recover", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  // Created without the suite's sales and purchasing switch, so this organization stays the fresh one
  // this spec describes: the attention, chart, stock and activity widgets, and no money widgets.
  // The HR KPI widgets (#476) are listed too — hr_reports and its source modules are default-on
  // for the owner — and the widgets/* failure injection hits them as well, so they error and
  // recover through the same retry as every other card; they are asserted, not ignored.
  const org = await createOrganization(request, account, {
    switchOnModules: false,
  })
  // Deliberate failure injection only. All successful reads, auth and organization data use the real API/DB.
  const pattern = `**/api/dashboard/organizations/${org.id}/widgets/*`
  await page.route(pattern, (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ success: false }),
    })
  )
  // The layout call took 2 to 3 seconds in parallel CI runs (measured in #423/#407 traces), more than
  // the default 5s assertion window leaves after sign-in bootstrap. Wait for the real layout response
  // with its own bounded timeout, then assert the grid.
  const layout = page.waitForResponse(
    (r) =>
      r.url().includes(`/dashboard/organizations/${org.id}/layout`) &&
      r.status() === 200,
    { timeout: 20_000 }
  )
  await page.goto(`/organization/${org.id}`)
  await layout
  await expect(page.getByTestId("dashboard-grid")).toBeVisible()
  const cards = page.locator('[data-testid^="widget-"]')
  await expect(cards).toHaveCount(4)
  const hrCards = page.locator('[data-testid^="kpi-hr_"]')
  await expect(hrCards).toHaveCount(3)
  for (const id of [
    "attention",
    "main_chart",
    "stock_snapshot",
    "recent_activity",
  ]) {
    const card = page.getByTestId(`widget-${id}`)
    await expect(card).toHaveAttribute("data-state", "error")
    await expect(card.getByRole("alert")).toContainText(t("ui.error"))
    await expect(
      card.getByRole("button", { name: t("ui.retry") })
    ).toBeVisible()
  }
  for (const id of ["hr_headcount", "hr_absence", "hr_leave_liability"]) {
    const card = page.getByTestId(`kpi-${id}`)
    await expect(card).toHaveAttribute("data-state", "error")
    await expect(card.getByRole("alert")).toContainText(t("ui.error"))
    await expect(
      card.getByRole("button", { name: t("ui.retry") })
    ).toBeVisible()
  }
  await testInfo.attach("dashboard-widget-errors", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
  await page.unroute(pattern)
  for (const id of [
    "attention",
    "main_chart",
    "stock_snapshot",
    "recent_activity",
  ]) {
    const card = page.getByTestId(`widget-${id}`)
    await card.getByRole("button", { name: t("ui.retry") }).click()
    await expect(card).toHaveAttribute("data-state", "ready")
    await expect(card.getByRole("alert")).toHaveCount(0)
  }
  for (const id of ["hr_headcount", "hr_absence", "hr_leave_liability"]) {
    const card = page.getByTestId(`kpi-${id}`)
    await card.getByRole("button", { name: t("ui.retry") }).click()
    await expect(card).toHaveAttribute("data-state", "ready")
    await expect(card.getByRole("alert")).toHaveCount(0)
  }
  await expect(
    page.locator('[data-state="error"], [data-state="loading"]')
  ).toHaveCount(0)
  await testInfo.attach("dashboard-widget-recovered", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
})

test("dashboard layout failure shows retry and recovers the real widget layout", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account)
  // Only the unproducible-on-demand 500 is injected. Successful layout is read from the real API.
  const pattern = `**/api/dashboard/organizations/${org.id}/layout`
  await page.route(pattern, (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ success: false }),
    })
  )
  await page.goto(`/organization/${org.id}`)
  const retry = page.getByRole("button", { name: t("ui.retry"), exact: true })
  await expect(retry).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId("dashboard-grid")).toHaveCount(0)
  await expect(page.getByRole("alert")).toContainText(t("ui.error"))
  await testInfo.attach("dashboard-layout-error", {
    body: await page.screenshot({ animations: "disabled" }),
    contentType: "image/png",
  })
  await page.unroute(pattern)
  await retry.click()
  await expect(page.getByTestId("dashboard-grid")).toBeVisible()
  await expect(
    page.locator('[data-state="loading"], [data-state="error"]')
  ).toHaveCount(0)
  await testInfo.attach("dashboard-layout-recovered", {
    body: await page.screenshot({ animations: "disabled" }),
    contentType: "image/png",
  })
})
