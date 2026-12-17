import type { Page, TestInfo } from "@playwright/test"

import { expect, test } from "../fixtures.ts"
import {
  createOrganization,
  getViewerRoleId,
  inviteMember,
  registerAccount,
  uniqueId,
} from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { waitForInvitationLink } from "../support/outbox.ts"

/**
 * #1343: an invitation link opened by someone who is not signed in spun forever.
 * The preview call succeeded, but the page never rendered: the /invitations layout
 * holds children until the auth check settles, and the signed-out auth check
 * (GET /users/me -> 401 -> POST /auth/refresh -> 401) never settled, so the
 * invitee - who by definition has no session yet - could not even see the
 * invitation, let alone the sign-in prompt.
 *
 * The signed-out tests use a fresh browser context: the default context carries
 * the arranging account's refresh cookie, which would quietly sign the page in
 * as the inviter and hide the bug.
 */

const BOOT = { timeout: 30_000 }

async function attach(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
}

async function arrangeInvitation(
  request: Parameters<typeof createOrganization>[0],
  account: Parameters<typeof createOrganization>[1]
) {
  const org = await createOrganization(request, account)
  const roleId = await getViewerRoleId(request, account, org.id)
  const inviteeEmail = `invitee-${uniqueId()}@example.com`
  await inviteMember(request, account, org.id, inviteeEmail, roleId)
  const link = await waitForInvitationLink(inviteeEmail)
  const url = new URL(link)
  return { org, inviteeEmail, path: `${url.pathname}${url.search}` }
}

for (const locale of ["en", "ar"] as const) {
  const t =
    locale === "ar"
      ? copyLocale("organization-invitation", "ar")
      : copy("organization-invitation")

  test.describe(`invitation accept signed out, ${locale}`, () => {
    test("the preview renders with a sign-in prompt and the auth check settles", async ({
      browser,
      account,
      request,
    }, testInfo) => {
      test.setTimeout(180_000)
      const { org, inviteeEmail, path } = await arrangeInvitation(
        request,
        account
      )

      const context = await browser.newContext()
      const page = await context.newPage()
      await page.addInitScript(
        ([lng]) => {
          localStorage.setItem("i18nextLng", lng!)
        },
        [locale]
      )

      let meRequests = 0
      let refreshRequests = 0
      page.on("request", (req) => {
        if (req.url().includes("/api/users/me")) meRequests += 1
        if (req.url().includes("/api/auth/refresh")) refreshRequests += 1
      })

      await page.goto(path)

      await expect(
        page.getByRole("heading", {
          level: 1,
          name: t("join.title").replace("{name}", org.name),
        })
      ).toBeVisible(BOOT)
      if (locale === "ar") {
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
      }
      await expect(page.getByText(t("join.description"))).toBeVisible()
      await expect(page.getByText(inviteeEmail)).toBeVisible()
      await expect(page.getByText(t("join.signInPrompt"))).toBeVisible()
      await expect(
        page.getByRole("button", { name: t("join.signIn") })
      ).toBeVisible()
      // A visitor who never held a session is not told theirs expired (#1555
      // notice is for sessions that ended, not for sessions never started).
      await expect(
        page.getByText(copyLocale("common", locale)("session.expired"))
      ).toHaveCount(0)
      await attach(page, testInfo, `invitation-accept-signed-out-${locale}`)

      // The auth check must settle, not loop: give any retry loop time to show
      // itself, then hold the counts to a small bound.
      await page.waitForTimeout(3_000)
      expect(meRequests).toBeLessThanOrEqual(6)
      expect(refreshRequests).toBeLessThanOrEqual(3)

      await context.close()
    })
  })
}

test.describe("invitation accept signed in", () => {
  test("the invited user can accept from the link", async ({
    browser,
    account,
    request,
  }, testInfo) => {
    test.setTimeout(180_000)
    const t = copy("organization-invitation")
    const { org, inviteeEmail, path } = await arrangeInvitation(
      request,
      account
    )

    const context = await browser.newContext()
    const invitee = await registerAccount(context.request, inviteeEmail)
    const page = await context.newPage()
    await page.addInitScript(
      (token) => localStorage.setItem("accessToken", token),
      invitee.accessToken
    )

    await page.goto(path)

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: t("join.title").replace("{name}", org.name),
      })
    ).toBeVisible(BOOT)
    await attach(page, testInfo, "invitation-accept-signed-in")

    await page.getByRole("button", { name: t("accept.submitLabel") }).click()
    await expect(page).toHaveURL(/\/organization(\?|$)/, BOOT)

    await context.close()
  })
})
