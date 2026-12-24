import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copyLocale } from "../support/copy.ts"

/**
 * Items first run in an empty organization (#955).
 *
 * A brand-new organization has no items, no search and no filters, so the empty list must read
 * as a first run - say what to do first and offer the create action inline - not as a failed
 * search. The create dialog must also offer an inline way to create the required category (and
 * the optional unit collection) when none exists yet. This spec photographs the empty list and
 * the open dialog in English and Arabic, light and dark, desktop and phone width, and asserts
 * the first-run copy, the inline create action and the pickers' create affordances.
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

for (const v of variants) {
  const t = copyLocale("item", v.locale)

  test.describe(`items first run, ${v.name}`, () => {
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

    test("the empty list says what to do first and offers it inline", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      await page.goto(`/organization/${org.id}/items`)

      // First run: guidance and the create action, never the failed-search copy. The
      // table renders its empty state twice (desktop and mobile wrappers, both in the
      // DOM), so every assertion scopes to the visible copy.
      const firstRun = page
        .getByTestId("item-list-first-run")
        .filter({ visible: true })
      await expect(firstRun).toBeVisible(BOOT)
      await expect(firstRun.getByText(t("empty.firstRun.title"))).toBeVisible()
      await expect(
        firstRun.getByText(t("empty.firstRun.description"))
      ).toBeVisible()
      await expect(
        page.getByText(t("empty.description")).filter({ visible: true })
      ).toHaveCount(0)
      const create = firstRun.getByRole("button", { name: t("actions.create") })
      await expect(create).toBeVisible()
      await testInfo.attach(`items-first-run-${v.name}`, {
        body: await page.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })

      // A search that finds nothing keeps the filtered-results copy.
      await page
        .getByPlaceholder(t("list.search.placeholder"))
        .fill("zzz-no-such-item")
      await expect(
        page.getByText(t("empty.title")).filter({ visible: true })
      ).toBeVisible(BOOT)
      await expect(page.getByTestId("item-list-first-run")).toHaveCount(0)
      await testInfo.attach(`items-filtered-empty-${v.name}`, {
        body: await page.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
    })

    test("the create dialog offers inline category and unit collection creation", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      await page.goto(`/organization/${org.id}/items`)
      // The inline action of the first-run state, not the toolbar one.
      await page
        .getByTestId("item-list-first-run")
        .filter({ visible: true })
        .getByRole("button", { name: t("actions.create") })
        .click()

      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible(BOOT)

      // Category is required and none exists: the picker offers to create one inline.
      await dialog
        .getByPlaceholder(t("fields.category.placeholder"), { exact: true })
        .click()
      await expect(
        page.getByRole("button", { name: t("form.category.createNew") })
      ).toBeVisible(BOOT)
      await testInfo.attach(`items-create-category-picker-${v.name}`, {
        body: await page.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
      await page.keyboard.press("Escape")

      // Unit collection is optional but has the same affordance. It lives behind the unit mode
      // select now (#1475): the dialog defaults to a single unit, so the collection picker only
      // exists in collection mode.
      await dialog.locator("#unitMode").click()
      await page
        .getByRole("option", {
          name: t("fields.unitMode.collection"),
          exact: false,
        })
        .first()
        .click()
      await dialog.locator("#unitCollectionId").click()
      await expect(
        page.getByRole("button", { name: t("form.unitCollection.createNew") })
      ).toBeVisible(BOOT)
      await testInfo.attach(`items-create-collection-picker-${v.name}`, {
        body: await page.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
    })
  })
}
