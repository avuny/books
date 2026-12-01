import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copy } from "../support/copy.ts"

const t = copy("dashboard")

test("dashboard widget failures show retry rather than plausible zeros, and recover", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account)
  // Deliberate failure injection only. All successful reads, auth and organization data use the real API/DB.
  // A fresh org covers the attention, chart, stock and activity widgets it is entitled to, not money widgets.
  const pattern = `**/api/dashboard/organizations/${org.id}/widgets/*`
  await page.route(pattern, (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ success: false }),
    })
  )
  await page.goto(`/organization/${org.id}`)
  await expect(page.getByTestId("dashboard-grid")).toBeVisible()
  const cards = page.locator('[data-testid^="widget-"]')
  await expect(cards).toHaveCount(4)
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
  await expect(
    page.locator('[data-state="error"], [data-state="loading"]')
  ).toHaveCount(0)
  await testInfo.attach("dashboard-widget-recovered", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
})
