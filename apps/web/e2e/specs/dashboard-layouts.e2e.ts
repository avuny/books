import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copyLocale } from "../support/copy.ts"

/** Real API and DB. Screenshots still need human review; assertions are not visual proof. */
for (const locale of ["en", "ar"] as const) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`dashboard layout ${locale} ${theme}`, () => {
      test.use({ locale })
      test("empty organization fits all breakpoints and passes axe", async ({
        signedInPage: page,
        account,
        request,
      }, testInfo) => {
        const t = copyLocale("dashboard", locale)
        const org = await createOrganization(request, account)
        await page.addInitScript(
          ([language, color]) => {
            localStorage.setItem("i18nextLng", language!)
            localStorage.setItem("theme", color!)
          },
          [locale, theme]
        )
        await page.goto(`/organization/${org.id}`)
        await expect(
          page.getByRole("heading", { level: 1, name: t("ui.title") })
        ).toBeVisible()
        await page.waitForLoadState("networkidle")
        await expect(page.getByTestId("dashboard-grid")).toBeVisible()
        await expect(page.locator('[data-state="loading"]')).toHaveCount(0)
        await expect(page.locator('[data-state="error"]')).toHaveCount(0)
        await expect(page.locator("html")).toHaveAttribute(
          "dir",
          locale === "ar" ? "rtl" : "ltr"
        )
        await expect(page.locator("html")).toHaveClass(
          theme === "dark" ? /dark/ : /light/
        )
        for (const width of [360, 768, 1280]) {
          await page.setViewportSize({ width, height: 900 })
          await expect
            .poll(() =>
              page.evaluate(
                () =>
                  document.documentElement.scrollWidth -
                  document.documentElement.clientWidth
              )
            )
            .toBeLessThanOrEqual(0)
          const axe = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa"])
            .analyze()
          expect(
            axe.violations.map((v) => ({
              id: v.id,
              targets: v.nodes.map((n) => n.target),
            }))
          ).toEqual([])
          await testInfo.attach(`dashboard-${locale}-${theme}-${width}`, {
            body: await page.screenshot({
              fullPage: true,
              animations: "disabled",
            }),
            contentType: "image/png",
          })
        }
      })
    })
  }
}
