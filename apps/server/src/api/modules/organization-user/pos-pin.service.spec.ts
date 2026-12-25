import { describe, expect, it } from "vitest"
import {
  ORG_USER_AUDIT_EVENTS,
  OrganizationUserErrorCode,
  POS_PIN_LOCKOUT_MINUTES,
  POS_PIN_MAX_FAILED_ATTEMPTS,
  POS_PIN_ORG_THROTTLE_MAX_FAILURES,
} from "@avuny/contracts"
import type {
  OrganizationPosPinThrottle,
  OrganizationUser,
  OrganizationUserPosCredential,
} from "@avuny/db"
import { createOrganizationUserService } from "./organization-user.service.js"
import { DummyActivityLog, DummyPermissionChecker } from "./testing.js"
import type { PosPinHasher } from "./pos-pin.crypto.js"

const Err = OrganizationUserErrorCode

function makeTestHasher(defaultIterations = 100_000): PosPinHasher {
  return {
    async hash(pin: string) {
      return {
        hash: `hashed:${defaultIterations}:${pin}`,
        salt: "salt-16-bytes-hex",
        iterations: defaultIterations,
      }
    },
    async verify(
      pin: string,
      storedHash: string,
      _storedSalt: string,
      iterations: number
    ) {
      return storedHash === `hashed:${iterations}:${pin}`
    },
  }
}

