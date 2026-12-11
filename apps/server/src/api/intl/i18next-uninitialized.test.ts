import { describe, expect, it } from "vitest"

import { trans } from "./i18next.js"

// Deliberately no installRequestLanguage() in this file: routes build their
// errorTrans whether or not startup init has run (unit tests mount routers
// directly), and i18next.t() returns undefined before init. trans() must
// hand back "" so handleResult falls back to the error map's
// responseMessage — throwing here turned every typed refusal into a 500
// (#1342, PR #1366 CI).
describe("trans before i18next init (#1342)", () => {
  it("returns empty instead of throwing", () => {
    expect(trans({ lang: "en" })("accounting:errors.ACCOUNT_NOT_FOUND")).toBe("")
    expect(trans({ lang: "ar" })("onboarding:errors.ROLE_PERMISSION_DENIED")).toBe("")
  })
})
