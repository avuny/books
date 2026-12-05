import type { Locator, Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"

/**
 * Hover evidence for the primary button treatment (#731).
 *
 * The owner approves the before/after images before that PR merges, so this spec exists to produce
 * them from a real browser in CI rather than from someone's desktop: the primary action resting and
 * hovered, in English and Arabic (RTL), light and dark, at desktop and phone width.
 *
 * It asserts the hover actually applied (the computed background changes) instead of trusting that
 * hovering did something, and it records the two colours next to the images so a reviewer can check
 * the pair without sampling pixels by eye.
 */
const desktop = { width: 1440, height: 900 }
const mobile = { width: 390, height: 844 }
const BOOT = { timeout: 30_000 }

const variants = [
  { name: "en-light-desktop", locale: "en", theme: "light", viewport: desktop },
  { name: "en-dark-desktop", locale: "en", theme: "dark", viewport: desktop },
  { name: "ar-light-desktop", locale: "ar", theme: "light", viewport: desktop },
  { name: "ar-dark-desktop", locale: "ar", theme: "dark", viewport: desktop },
  { name: "en-light-mobile", locale: "en", theme: "light", viewport: mobile },
  { name: "en-dark-mobile", locale: "en", theme: "dark", viewport: mobile },
  { name: "ar-light-mobile", locale: "ar", theme: "light", viewport: mobile },
  { name: "ar-dark-mobile", locale: "ar", theme: "dark", viewport: mobile },
] as const

async function attach(page: Page, testInfo: TestInfo, name: string, clip?: { x: number; y: number; width: number; height: number }) {
  await testInfo.attach(name, {
    body: await page.screenshot({ animations: "disabled", clip }),
    contentType: "image/png",
  })
}

const background = (locator: Locator) =>
  locator.evaluate((el) => getComputedStyle(el).backgroundColor)

for (const v of variants) {
  const t = v.locale === "ar" ? copyLocale("assembly-cost-type", "ar") : copy("assembly-cost-type")

  test.describe(`primary button hover, ${v.name}`, () => {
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

    test("primary action, resting and hovered", async ({ signedInPage: page, account, request }, testInfo) => {
      const org = await createOrganization(request, account)
      await page.goto(`/organization/${org.id}/assembly-cost-types`)
      await expect(page.getByRole("heading", { level: 1, name: t("list.title") })).toBeVisible(BOOT)

      const button = page.getByRole("button", { name: t("actions.create") }).filter({ visible: true })
      await expect(button).toBeVisible(BOOT)
      await button.scrollIntoViewIfNeeded()
      const box = await button.boundingBox()
      expect(box, "the primary button has a box").not.toBeNull()

      // A little air around the button, so the crop shows the surrounding surface the hover sits on.
      const pad = 24
      const clip = {
        x: Math.max(0, box!.x - pad),
        y: Math.max(0, box!.y - pad),
        width: box!.width + pad * 2,
        height: box!.height + pad * 2,
      }

      const resting = await background(button)
      await attach(page, testInfo, `primary-resting-${v.name}`, clip)

      await button.hover()
      // Let the hover transition settle; the screenshot disables animations, so this only has to
      // outlast the transition, not the paint.
      await page.waitForTimeout(400)
      const hovered = await background(button)

      await attach(page, testInfo, `primary-hover-${v.name}`, clip)
      await attach(page, testInfo, `page-hover-${v.name}`)

      testInfo.annotations.push({
        type: "hover-colours",
        description: `${v.name}: resting ${resting}, hovered ${hovered}`,
      })
      // The evidence is worthless if the hover never applied, so prove it changed.
      expect(hovered, `hover changes the primary background (${v.name})`).not.toBe(resting)
    })
  })
}
