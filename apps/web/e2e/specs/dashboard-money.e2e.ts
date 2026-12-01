import { execFileSync } from "node:child_process"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { REPO_ROOT } from "../support/env.ts"

const t = copy("dashboard")

test("money widgets distinguish loading, failure and real zero, then retry real reads", async ({
  signedInPage: page,
  account,
  request,
}, testInfo) => {
  const org = await createOrganization(request, account)
  // No owner-facing endpoint grants test entitlements. This guarded test-only CLI enables
  // modules and initializes real accounting defaults in the disposable test database.
  execFileSync(
    "pnpm",
    [
      "--filter",
      "@avuny/books-server",
      "exec",
      "tsx",
      "src/api/test-support/dashboard-e2e-fixture.ts",
      org.id,
    ],
    { cwd: REPO_ROOT, stdio: "pipe" }
  )
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const pattern = `**/api/dashboard/organizations/${org.id}/widgets/*`
  // Mock only a delay/failure, never a successful widget response.
  await page.route(pattern, async (route) => {
    await gate
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ success: false }),
    })
  })
  await page.goto(`/organization/${org.id}`)
  const ids = [
    "income",
    "expenses",
    "net_profit",
    "cash_on_hand",
    "sales",
    "purchases",
    "stock_value",
  ]
  for (const id of ids)
    await expect(page.getByTestId(`kpi-${id}`)).toHaveAttribute(
      "data-state",
      "loading"
    )
  await testInfo.attach("dashboard-money-loading", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
  release()
  for (const id of ids)
    await expect(page.getByTestId(`kpi-${id}`)).toHaveAttribute(
      "data-state",
      "error"
    )
  await expect(page.locator('[data-state="loading"]')).toHaveCount(0)
  await testInfo.attach("dashboard-money-errors", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
  await page.unroute(pattern)
  const buttons = page.getByRole("button", { name: t("ui.retry"), exact: true })
  while (await buttons.count()) await buttons.first().click()
  await expect(
    page.locator('[data-state="loading"], [data-state="error"]')
  ).toHaveCount(0)
  for (const id of ids)
    await expect(page.getByTestId(`kpi-${id}`)).toHaveAttribute(
      "data-state",
      "ready"
    )
  const cash = page.getByTestId("widget-cash_breakdown")
  const overflow = await cash.evaluate((el) =>
    Array.from(el.querySelectorAll<HTMLElement>("*"))
      .filter(
        (c) =>
          c.clientWidth > 0 &&
          c.scrollWidth > c.clientWidth + 1 &&
          getComputedStyle(c).overflowX === "visible"
      )
      .map((c) => c.tagName)
  )
  expect(overflow, "cash card children fit their boxes").toEqual([])
  for (const id of ids) {
    await testInfo.attach(`money-zero-${id}`, {
      body: await page
        .getByTestId(`kpi-${id}`)
        .screenshot({ animations: "disabled" }),
      contentType: "image/png",
    })
  }
  for (const id of ["receivables", "payables", "cash_breakdown"]) {
    await testInfo.attach(`money-zero-${id}`, {
      body: await page
        .getByTestId(`widget-${id}`)
        .screenshot({ animations: "disabled" }),
      contentType: "image/png",
    })
  }
  await testInfo.attach("dashboard-money-real-zero", {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
})
