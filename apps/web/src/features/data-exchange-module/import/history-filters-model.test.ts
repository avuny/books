import { describe, expect, it } from "vitest"
import {
  clearFilters,
  hasFilters,
  parseHistorySearch,
  withFilter,
  withPage,
} from "./history-filters-model"

describe("parseHistorySearch", () => {
  it("keeps a valid combination", () => {
    expect(
      parseHistorySearch({
        entity: "customer",
        status: "COMPLETED",
        from: "2026-12-01",
        to: "2026-12-09",
        page: "3",
      })
    ).toEqual({
      entity: "customer",
      status: "COMPLETED",
      from: "2026-12-01",
      to: "2026-12-09",
      page: 3,
    })
  })

  it("drops an unknown status, a malformed or impossible date, and a bad page", () => {
    expect(
      parseHistorySearch({
        status: "NOPE",
        from: "12/01/2026",
        to: "2026-02-31",
        page: "0",
      })
    ).toEqual({})
    expect(parseHistorySearch({ page: "abc" })).toEqual({})
    expect(parseHistorySearch({ page: 1 })).toEqual({})
  })

  it("drops an end date before the start date and ignores non-string values", () => {
    expect(
      parseHistorySearch({ from: "2026-12-09", to: "2026-12-01" })
    ).toEqual({ from: "2026-12-09" })
    expect(parseHistorySearch({ entity: 5, status: ["COMPLETED"] })).toEqual({})
  })
})

describe("filter changes", () => {
  it("resets the page when a filter changes and clears a key on an empty value", () => {
    const s = { entity: "item", page: 4 }
    expect(withFilter(s, "status", "FAILED")).toEqual({
      entity: "item",
      status: "FAILED",
    })
    expect(
      withFilter({ entity: "item", status: "FAILED" }, "entity", "")
    ).toEqual({ status: "FAILED" })
  })

  it("keeps the filters when paging and omits page 1", () => {
    expect(withPage({ status: "FAILED" }, 2)).toEqual({
      status: "FAILED",
      page: 2,
    })
    expect(withPage({ status: "FAILED", page: 2 }, 1)).toEqual({
      status: "FAILED",
    })
  })

  it("reports whether any filter is set and clears all of them", () => {
    expect(hasFilters({ page: 3 })).toBe(false)
    expect(hasFilters({ to: "2026-12-09" })).toBe(true)
    expect(clearFilters()).toEqual({})
  })
})
