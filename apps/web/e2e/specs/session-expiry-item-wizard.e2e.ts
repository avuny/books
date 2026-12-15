import { expect, test } from "../fixtures.ts"
import { createOrganization, setModule } from "../support/api.ts"
import { copy } from "../support/copy.ts"

const t = copy("item")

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

/** A message that names the session rather than failing silently. */
const sessionNotice = (page: import("@playwright/test").Page) =>
  page
    .getByRole("alert")
    .filter({ hasText: /session|sign in again|sign in/i })
    .first()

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

    // Today: nothing happens here at all, and the banner arrives later from elsewhere.
    await expect(sessionNotice(page)).toBeVisible({ timeout: 10_000 })
  })

  test("an expired session does not throw away what was typed", async ({
    signedInPage: page,
    account,
    context,
  }) => {
    const org = await createOrganization(context.request, account)
    await setModule(context.request, account, org.id, "inventory", true)

    await page.goto(`/organization/${org.id}/items`)
    await page
      .getByRole("button", { name: t("actions.create") })
      .first()
      .click()

    const name = page.getByLabel(t("fields.name.label"))
    await expect(name).toBeVisible()
    await name.fill("Expired session keeps this name")

    await expireSession(page, context)

    // An in-form action that needs the session: the category picker reads its options from the API.
    await page.getByLabel(t("fields.category.label")).click()

    await expect(sessionNotice(page)).toBeVisible({ timeout: 10_000 })
    await expect(name).toHaveValue("Expired session keeps this name")
  })
})
