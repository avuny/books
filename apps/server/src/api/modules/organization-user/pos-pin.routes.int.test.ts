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
        `/organization-users/organizations/${orgId}/members`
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
      await t.anonymous.get(`/organization-users/organizations/${fakeOrg}/members/me/pos-pin`),
      401
    )
    expectFailure(
      await t.anonymous.post(
        `/organization-users/organizations/${fakeOrg}/members/me/pos-pin/enroll`,
        { json: { pin: "1234" } }
      ),
      401
    )
    expectFailure(
      await t.anonymous.put(
        `/organization-users/organizations/${fakeOrg}/members/${fakeMember}/pos-pin/eligibility`,
        { json: { isPosPinEligible: true } }
      ),
      401
    )
  })

  // The mount is the thing that broke: every path above answered 404 for two days because the
  // module is mounted at /organization-users and the test asked for /organizations. This asserts
  // the mount itself, so a route that moves again fails here by name instead of 404ing through a
  // whole journey.
  it("serves every POS PIN route under the /organization-users mount", async () => {
    const orgId = "00000000-0000-4000-8000-000000000001"
    const memberId = "00000000-0000-4000-8000-000000000002"
    const paths: [string, "get" | "post" | "put"][] = [
      [`/organization-users/organizations/${orgId}/members/me/pos-pin`, "get"],
      [`/organization-users/organizations/${orgId}/members/me/pos-pin/enroll`, "post"],
      [`/organization-users/organizations/${orgId}/members/me/pos-pin/change`, "post"],
      [`/organization-users/organizations/${orgId}/members/${memberId}/pos-pin`, "get"],
      [`/organization-users/organizations/${orgId}/members/${memberId}/pos-pin/eligibility`, "put"],
      [`/organization-users/organizations/${orgId}/members/${memberId}/pos-pin/reset`, "post"],
      [`/organization-users/organizations/${orgId}/members/${memberId}/pos-pin/revoke`, "post"],
    ]

    for (const [path, method] of paths) {
      // Unauthenticated, so the answer is 401 when the route exists and 404 when it does not.
      // GET must not carry a body; the answer is 401 either way.
      const res = await t.anonymous.request(
        method.toUpperCase(),
        path,
        method === "get" ? {} : { json: {} }
      )
      expect(res.status, `${method.toUpperCase()} ${path} is not mounted`).toBe(401)
    }
  })

  it("enforces eligibility, enroll, change, reset-to-re-enroll, revoke, durable lockout, and secret redaction", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const orgId = org.id
    const memberId = await getOwnerMemberId(orgId, owner.api)

    // 1. Initial status: not eligible, not enrolled
    const initial = expectOk(
      await owner.api.get<PosPinStatusDto>(
        `/organization-users/organizations/${orgId}/members/me/pos-pin`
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
        `/organization-users/organizations/${orgId}/members/me/pos-pin/enroll`,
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
        `/organization-users/organizations/${orgId}/members/${memberId}/pos-pin/eligibility`,
        { json: { isPosPinEligible: true } }
      ),
      200
    )
    expect(eligible.isEligible).toBe(true)

    // 4. Enroll PIN -> 200 active, no secret fields exposed
    const enrolled = expectOk(
      await owner.api.post<PosPinStatusDto>(
        `/organization-users/organizations/${orgId}/members/me/pos-pin/enroll`,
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
        `/organization-users/organizations/${orgId}/members/me/pos-pin/enroll`,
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
        `/organization-users/organizations/${orgId}/members/me/pos-pin/change`,
        { json: { currentPin: "9999", newPin: "5678" } }
      ),
      401
    )
    expect(wrongChange.code).toBe(Code.ORGANIZATION_USER_POS_PIN_INVALID)

    // 7. Change PIN with correct currentPin -> 200 and clears failedAttempts
    const changed = expectOk(
      await owner.api.post<PosPinStatusDto>(
        `/organization-users/organizations/${orgId}/members/me/pos-pin/change`,
        { json: { currentPin: "1234", newPin: "5678" } }
      ),
      200
    )
    expect(changed.status).toBe("active")
    expect(changed.failedAttempts).toBe(0)

    // 8. Admin reset -> reset_required, hash cleared, member can re-enroll
    const reset = expectOk(
      await owner.api.post<PosPinStatusDto>(
        `/organization-users/organizations/${orgId}/members/${memberId}/pos-pin/reset`
      ),
      200
    )
    expect(reset.status).toBe("reset_required")
    // A reset is not a revoke: the member keeps the eligibility and may enroll again.
    expect(reset.isEligible).toBe(true)

    const reEnrolled = expectOk(
      await owner.api.post<PosPinStatusDto>(
        `/organization-users/organizations/${orgId}/members/me/pos-pin/enroll`,
        { json: { pin: "2468" } }
      ),
      200
    )
    expect(reEnrolled.status).toBe("active")

    // 9. Durable lockout after 5 failed attempts
    for (let i = 0; i < POS_PIN_MAX_FAILED_ATTEMPTS - 1; i++) {
      expectFailure(
        await owner.api.post(
          `/organization-users/organizations/${orgId}/members/me/pos-pin/change`,
          { json: { currentPin: "0000", newPin: "1357" } }
        ),
        401
      )
    }
    const fifthFail = expectFailure(
      await owner.api.post(
        `/organization-users/organizations/${orgId}/members/me/pos-pin/change`,
        { json: { currentPin: "0000", newPin: "1357" } }
      ),
      423
    )
    expect(fifthFail.code).toBe(Code.ORGANIZATION_USER_POS_PIN_LOCKED)

    // Even valid currentPin is locked now
    expectFailure(
      await owner.api.post(
        `/organization-users/organizations/${orgId}/members/me/pos-pin/change`,
        { json: { currentPin: "2468", newPin: "1357" } }
      ),
      423
    )

    // 10. Admin revoke -> revoked, hash cleared
    const revoked = expectOk(
      await owner.api.post<PosPinStatusDto>(
        `/organization-users/organizations/${orgId}/members/${memberId}/pos-pin/revoke`
      ),
      200
    )
    expect(revoked.status).toBe("revoked")
    // #708 review ask: revoking takes the eligibility with it, so re-enrolling needs a fresh
    // grant from an administrator rather than the member's own next call.
    expect(revoked.isEligible).toBe(false)
    const afterRevoke = expectFailure(
      await owner.api.post(
        `/organization-users/organizations/${orgId}/members/me/pos-pin/enroll`,
        { json: { pin: "2468" } }
      ),
      403
    )
    expect(afterRevoke.code).toBe(Code.ORGANIZATION_USER_POS_PIN_NOT_ELIGIBLE)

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

    // #1563: the PIN literals are valid hex quads, so substring-matching them against the
    // whole serialized audit page flakes whenever a random UUID (row id, actor/resource id,
    // or the memberId inside metadata) happens to contain one. Assert instead on the parts
    // of a row that could carry a secret — action, resource and metadata — with UUID-shaped
    // values (ids, never secrets) blanked out. The hash/salt checks stay on the full page:
    // those strings are long and high-entropy, so no UUID can contain them by chance.
    const UUID_VALUE =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const blankIds = (value: unknown): unknown => {
      if (typeof value === "string")
        return UUID_VALUE.test(value) ? "<id>" : value
      if (Array.isArray(value)) return value.map(blankIds)
      if (value !== null && typeof value === "object")
        return Object.fromEntries(
          Object.entries(value).map(([key, entry]) => [key, blankIds(entry)])
        )
      return value
    }
    const secretBearingContent = (rows: typeof logs) =>
      JSON.stringify(
        rows.map((row) => ({
          action: row.action,
          resource: row.resource,
          metadata: blankIds(row.metadata),
        }))
      )

    const auditable = secretBearingContent(logs)
    expect(auditable).not.toContain("1234")
    expect(auditable).not.toContain("5678")
    expect(auditable).not.toContain("2468")

    // Regression for the observed flake (PR #1551, run 49405076587): this audit row id
    // contains "5678". The old whole-page assertion fails on it; the scoped one must not,
    // even when the same id also rides inside metadata as memberId.
    const offendingId = "233a5678-bd81-4f67-8689-d7fd62d41a64"
    const poisoned = logs.map((row) => ({
      ...row,
      id: offendingId,
      metadata: { ...row.metadata, memberId: offendingId },
    }))
    expect(JSON.stringify(poisoned)).toContain("5678")
    expect(secretBearingContent(poisoned)).not.toContain("5678")

    const logsSerialized = JSON.stringify(logs)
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
        `/organization-users/organizations/${orgA.org.id}/members/${memberB}/pos-pin`
      ),
      404
    )
    expectFailure(
      await orgA.owner.api.put(
        `/organization-users/organizations/${orgA.org.id}/members/${memberB}/pos-pin/eligibility`,
        { json: { isPosPinEligible: true } }
      ),
      404
    )
    expectFailure(
      await orgA.owner.api.get(
        `/organization-users/organizations/${orgB.org.id}/members/${memberB}/pos-pin`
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

  // #708 review ask: a rotated POS_PIN_PEPPER must report itself. The hash was produced by a key
  // this server no longer holds, so verification cannot succeed; reporting it as a wrong PIN would
  // burn the member's attempts and hide the operator's mistake.
  it("reports a rotated pepper instead of counting it as a wrong PIN", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const orgId = org.id
    const memberId = await getOwnerMemberId(orgId, owner.api)

    expectOk(
      await owner.api.put(
        `/organization-users/organizations/${orgId}/members/${memberId}/pos-pin/eligibility`,
        { json: { isPosPinEligible: true } }
      ),
      200
    )
    expectOk(
      await owner.api.post(
        `/organization-users/organizations/${orgId}/members/me/pos-pin/enroll`,
        { json: { pin: "1234" } }
      ),
      200
    )

    const [before] = await db
      .select()
      .from(organizationUserPosCredentials)
      .where(eq(organizationUserPosCredentials.orgUserId, memberId))
    expect(before!.pinPepperVersion).toBe(1)

    // Simulate an operator rotating POS_PIN_PEPPER and bumping POS_PIN_PEPPER_VERSION.
    await db
      .update(organizationUserPosCredentials)
      .set({ pinPepperVersion: 2 })
      .where(eq(organizationUserPosCredentials.orgUserId, memberId))

    const rotated = expectFailure(
      await owner.api.post(
        `/organization-users/organizations/${orgId}/members/me/pos-pin/change`,
        { json: { currentPin: "1234", newPin: "5678" } }
      ),
      409
    )
    expect(rotated.code).toBe(Code.ORGANIZATION_USER_POS_PIN_PEPPER_ROTATED)

    const [after] = await db
      .select()
      .from(organizationUserPosCredentials)
      .where(eq(organizationUserPosCredentials.orgUserId, memberId))
    // A key problem is not the member's failed attempt.
    expect(after!.failedAttempts).toBe(0)
    expect(after!.status).toBe("active")
  })
})
