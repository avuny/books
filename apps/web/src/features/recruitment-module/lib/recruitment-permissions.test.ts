import { describe, expect, it } from "vitest"
import {
  parsePermissionKey,
  type PermissionKey,
  type PermissionSnapshot,
} from "@avuny/contracts"

import { deriveRecruitmentAbilities } from "./recruitment-permissions.js"

/**
 * Build a snapshot from "action:resource" keys. parsePermissionKey turns
 * the hyphenated route key into the catalog-typed tokens (snake_case
 * resource) the snapshot stores, so the statements are a valid
 * PermissionSnapshot with no cast (leave precedent writes the same
 * snake_case literals inline).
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

describe("deriveRecruitmentAbilities", () => {
  it("derives every recruitment ability from the snapshot", () => {
    const abilities = deriveRecruitmentAbilities(
      snapshot([
        "list:hr-job-opening",
        "create:hr-applicant",
        "hire:hr-application",
        "approve:hr-offer",
        "read_sensitive:hr-offer",
      ]),
    )
    expect(abilities.canListOpenings).toBe(true)
    expect(abilities.canCreateOpening).toBe(false)
    expect(abilities.canCreateApplicant).toBe(true)
    expect(abilities.canHireApplication).toBe(true)
    expect(abilities.canApproveOffer).toBe(true)
    expect(abilities.canReadSensitiveOffer).toBe(true)
    expect(abilities.canReadAllOffers).toBe(false)
  })

  it("denies everything on an empty snapshot", () => {
    const abilities = deriveRecruitmentAbilities(snapshot([]))
    expect(Object.values(abilities).every((v) => v === false)).toBe(true)
  })
})
