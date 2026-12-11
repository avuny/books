
import { describe, expect, it } from "vitest"
import {
  parsePermissionKey,
  type PermissionKey,
  type PermissionSnapshot,
} from "@avuny/contracts"

import { deriveTrainingAbilities } from "./training-permissions.js"

/**
 * Build a snapshot from "action:resource" keys. parsePermissionKey turns
 * the hyphenated route key into the catalog-typed tokens (snake_case
 * resource) the snapshot stores, so the statements are a valid
 * PermissionSnapshot with no cast (recruitment/onboarding precedent).
 */
function snapshot(keys: readonly PermissionKey[]): PermissionSnapshot {
  return {
    isOwner: false,
    statements: keys.map((key) => {
      const { action, resource } = parsePermissionKey(key)
      return { effect: "allow" as const, resource, action, resourceId: "*" }
    }),
  }
}

describe("deriveTrainingAbilities", () => {
  it("derives every training ability from the snapshot", () => {
    const abilities = deriveTrainingAbilities(
      snapshot([
        "list:hr-course",
        "create:hr-training-session",
        "update:hr-enrollment",
        "list:hr-certification",
        "update:hr-certification",
      ]),
    )
    expect(abilities.canListCourses).toBe(true)
    expect(abilities.canCreateCourse).toBe(false)
    expect(abilities.canCreateSession).toBe(true)
    expect(abilities.canListSessions).toBe(false)
    expect(abilities.canUpdateEnrollment).toBe(true)
    expect(abilities.canDeleteEnrollment).toBe(false)
    expect(abilities.canListCertifications).toBe(true)
    expect(abilities.canDeleteCertification).toBe(false)
    // Mandatory gaps need both list keys (D-TRN-9).
    expect(abilities.canListMandatoryGaps).toBe(true)
    // Reminders list under list:hr-certification; the manual run
    // under update:hr-certification (D-TRN-11).
    expect(abilities.canListReminders).toBe(true)
    expect(abilities.canRunReminders).toBe(true)
  })

  it("mandatory gaps stay hidden with only one of the two list keys", () => {
    expect(
      deriveTrainingAbilities(snapshot(["list:hr-course"]))
        .canListMandatoryGaps,
    ).toBe(false)
    expect(
      deriveTrainingAbilities(snapshot(["list:hr-certification"]))
        .canListMandatoryGaps,
    ).toBe(false)
  })

  it("denies everything on an empty snapshot", () => {
    const abilities = deriveTrainingAbilities(snapshot([]))
    expect(Object.values(abilities).every((v) => v === false)).toBe(true)
  })
})
