import { describe, expect, it } from "vitest"

import {
  allowedEmployeeActions,
  allowedStatusOptions,
} from "./employee-transitions"

describe("allowedEmployeeActions", () => {
  it("offers activate, edit and delete for a DRAFT employee", () => {
    expect(allowedEmployeeActions("DRAFT")).toEqual({
      canActivate: true,
      canSuspend: false,
      canTerminate: false,
      canEdit: true,
      canDelete: true,
    })
  })

  it("offers suspend, terminate and edit for an ACTIVE employee", () => {
    expect(allowedEmployeeActions("ACTIVE")).toEqual({
      canActivate: false,
      canSuspend: true,
      canTerminate: true,
      canEdit: true,
      canDelete: false,
    })
  })

  it("offers activate, terminate and edit for a SUSPENDED employee", () => {
    expect(allowedEmployeeActions("SUSPENDED")).toEqual({
      canActivate: true,
      canSuspend: false,
      canTerminate: true,
      canEdit: true,
      canDelete: false,
    })
  })

  it("offers only edit for an ON_LEAVE employee (leave module owns the status)", () => {
    expect(allowedEmployeeActions("ON_LEAVE")).toEqual({
      canActivate: false,
      canSuspend: false,
      canTerminate: false,
      canEdit: true,
      canDelete: false,
    })
  })

  it("offers nothing for a TERMINATED employee (terminal)", () => {
    expect(allowedEmployeeActions("TERMINATED")).toEqual({
      canActivate: false,
      canSuspend: false,
      canTerminate: false,
      canEdit: false,
      canDelete: false,
    })
  })
})

describe("allowedStatusOptions", () => {
  it("offers only ACTIVE for a DRAFT employee", () => {
    expect(allowedStatusOptions("DRAFT")).toEqual(["ACTIVE"])
  })

  it("offers ACTIVE and SUSPENDED for ACTIVE and SUSPENDED employees", () => {
    expect(allowedStatusOptions("ACTIVE")).toEqual(["ACTIVE", "SUSPENDED"])
    expect(allowedStatusOptions("SUSPENDED")).toEqual(["ACTIVE", "SUSPENDED"])
  })

  it("offers nothing for ON_LEAVE and TERMINATED employees", () => {
    expect(allowedStatusOptions("ON_LEAVE")).toEqual([])
    expect(allowedStatusOptions("TERMINATED")).toEqual([])
  })
})
