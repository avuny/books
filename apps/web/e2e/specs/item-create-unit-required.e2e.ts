import type { APIRequestContext } from "@playwright/test"

import { expect, test } from "../fixtures.ts"
import { createOrganization, type Account } from "../support/api.ts"
import { copyLocale } from "../support/copy.ts"
import { call } from "../support/sales.ts"

/**
 * Item create, step 1: the unit the item needs is required, and the dialog says so on a field the
 * user can see (#1121, #1475).
 *
 * Until #1475 the dialog only offered a unit collection, so a missing unit always reported
 * `validation.chooseUnitCollection`. The dialog now defaults to a single unit and shows a base-unit
 * picker, so the default failure is `validation.chooseBaseUnit`; switching to a unit collection
 * brings back the collection message. Both failures have to land on the control that is rendered:
 * the old bug was a failure attached to `baseUnitId` while no such control existed, so Next did
 * nothing at all - no message, no focus change, no advance.
 *
 * The first describe photographs the default (single-unit) error state in English and Arabic, light
 * and dark, desktop and phone width. The others pin the behaviour of both modes and the step counts
 * each shape gets.
 */
const desktop = { width: 1440, height: 900 }
const mobile = { width: 390, height: 844 }
const BOOT = { timeout: 30_000 }

/**
 * The messages from the item locale files, so the spec never hard-codes a string (#1176):
 * the schema renders the mode's message in the user's language.
 */
const unitRequiredMessage = (locale: "en" | "ar") =>
  copyLocale("item", locale)("validation.chooseBaseUnit")
const collectionRequiredMessage = (locale: "en" | "ar") =>
  copyLocale("item", locale)("validation.chooseUnitCollection")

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

const stamp = () => String(Date.now()).slice(-6)

/** A category the picker can select; the org is otherwise empty. */
async function seedCategory(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ id: string; name: string }> {
  const name = `Category ${stamp()}`
  const category = await call<{ id: string; name: string }>(
    request,
    account,
    "POST",
    `/itemCategory/organizations/${orgId}/item-categories`,
    { name }
  )
  return { id: category.id, name: category.name ?? name }
}

/** A unit, created the way the inline picker creates it: the whole of a single-unit item. */
async function seedUnit(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ id: string; name: string }> {
  const tag = stamp()
  const unit = await call<{ id: string; name: string }>(
    request,
    account,
    "POST",
    `/unit/organizations/${orgId}/units`,
    { name: `Kilogram ${tag}`, symbol: `kg${tag}`.slice(0, 8), type: "count" }
  )
  return { id: unit.id, name: unit.name ?? `Kilogram ${tag}` }
}

/** Fills the step-1 fields the dialog requires before Next can move: a name and a category. */
async function fillDetails(
  page: import("@playwright/test").Page,
  dialog: import("@playwright/test").Locator,
  locale: "en" | "ar",
  categoryName: string
) {
  const t = copyLocale("item", locale)
  await dialog.getByLabel(t("fields.name.label")).fill("Unit guard item")
  await dialog
    .getByPlaceholder(t("fields.category.placeholder"), { exact: true })
    .click()
  await page
    .getByRole("option", { name: categoryName, exact: false })
    .first()
    .click()
  await expect(
    dialog.getByPlaceholder(t("fields.category.placeholder"), { exact: true })
  ).toHaveValue(categoryName)
}

/** Switches the form to the unit collection, the non-default mode (#1475). */
async function chooseCollectionMode(
  page: import("@playwright/test").Page,
  dialog: import("@playwright/test").Locator,
  locale: "en" | "ar"
) {
  const t = copyLocale("item", locale)
  // The trigger carries the field id; the label also targets it, so the id keeps strict mode happy.
  await dialog.locator("#unitMode").click()
  await page
    .getByRole("option", {
      name: t("fields.unitMode.collection"),
      exact: false,
    })
    .first()
    .click()
}

/** Opens Items in a fresh org and the create dialog from the first-run state. */
async function openCreate(
  page: import("@playwright/test").Page,
  locale: "en" | "ar",
  orgId: string
) {
  const t = copyLocale("item", locale)
  await page.goto(`/organization/${orgId}/items`)
  await page
    .getByTestId("item-list-first-run")
    .filter({ visible: true })
    .getByRole("button", { name: t("actions.create") })
    .click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible(BOOT)
  return dialog
}

const stepLabel = (locale: "en" | "ar", current: number, total: number) =>
  copyLocale(
    "item",
    locale
  )("create.steps.stepLabel")
    .replace("{current}", String(current))
    .replace("{total}", String(total))

