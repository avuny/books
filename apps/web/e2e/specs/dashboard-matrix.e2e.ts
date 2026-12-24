import AxeBuilder from "@axe-core/playwright"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { populateDashboardOrg } from "../support/dashboard-populate.ts"

/**
 * Dashboard acceptance on populated data: every locale and theme at 360, 768 and 1280 px, touch taps,
 * touch target size, and a keyboard tab walk. Real browser, real API, real database.
 */
const WIDTHS = [360, 768, 1280] as const

async function settle(page: Page, orgId: string, query: string) {
  const ready = page.waitForResponse(
    (r) =>
      r
        .url()
        .includes(`/dashboard/organizations/${orgId}/widgets/main_chart?`) &&
      r.status() === 200,
    { timeout: 25_000 }
  )
  await page.goto(`/organization/${orgId}?${query}`)
  await ready
  await page.waitForLoadState("networkidle")
  await expect(
    page.locator('[data-state="loading"], [data-state="error"]')
  ).toHaveCount(0)
}

for (const locale of ["en", "ar"] as const) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`dashboard matrix ${locale} ${theme}`, () => {
      test.use({
        locale,
        hasTouch: true,
        viewport: { width: 1280, height: 900 },
      })

      test("populated dashboard fits 360, 768 and 1280, passes axe, and works by touch", async ({
        signedInPage: page,
        account,
        request,
      }, testInfo) => {
        test.setTimeout(150_000)
        const org = await populateDashboardOrg(request, account)
        await page.addInitScript(
          ([l, th]) => {
            localStorage.setItem("i18nextLng", l!)
            localStorage.setItem("theme", th!)
          },
          [locale, theme]
        )
        await settle(page, org.id, "range=last_12_months&compare=true")
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 })
          await page.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => r(null)))
          )
          expect(
            await page.evaluate(
              () =>
                document.documentElement.scrollWidth -
                document.documentElement.clientWidth
            ),
            `page scrolls sideways at ${width}px`
          ).toBeLessThanOrEqual(0)
          // No card may stick out of the viewport.
          const outside = await page.evaluate((w) => {
            const bad: string[] = []
            for (const el of document.querySelectorAll(
              '[data-testid^="kpi-"], [data-testid^="widget-"]'
            )) {
              const r = el.getBoundingClientRect()
              if (r.left < -1 || r.right > w + 1)
                bad.push(
                  `${el.getAttribute("data-testid")} ${Math.round(r.left)}..${Math.round(r.right)}`
                )
            }
            return bad
          }, width)
          expect(outside, `cards outside ${width}px`).toEqual([])
          expect(await page.evaluate(() => document.documentElement.dir)).toBe(
            locale === "ar" ? "rtl" : "ltr"
          )
          const axe = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa"])
            .analyze()
          expect(
            axe.violations.map((v) => ({
              id: v.id,
              targets: v.nodes.map((n) => n.target),
            }))
          ).toEqual([])
          await testInfo.attach(`matrix-${locale}-${theme}-${width}`, {
            body: await page.screenshot({
              fullPage: true,
              animations: "disabled",
            }),
            contentType: "image/png",
          })
        }

        // Touch at phone width: tap a period pill and a chart month.
        await page.setViewportSize({ width: 360, height: 800 })
        const otherName = (await page
          .locator('[role="radio"][aria-checked="false"]')
          .first()
          .textContent())!.trim()
        const other = page.getByRole("radio", { name: otherName, exact: true })
        await other.tap()
        await expect(other).toHaveAttribute("aria-checked", "true")
        await page.waitForLoadState("networkidle")
        await settle(page, org.id, "range=last_12_months&compare=false")
        const chart = page.getByTestId("widget-main_chart")
        const months = chart.getByRole("group").getByRole("button")
        await expect(months).toHaveCount(12)
        const target = months.nth(3)
        const label = (await target.getAttribute("aria-label"))!.slice(0, 7)
        await target.tap()
        await expect(page.getByTestId("chart-readout")).toContainText(label)
        await page.getByTestId("chart-table-toggle").tap()
        await expect(page.getByTestId("chart-table")).toBeVisible()
        await testInfo.attach(`touch-${locale}-${theme}-table`, {
          body: await chart.screenshot({ animations: "disabled" }),
          contentType: "image/png",
        })

        // Touch target size inside the dashboard page: at least 24 by 24 CSS px (WCAG 2.2 AA, 2.5.8).
        const small = await page.evaluate(() => {
          const root = document.querySelector("main") ?? document.body
          const bad: string[] = []
          const sel =
            'button, [role="radio"], input:not([type="hidden"]), a[href], select, textarea'
          for (const el of root.querySelectorAll(sel)) {
            const box = (el.closest("label") ?? el).getBoundingClientRect()
            if (box.width === 0 || box.height === 0) continue
            // visually hidden proxy inputs (1x1 clipped, aria-hidden) are not touch targets
            if (
              el.closest('[aria-hidden="true"]') ||
              (box.width <= 1 && box.height <= 1)
            )
              continue
            if (box.width < 24 || box.height < 24)
              bad.push(
                `${el.tagName.toLowerCase()} ${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 20) ?? ""} ${Math.round(box.width)}x${Math.round(box.height)}`
              )
          }
          return bad
        })
        expect(small, "targets under 24x24").toEqual([])
      })
    })
  }
}

