import { describe, expect, it } from "vitest"
import { SalesReturnListQuerySchema, SalesReturnListResponseSchema } from "./schemas.js"

/**
 * The list endpoint is paginated (Bot-001's review of #802: it returned every return with all of its
 * lines and one detail query per head). The cap is the contract's, not the route's, so a caller that
 * skips the HTTP layer cannot ask for an unbounded page.
 */
describe("SalesReturnListQuerySchema", () => {
  it("defaults to the first page of fifty", () => {
    expect(SalesReturnListQuerySchema.parse({})).toMatchObject({ page: 1, pageSize: 50 })
  })

  it("coerces the query-string form", () => {
    expect(SalesReturnListQuerySchema.parse({ page: "3", pageSize: "25" })).toMatchObject({
      page: 3,
      pageSize: 25,
    })
  })

  it("refuses a page size above the cap and a page below one", () => {
    expect(SalesReturnListQuerySchema.safeParse({ pageSize: "201" }).success).toBe(false)
    expect(SalesReturnListQuerySchema.safeParse({ page: "0" }).success).toBe(false)
    expect(SalesReturnListQuerySchema.safeParse({ pageSize: "200" }).success).toBe(true)
  })

  it("keeps the filters it had before the page", () => {
    const parsed = SalesReturnListQuerySchema.parse({
      status: "POSTED",
      from: "2026-12-01",
      to: "2026-12-31",
    })
    expect(parsed).toMatchObject({ status: "POSTED", from: "2026-12-01", to: "2026-12-31" })
  })
})

describe("SalesReturnListResponseSchema", () => {
  it("carries the page it answered with and the total that matched", () => {
    const parsed = SalesReturnListResponseSchema.parse({ items: [], page: 2, pageSize: 50, total: 51 })
    expect(parsed).toMatchObject({ page: 2, pageSize: 50, total: 51 })
  })

  it("will not answer without the total", () => {
    expect(SalesReturnListResponseSchema.safeParse({ items: [], page: 1, pageSize: 50 }).success).toBe(false)
  })
})
