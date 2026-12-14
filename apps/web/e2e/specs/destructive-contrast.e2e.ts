import type { Locator, Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { seedAdjustmentWithDifference } from "../support/inventory-adjustment.ts"

/**
 * Destructive treatment evidence (#843).
 *
 * Destructive text on the destructive tints failed AA in both themes, worst on hover and focus.
 * The fix makes destructive action controls solid with their own label token and keeps tinted
 * labels on a capped tint with a darker text token. This spec captures the action controls the
 * owner asked to see (the destructive Delete button on a document, the destructive confirm in the
 * delete dialog, and the destructive Delete item in a row's action menu), resting and hovered, in
 * English and Arabic, light and dark, desktop and phone width, and it asserts the fill is solid
 * rather than an alpha of --destructive, which is exactly the defect: a `/10` or `/20` fill
 * composites toward the page and loses contrast.
 *
 * The menu item is the one tinted state that is reachable from the seeded app, so it is
 * photographed here: it rests on the popup surface in `--destructive-text` and fills solid on
 * hover. The other tinted states (badge, attachment error label, row-remove hover) are covered
 * numerically by `packages/ui/src/styles/destructive-contrast.test.ts`, which reads the tokens and
 * composites the real alpha over every surface they sit on; they need a failed attachment upload
 * to reach, so they are asserted rather than photographed.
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

const adjustmentCopy = (v: (typeof variants)[number]) =>
  v.locale === "ar"
    ? copyLocale("inventory-adjustment", "ar")
    : copy("inventory-adjustment")

async function attach(
  page: Page,
  testInfo: TestInfo,
  name: string,
  clip?: { x: number; y: number; width: number; height: number }
) {
  await testInfo.attach(name, {
    body: await page.screenshot({ animations: "disabled", clip }),
    contentType: "image/png",
  })
}

const background = (locator: Locator) =>
  locator.evaluate((el) => getComputedStyle(el).backgroundColor)

const foreground = (locator: Locator) =>
  locator.evaluate((el) => getComputedStyle(el).color)

/** `rgb(r, g, b)` means a solid fill; `rgba(r, g, b, a)` with a < 1 is the defect #843 fixed. */
/**
 * The alpha a computed colour carries. A solid fill is 1; anything below it is the defect #843
 * fixed, because a `/10` or `/20` fill composites toward the page underneath. Chrome reports these
 * tokens in `oklch()` rather than `rgb()`, so both forms are parsed.
 */
function alphaOf(colour: string): number {
  const value = colour.trim()
  const rgb = value.match(/^rgba?\(([^)]+)\)$/)
  if (rgb) {
    const parts = rgb[1]!.split(/[,/]/).map((part) => part.trim())
    return parts.length === 4 ? Number(parts[3]) : 1
  }
  const slash = value.match(/\/\s*([0-9.]+%?)\s*\)$/)
  if (slash) {
    const alpha = slash[1]!
    return alpha.endsWith("%")
      ? Number(alpha.slice(0, -1)) / 100
      : Number(alpha)
  }
  return 1
}

/**
 * Captures one destructive action resting and hovered, clipped around the control, and fails when
 * the fill is not solid or the hover did not change it.
 */
async function capturePair(
  page: Page,
  testInfo: TestInfo,
  name: string,
  button: Locator
) {
  await expect(button).toBeVisible(BOOT)
  await expect(button).toBeEnabled()
  await button.scrollIntoViewIfNeeded()
  const box = await button.boundingBox()
  expect(box, `${name}: the destructive control has a box`).not.toBeNull()

  const pad = 24
  const clip = {
    x: Math.max(0, box!.x - pad),
    y: Math.max(0, box!.y - pad),
    width: box!.width + pad * 2,
    height: box!.height + pad * 2,
  }

  const resting = await background(button)
  expect(alphaOf(resting), `${name}: solid fill (${resting})`).toBe(1)
  await attach(page, testInfo, `${name}-resting`, clip)

  await button.hover()
  await page.waitForTimeout(400)
  const hovered = await background(button)
  expect(alphaOf(hovered), `${name}: solid hover fill (${hovered})`).toBe(1)

  await attach(page, testInfo, `${name}-hover`, clip)
  await attach(page, testInfo, `${name}-page`)

  testInfo.annotations.push({
    type: "destructive-colours",
    description: `${name}: resting ${resting}, hovered ${hovered}`,
  })
  expect(
    hovered,
    `hover changes the destructive background (${name})`
  ).not.toBe(resting)
}

