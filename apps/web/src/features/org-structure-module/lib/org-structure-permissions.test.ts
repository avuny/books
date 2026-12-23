import { describe, expect, it } from "vitest"
import type { PermissionSnapshot } from "@avuny/contracts"

import {
  deriveBranchAbilities,
  deriveDepartmentAbilities,
  deriveGradeAbilities,
  derivePositionAbilities,
} from "./org-structure-permissions"

const none: PermissionSnapshot = { isOwner: false, statements: [] }

describe("deriveDepartmentAbilities", () => {
  it("grants everything to the organization owner", () => {
    expect(
      deriveDepartmentAbilities({ isOwner: true, statements: [] })
    ).toEqual({
      canList: true,
      canCreate: true,
      canRead: true,
      canUpdate: true,
      canDelete: true,
      canReadSensitive: true,
    })
  })

  it("grants nothing with no statements", () => {
    expect(deriveDepartmentAbilities(none)).toEqual({
      canList: false,
      canCreate: false,
      canRead: false,
      canUpdate: false,
      canDelete: false,
      canReadSensitive: false,
    })
  })

  it("grants only the listed actions, per resource", () => {
    expect(
      deriveDepartmentAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "hr_department",
            action: "list",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "hr_department",
            action: "read",
            resourceId: "*",
          },
          // A position grant must not leak into departments.
          {
            effect: "allow",
            resource: "hr_position",
            action: "create",
            resourceId: "*",
          },
        ],
      })
    ).toEqual({
      canList: true,
      canCreate: false,
      canRead: true,
      canUpdate: false,
      canDelete: false,
      canReadSensitive: false,
    })
    expect(
      derivePositionAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "hr_position",
            action: "create",
            resourceId: "*",
          },
        ],
      }).canCreate
    ).toBe(true)
  })

  it("lets a deny beat an allow", () => {
    expect(
      deriveBranchAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "hr_branch",
            action: "delete",
            resourceId: "*",
          },
          {
            effect: "deny",
            resource: "hr_branch",
            action: "delete",
            resourceId: "*",
          },
        ],
      }).canDelete
    ).toBe(false)
  })

  it("grants read_sensitive only where it is listed (grades)", () => {
    expect(
      deriveGradeAbilities({
        isOwner: false,
        statements: [
          {
            effect: "allow",
            resource: "hr_grade",
            action: "read",
            resourceId: "*",
          },
          {
            effect: "allow",
            resource: "hr_grade",
            action: "read_sensitive",
            resourceId: "*",
          },
        ],
      })
    ).toEqual({
      canList: false,
      canCreate: false,
      canRead: true,
      canUpdate: false,
      canDelete: false,
      canReadSensitive: true,
    })
  })
})
