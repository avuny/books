import { describe, expect, it } from "vitest"
import { PERMISSION_CATALOG } from "@avuny/contracts"
import {
  createSidebarPermissionMapper,
  sidebarOptionResources,
} from "./sidebar.permission-map.js"

describe("sidebar permission map", () => {
  it("every mapped option yields at least one key that exists in the derived catalog", () => {
    const valid = new Set(
      PERMISSION_CATALOG.flatMap((e) =>
        e.actions.map((a) => `${a}:${e.resource.replaceAll("_", "-")}`)
      )
    )
    const mapper = createSidebarPermissionMapper()
    for (const option of Object.keys(sidebarOptionResources)) {
      const keys = mapper.keysFor(option)
      expect(
        keys.some((k) => valid.has(k)),
        `${option} maps to ${keys.join(", ")}`
      ).toBe(true)
    }
  })
})
