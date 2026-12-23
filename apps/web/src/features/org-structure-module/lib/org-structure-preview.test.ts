import { describe, expect, it } from "vitest"

import {
  buildDepartmentTree,
  computeVacancy,
  describeSalaryBand,
  getOrgDisplayName,
  getPositionDisplayName,
  isMaskedSentinel,
} from "./org-structure-preview"

describe("getOrgDisplayName", () => {
  it("prefers the single name, then English, then Arabic, then code", () => {
    expect(getOrgDisplayName({ name: "Cairo", code: "CAI" })).toBe("Cairo")
    expect(
      getOrgDisplayName({ nameEn: "Finance", nameAr: "المالية", code: "FIN" })
    ).toBe("Finance")
    expect(
      getOrgDisplayName({ nameEn: "", nameAr: "المالية", code: "FIN" })
    ).toBe("المالية")
    expect(getOrgDisplayName({ nameEn: null, nameAr: null, code: "FIN" })).toBe(
      "FIN"
    )
  })
  it("resolves a translated name through the shared contract when a locale is given", () => {
    expect(
      getOrgDisplayName(
        { nameEn: "Finance", nameTranslations: { ar: "المالية" }, code: "FIN" },
        "ar"
      )
    ).toBe("المالية")
    expect(
      getOrgDisplayName(
        { nameEn: "Finance", nameTranslations: { ar: "المالية" }, code: "FIN" },
        "ar-EG"
      )
    ).toBe("المالية")
  })

  it("falls back to the English base when the locale has no entry", () => {
    expect(
      getOrgDisplayName(
        { nameEn: "Finance", nameTranslations: { ar: "المالية" }, code: "FIN" },
        "fr"
      )
    ).toBe("Finance")
  })

  it("treats the legacy Arabic column as the ar entry", () => {
    expect(
      getOrgDisplayName(
        { nameEn: "Finance", nameAr: "المالية", code: "FIN" },
        "ar"
      )
    ).toBe("المالية")
  })

  it("treats a blank translated value as absent", () => {
    expect(
      getOrgDisplayName(
        { nameEn: "Finance", nameTranslations: { ar: "   " }, code: "FIN" },
        "ar"
      )
    ).toBe("Finance")
  })
})

describe("getPositionDisplayName", () => {
  it("prefers the English title, then Arabic, then code", () => {
    expect(
      getPositionDisplayName({
        titleEn: "Accountant",
        titleAr: "محاسب",
        code: "ACC",
      })
    ).toBe("Accountant")
    expect(
      getPositionDisplayName({ titleEn: "", titleAr: "محاسب", code: "ACC" })
    ).toBe("محاسب")
  })
})

describe("computeVacancy", () => {
  it("passes the server-computed vacancy through", () => {
    expect(computeVacancy(3, false)).toEqual({ vacancy: 3, exceeded: false })
    expect(computeVacancy(0, false)).toEqual({ vacancy: 0, exceeded: false })
  })

  it("passes the server-computed exceeded flag through", () => {
    expect(computeVacancy(0, true)).toEqual({ vacancy: 0, exceeded: true })
  })

  it("keeps a null vacancy (nothing planned) as null", () => {
    expect(computeVacancy(null, false)).toEqual({
      vacancy: null,
      exceeded: false,
    })
  })
})

describe("describeSalaryBand", () => {
  const formatMoney = (minor: number) => `${minor}`

  it("locks the band without read_sensitive, even when values exist", () => {
    expect(
      describeSalaryBand({
        salaryBandMin: 100000,
        salaryBandMax: 200000,
        canReadSensitive: false,
        maskedLabel: "Hidden",
        emptyLabel: "—",
        formatMoney,
      })
    ).toEqual({ display: "Hidden", masked: true })
  })

  it("shows the band when readable, and the empty label when unset", () => {
    expect(
      describeSalaryBand({
        salaryBandMin: 100000,
        salaryBandMax: 200000,
        canReadSensitive: true,
        maskedLabel: "Hidden",
        emptyLabel: "—",
        formatMoney,
      })
    ).toEqual({ display: "100000 – 200000", masked: false })
    expect(
      describeSalaryBand({
        salaryBandMin: null,
        salaryBandMax: null,
        canReadSensitive: true,
        maskedLabel: "Hidden",
        emptyLabel: "—",
        formatMoney,
      })
    ).toEqual({ display: "—", masked: false })
  })

  it("treats a masked sentinel as hidden", () => {
    expect(isMaskedSentinel("••••••")).toBe(true)
    expect(isMaskedSentinel("100000")).toBe(false)
    expect(isMaskedSentinel(null)).toBe(false)
  })
})

describe("buildDepartmentTree", () => {
  it("nests children under parents and keeps roots first", () => {
    const tree = buildDepartmentTree([
      { id: "child", parentId: "root" },
      { id: "root", parentId: null },
      { id: "orphan", parentId: "missing" },
    ])
    expect(tree.map((node) => node.id)).toEqual(["root", "orphan"])
    expect(tree[0]?.children.map((node) => node.id)).toEqual(["child"])
  })

  it("treats a self-parent as a root instead of dropping the row", () => {
    const tree = buildDepartmentTree([{ id: "self", parentId: "self" }])
    expect(tree.map((node) => node.id)).toEqual(["self"])
  })
})
