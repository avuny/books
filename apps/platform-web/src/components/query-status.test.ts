import { describe, expect, it } from "vitest"

import { platformAdminTranslationsEn } from "@avuny/contracts/platform-admin"

import { queryStatusKind } from "@/components/query-status"
import { Route as SitePagesRoute } from "@/routes/_authed/site/pages"

describe("queryStatusKind (#1026)", () => {
  it("is plain loading before any failure", () => {
    expect(
      queryStatusKind({ isPending: true, isError: false, failureCount: 0 })
    ).toBe("loading")
  })

  it("is retrying while a failed first load is being retried", () => {
    expect(
      queryStatusKind({ isPending: true, isError: false, failureCount: 1 })
    ).toBe("retrying")
  })

  it("is error once retries are exhausted", () => {
    expect(
      queryStatusKind({ isPending: false, isError: true, failureCount: 2 })
    ).toBe("error")
  })

  it("is ready with data, even after an earlier failure", () => {
    expect(
      queryStatusKind({ isPending: false, isError: false, failureCount: 1 })
    ).toBe("ready")
  })

  it("has the retrying and retry copy", () => {
    expect(platformAdminTranslationsEn.shell.retrying).toContain("retrying")
    expect(platformAdminTranslationsEn.shell.retry).toBe("Retry")
  })
})

describe("/site/pages (#1026)", () => {
  it("redirects to the pages list instead of matching the editor", () => {
    let thrown: unknown
    try {
      SitePagesRoute.options.beforeLoad?.({} as never)
    } catch (cause) {
      thrown = cause
    }
    expect(thrown).toMatchObject({ options: { to: "/site" } })
  })
})
