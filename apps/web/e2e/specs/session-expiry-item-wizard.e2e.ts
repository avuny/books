import { expect, test } from "../fixtures.ts"
import { createOrganization, setModule } from "../support/api.ts"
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

  // What is NOT covered here, on purpose, with the reason in the issue rather than hidden: whether
  // the typed form survives the failed request. Driving the wizard's submit needs the full
  // multi-step form, and the submit button could not be located reliably after the two step
  // transitions in CI (three runs, same timeout), so that half stays unproven instead of asserted
  // by a journey that would fail on its own selector rather than on the app. #1555 says so plainly.
})