for (const locale of ["en", "ar"] as const) {
  test(`dashboard keyboard tab walk ${locale}`, async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    test.setTimeout(150_000)
    const org = await populateDashboardOrg(request, account)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.addInitScript(
      (l) => localStorage.setItem("i18nextLng", l!),
      locale
    )
    await settle(page, org.id, "range=last_12_months&compare=true")
    await page.locator("body").click({ position: { x: 1, y: 1 } })
    const seen: { name: string; indicator: boolean; inMain: boolean }[] = []
    for (let i = 0; i < 90; i++) {
      await page.keyboard.press("Tab")
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        if (!el || el === document.body) return null
        const cs = getComputedStyle(el)
        const outline =
          cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0
        const shadow = cs.boxShadow !== "none" && cs.boxShadow !== ""
        const root = document.querySelector("main")
        return {
          name: `${el.tagName.toLowerCase()}|${el.getAttribute("role") ?? ""}|${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 24) ?? ""}|${el.getAttribute("data-testid") ?? ""}`,
          indicator: outline || shadow,
          inMain: root ? root.contains(el) : true,
        }
      })
      if (!info) break // focus left the document: the walk wrapped around
      seen.push(info)
    }
    const names = seen.map((s) => s.name)
    await testInfo.attach(`tab-order-${locale}`, {
      body: JSON.stringify(names, null, 2),
      contentType: "application/json",
    })
    // No keyboard trap: the walk ends by leaving the page or stays unique for a long run.
    expect(new Set(names).size, "tab walk repeats elements (trap)").toBe(
      names.length
    )
    // Required stops, in this order: period choice, compare, legend, table toggle, month bars (the toggle sits above the bars).
    const idx = (needle: RegExp) => names.findIndex((n) => needle.test(n))
    const stops = [
      /\|radio\|/,
      /input\|\|/,
      /legend-/,
      /chart-table-toggle/,
      /button\|\|\d{4}-\d{2}/,
    ]
    const found = stops.map(idx)
    expect(
      found.every((i) => i >= 0),
      `missing tab stops ${JSON.stringify(found)} in ${JSON.stringify(names)}`
    ).toBe(true)
    expect(
      [...found].sort((a, b) => a - b),
      "tab order differs from visual order"
    ).toEqual(found)
    // Every stop inside the page content shows a visible focus indicator.
    const noRing = seen
      .filter((s) => s.inMain && !s.indicator)
      .map((s) => s.name)
    expect(noRing, "focused without visible indicator").toEqual([])
  })
}