for (const v of variants) {
  const t = copyLocale("item", v.locale)

  test.describe(`item create unit guard, ${v.name}`, () => {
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

    test("step 1 says why Next will not advance and marks the unit required", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      const category = await seedCategory(request, account, org.id)

      const dialog = await openCreate(page, v.locale, org.id)

      // The default mode is the single unit: its picker is the one on screen, and the collection
      // picker is absent rather than disabled (#1475).
      await expect(dialog.locator("#baseUnitId")).toBeVisible(BOOT)
      await expect(dialog.locator("#unitCollectionId")).toHaveCount(0)

      await fillDetails(page, dialog, v.locale, category.name)

      // The field is marked required before anything is pressed.
      await expect(
        dialog.locator("label", { hasText: t("fields.baseUnit.label") })
      ).toContainText("*")

      await dialog.getByRole("button", { name: t("create.steps.next") }).click()

      // It stays on step 1, and it now says why, under the control the user can see. A tracked item
      // in single-unit mode has two steps: details, then opening stock.
      await expect(dialog.getByText(stepLabel(v.locale, 1, 2))).toBeVisible(
        BOOT
      )
      await expect(dialog.getByText(unitRequiredMessage(v.locale))).toBeVisible(
        BOOT
      )
      await expect(dialog.getByText(stepLabel(v.locale, 2, 2))).toHaveCount(0)

      await testInfo.attach(`item-create-unit-required-${v.name}`, {
        body: await page.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
    })
  })
}

test.describe("item create unit guard, behaviour", () => {
  test("the default single unit advances once a base unit is picked", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const t = copyLocale("item", "en")
    const org = await createOrganization(request, account)
    const category = await seedCategory(request, account, org.id)
    const unit = await seedUnit(request, account, org.id)

    const dialog = await openCreate(page, "en", org.id)
    await fillDetails(page, dialog, "en", category.name)

    await dialog.locator("#baseUnitId").click()
    await page
      .getByRole("option", { name: unit.name, exact: false })
      .first()
      .click()
    // The combobox shows the option label, which is the unit's name plus its symbol, so match by
    // containment rather than equality.
    await expect
      .poll(async () => dialog.locator("#baseUnitId").inputValue())
      .toContain(unit.name)

    await dialog.getByRole("button", { name: t("create.steps.next") }).click()

    // Step 2 of a tracked single-unit item is opening stock: there are no per-unit prices to set.
    await expect(dialog.getByText(stepLabel("en", 2, 2))).toBeVisible(BOOT)
    await expect(
      dialog.getByText(t("create.steps.descriptionStock"))
    ).toBeVisible(BOOT)
    await expect(dialog.getByText(unitRequiredMessage("en"))).toHaveCount(0)
  })

  test("a unit collection needs the collection instead, and has three steps", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const t = copyLocale("item", "en")
    const org = await createOrganization(request, account)
    const category = await seedCategory(request, account, org.id)

    const dialog = await openCreate(page, "en", org.id)
    await chooseCollectionMode(page, dialog, "en")

    // The collection picker replaces the base-unit picker; only one is ever rendered.
    await expect(dialog.locator("#unitCollectionId")).toBeVisible(BOOT)
    await expect(dialog.locator("#baseUnitId")).toHaveCount(0)

    await fillDetails(page, dialog, "en", category.name)
    await dialog.getByRole("button", { name: t("create.steps.next") }).click()

    await expect(dialog.getByText(stepLabel("en", 1, 3))).toBeVisible(BOOT)
    await expect(dialog.getByText(collectionRequiredMessage("en"))).toBeVisible(
      BOOT
    )
    await expect(dialog.getByText(stepLabel("en", 2, 3))).toHaveCount(0)
  })

  test("the same guard holds in the two-step shape a collection with tracking off gets", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const t = copyLocale("item", "en")
    const org = await createOrganization(request, account)
    const category = await seedCategory(request, account, org.id)

    const dialog = await openCreate(page, "en", org.id)
    await chooseCollectionMode(page, dialog, "en")
    // Inventory tracking off drops the opening-stock step: two steps, same required field.
    // Role, not label: the checkbox renders a base-ui control plus a hidden input, so a label
    // query resolves to both of them and strict mode refuses it.
    await dialog
      .getByRole("checkbox", { name: t("fields.isInventoryTracked.label") })
      .click()
    await fillDetails(page, dialog, "en", category.name)

    await dialog.getByRole("button", { name: t("create.steps.next") }).click()

    await expect(dialog.getByText(stepLabel("en", 1, 2))).toBeVisible(BOOT)
    await expect(dialog.getByText(collectionRequiredMessage("en"))).toBeVisible(
      BOOT
    )
    await expect(dialog.getByText(stepLabel("en", 2, 2))).toHaveCount(0)
  })
})
