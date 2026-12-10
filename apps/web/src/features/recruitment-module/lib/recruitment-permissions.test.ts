import { describe, expect, it } from "vitest"

import { deriveRecruitmentAbilities } from "./recruitment-permissions.js"

function snapshot(actions: string[]) {
  return {
    isOwner: false,
    statements: actions.map((a) => {
      const [action, resource] = a.split(":")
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
