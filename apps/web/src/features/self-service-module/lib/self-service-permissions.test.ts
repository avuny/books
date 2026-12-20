import { describe, expect, it } from "vitest"
import type { PermissionSnapshot } from "@avuny/contracts"

import { deriveSelfServiceAbilities } from "./self-service-permissions.js"

const allow = (
  resource: "hr_self" | "hr_leave_request" | "hr_attendance",
  action: "read" | "request_change" | "create" | "update",
): PermissionSnapshot["statements"][number] => ({
  effect: "allow",
  resource,
  action,
  resourceId: "*",
})

describe("deriveSelfServiceAbilities (#1431)", () => {
  it("shows the /me write actions to the shipped Employee shape: read + request_change, no create/update grants", () => {
    expect(
      deriveSelfServiceAbilities({
        isOwner: false,
        statements: [
          allow("hr_self", "read"),
          allow("hr_self", "request_change"),
        ],
      }),
    ).toEqual({
      canReadSelf: true,
      canRequestChange: true,
      canDecideChangeRequest: false,
      canCreateLeaveRequest: true,
      canClockIn: true,
      canClockOut: true,
      canReadSensitive: false,
    })
  })

  it("hides the /me write actions on read:hr-self alone (the offered action would 403)", () => {
    const abilities = deriveSelfServiceAbilities({
      isOwner: false,
      statements: [allow("hr_self", "read")],
    })
    expect(abilities.canReadSelf).toBe(true)
    expect(abilities.canCreateLeaveRequest).toBe(false)
    expect(abilities.canClockIn).toBe(false)
    expect(abilities.canClockOut).toBe(false)
  })

  it("does not offer /me writes on owning-module create/update grants without request_change:hr-self", () => {
    const abilities = deriveSelfServiceAbilities({
      isOwner: false,
      statements: [
        allow("hr_self", "read"),
        allow("hr_leave_request", "create"),
        allow("hr_attendance", "create"),
        allow("hr_attendance", "update"),
      ],
    })
    expect(abilities.canCreateLeaveRequest).toBe(false)
    expect(abilities.canClockIn).toBe(false)
    expect(abilities.canClockOut).toBe(false)
  })

  it("grants the write actions to the organization owner, read_sensitive excepted", () => {
    expect(
      deriveSelfServiceAbilities({ isOwner: true, statements: [] }),
    ).toEqual({
      canReadSelf: true,
      canRequestChange: true,
      canDecideChangeRequest: true,
      canCreateLeaveRequest: true,
      canClockIn: true,
      canClockOut: true,
      canReadSensitive: false,
    })
  })
})
