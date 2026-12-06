import { describe, expect, it } from "vitest"
import { counterFor } from "./platform-organization.usage.js"

/** A4-01: which counter, if any, backs a resolved limit key. */
describe("limit usage counters", () => {
  it("maps a limit key to the counter that backs it", () => {
    expect(counterFor("limit.users")).toBe("members")
    expect(counterFor("limit.storage_bytes")).toBe("total")
    expect(counterFor("limit.sales_invoices_per_month")).toBe("monthly")
  })

  it("reports no counter for a cap and for a per-user limit", () => {
    expect(counterFor("limit.attachment_max_bytes")).toBeNull()
    expect(counterFor("limit.orgs_per_user")).toBeNull()
  })
})