function makeFakeRepo(opts?: {
  members?: OrganizationUser[]
  userStatuses?: Record<string, string>
  orgStatuses?: Record<string, { status: "active" | "suspended" | "closed"; deletedAt: Date | null }>
}) {
  const members = new Map<string, OrganizationUser>(
    (opts?.members ?? []).map((m) => [m.id, { ...m }])
  )
  const creds = new Map<string, OrganizationUserPosCredential>()
  const throttles = new Map<string, OrganizationPosPinThrottle>()
  const userStatuses = opts?.userStatuses ?? {}
  const orgStatuses = opts?.orgStatuses ?? {}

  const repo: any = {
    async transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      return fn(repo)
    },
    async findById(orgId: string, id: string) {
      const m = members.get(id)
      return m && m.orgId === orgId ? m : null
    },
    async findMemberWithOrgAndUser(orgId: string, memberId: string) {
      const m = members.get(memberId)
      if (!m || m.orgId !== orgId) return null
      const org = orgStatuses[orgId] ?? { status: "active" as const, deletedAt: null }
      return {
        membership: m,
        org: { id: orgId, code: "org", name: "Org", ...org },
        userStatus: userStatuses[m.userId] ?? "active",
      }
    },
    async findByOrgAndUserWithOrgAndUser(orgId: string, userId: string) {
      const m = [...members.values()].find(
        (x) => x.orgId === orgId && x.userId === userId
      )
      if (!m) return null
      const org = orgStatuses[orgId] ?? { status: "active" as const, deletedAt: null }
      return {
        membership: m,
        org: { id: orgId, code: "org", name: "Org", ...org },
        userStatus: userStatuses[m.userId] ?? "active",
      }
    },
    async setPosPinEligibility(
      orgId: string,
      memberId: string,
      isPosPinEligible: boolean
    ) {
      const m = members.get(memberId)
      if (!m || m.orgId !== orgId) return null
      m.isPosPinEligible = isPosPinEligible
      return { ...m }
    },
    async findPosPinCredential(orgId: string, memberId: string) {
      const c = creds.get(memberId)
      return c && c.orgId === orgId ? { ...c } : null
    },
    async upsertPosPinCredential(orgId: string, memberId: string, values: any) {
      const prev = creds.get(memberId)
      const now = new Date()
      const next: OrganizationUserPosCredential = {
        id: prev?.id ?? `cred-${memberId}`,
        orgId,
        orgUserId: memberId,
        status: values.status,
        pinHash: values.pinHash ?? null,
        pinSalt: values.pinSalt ?? null,
        pinIterations: values.pinIterations ?? null,
        pinPepperVersion: values.pinPepperVersion ?? null,
        enrolledAt: values.enrolledAt ?? prev?.enrolledAt ?? null,
        pinUpdatedAt: values.pinUpdatedAt ?? prev?.pinUpdatedAt ?? null,
        resetAt: values.resetAt ?? null,
        resetByUserId: values.resetByUserId ?? null,
        revokedAt: values.revokedAt ?? null,
        revokedByUserId: values.revokedByUserId ?? null,
        lastVerifiedAt: prev?.lastVerifiedAt ?? null,
        failedAttempts: values.failedAttempts ?? 0,
        failureWindowStartedAt: values.failureWindowStartedAt ?? null,
        lockedUntil: values.lockedUntil ?? null,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      }
      creds.set(memberId, next)
      return { ...next }
    },
    async findOrgPosPinThrottle(orgId: string) {
      const t = throttles.get(orgId)
      return t ? { ...t } : null
    },
    async recordPosPinFailureAtomic(orgId: string, memberId: string, now: Date) {
      const c = creds.get(memberId)!
      const cutoff = new Date(now.getTime() - POS_PIN_LOCKOUT_MINUTES * 60_000)
      const expired = !c.failureWindowStartedAt || c.failureWindowStartedAt <= cutoff
      c.failedAttempts = expired ? 1 : c.failedAttempts + 1
      c.failureWindowStartedAt = expired ? now : c.failureWindowStartedAt
      const justLocked = c.failedAttempts >= POS_PIN_MAX_FAILED_ATTEMPTS
      if (justLocked) {
        c.lockedUntil = new Date(now.getTime() + POS_PIN_LOCKOUT_MINUTES * 60_000)
      }

      const prevT = throttles.get(orgId)
      const tExpired = !prevT?.windowStartedAt || prevT.windowStartedAt <= cutoff
      const nextT: OrganizationPosPinThrottle = {
        orgId,
        failedAttempts: tExpired ? 1 : prevT.failedAttempts + 1,
        windowStartedAt: tExpired ? now : prevT.windowStartedAt,
        createdAt: prevT?.createdAt ?? now,
        updatedAt: now,
      }
      throttles.set(orgId, nextT)
      return {
        credential: { ...c },
        justLocked,
        orgFailedAttempts: nextT.failedAttempts,
      }
    },
    async clearPosPinFailures(_orgId: string, memberId: string, now: Date) {
      const c = creds.get(memberId)
      if (!c) return null
      c.failedAttempts = 0
      c.failureWindowStartedAt = null
      c.lockedUntil = null
      c.lastVerifiedAt = now
      return { ...c }
    },
  }

  return { repo, creds, throttles, members, userStatuses, orgStatuses }
}

