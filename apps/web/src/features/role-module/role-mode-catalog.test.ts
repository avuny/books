import { describe, expect, it } from "vitest"

import type { RoleModeCatalogResponse } from "@avuny/contracts"

import { roleModeCatalogUrl } from "./lib/mode-catalog-url"
import { normalizeModeCatalog } from "./lib/mode-catalog"

const mode = (
  id: string,
  order: number,
  extra: Partial<RoleModeCatalogResponse["modes"][number]> = {}
) => ({
  id,
  label: { en: id, ar: id },
  isDefault: false,
  applicationKey: "core",
  versionNumber: 3,
  order,
  ...extra,
})

const response = (
  over: Partial<RoleModeCatalogResponse> = {}
): RoleModeCatalogResponse => ({
  resources: [],
  modes: [mode("b", 2), mode("a", 1)],
  retiredModeIds: [],
  modeSource: "catalog",
  ...over,
})

describe("role mode catalog normalizer (#735 step b)", () => {
  it("sorts modes by the catalog's own order, not by id", () => {
    const out = normalizeModeCatalog(response())
    expect(out.modes.map((m) => m.id)).toEqual(["a", "b"])
  })

  it("marks a retired id instead of dropping it", () => {
    const out = normalizeModeCatalog(response({ retiredModeIds: ["a"] }))
    expect(out.modes.map((m) => m.id)).toEqual(["a", "b"])
    expect(out.modes.find((m) => m.id === "a")?.retired).toBe(true)
    expect(out.modes.find((m) => m.id === "b")?.retired).toBe(false)
  })

  it("keeps an empty catalog and a fallback distinguishable", () => {
    const empty = normalizeModeCatalog(response({ modes: [] }))
    const fallback = normalizeModeCatalog(response({ modeSource: "fallback" }))
    expect(empty.modes).toEqual([])
    expect(empty.modeSource).toBe("catalog")
    expect(fallback.modeSource).toBe("fallback")
  })

  it("carries the application and version that put the mode in front of a reviewer", () => {
    const out = normalizeModeCatalog(
      response({ modes: [mode("a", 1, { applicationKey: "inventory", versionNumber: null })] })
    )
    expect(out.modes[0]).toMatchObject({
      applicationKey: "inventory",
      versionNumber: null,
    })
  })
})

describe("roleModeCatalogUrl", () => {
  it("reaches the roles mount under the API prefix the client actually uses", () => {
    // The mutator's base URL is the host root, and every generated path starts with /api. Dropping
    // either segment answers 404 and the editor then shows an empty catalog.
    expect(roleModeCatalogUrl("3f1c2b9e-0000-4000-8000-000000000001")).toBe(
      "/api/roles/organizations/3f1c2b9e-0000-4000-8000-000000000001/roles/permissions/mode-catalog"
    )
  })
})
