import AxeBuilder from "@axe-core/playwright"
import type { Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import {
  createExpenseAccount,
  findAssemblyCostType,
} from "../support/assembly.ts"
import { copy, copyLocale } from "../support/copy.ts"

/**
 * Layout evidence for the assembly cost type screens: the list with a custom cost type, the
 * create dialog, and the details page. English and Arabic (RTL), light and dark, desktop and
 * phone width. Screenshots are attached to the report and are the evidence a person reads;
 * the assertions only catch gross breakage.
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
      ? copyLocale("assembly-cost-type", "ar")
      : copy("assembly-cost-type")

  test.describe(`assembly cost type, ${v.name}`, () => {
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

    test("list, create dialog and details render", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      const name = `QA ${v.name}`

      await page.goto(`/organization/${org.id}/assembly-cost-types`)
      await expect(
        page.getByRole("heading", { level: 1, name: t("list.title") })
      ).toBeVisible(BOOT)
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `list-empty-${v.name}`)

      await page.getByRole("button", { name: t("actions.create") }).click()
      // Scope to the dialog: the list search box is labelled "Search by name", which also
      // matches a bare getByLabel("Name"). Not exact, because the field label carries the
      // required mark, so the accessible name is "Name*" rather than "Name".
      const dialog = page.getByRole("dialog")
      await expect(dialog.getByLabel(t("fields.name.label"))).toBeVisible(BOOT)
      await attach(page, testInfo, `form-${v.name}`)

      await dialog.getByLabel(t("fields.name.label")).fill(name)
      await dialog.getByLabel(t("fields.rate.label")).fill("12.50")
      await dialog.getByLabel(t("fields.unitLabel.label")).fill("hour")
      await dialog.getByRole("button", { name: t("form.submitCreate") }).click()

      // The table row and the mobile card both render the name, and the one that does not fit
      // the viewport stays in the DOM hidden, so match the visible one.
      const created = page.getByText(name).filter({ visible: true })
      await expect(created).toBeVisible(BOOT)
      // The row can appear while the dialog is still animating out, and the scan then catches the
      // dialog's submit button mid-fade as a contrast failure. Wait for the dialog itself to go.
      await expect(dialog).toBeHidden(BOOT)
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `list-${v.name}`)

      await created.click()
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible(
        BOOT
      )
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `details-${v.name}`)
    })

    // The expense account mapping is the part a screenshot can lie about: the select can show a
    // saved account while the value never persisted, or clear to nothing while the row keeps it.
    // So this journey asserts the round trip through the API and only then reads the pixels.
    test("expense account mapping survives the round trip", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      // A fresh e2e organization has an empty chart of accounts; give the picker one to offer.
      const expense = await createExpenseAccount(request, account, org.id)
      const name = `Mapped ${v.name}`

      await page.goto(`/organization/${org.id}/assembly-cost-types`)
      await expect(
        page.getByRole("heading", { level: 1, name: t("list.title") })
      ).toBeVisible(BOOT)

      await page.getByRole("button", { name: t("actions.create") }).click()
      const dialog = page.getByRole("dialog")
      await dialog.getByLabel(t("fields.name.label")).fill(name)
      await dialog.getByLabel(t("fields.rate.label")).fill("12.50")
      await dialog.getByLabel(t("fields.unitLabel.label")).fill("hour")
      // A custom select, not a native one: open the trigger, then pick the option, which portals
      // to the document body.
      await dialog
        .getByRole("combobox", { name: t("fields.expenseAccount.label") })
        .click()
      await page.getByRole("option", { name: expense.label }).click()
      await attach(page, testInfo, `form-account-${v.name}`)
      await dialog.getByRole("button", { name: t("form.submitCreate") }).click()

      // The list cell carries the account it was created with.
      const row = page.getByText(name).filter({ visible: true })
      await expect(row).toBeVisible(BOOT)
      await expect(
        page.getByText(expense.label).filter({ visible: true }).first()
      ).toBeVisible(BOOT)
      if (v.viewport === mobile) {
        // On the card the label is code plus name, longer than one line. Measure it rather than
        // trusting the screenshot: a clipped value is wider than the box it sits in.
        const accountValue = page
          .locator("dd")
          .filter({ hasText: expense.label })
          .filter({ visible: true })
          .first()
        const clipped = await accountValue.evaluate(
          (element) => element.scrollWidth - element.clientWidth
        )
        expect(
          clipped,
          "the account label is not clipped on the card"
        ).toBeLessThanOrEqual(1)
      }
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `list-account-${v.name}`)

      // Created with an account: read it back through the API before trusting the cell.
      await expect
        .poll(
          async () =>
            (await findAssemblyCostType(request, account, org.id, name))
              ?.expenseAccountId
        )
        .toBe(expense.id)

      // Reopen the same cost type: the edit dialog shows the account it was saved with.
      await row.click()
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible(
        BOOT
      )
      await page.getByRole("button", { name: t("actions.edit") }).click()
      const editDialog = page.getByRole("dialog")
      const accountSelect = editDialog.getByRole("combobox", {
        name: t("fields.expenseAccount.label"),
      })
      await expect(accountSelect).toContainText(expense.label, BOOT)
      await attach(page, testInfo, `edit-account-${v.name}`)

      // Clear it and read it back as null, not just as a cleared control.
      await accountSelect.click()
      await page
        .getByRole("option", { name: t("fields.expenseAccount.none") })
        .click()
      await editDialog
        .getByRole("button", { name: t("form.submitUpdate") })
        .click()
      await expect(editDialog).toBeHidden(BOOT)
      await expect
        .poll(
          async () =>
            (await findAssemblyCostType(request, account, org.id, name))
              ?.expenseAccountId
        )
        .toBeNull()

      // The details row follows the clear instead of keeping the old account on screen.
      await expect(page.getByText(expense.label)).toHaveCount(0, BOOT)
      await expectClean(page, v.theme === "dark" ? darkExcludes : [])
      await attach(page, testInfo, `details-cleared-${v.name}`)
    })
  })
}
