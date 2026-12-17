import { describe, expect, it } from "vitest"
import {
  catalogFallbackMode,
  catalogModeIds,
  resolveOrganizationModeCatalog,
  retiredModeIds,
  type OrganizationModeCatalogApplication,
} from "./organization-mode-catalog.js"

const mode = (
  modeId: string,
  extra: Partial<{ isDefault: boolean; sortOrder: number; status: "active" | "retired" }> = {}
) => ({
  modeId,
  labelEn: modeId,
  labelAr: `ar:${modeId}`,
  isDefault: extra.isDefault ?? false,
  sortOrder: extra.sortOrder,
  status: extra.status,
})

const app = (
  applicationKey: string,
  modes: OrganizationModeCatalogApplication["modes"],
  extra: Partial<
    Pick<
      OrganizationModeCatalogApplication,
      "isPrimary" | "versionId" | "versionNumber" | "labelEn" | "labelAr"
    >
  > = {}
): OrganizationModeCatalogApplication => ({
  applicationKey,
  labelEn: extra.labelEn,
  labelAr: extra.labelAr,
  versionId: extra.versionId ?? `${applicationKey}-v1-id`,
  versionNumber: extra.versionNumber ?? 1,
  isPrimary: extra.isPrimary ?? false,
  modes,
})

describe("resolveOrganizationModeCatalog", () => {
  it("resolves one application, default mode first, carrying its application and version", () => {
    const catalog = resolveOrganizationModeCatalog([
      app("books", [mode("sales", { sortOrder: 1 }), mode("inventory", { sortOrder: 2 }), mode("pos", { isDefault: true, sortOrder: 3 })], {
        isPrimary: true,
        versionNumber: 4,
      }),
    ])
    expect(catalog.map((e) => e.modeId)).toEqual(["pos", "sales", "inventory"])
    expect(catalog.map((e) => e.order)).toEqual([1, 2, 3])
    expect(catalog[0]).toMatchObject({
      applicationKey: "books",
      versionId: "books-v1-id",
      versionNumber: 4,
      isPrimary: true,
      applicationOrder: 1,
      modeId: "pos",
      isDefault: true,
    })
    expect(catalogModeIds(catalog)).toEqual(["pos", "sales", "inventory"])
  })

  it("unions several applications, primary first then by key, and keeps one entry per mode id", () => {
    const catalog = resolveOrganizationModeCatalog([
      app("retail", [mode("crm")]),
      app("books", [mode("sales"), mode("inventory")], { isPrimary: true }),
      app("clinic", [mode("people"), mode("sales")]),
    ])
    expect(catalog.map((e) => e.applicationKey)).toEqual([
      "books",
      "books",
      "clinic",
      "retail",
    ])
    expect(catalog.map((e) => e.modeId)).toEqual(["sales", "inventory", "people", "crm"])
    expect(catalog.filter((e) => e.modeId === "sales")).toHaveLength(1)
    expect(catalog.map((e) => e.applicationOrder)).toEqual([1, 1, 2, 3])
    expect(catalog.map((e) => e.order)).toEqual([1, 2, 3, 4])
    expect(catalog.filter((e) => e.isPrimary).map((e) => e.applicationKey)).toEqual([
      "books",
      "books",
    ])
  })

  it("carries each application's own name so two modes with one label stay distinguishable", () => {
    // #735 item 9: two assigned applications can each offer a mode called "Workspaces"; the row
    // has to say which application it came from, and the name travels in both locales.
    const catalog = resolveOrganizationModeCatalog([
      app("core", [mode("workspaces", { isDefault: true })], {
        isPrimary: true,
        labelEn: "Core",
        labelAr: "الأساسية",
      }),
      app("inventory", [mode("stock")], { labelEn: "Inventory", labelAr: "المخزون" }),
    ])
    expect(catalog.map((entry) => entry.applicationLabelEn)).toEqual(["Core", "Inventory"])
    expect(catalog.map((entry) => entry.applicationLabelAr)).toEqual(["الأساسية", "المخزون"])
  })

  it("falls back to the primary application's default mode, and derives a primary when none is marked", () => {
    const marked = resolveOrganizationModeCatalog([
      app("zulu", [mode("crm", { isDefault: true })]),
      app("alpha", [mode("sales"), mode("inventory", { isDefault: true })], { isPrimary: true }),
    ])
    expect(catalogFallbackMode(marked)).toMatchObject({
      applicationKey: "alpha",
      modeId: "inventory",
      order: 1,
      isPrimary: true,
    })

    const derived = resolveOrganizationModeCatalog([
      app("zulu", [mode("crm", { isDefault: true })]),
      app("alpha", [mode("sales")]),
    ])
    expect(catalogFallbackMode(derived)).toMatchObject({
      applicationKey: "alpha",
      modeId: "sales",
      isPrimary: true,
    })
    expect(derived.filter((e) => e.isPrimary)).toHaveLength(1)
  })

  it("drops a retired mode and an application left with nothing to offer", () => {
    const catalog = resolveOrganizationModeCatalog([
      app("books", [mode("sales"), mode("pos", { status: "retired" })], { isPrimary: true }),
      app("clinic", [mode("people", { status: "retired" })]),
    ])
    expect(catalog.map((e) => e.modeId)).toEqual(["sales"])
    expect(catalog.map((e) => e.applicationKey)).toEqual(["books"])
  })

  it("reports the retired ids from the same rows without offering them", () => {
    const applications = [
      app("books", [mode("sales"), mode("pos", { status: "retired" })], {
        isPrimary: true,
      }),
      app("clinic", [mode("people", { status: "retired" })]),
    ]
    expect(resolveOrganizationModeCatalog(applications).map((e) => e.modeId)).toEqual([
      "sales",
    ])
    // Still nameable, so a stored grant on it survives the next role save (SPEC 4.2 rule 4).
    expect(retiredModeIds(applications)).toEqual(["people", "pos"])
    expect(retiredModeIds([])).toEqual([])
  })

  it("never falls back to POS while another mode exists (#622 slice 4)", () => {
    const catalog = resolveOrganizationModeCatalog([
      app("books", [mode("pos", { isDefault: true }), mode("sales")], { isPrimary: true }),
    ])
    expect(catalogFallbackMode(catalog)?.modeId).toBe("sales")
    const posOnly = resolveOrganizationModeCatalog([
      app("books", [mode("pos", { isDefault: true })], { isPrimary: true }),
    ])
    expect(catalogFallbackMode(posOnly)?.modeId).toBe("pos")
  })

  it("resolves an organization with no assignment to an empty catalog", () => {
    expect(resolveOrganizationModeCatalog([])).toEqual([])
    expect(catalogFallbackMode([])).toBeUndefined()
    expect(catalogModeIds([])).toEqual([])
  })

})
