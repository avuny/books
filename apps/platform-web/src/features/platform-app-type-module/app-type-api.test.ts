import { describe, expect, it } from "vitest"

import { isEmptyAppType, normalizeAppTypes, type AppType } from "./app-type-api"

const appType = (over: Partial<AppType>): AppType => ({
  id: "00000000-0000-4000-8000-000000000001",
  key: "erp",
  name: { en: "ERP", ar: "تخطيط موارد المؤسسات" },
  isActive: true,
  applicationCount: 1,
  createdAt: "2026-12-19T00:00:00.000Z",
  updatedAt: "2026-12-19T00:00:00.000Z",
  ...over,
})

describe("normalizeAppTypes", () => {
  it("returns a stable empty list when there is nothing yet", () => {
    expect(normalizeAppTypes(undefined)).toEqual([])
    expect(normalizeAppTypes({ items: [] })).toEqual([])
  })

  it("puts active types first, then sorts by English name", () => {
    const gym = appType({ key: "gym", name: { en: "GYM", ar: "نادٍ رياضي" } })
    const dental = appType({
      key: "dental",
      name: { en: "Dental", ar: "عيادة أسنان" },
      applicationCount: 0,
    })
    const retired = appType({
      key: "old",
      name: { en: "AAA", ar: "قديم" },
      isActive: false,
    })
    expect(
      normalizeAppTypes({ items: [gym, retired, dental] }).map((a) => a.key)
    ).toEqual(["dental", "gym", "old"])
  })
})

describe("isEmptyAppType", () => {
  it("treats zero business applications as empty, not an error", () => {
    expect(isEmptyAppType(appType({ applicationCount: 0 }))).toBe(true)
    expect(isEmptyAppType(appType({ applicationCount: 2 }))).toBe(false)
  })
})
