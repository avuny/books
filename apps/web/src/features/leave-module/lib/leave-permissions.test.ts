import { describe, expect, it } from "vitest"
import type { PermissionSnapshot } from "@avuny/contracts"

import { deriveLeaveAbilities } from "./leave-permissions"

const none: PermissionSnapshot = { isOwner: false, statements: [] }

describe("deriveLeaveAbilities", () => {
  it("grants everything except read_sensitive to the organization owner", () => {
    // Leave has no `read_sensitive` key in NAV.md, so even the owner
    // gets `canReadSensitive: false` — leave DTOs carry no sensitive
    // fields to mask.
    expect(deriveLeaveAbilities({ isOwner: true, statements: [] })).toEqual({
      canListRequests: true,
      canCreateRequest: true,
      canReadRequest: true,
      canUpdateRequest: true,
      canApproveRequest: true,
      canReadAllRequests: true,
      canListTypes: true,
      canCreateType: true,
      canReadType: true,
      canUpdateType: true,
      canDeleteType: true,
      canAdjustLedger: true,
      canReadSensitive: false,
    })
  })

  it("grants nothing with no statements", () => {
    expect(deriveLeaveAbilities(none)).toEqual({
      canListRequests: false,
      canCreateRequest: false,
      canReadRequest: false,
      canUpdateRequest: false,
      canApproveRequest: false,
      canReadAllRequests: false,
      canListTypes: false,
      canCreateType: false,
      canReadType: false,
      canUpdateType: false,
      canDeleteType: false,
      canAdjustLedger: false,
      canReadSensitive: false,
    })
  })

  it("grants only the listed actions (approver: list + approve)", () => {
    expect(
      deriveLeaveAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "hr_leave_request",
            action: "list",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "hr_leave_request",
            action: "approve",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "hr_leave_type",
            action: "list",
            resourceId: "*",
          },
        ],
      }),
    ).toEqual({
      canListRequests: true,
      canCreateRequest: false,
      canReadRequest: false,
      canUpdateRequest: false,
      canApproveRequest: true,
      canReadAllRequests: false,
      canListTypes: true,
      canCreateType: false,
      canReadType: false,
      canUpdateType: false,
      canDeleteType: false,
      canAdjustLedger: false,
      canReadSensitive: false,
    })
  })

  it("lets a deny beat an allow", () => {
    expect(
      deriveLeaveAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "hr_leave_request",
            action: "approve",
            resourceId: "*",
          },
          {
            effect: "deny",
            resource: "hr_leave_request",
            action: "approve",
            resourceId: "*",
          },
        ],
      }).canApproveRequest,
    ).toBe(false)
  })
})
