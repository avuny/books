import { describe, expect, it } from "vitest"

import {
  allowedOrgStatusOptions,
  allowedOrgStructureActions,
} from "./org-structure-transitions"

describe("allowedOrgStructureActions", () => {
  it("offers suspend + edit + delete for ACTIVE", () => {
    expect(allowedOrgStructureActions("ACTIVE")).toEqual({
      canActivate: false,
      canSuspend: true,
      canEdit: true,
      canDelete: true,
    })
  })

  it("offers activate + edit + delete for INACTIVE", () => {
    expect(allowedOrgStructureActions("INACTIVE")).toEqual({
      canActivate: true,
      canSuspend: false,
      canEdit: true,
      canDelete: true,
    })
  })

  it("offers both statuses in the update form", () => {
    expect(allowedOrgStatusOptions("ACTIVE")).toEqual(["ACTIVE", "INACTIVE"])
    expect(allowedOrgStatusOptions("INACTIVE")).toEqual([
      "ACTIVE",
      "INACTIVE",
    ])
  })
})
