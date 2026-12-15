import { expect, test } from "../fixtures.ts"
import { createOrganization, setModule } from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"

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

    // A category has to exist before the wizard can reach its last step. It is created through the
    // API while the session is alive: this journey is about the form after the expiry.
    const categoryName = `Expiry ${org.code}`
    const created = await context.request.post(
      `${API_URL}/api/itemCategory/organizations/${org.id}/item-categories`,
      {
        data: { name: categoryName },
        headers: { authorization: `Bearer ${account.accessToken}` },
      }
    )
    expect(created.ok()).toBeTruthy()

    await page.goto(`/organization/${org.id}/items`)
    await page
      .getByRole("button", { name: t("actions.create") })
      .first()
      .click()

    const name = page.getByLabel(t("fields.name.label"))
    await expect(name).toBeVisible()
    await name.fill("Expired session keeps this name")

    // Select the category while the session still works, and prove the selection landed: an earlier
    // attempt clicked the option without checking, the form stayed on step 1, and the journey then
    // failed looking for a submit button that was never rendered.
    const category = page.getByLabel(t("fields.category.label"))
    await category.click()
    await page.getByRole("option", { name: categoryName }).click()
    await expect(category).toHaveValue(categoryName)

    await expireSession(page, context)

    // Walk to the last step. Each step change is client-side; the submit is the first thing that has
    // to reach the server. The change is asserted structurally: the progress indicator reads
    // "Step 2 of 3" and the step names appear only in the shell description, so the Back button -
    // which exists only past the first step - is the honest signal.
    const back = page.getByRole("button", { name: t("create.steps.back") })
    await page.getByRole("button", { name: t("create.steps.next") }).click()
    await expect(back).toBeVisible()

    await page.getByRole("button", { name: t("create.steps.next") }).click()
    const submit = page
      .getByRole("button", { name: t("actions.create") })
      .last()
    await expect(submit).toBeVisible()
    await submit.click()

    await expect(sessionNotice(page)).toHaveCount(1, { timeout: 15_000 })

    // Back to the first step: what the user typed is still there, which is what the issue asks for.
    await back.click()
    await back.click()
    await expect(name).toHaveValue("Expired session keeps this name")
  })
})