/**
 * Captures the row action menu with its destructive item, resting and hovered, and fails when the
 * hover changes nothing: the item rests as a tinted label on the popup surface and fills solid on
 * hover, so the computed background and text colour must both move. The AA numbers for those two
 * states are asserted in the styles unit test; this is the picture of them.
 */
async function captureMenuItem(
  page: Page,
  testInfo: TestInfo,
  name: string,
  item: Locator
) {
  await expect(item).toBeVisible(BOOT)
  const menu = page.getByRole("menu")
  await expect(menu).toBeVisible(BOOT)
  const box = await menu.boundingBox()
  expect(box, `${name}: the action menu has a box`).not.toBeNull()

  const pad = 16
  const clip = {
    x: Math.max(0, box!.x - pad),
    y: Math.max(0, box!.y - pad),
    width: box!.width + pad * 2,
    height: box!.height + pad * 2,
  }

  const resting = `${await background(item)} on ${await foreground(item)}`
  await attach(page, testInfo, `${name}-menu`, clip)

  await item.hover()
  await page.waitForTimeout(400)
  const hovered = `${await background(item)} on ${await foreground(item)}`

  await attach(page, testInfo, `${name}-menu-delete-hover`, clip)
  await attach(page, testInfo, `${name}-menu-page`)

  testInfo.annotations.push({
    type: "destructive-menu-colours",
    description: `${name}: resting ${resting}, hovered ${hovered}`,
  })
  expect(hovered, `hover changes the destructive menu item (${name})`).not.toBe(
    resting
  )
}

for (const v of variants) {
  const t = adjustmentCopy(v)

  test.describe(`destructive contrast, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        ([l, theme]) => {
          localStorage.setItem("i18nextLng", l!)
          localStorage.setItem("theme", theme!)
        },
        [v.locale, v.theme]
      )
    })

    test("document delete button, resting and hovered", async ({
      signedInPage: page,
      request,
      account,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      const adjustment = await seedAdjustmentWithDifference(
        request,
        account,
        org.id
      )
      await page.goto(
        `/organization/${org.id}/inventory-adjustments/${adjustment.adjustmentId}`
      )
      await expect(
        page.getByRole("heading", { name: adjustment.adjustmentNumber })
      ).toBeVisible(BOOT)

      await capturePair(
        page,
        testInfo,
        `adjustment-delete-${v.name}`,
        page.getByRole("button", { name: t("actions.delete"), exact: true })
      )
    })

    test("delete confirmation, resting and hovered", async ({
      signedInPage: page,
      request,
      account,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      const adjustment = await seedAdjustmentWithDifference(
        request,
        account,
        org.id
      )
      await page.goto(
        `/organization/${org.id}/inventory-adjustments/${adjustment.adjustmentId}`
      )
      await expect(
        page.getByRole("heading", { name: adjustment.adjustmentNumber })
      ).toBeVisible(BOOT)

      await page
        .getByRole("button", { name: t("actions.delete"), exact: true })
        .click()
      // The shared ConfirmDialog is an AlertDialog, so the surface is role="alertdialog".
      const dialog = page.getByRole("alertdialog")
      await expect(dialog).toBeVisible(BOOT)

      await capturePair(
        page,
        testInfo,
        `delete-dialog-confirm-${v.name}`,
        dialog.getByRole("button", { name: t("actions.delete"), exact: true })
      )
    })

    test("row action menu, destructive delete item", async ({
      signedInPage: page,
      request,
      account,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      const adjustment = await seedAdjustmentWithDifference(
        request,
        account,
        org.id
      )
      await page.goto(`/organization/${org.id}/inventory-adjustments`)

      // The row's "⋮" button names the adjustment both ways the kit renders it: the table cell
      // labels it with the view action and the number, the phone card with the number alone.
      const trigger = page
        .getByRole("button", {
          name: `${t("actions.view")} ${adjustment.adjustmentNumber}`,
          exact: true,
        })
        .or(
          page.getByRole("button", {
            name: adjustment.adjustmentNumber,
            exact: true,
          })
        )
      await expect(trigger).toBeVisible(BOOT)
      await trigger.click()

      await captureMenuItem(
        page,
        testInfo,
        `row-menu-delete-${v.name}`,
        page.getByRole("menuitem", { name: t("actions.delete"), exact: true })
      )
    })
  })
}
