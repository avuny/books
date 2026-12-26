import { describe, expect, it } from "vitest"

import type { RoleModeCatalogResponse } from "@avuny/contracts"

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
      response({
        modes: [
          mode("a", 1, { applicationKey: "inventory", versionNumber: null }),
        ],
      })
    )
    expect(out.modes[0]).toMatchObject({
      applicationKey: "inventory",
      versionNumber: null,
    })
  })
})

describe("normalizeModeCatalog on a payload it cannot read", () => {
  it("says the read failed instead of throwing when the envelope arrives as the payload", () => {
    // The server answers { success, data }; reading that as the payload made `[...input.modes]`
    // throw inside render, which took the whole dialog down in capture round 5.
    const envelope = {
      success: true,
      data: { modes: [], retiredModeIds: [], modeSource: "catalog" },
    }
    expect(
      normalizeModeCatalog(envelope as unknown as RoleModeCatalogResponse)
    ).toEqual({
      modeSource: "fallback",
      modes: [],
    })
  })

  it("does the same for an empty body", () => {
    expect(
      normalizeModeCatalog(undefined as unknown as RoleModeCatalogResponse)
    ).toEqual({ modeSource: "fallback", modes: [] })
  })
})
