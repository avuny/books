import { expect, test } from "../fixtures.ts"

/**
 * #1643: the public landing page told a signed-out visitor their session had expired.
 *
 * The landing page asks for the current user on every visit. For someone who never signed in that
 * request answers 401, the interceptor tried a refresh, the refresh also answered 401, and the
 * failure path announced the #1555 expiry notice — on a page whose whole audience has no session.
 *
 * The negative test alone would pass on a build where the notice never renders at all, so the
 * second test is the positive control: a stale token in storage must still produce the notice.
 * That is the #1555 case, and it is what keeps this change from quietly disabling the notice.
 */
const EXPIRED_NOTICE = {
  en: "Your session has expired. Sign in again and your work will still be here.",
  ar: "انتهت صلاحية جلستك. سجّل الدخول من جديد وسيبقى ما كتبته في مكانه.",
} as const

/** Wait for a response, or resolve to null when it never comes — used for the follow-up refresh. */
const settled = (promise: Promise<unknown>) => promise.catch(() => null)

for (const [locale, notice] of Object.entries(EXPIRED_NOTICE)) {
  test(`#1643 a signed-out visitor is not told their session expired (${locale})`, async ({
    page,
  }) => {
    await page.addInitScript((lng) => {
      localStorage.setItem("i18nextLng", lng)
    }, locale)

    const meResponse = page.waitForResponse((response) => response.url().includes("/api/users/me"), {
      timeout: 30_000,
    })

    await page.goto("/")

    // The app mounted and ran its bootstrap: the current-user request went out and was refused.
    expect((await meResponse).status(), "a signed-out visitor's /api/users/me must answer 401").toBe(
      401
    )

    // The interceptor follows that with a refresh attempt. Wait for it so the notice would already
    // be on screen by now if this build still showed it, then assert it is not.
    await settled(
      page.waitForResponse((response) => response.url().includes("/api/auth/refresh"), {
        timeout: 30_000,
      })
    )

    await expect(page.getByText(notice)).toHaveCount(0)
    // One more beat after the toast would have rendered, so this cannot pass by being too early.
    await page.waitForTimeout(500)
    await expect(page.getByText(notice)).toHaveCount(0)
  })
}

test("#1643 a stale token still announces the expiry (positive control for #1555)", async ({
  page,
}) => {
  // A token in storage is a session that can be lost: the request goes out authenticated, the
  // refresh cannot revive it, and the notice is the whole point of #1555.
  await page.addInitScript(() => {
    localStorage.setItem("i18nextLng", "en")
    localStorage.setItem("accessToken", "expired-token-for-the-notice-test")
  })

  await page.goto("/")

  await expect(page.getByText(EXPIRED_NOTICE.en)).toBeVisible({ timeout: 30_000 })
})
