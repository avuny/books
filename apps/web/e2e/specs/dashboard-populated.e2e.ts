import { execFileSync } from "node:child_process"
import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { API_URL, REPO_ROOT } from "../support/env.ts"

for (const v of [
  { locale: "en", theme: "light", width: 1280 },
  { locale: "ar", theme: "dark", width: 390 },
] as const) {
  test.describe(`populated ledger dashboard ${v.locale} ${v.theme}`, () => {
    test.use({ locale: v.locale, viewport: { width: v.width, height: 844 } })
    test("posted journal values reach the dashboard without card overflow", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      // Org setup, a posted journal, three dashboard loads and screenshots share the
      // CI API with other browsers; the 30s default ran out on dev after #399 (browser part alone took 10-12s in traces; the rest is sign-in, org setup and the tsx fixture).
      test.setTimeout(90_000)
      const marks: Record<string, number> = { start: Date.now() }
      const mark = (k: string) => (marks[k] = Date.now() - marks.start!)
      const org = await createOrganization(request, account)
      mark("createOrganizationMs")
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
      mark("fixtureMs")
      const headers = { authorization: `Bearer ${account.accessToken}` }
      const base = `${API_URL}/api/accounting/organizations/${org.id}`
      const mappings = await request.get(`${base}/account-mappings`, {
        headers,
      })
      expect(mappings.status()).toBe(200)
      const items = (await mappings.json()).data.items as {
        key: string
        accountId: string
      }[]
      const accountId = (key: string) =>
        items.find((i) => i.key === key)!.accountId
      const date = new Date().toISOString().slice(0, 10)
      const entry = await request.post(`${base}/journal-entries`, {
        headers,
        data: {
          date,
          description: "Dashboard populated e2e",
          lines: [
            { accountId: accountId("CASH"), debit: "1234567" },
            { accountId: accountId("SALES_REVENUE"), credit: "1234567" },
          ],
        },
      })
      expect(entry.status()).toBe(201)
      const id = (await entry.json()).data.id as string
      expect(
        (
          await request.post(`${base}/journal-entries/${id}/post`, {
            headers,
            data: {},
          })
        ).status()
      ).toBe(200)
      const income = await request.get(
        `${API_URL}/api/dashboard/organizations/${org.id}/widgets/income`,
        { headers }
      )
      expect(income.status()).toBe(200)
      expect((await income.json()).data.data.value).toBe("1234567")
      mark("journalAndApiChecksMs")
      await page.addInitScript(
        ([locale, theme]) => {
          localStorage.setItem("i18nextLng", locale!)
          localStorage.setItem("theme", theme!)
        },
        [v.locale, v.theme]
      )
      // The layout and then 14 widget reads share the CI API with another browser.
      // Wait for the exact successful source read, rather than spending the default
      // 5-second assertion window on layout/auth/bootstrap as well as the widget.
      const ready = page.waitForResponse(
        (response) =>
          response
            .url()
            .includes(`/dashboard/organizations/${org.id}/widgets/income?`) &&
          response.status() === 200,
        { timeout: 20_000 }
      )
      await page.goto(`/organization/${org.id}?range=this_month&compare=true`)
      const cmp = await (await ready).json()
      mark("firstDashboardLoadMs")
      await page.waitForLoadState("networkidle")
      const requestTimings = await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .filter((e) => e.name.includes("/api/"))
          .map((e) => ({
            path: new URL(e.name).pathname.split("/").slice(-2).join("/"),
            ms: Math.round(e.duration),
          }))
      )
      await testInfo.attach(`request-timings-${v.locale}`, {
        body: JSON.stringify(requestTimings, null, 2),
        contentType: "application/json",
      })
      await expect(page.getByTestId("kpi-income")).toHaveAttribute(
        "data-state",
        "ready"
      )
      await page.waitForLoadState("networkidle")
      await expect(
        page.locator('[data-state="loading"], [data-state="error"]')
      ).toHaveCount(0)
      for (const key of ["income", "cash_on_hand", "net_profit"]) {
        const card = page.getByTestId(`kpi-${key}`)
        await expect(card).toContainText(/12,345\.67/)
        await testInfo.attach(`populated-${v.locale}-${key}`, {
          body: await card.screenshot({ animations: "disabled" }),
          contentType: "image/png",
        })
      }
      // AC10: the previous period has no posted income, so the change is null and the
      // card says "new" instead of inventing a percentage (same load as the values).
      expect(cmp.data.data.previous).toBe("0")
      expect(cmp.data.data.changeBp).toBeNull()
      const incomeCard = page.getByTestId("kpi-income")
      await expect(incomeCard.getByTestId("delta-new")).toHaveText(
        v.locale === "en" ? "New" : "جديد"
      )
      await expect(incomeCard).not.toContainText("%")
      await testInfo.attach(`income-new-${v.locale}`, {
        body: await incomeCard.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
      // Last-12-month range gives distinct month controls. Focus is the keyboard path;
      // click is the pointer path. The readout must follow the selected month.
      mark("compareAssertionsMs")
      const monthRange = page.waitForResponse(
        (r) =>
          r
            .url()
            .includes(
              `/dashboard/organizations/${org.id}/widgets/main_chart?`
            ) &&
          r.url().includes("last_12_months") &&
          r.status() === 200,
        { timeout: 20_000 }
      )
      await page.goto(
        `/organization/${org.id}?range=last_12_months&compare=false`
      )
      await monthRange
      mark("twelveMonthLoadMs")
      const chart = page.getByTestId("widget-main_chart")
      const monthButtons = chart.getByRole("group").getByRole("button")
      await expect(monthButtons).toHaveCount(12)
      const first = monthButtons.first()
      const firstMonth = (await first.getAttribute("aria-label"))!.slice(0, 7)
      await first.focus()
      await expect(first).toBeFocused()
      await expect(page.getByTestId("chart-readout")).toContainText(firstMonth)
      const last = monthButtons.last()
      const lastMonth = (await last.getAttribute("aria-label"))!.slice(0, 7)
      await last.click()
      await expect(page.getByTestId("chart-readout")).toContainText(lastMonth)
      await testInfo.attach(`chart-interaction-${v.locale}`, {
        body: await chart.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
      // Spec section 8: in RTL the time axis runs right to left (newest month at the left edge).
      const firstBox = (await monthButtons.first().boundingBox())!
      const lastBox = (await monthButtons.last().boundingBox())!
      if (v.locale === "ar") expect(firstBox.x).toBeGreaterThan(lastBox.x)
      else expect(firstBox.x).toBeLessThan(lastBox.x)
      // Decision D-1: legend items are tab stops, arrows move between them, Enter and Space toggle a series.
      const legend = page.getByTestId("chart-legend")
      const legendButtons = legend.getByRole("button")
      const legendCount = await legendButtons.count()
      expect(legendCount).toBeGreaterThan(1)
      await legendButtons.first().focus()
      await page.keyboard.press(v.locale === "ar" ? "ArrowLeft" : "ArrowRight")
      await expect(legendButtons.nth(1)).toBeFocused()
      await page.keyboard.press("Space")
      await expect(legendButtons.nth(1)).toHaveAttribute(
        "aria-pressed",
        "false"
      )
      await page.keyboard.press("Enter")
      await expect(legendButtons.nth(1)).toHaveAttribute("aria-pressed", "true")
      await testInfo.attach(`chart-legend-${v.locale}`, {
        body: await chart.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
      // Spec section 7: every chart has a "view as table" alternative, reachable by keyboard.
      const toggle = page.getByTestId("chart-table-toggle")
      await toggle.focus()
      await page.keyboard.press("Enter")
      const table = page.getByTestId("chart-table")
      await expect(table).toBeVisible()
      await expect(toggle).toHaveAttribute("aria-pressed", "true")
      await expect(table.getByRole("row")).toHaveCount(13)
      await expect(table.getByRole("row").last()).toContainText(/12,345\.67/)
      await expect(monthButtons).toHaveCount(0)
      await testInfo.attach(`chart-table-${v.locale}`, {
        body: await chart.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
      await page.keyboard.press("Enter")
      await expect(table).toHaveCount(0)
      await expect(monthButtons).toHaveCount(12)
      await testInfo.attach(`timing-${v.locale}`, {
        body: JSON.stringify(marks, null, 2),
        contentType: "application/json",
      })
      const cash = page.getByTestId("widget-cash_breakdown")
      await expect(cash).toContainText(/12,345\.67/)
      await testInfo.attach(`populated-${v.locale}-cash`, {
        body: await cash.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth
        )
      ).toBeLessThanOrEqual(0)
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze()
      expect(
        axe.violations.map((v) => ({
          id: v.id,
          targets: v.nodes.map((n) => n.target),
        }))
      ).toEqual([])
    })
  })
}