function makeMember(overrides: Partial<OrganizationUser> = {}): OrganizationUser {
  const now = new Date("2026-12-08T10:00:00.000Z")
  return {
    id: "m-1",
    orgId: "org-1",
    userId: "u-1",
    type: "managed",
    username: "cashier1",
    isActive: true,
    isPosPinEligible: false,
    removedAt: null,
    removedBy: null,
    lastAccessedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

describe("POS PIN credential lifecycle (unit)", () => {
  it("enrollsMembershipScopedPinOnlyWhenEligible", async () => {
    const { repo } = makeFakeRepo({
      members: [
        makeMember({ id: "m-1", orgId: "org-1", userId: "u-1", isPosPinEligible: false }),
        makeMember({ id: "m-2", orgId: "org-2", userId: "u-1", isPosPinEligible: true }),
      ],
    })
    const service = createOrganizationUserService({
      repository: repo,
      permissions: new DummyPermissionChecker(),
      activityLog: new DummyActivityLog(),
      posPinHasher: makeTestHasher(),
    })

    // Ineligible in org-1 -> rejected
    const denied = await service.enrollMyPosPin("u-1", "org-1", { pin: "1234" })
    expect(denied.success).toBe(false)
    if (!denied.success) {
      expect(denied.error).toBe(Err.ORGANIZATION_USER_POS_PIN_NOT_ELIGIBLE)
    }

    // Eligible in org-2 -> enrolled only in org-2
    const enrolled = await service.enrollMyPosPin("u-1", "org-2", { pin: "5678" })
    expect(enrolled.success).toBe(true)
    if (enrolled.success) {
      expect(enrolled.data.orgId).toBe("org-2")
      expect(enrolled.data.status).toBe("active")
    }

    // Re-enrolling while active -> 409 already enrolled
    const duplicate = await service.enrollMyPosPin("u-1", "org-2", { pin: "9999" })
    expect(duplicate.success).toBe(false)
    if (!duplicate.success) {
      expect(duplicate.error).toBe(Err.ORGANIZATION_USER_POS_PIN_ALREADY_ENROLLED)
    }
  })

  it("eligibilityDoesNotGrantPosPermission", async () => {
    const checkedActions: string[] = []
    const permissions = {
      async check(_actor: any, action: any) {
        checkedActions.push(String(action))
        // Only grant update:organization-user; never any POS permission
        return action === "update:organization-user"
      },
    }
    const { repo } = makeFakeRepo({
      members: [makeMember({ id: "m-1", orgId: "org-1", userId: "u-1" })],
    })
    const service = createOrganizationUserService({
      repository: repo,
      permissions,
      activityLog: new DummyActivityLog(),
      posPinHasher: makeTestHasher(),
    })

    const res = await service.setPosPinEligibility("admin-1", "org-1", "m-1", {
      isPosPinEligible: true,
    })
    expect(res.success).toBe(true)
    expect(checkedActions).toEqual(["update:organization-user"])

    // Portal member cannot be made eligible
    const { repo: portalRepo } = makeFakeRepo({
      members: [makeMember({ id: "m-p", orgId: "org-1", userId: "u-p", type: "portal" })],
    })
    const portalSvc = createOrganizationUserService({
      repository: portalRepo,
      permissions,
      posPinHasher: makeTestHasher(),
    })
    const portalRes = await portalSvc.setPosPinEligibility("admin-1", "org-1", "m-p", {
      isPosPinEligible: true,
    })
    expect(portalRes.success).toBe(false)
    if (!portalRes.success) {
      expect(portalRes.error).toBe(Err.ORGANIZATION_USER_POS_PIN_PORTAL_NOT_ALLOWED)
    }
  })

  it("doesNotExposePinHash", async () => {
    const { repo } = makeFakeRepo({
      members: [makeMember({ id: "m-1", orgId: "org-1", userId: "u-1", isPosPinEligible: true })],
    })
    const logged: unknown[] = []
    const activityLog = {
      async log(entry: unknown) {
        logged.push(entry)
      },
    }
    const service = createOrganizationUserService({
      repository: repo,
      permissions: new DummyPermissionChecker(),
      activityLog,
      posPinHasher: makeTestHasher(),
    })

    const enrolled = await service.enrollMyPosPin("u-1", "org-1", { pin: "4321" })
    expect(enrolled.success).toBe(true)
    if (enrolled.success) {
      const serialized = JSON.stringify(enrolled.data)
      expect(serialized).not.toContain("hashed:4321")
      expect(serialized).not.toContain("4321")
      expect(serialized).not.toContain("salt-16-bytes-hex")
    }

    const logText = JSON.stringify(logged)
    expect(logText).not.toContain("hashed:4321")
    expect(logText).not.toContain("4321")
    expect(logText).not.toContain("salt-16-bytes-hex")
    expect((logged[0] as { action?: string })?.action).toBe(
      ORG_USER_AUDIT_EVENTS.POS_PIN_ENROLLED
    )
  })

  it("resetRequiresFreshEnrollment", async () => {
    const { repo, creds } = makeFakeRepo({
      members: [makeMember({ id: "m-1", orgId: "org-1", userId: "u-1", isPosPinEligible: true })],
    })
    const service = createOrganizationUserService({
      repository: repo,
      permissions: new DummyPermissionChecker(),
      activityLog: new DummyActivityLog(),
      posPinHasher: makeTestHasher(),
    })

    await service.enrollMyPosPin("u-1", "org-1", { pin: "1111" })
    const resetRes = await service.adminResetPosPin("admin-1", "org-1", "m-1")
    expect(resetRes.success).toBe(true)
    if (resetRes.success) {
      expect(resetRes.data.status).toBe("reset_required")
      expect(resetRes.data.isEligible).toBe(true)
    }
    expect(creds.get("m-1")?.pinHash).toBeNull()
    expect(creds.get("m-1")?.pinSalt).toBeNull()

    // Old PIN is unusable
    const verifyAfterReset = await service.verifyMemberPosPin("org-1", "m-1", "1111")
    expect(verifyAfterReset.success).toBe(false)
    if (!verifyAfterReset.success) {
      expect(verifyAfterReset.error).toBe(Err.ORGANIZATION_USER_POS_PIN_NOT_ENROLLED)
    }

    // Member can re-enroll a new PIN
    const reEnrolled = await service.enrollMyPosPin("u-1", "org-1", { pin: "2222" })
    expect(reEnrolled.success).toBe(true)
    expect((await service.verifyMemberPosPin("org-1", "m-1", "2222")).success).toBe(true)

    // Verify with a service whose default iteration count has changed:
    // existing credential still verifies using its stored pinIterations.
    const upgradedService = createOrganizationUserService({
      repository: repo,
      permissions: new DummyPermissionChecker(),
      activityLog: new DummyActivityLog(),
      posPinHasher: makeTestHasher(90_000),
    })
    expect((await upgradedService.verifyMemberPosPin("org-1", "m-1", "2222")).success).toBe(true)

    // Revoke makes PIN unusable and sets status to revoked
    const revokeRes = await service.adminRevokePosPin("admin-1", "org-1", "m-1")
    expect(revokeRes.success).toBe(true)
    if (revokeRes.success) {
      expect(revokeRes.data.status).toBe("revoked")
    }
    expect(creds.get("m-1")?.pinHash).toBeNull()
    expect((await service.verifyMemberPosPin("org-1", "m-1", "2222")).success).toBe(false)
  })

  it("durablyLocksRepeatedFailures", async () => {
    let now = new Date("2026-12-08T12:00:00.000Z")
    const { repo, throttles } = makeFakeRepo({
      members: [makeMember({ id: "m-1", orgId: "org-1", userId: "u-1", isPosPinEligible: true })],
    })
    const service = createOrganizationUserService({
      repository: repo,
      permissions: new DummyPermissionChecker(),
      activityLog: new DummyActivityLog(),
      posPinHasher: makeTestHasher(),
      now: () => now,
    })

    await service.enrollMyPosPin("u-1", "org-1", { pin: "1234" })

    // 4 wrong attempts -> INVALID
    for (let i = 0; i < POS_PIN_MAX_FAILED_ATTEMPTS - 1; i++) {
      const r = await service.verifyMemberPosPin("org-1", "m-1", "0000")
      expect(r.success).toBe(false)
      if (!r.success) expect(r.error).toBe(Err.ORGANIZATION_USER_POS_PIN_INVALID)
    }

    // 5th wrong attempt -> LOCKED
    const fifth = await service.verifyMemberPosPin("org-1", "m-1", "0000")
    expect(fifth.success).toBe(false)
    if (!fifth.success) expect(fifth.error).toBe(Err.ORGANIZATION_USER_POS_PIN_LOCKED)

    // Even correct PIN is rejected while locked
    const duringLock = await service.verifyMemberPosPin("org-1", "m-1", "1234")
    expect(duringLock.success).toBe(false)
    if (!duringLock.success) expect(duringLock.error).toBe(Err.ORGANIZATION_USER_POS_PIN_LOCKED)

    // Advance past 15-minute lockout -> correct PIN succeeds and clears failures
    now = new Date(now.getTime() + POS_PIN_LOCKOUT_MINUTES * 60_000 + 1000)
    const afterLock = await service.verifyMemberPosPin("org-1", "m-1", "1234")
    expect(afterLock.success).toBe(true)

    // Simulate 50 org-wide failures -> org throttled
    throttles.set("org-1", {
      orgId: "org-1",
      failedAttempts: POS_PIN_ORG_THROTTLE_MAX_FAILURES,
      windowStartedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    const throttled = await service.verifyMemberPosPin("org-1", "m-1", "1234")
    expect(throttled.success).toBe(false)
    if (!throttled.success) expect(throttled.error).toBe(Err.ORGANIZATION_USER_POS_PIN_ORG_THROTTLED)
  })

  it("aboveCapStoredIterationsRequireResetNotLockout", async () => {
    // Credential enrolled at 600,000 iterations before the Workers cap was
    // known (#2143): it can never verify on the Worker, so verify reports
    // its own state, counts no failed attempt, and an administrator reset
    // plus re-enrollment at the capped count is the migration path.
    const { repo, creds } = makeFakeRepo({
      members: [makeMember({ id: "m-1", orgId: "org-1", userId: "u-1", isPosPinEligible: true })],
    })
    const legacyService = createOrganizationUserService({
      repository: repo,
      permissions: new DummyPermissionChecker(),
      activityLog: new DummyActivityLog(),
      posPinHasher: makeTestHasher(600_000),
    })
    await legacyService.enrollMyPosPin("u-1", "org-1", { pin: "1234" })
    expect(creds.get("m-1")?.pinIterations).toBe(600_000)

    const service = createOrganizationUserService({
      repository: repo,
      permissions: new DummyPermissionChecker(),
      activityLog: new DummyActivityLog(),
      posPinHasher: makeTestHasher(),
    })
    const res = await service.verifyMemberPosPin("org-1", "m-1", "1234")
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe(
        Err.ORGANIZATION_USER_POS_PIN_ITERATIONS_UNSUPPORTED
      )
    }
    expect(creds.get("m-1")?.failedAttempts).toBe(0)
    expect(creds.get("m-1")?.lockedUntil).toBeNull()

    const resetRes = await service.adminResetPosPin("admin-1", "org-1", "m-1")
    expect(resetRes.success).toBe(true)
    const reEnrolled = await service.enrollMyPosPin("u-1", "org-1", { pin: "1234" })
    expect(reEnrolled.success).toBe(true)
    expect(creds.get("m-1")?.pinIterations).toBe(100_000)
    expect((await service.verifyMemberPosPin("org-1", "m-1", "1234")).success).toBe(true)
  })

  it("rejectsInactiveMembershipAndSuspendedGlobalUser", async () => {
    const { repo, members, userStatuses } = makeFakeRepo({
      members: [makeMember({ id: "m-1", orgId: "org-1", userId: "u-1", isPosPinEligible: true })],
    })
    const service = createOrganizationUserService({
      repository: repo,
      permissions: new DummyPermissionChecker(),
      activityLog: new DummyActivityLog(),
      posPinHasher: makeTestHasher(),
    })

    await service.enrollMyPosPin("u-1", "org-1", { pin: "1234" })

    // Deactivate membership
    members.get("m-1")!.isActive = false
    const inactiveRes = await service.verifyMemberPosPin("org-1", "m-1", "1234")
    expect(inactiveRes.success).toBe(false)
    if (!inactiveRes.success) {
      expect(inactiveRes.error).toBe(Err.ORGANIZATION_USER_POS_PIN_INACTIVE_MEMBER)
    }

    // Reactivate membership, suspend global user
    members.get("m-1")!.isActive = true
    userStatuses["u-1"] = "suspended"
    const suspendedRes = await service.verifyMemberPosPin("org-1", "m-1", "1234")
    expect(suspendedRes.success).toBe(false)
    if (!suspendedRes.success) {
      expect(suspendedRes.error).toBe(Err.ORGANIZATION_USER_POS_PIN_INACTIVE_MEMBER)
    }
  })
})
