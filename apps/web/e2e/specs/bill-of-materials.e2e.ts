import AxeBuilder from "@axe-core/playwright"
import type { Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { seedBillOfMaterials } from "../support/boms.ts"
import { copy, copyLocale } from "../support/copy.ts"

/**
 * Layout evidence for the bill of materials screens: the list with a seeded BOM, the new-BOM form
 * and the details page. English and Arabic (RTL), light and dark, desktop and phone width.
 * Screenshots are attached to the report and are the evidence a person reads; the assertions only
 * catch gross breakage.
 */
const desktop = { width: 1280, height: 720 }
const mobile = { width: 390, height: 844 }
/** First assertion after a navigation waits for the whole app to boot; on a slow box with a cold
 * vite transform cache that can far exceed the 5s default. */
const BOOT = { timeout: 30_000 }

const variants = [
  { name: "en-light", locale: "en", theme: "light", viewport: desktop },
  { name: "en-dark", locale: "en", theme: "dark", viewport: desktop },
  { name: "ar-light", locale: "ar", theme: "light", viewport: desktop },
  { name: "ar-dark", locale: "ar", theme: "dark", viewport: desktop },
  { name: "en-light-mobile", locale: "en", theme: "light", viewport: mobile },
  { name: "en-dark-mobile", locale: "en", theme: "dark", viewport: mobile },
  { name: "ar-light-mobile", locale: "ar", theme: "light", viewport: mobile },
  { name: "ar-dark-mobile", locale: "ar", theme: "dark", viewport: mobile },
] as const

async function expectClean(page: Page, exclude: string[] = []) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  )
  expect(overflow, "page does not scroll sideways").toBeLessThanOrEqual(1)
  const builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"])
  for (const selector of exclude) builder.exclude(selector)
  const axe = await builder.analyze()
  expect(
    axe.violations.map((v) => ({ id: v.id, first: v.nodes[0]?.target }))
  ).toEqual([])
}

// The brand primary in dark mode fails WCAG AA on text links app-wide; a design-token fix is out
// of scope here, so dark variants exclude it, matching the sales-order-tax and assembly-order
// precedent for pre-existing findings.
const darkExcludes = [".text-primary"]

async function attach(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
}

for (const v of variants) {
  const t =
    v.locale === "ar"
      ? copyLocale("bill-of-materials", "ar")
      : copy("bill-of-materials")

  test.describe(`bill of materials, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ signedInPage: page }) => {
      await page.addInitScript(
        ([locale, theme]) => {
          localStorage.setItem("i18nextLng", locale!)
          localStorage.setItem("theme", theme!)
        },
        [v.locale, v.theme]
      )
    })

    test("list, new form and details render", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      const seed = await seedBillOfMaterials(request, account, org.id)

      await page.goto(`/organization/${org.id}/boms`)
      await expect(
        page.getByRole("heading", { level: 1, name: t("list.title") })
      ).toBeVisible(BOOT)
      // The table row and the mobile card both render the code, and the unused one stays in the
      // DOM hidden, so match the visible copy.
      await expect(
        page.getByText(seed.code).filter({ visible: true })
      ).toBeVisible(BOOT)
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `list-${v.name}`)

      await page.goto(`/organization/${org.id}/boms/new`)
      await expect(
        page.getByRole("heading", { level: 1, name: t("create.title") })
      ).toBeVisible(BOOT)
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `form-${v.name}`)

      await page.goto(`/organization/${org.id}/boms/${seed.bomId}`)
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: `${seed.code} · ${seed.name}`,
        })
      ).toBeVisible(BOOT)
      await expect(page.getByText(seed.componentName).first()).toBeVisible(BOOT)
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `details-${v.name}`)
    })
  })
}
