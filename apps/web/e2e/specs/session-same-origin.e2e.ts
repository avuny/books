import { expect, test } from "../fixtures.ts"
import { API_URL, WEB_URL } from "../support/env.ts"

/**
 * #1591: the browser only ever talks to the web origin.
 *
 * What this can and cannot show. Cookies ignore ports, and this harness runs the app and the API
 * on the same host with different ports, so a cookie set through the API origin is also sent to
 * the web origin here. The cookie being "first-party" is therefore not something this suite can
 * observe — on localhost it is first-party either way. What it can observe is the property that
 * makes it first-party in a real deployment: that the browser makes no request to the API origin
 * at all, because the web origin forwards `/api/*` itself. That is what these assertions pin, and
 * the claim is written as the routing claim it is.
 */
const API_ORIGIN = new URL(API_URL).origin

/**
 * `context.cookies(url)` returns only the cookies a request to that URL would carry, so asking for
 * the origin root hides a cookie scoped to `/api/auth` — the refresh cookie has to be looked up at
 * a URL inside its own path.
 */
const refreshCookie = async (
  context: import("@playwright/test").BrowserContext
) =>
  (await context.cookies(`${WEB_URL}/api/auth/refresh`)).find(
    (cookie) => cookie.name === "refresh_token"
  )

test.describe("#1591 the browser only talks to the web origin", () => {
  test("API calls go through the web origin and the refresh cookie rotates there", async ({
    page,
    account,
    context,
  }) => {
    // Sign in through the WEB origin, not the API origin: that request is the path this change
    // creates, and it is what puts the refresh cookie on the app's own origin.
    const signedIn = await context.request.post(`${WEB_URL}/api/auth/sign-in`, {
      data: { identifier: account.identifier, password: account.password },
    })
    expect(signedIn.ok()).toBeTruthy()

    const first = await refreshCookie(context)
    expect(
      first,
      "sign-in through the web origin must set the refresh cookie"
    ).toBeDefined()
    expect(first?.path).toBe("/api/auth")
    expect(first?.sameSite).toBe("Lax")
    expect(first?.httpOnly).toBe(true)

    // From here on, watch what the browser itself asks for.
    const offOrigin: string[] = []
    page.on("request", (request) => {
      if (request.url().startsWith(API_ORIGIN)) offOrigin.push(request.url())
    })
    // Watch the response, not just the request: a refresh that is refused never rotates the
    // token, and asserting on the response status names that instead of leaving a bare value
    // comparison to guess at it.
    const refreshed = page.waitForResponse(
      (response) => response.url() === `${WEB_URL}/api/auth/refresh`,
      { timeout: 30_000 }
    )

    // No access token in storage: the first call the app makes is unauthorized, which is exactly
    // the long-idle tab this issue is about. It has to recover by refreshing through the web
    // origin rather than by reaching the API origin.
    await page.goto("/")
    const refreshResponse = await refreshed
    expect(
      refreshResponse.status(),
      `the refresh through the web origin must succeed, got ${refreshResponse.status()}`
    ).toBe(200)

    // The refresh rotated the token, and the session carried on rather than landing on sign-in.
    const rotated = await refreshCookie(context)
    expect(rotated?.value).not.toBe(first?.value)
    await expect(page).not.toHaveURL(/sign-in/)

    // The whole point: nothing the browser did went to the API origin.
    expect(
      offOrigin,
      `browser requests that skipped the web origin: ${offOrigin.join(", ")}`
    ).toEqual([])
  })
})
