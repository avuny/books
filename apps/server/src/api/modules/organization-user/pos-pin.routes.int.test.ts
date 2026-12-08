import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import {
  ORG_USER_AUDIT_EVENTS,
  OrganizationUserErrorCode as Code,
  POS_PIN_MAX_FAILED_ATTEMPTS,
  type OrganizationUserOffsetListResponse,
  type PosPinStatusDto,
} from "@avuny/contracts"
import {
  organizationActivityLogs,
  organizationUserPosCredentials,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

describe("organization-user POS PIN routes (integration)", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  async function getOwnerMemberId(orgId: string, api: TestApp["anonymous"]) {
    const list = expectOk(
      await api.get<OrganizationUserOffsetListResponse>(
        `/organizations/${orgId}/members`
      ),
      200
    )
    expect(list.items.length).toBeGreaterThan(0)
    return list.items[0]!.id
  }

  it("rejects unauthenticated requests", async () => {
    const fakeOrg = "00000000-0000-4000-8000-000000000001"
    const fakeMember = "00000000-0000-4000-8000-000000000002"
    expectFailure(
      await t.anonymous.get(`/organizations/${fakeOrg}/members/me/pos-pin`),
      401
    )
    expectFailure(
      await t.anonymous.post(
        `/organizations/${fakeOrg}/members/me/pos-pin/enroll`,
        { json: { pin: "1234" } }
      ),
      401
    )
    expectFailure(
      await t.anonymous.put(
        `/organizations/${fakeOrg}/members/${fakeMember}/pos-pin/eligibility`,
        { json: { isPosPinEligible: true } }
      ),
      401
    )
  })

  it("enforces eligibility, enroll, change, reset-to-re-enroll, revoke, durable lockout, and secret redaction", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const orgId = org.id
    const memberId = await getOwnerMemberId(orgId, owner.api)

    // 1. Initial status: not eligible, not enrolled
    const initial = expectOk(
      await owner.api.get<PosPinStatusDto>(
        `/organizations/${orgId}/members/me/pos-pin`
      ),
      200
    )
    expect(initial).toMatchObject({
      orgId,
      memberId,
      isEligible: false,
      status: "not_enrolled",
      failedAttempts: 0,
    })

    // 2. Enroll while ineligible -> 403
    const ineligibleErr = expectFailure(
      await owner.api.post(
        `/organizations/${orgId}/members/me/pos-pin/enroll`,
        { json: { pin: "1234" } }
      ),
      403
    )
    expect(ineligibleErr.code).toBe(
      Code.ORGANIZATION_USER_POS_PIN_NOT_ELIGIBLE
    )

    // 3. Grant eligibility (independent of POS permissions)
    const eligible = expectOk(
      await owner.api.put<PosPinStatusDto>(
        `/organizations/${orgId}/members/${memberId}/pos-pin/eligibility`,
        { json: { isPosPinEligible: true } }
      ),
      200
    )
    expect(eligible.isEligible).toBe(true)

    // 4. Enroll PIN -> 200 active, no secret fields exposed
    const enrolled = expectOk(
      await owner.api.post<PosPinStatusDto>(
        `/organizations/${orgId}/members/me/pos-pin/enroll`,
        { json: { pin: "1234" } }
      ),
      200
    )
    expect(enrolled.status).toBe("active")
    expect(JSON.stringify(enrolled)).not.toContain("1234")
    expect("pinHash" in enrolled).toBe(false)
    expect("pinSalt" in enrolled).toBe(false)

    // Verify DB row has non-null hash & salt different from raw PIN
    const [dbRow] = await db
      .select()
      .from(organizationUserPosCredentials)
      .where(
        and(
          eq(organizationUserPosCredentials.orgId, orgId),
          eq(organizationUserPosCredentials.orgUserId, memberId)
        )
      )
    expect(dbRow).toBeTruthy()
    expect(dbRow!.pinHash).toBeTruthy()
    expect(dbRow!.pinSalt).toBeTruthy()
    expect(dbRow!.pinHash).not.toContain("1234")

    // 5. Duplicate enroll -> 409
    const dupErr = expectFailure(
      await owner.api.post(
        `/organizations/${orgId}/members/me/pos-pin/enroll`,
        { json: { pin: "5678" } }
      ),
      409
    )
    expect(dupErr.code).toBe(
      Code.ORGANIZATION_USER_POS_PIN_ALREADY_ENROLLED
    )

    // 6. Change PIN with wrong currentPin -> 401 and increments failedAttempts
    const wrongChange = expectFailure(
      await owner.api.post(
        `/organizations/${orgId}/members/me/pos-pin/change`,
        { json: { currentPin: "9999", newPin: "5678" } }
      ),
      401
    )
    expect(wrongChange.code).toBe(Code.ORGANIZATION_USER_POS_PIN_INVALID)

    // 7. Change PIN with correct currentPin -> 200 and clears failedAttempts
    const changed = expectOk(
      await owner.api.post<PosPinStatusDto>(
        `/organizations/${orgId}/members/me/pos-pin/change`,
        { json: { currentPin: "1234", newPin: "5678" } }
      ),
      200
    )
    expect(changed.status).toBe("active")
    expect(changed.failedAttempts).toBe(0)

    // 8. Admin reset -> reset_required, hash cleared, member can re-enroll
    const reset = expectOk(
      await owner.api.post<PosPinStatusDto>(
        `/organizations/${orgId}/members/${memberId}/pos-pin/reset`
      ),
      200
    )
    expect(reset.status).toBe("reset_required")

    const reEnrolled = expectOk(
      await owner.api.post<PosPinStatusDto>(
        `/organizations/${orgId}/members/me/pos-pin/enroll`,
        { json: { pin: "2468" } }
      ),
      200
    )
    expect(reEnrolled.status).toBe("active")

    // 9. Durable lockout after 5 failed attempts
    for (let i = 0; i < POS_PIN_MAX_FAILED_ATTEMPTS - 1; i++) {
      expectFailure(
        await owner.api.post(
          `/organizations/${orgId}/members/me/pos-pin/change`,
          { json: { currentPin: "0000", newPin: "1357" } }
        ),
        401
      )
    }
    const fifthFail = expectFailure(
      await owner.api.post(
        `/organizations/${orgId}/members/me/pos-pin/change`,
        { json: { currentPin: "0000", newPin: "1357" } }
      ),
      423
    )
    expect(fifthFail.code).toBe(Code.ORGANIZATION_USER_POS_PIN_LOCKED)

    // Even valid currentPin is locked now
    expectFailure(
      await owner.api.post(
        `/organizations/${orgId}/members/me/pos-pin/change`,
        { json: { currentPin: "2468", newPin: "1357" } }
      ),
      423
    )

    // 10. Admin revoke -> revoked, hash cleared
    const revoked = expectOk(
      await owner.api.post<PosPinStatusDto>(
        `/organizations/${orgId}/members/${memberId}/pos-pin/revoke`
      ),
      200
    )
    expect(revoked.status).toBe("revoked")

    // 11. Audit logs recorded without secrets
    const logs = await db
      .select()
      .from(organizationActivityLogs)
      .where(eq(organizationActivityLogs.orgId, orgId))
    const actions = logs.map((l) => l.action)
    expect(actions).toContain(ORG_USER_AUDIT_EVENTS.POS_PIN_ELIGIBILITY_CHANGED)
    expect(actions).toContain(ORG_USER_AUDIT_EVENTS.POS_PIN_ENROLLED)
    expect(actions).toContain(ORG_USER_AUDIT_EVENTS.POS_PIN_CHANGED)
    expect(actions).toContain(ORG_USER_AUDIT_EVENTS.POS_PIN_RESET)
    expect(actions).toContain(ORG_USER_AUDIT_EVENTS.POS_PIN_REVOKED)
    expect(actions).toContain(ORG_USER_AUDIT_EVENTS.POS_PIN_VERIFICATION_FAILED)
    expect(actions).toContain(ORG_USER_AUDIT_EVENTS.POS_PIN_LOCKED)

    const logsSerialized = JSON.stringify(logs)
    expect(logsSerialized).not.toContain("1234")
    expect(logsSerialized).not.toContain("5678")
    expect(logsSerialized).not.toContain("2468")
    expect(logsSerialized).not.toContain(dbRow!.pinHash!)
    expect(logsSerialized).not.toContain(dbRow!.pinSalt!)
  })

  it("enforces cross-org tenant isolation and composite FK integrity", async () => {
    const orgA = await createUserWithOrganization(t.app)
    const orgB = await createUserWithOrganization(t.app)
    const memberB = await getOwnerMemberId(orgB.org.id, orgB.owner.api)

    // Org A owner cannot touch Org B's member
    expectFailure(
      await orgA.owner.api.get(
        `/organizations/${orgA.org.id}/members/${memberB}/pos-pin`
      ),
      404
    )
    expectFailure(
      await orgA.owner.api.put(
        `/organizations/${orgA.org.id}/members/${memberB}/pos-pin/eligibility`,
        { json: { isPosPinEligible: true } }
      ),
      404
    )
    expectFailure(
      await orgA.owner.api.get(
        `/organizations/${orgB.org.id}/members/${memberB}/pos-pin`
      ),
      403
    )

    // Composite FK rejects inserting a credential with orgA.id + memberB
    await expect(
      db.insert(organizationUserPosCredentials).values({
        orgId: orgA.org.id,
        orgUserId: memberB,
        status: "not_enrolled",
      })
    ).rejects.toThrow()
  })
})
