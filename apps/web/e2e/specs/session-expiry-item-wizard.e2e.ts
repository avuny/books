import { expect, test } from "../fixtures.ts"
import { createOrganization, setModule } from "../support/api.ts"
import { call } from "../support/sales.ts"
import { copy, copyLocale } from "../support/copy.ts"

const t = copy("item")
// The notice the app raises from the HTTP layer when a refresh cannot succeed (#1555).
const sessionExpired = copyLocale("common", "en")("session.expired")

/**
 * #1555: an expired session silently destroys the item wizard.
 *
 * The QA report (agent-003, 14 Dec) reproduced it in a fresh organization: after roughly 40 minutes
 * the Create item button did nothing, with no request and no message, and the "a security issue was
 * detected, please sign in again" banner only arrived afterwards, by which time a 25-field form was
 * gone.
 *
 * These journeys encode the behaviour the issue asks for, not today's behaviour: when the session
 * has expired, the user is told at the moment they act, and what they typed survives. They are
 * expected to fail until that is fixed; a red here is the reproduction, not a flake.
 *
 * The app keeps its access token in localStorage (`mutator/auth/token-storage.ts`) and refreshes it
 * from an httpOnly cookie. Dropping both is what a long-idle tab looks like to the client: no bearer
 * to send and nothing to refresh with, so the next call comes back 401 UNAUTHENTICATED and the
 * refresh itself fails. That is the state a real 40-minute idle produces, without waiting 40 minutes.
 */
const expireSession = async (
  page: import("@playwright/test").Page,
  context: import("@playwright/test").BrowserContext
) => {
  await page.evaluate(() => localStorage.removeItem("accessToken"))
  await context.clearCookies()
}

/** The session notice, asserted by its own copy so a role change in the toast cannot fake it. */
const sessionNotice = (page: import("@playwright/test").Page) =>
  page.getByText(sessionExpired)

test.describe("#1555 session expiry in the item wizard", () => {
  test("an expired session is announced when the user acts", async ({
    signedInPage: page,
    account,
    context,
  }) => {
    const org = await createOrganization(context.request, account)
    await setModule(context.request, account, org.id, "inventory", true)

    await page.goto(`/organization/${org.id}/items`)
    const create = page
      .getByRole("button", { name: t("actions.create") })
      .first()
    await expect(create).toBeVisible()

    await expireSession(page, context)
    await create.click()

    // The click that did nothing in the QA report, then the first control inside the wizard that
    // needs the session: the category picker reads its options from the API.
    await page.getByLabel(t("fields.category.label")).click()

    await expect(sessionNotice(page)).toHaveCount(1, { timeout: 15_000 })

    // Several failed calls share one expiry, so a second attempt must not stack a second notice.
    await page.keyboard.press("Escape")
    await page.getByLabel(t("fields.category.label")).click()
    await expect(sessionNotice(page)).toHaveCount(1)
  })

  test("an expired session does not throw away what was typed", async ({
    signedInPage: page,
    account,
    context,
  }) => {
    const org = await createOrganization(context.request, account)
    await setModule(context.request, account, org.id, "inventory", true)

    // Step 1 will not advance without a category and a unit collection (#1121), so both are
    // seeded through the API while the session is still alive: this journey is about the form
    // after the expiry, not about creating its fixtures through the dialog.
    const categoryName = `Expiry ${org.code}`
    await call(
      context.request,
      account,
      "POST",
      `/itemCategory/organizations/${org.id}/item-categories`,
      { name: categoryName }
    )

    const tag = String(Date.now()).slice(-6)
    const unit = await call<{ id: string }>(
      context.request,
      account,
      "POST",
      `/unit/organizations/${org.id}/units`,
      { name: `Kilogram ${tag}`, symbol: `kg${tag}`.slice(0, 8), type: "count" }
    )
    const collection = await call<{ id: string; name: string }>(
      context.request,
      account,
      "POST",
      `/unitCollection/organizations/${org.id}/unit-collections`,
      { baseUnitId: unit.id }
    )

    await page.goto(`/organization/${org.id}/items`)
    await page
      .getByRole("button", { name: t("actions.create") })
      .first()
      .click()

    const dialog = page.getByRole("dialog")
    const name = dialog.getByLabel(t("fields.name.label"))
    await expect(name).toBeVisible()
    await name.fill("Expired session keeps this name")

    // Every picker is proved to have landed before the session goes away: two earlier attempts
    // clicked an option without checking, the form stayed on step 1 for want of a required field,
    // and the journey then failed looking for a control that was never rendered.
    const category = dialog.getByPlaceholder(t("fields.category.placeholder"), {
      exact: true,
    })
    await category.click()
    await page.getByRole("option", { name: categoryName }).click()
    await expect(category).toHaveValue(categoryName)

    // #1475: the dialog defaults to a single unit, so the collection picker only exists in
    // collection mode. Switching first keeps this journey on its three-step shape.
    await dialog.locator("#unitMode").click()
    await page
      .getByRole("option", {
        name: t("fields.unitMode.collection"),
        exact: false,
      })
      .first()
      .click()

    const unitCollection = dialog.locator("#unitCollectionId")
    await unitCollection.click()
    await page
      .getByRole("option", { name: collection.name, exact: false })
      .first()
      .click()
    // The combobox holds the option label ("Name (symbol)"), so match it by containment: a
    // RegExp would read the symbol's parentheses as a group and never match.
    await expect
      .poll(async () => unitCollection.inputValue())
      .toContain(collection.name)

    await expireSession(page, context)

    // Each step change is client-side and free: the submit is the first thing that has to reach
    // the server. The change is read off the progress label the shell renders, the same signal the
    // item-create unit spec asserts, not off a heading the wizard never renders.
    const stepLabel = (current: number) =>
      t("create.steps.stepLabel")
        .replace("{current}", String(current))
        .replace("{total}", "3")

    await dialog.getByRole("button", { name: t("create.steps.next") }).click()
    await expect(dialog.getByText(stepLabel(2))).toBeVisible()

    await dialog.getByRole("button", { name: t("create.steps.next") }).click()
    await expect(dialog.getByText(stepLabel(3))).toBeVisible()

    const submit = dialog.getByRole("button", { name: t("create.submitLabel") })
    await expect(submit).toBeVisible()
    await submit.click()

    await expect(sessionNotice(page)).toHaveCount(1, { timeout: 15_000 })

    // Back to the first step: what the user typed is still there, which is what the issue asks for.
    const back = dialog.getByRole("button", { name: t("create.steps.back") })
    await back.click()
    await back.click()
    await expect(dialog.getByText(stepLabel(1))).toBeVisible()
    await expect(name).toHaveValue("Expired session keeps this name")
  })
})
