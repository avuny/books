import { describe, expect, it } from "vitest"
import {
  parsePermissionKey,
  type PermissionKey,
  type PermissionSnapshot,
} from "@avuny/contracts"

import { deriveOnboardingAbilities } from "./onboarding-permissions.js"

/**
 * Build a snapshot from "action:resource" keys. parsePermissionKey turns
 * the hyphenated route key into the catalog-typed tokens (snake_case
 * resource) the snapshot stores, so the statements are a valid
 * PermissionSnapshot with no cast (recruitment precedent).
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

describe("deriveOnboardingAbilities", () => {
  it("derives every onboarding ability from the snapshot", () => {
    const abilities = deriveOnboardingAbilities(
      snapshot([
        "list:hr-checklist-template",
        "create:hr-checklist-instance",
        "update:hr-checklist-instance",
        "approve:hr-final-settlement",
        "read_sensitive:hr-final-settlement",
      ]),
    )
    expect(abilities.canListTemplates).toBe(true)
    expect(abilities.canCreateTemplate).toBe(false)
    expect(abilities.canCreateInstance).toBe(true)
    // Item actions, cancel and handovers all check update:hr-checklist-instance.
    expect(abilities.canCompleteItem).toBe(true)
    expect(abilities.canSkipItem).toBe(true)
    expect(abilities.canReopenItem).toBe(true)
    expect(abilities.canCancelInstance).toBe(true)
    expect(abilities.canCreateHandover).toBe(true)
    expect(abilities.canCompleteHandover).toBe(true)
    expect(abilities.canApproveSettlement).toBe(true)
    expect(abilities.canReadSensitiveSettlement).toBe(true)
    expect(abilities.canReadAllSettlements).toBe(false)
    expect(abilities.canUpdateSettlement).toBe(false)
  })

  it("denies everything on an empty snapshot", () => {
    const abilities = deriveOnboardingAbilities(snapshot([]))
    expect(Object.values(abilities).every((v) => v === false)).toBe(true)
  })
})
