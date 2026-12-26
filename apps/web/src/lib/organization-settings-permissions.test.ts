import { describe, expect, it } from "vitest"

import {
  canUpdateOrganizationSettings,
  toPermissionSnapshot,
} from "./organization-settings-permissions"

const allow = (resource: string, action: string) => ({
  effect: "allow" as const,
  resource,
  action,
  resourceId: "*",
})

describe("canUpdateOrganizationSettings", () => {
  it("is false for a read-only Viewer, whose snapshot carries reads and no write verb", () => {
    // The shape QA recorded on the issue: 52 read statements, no write verb.
    expect(
      canUpdateOrganizationSettings(
        toPermissionSnapshot({
          isOwner: false,
          statements: [
            allow("organization", "read"),
            allow("organization-module", "read"),
            allow("organization-feature", "read"),
          ],
        })
      )
    ).toBe(false)
  })

  it("is true when the caller holds update:organization, which is what both write routes require", () => {
    expect(
      canUpdateOrganizationSettings(
        toPermissionSnapshot({
          isOwner: false,
          statements: [
            allow("organization", "read"),
            allow("organization", "update"),
          ],
        })
      )
    ).toBe(true)
  })

  it("is false when an update statement is scoped to another resource, not to the organization", () => {
    expect(
      canUpdateOrganizationSettings(
        toPermissionSnapshot({
          isOwner: false,
          statements: [allow("organization-user", "update")],
        })
      )
    ).toBe(false)
  })

  it("does not read a deny as an allow", () => {
    expect(
      canUpdateOrganizationSettings(
        toPermissionSnapshot({
          isOwner: false,
          statements: [
            {
              effect: "deny",
              resource: "organization",
              action: "update",
              resourceId: "*",
            },
          ],
        })
      )
    ).toBe(false)
  })

  it("treats an empty or missing snapshot as no rights, never as permission", () => {
    expect(canUpdateOrganizationSettings(toPermissionSnapshot({}))).toBe(false)
    expect(
      canUpdateOrganizationSettings(
        toPermissionSnapshot({ isOwner: false, statements: [] })
      )
    ).toBe(false)
  })
})
