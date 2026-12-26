import {
  ORG_USER_AUDIT_EVENTS,
  POS_PIN_ORG_THROTTLE_MAX_FAILURES,
  POS_PIN_ORG_THROTTLE_WINDOW_MINUTES,
  POS_PIN_PBKDF2_ITERATIONS,
  type ChangePosPinInput,
  type EnrollPosPinInput,
  type PermissionKey,
  type PosPinStatusDto,
  type SetPosPinEligibilityInput,
} from "@avuny/contracts"
import {
  type OrganizationUser,
  type OrganizationUserPosCredential,
} from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import {
  OrganizationUserErrorCode,
  type OrganizationUserErrorCode as Code,
} from "./organization-user.errors.js"
import type {
  ActivityLog,
  MemberWithOrganizationAndUser,
  OrganizationUserRepository,
  PermissionChecker,
  PosPinHasher,
} from "./organization-user.types.js"

const Err = OrganizationUserErrorCode

export function toPosPinStatusDto(
  member: OrganizationUser,
  cred: OrganizationUserPosCredential | null
): PosPinStatusDto {
  return {
    orgId: member.orgId,
    memberId: member.id,
    isEligible: member.isPosPinEligible,
    status: cred?.status ?? "not_enrolled",
    enrolledAt: cred?.enrolledAt?.toISOString() ?? null,
    updatedAt: cred?.pinUpdatedAt?.toISOString() ?? null,
    revokedAt: cred?.revokedAt?.toISOString() ?? null,
    resetAt: cred?.resetAt?.toISOString() ?? null,
    lockedUntil: cred?.lockedUntil?.toISOString() ?? null,
    failedAttempts: cred?.failedAttempts ?? 0,
  }
}

export interface PosPinMethodsDeps {
  repo: OrganizationUserRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  posPinHasher?: PosPinHasher
  posPinPepperVersion?: number
  clock: () => Date
}

export function createPosPinMethods({
  repo,
  permissions,
  activityLog,
  posPinHasher,
  posPinPepperVersion = 1,
  clock,
}: PosPinMethodsDeps) {
  const can = (
    actorId: string,
    action: PermissionKey,
    orgId: string
  ) =>
    permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  const requireHasher = (): PosPinHasher => {
    if (!posPinHasher) {
      throw new Error(
        "POS_PIN_PEPPER is not configured: POS PIN enrollment and verification are unavailable"
      )
    }
    return posPinHasher
  }

  const checkActiveEligibleMember = (
    record: MemberWithOrganizationAndUser | null
  ): Result<MemberWithOrganizationAndUser, Code> => {
    if (!record) {
      return fail({
        error: Err.ORGANIZATION_USER_NOT_FOUND,
        msg: "Member not found",
      })
    }
    const { membership, org, userStatus } = record
    if (membership.type === "portal") {
      return fail({
        error: Err.ORGANIZATION_USER_POS_PIN_PORTAL_NOT_ALLOWED,
        msg: "Portal memberships cannot enroll a POS PIN",
      })
    }
    if (
      !membership.isActive ||
      userStatus !== "active" ||
      org.status !== "active" ||
      org.deletedAt !== null
    ) {
      return fail({
        error: Err.ORGANIZATION_USER_POS_PIN_INACTIVE_MEMBER,
        msg: "Inactive memberships or suspended accounts cannot use a POS PIN",
      })
    }
    if (!membership.isPosPinEligible) {
      return fail({
        error: Err.ORGANIZATION_USER_POS_PIN_NOT_ELIGIBLE,
        msg: "This membership is not eligible to enroll a POS PIN",
      })
    }
    return ok({ data: record })
  }

  const verifyPinInternal = async (
    orgId: string,
    memberId: string,
    pin: string,
    actorUserId: string
  ): Promise<Result<OrganizationUserPosCredential, Code>> => {
    const now = clock()
    const orgWindowCutoff = new Date(
      now.getTime() - POS_PIN_ORG_THROTTLE_WINDOW_MINUTES * 60_000
    )

    const throttle = await repo.findOrgPosPinThrottle(orgId)
    if (
      throttle &&
      throttle.windowStartedAt &&
      throttle.windowStartedAt > orgWindowCutoff &&
      throttle.failedAttempts >= POS_PIN_ORG_THROTTLE_MAX_FAILURES
    ) {
      return fail({
        error: Err.ORGANIZATION_USER_POS_PIN_ORG_THROTTLED,
        msg: "Too many failed POS PIN attempts in this organization. Please try again later",
      })
    }

    const cred = await repo.findPosPinCredential(orgId, memberId)
    if (
      !cred ||
      cred.status !== "active" ||
      !cred.pinHash ||
      !cred.pinSalt ||
      !cred.pinIterations ||
      cred.pinIterations <= 0
    ) {
      return fail({
        error: Err.ORGANIZATION_USER_POS_PIN_NOT_ENROLLED,
        msg: "No active POS PIN is enrolled for this membership",
      })
    }
    if (cred.pinIterations > POS_PIN_PBKDF2_ITERATIONS) {
      // Enrolled above the Workers deriveBits cap (#2143): this credential can
      // never verify on the Worker, however correct the PIN is. Report it as
      // its own state instead of counting a failed attempt or locking the
      // member out; only an administrator reset and re-enrollment at the
      // capped count fixes it (the stored-iteration migration path).
      return fail({
        error: Err.ORGANIZATION_USER_POS_PIN_ITERATIONS_UNSUPPORTED,
        msg: "This POS PIN was set with outdated security parameters and must be reset by an administrator",
      })
    }
    if ((cred.pinPepperVersion ?? 0) !== posPinPepperVersion) {
      // The hash was produced by a different pepper, so it cannot be verified at all. Report that
      // as its own state instead of counting the attempt as a wrong PIN: the PIN is not wrong, it
      // was set under a key this server no longer holds, and only an administrator reset fixes it.
      return fail({
        error: Err.ORGANIZATION_USER_POS_PIN_PEPPER_ROTATED,
        msg: "This POS PIN was set under a different security key and must be reset by an administrator",
      })
    }

    if (cred.lockedUntil && cred.lockedUntil > now) {
      return fail({
        error: Err.ORGANIZATION_USER_POS_PIN_LOCKED,
        msg: "Too many failed POS PIN attempts. Please try again later",
      })
    }

    const matches = await requireHasher().verify(
      pin,
      cred.pinHash,
      cred.pinSalt,
      cred.pinIterations
    )

    if (!matches) {
      const { justLocked, orgFailedAttempts } = await repo.transaction((tx) =>
        repo.recordPosPinFailureAtomic(orgId, memberId, now, tx)
      )

      await activityLog.log({
        orgId,
        actorId: actorUserId,
        action: ORG_USER_AUDIT_EVENTS.POS_PIN_VERIFICATION_FAILED,
        resourceId: memberId,
        metadata: {
          memberId,
          justLocked,
          orgFailedAttempts,
        },
      })

      if (justLocked) {
        await activityLog.log({
          orgId,
          actorId: actorUserId,
          action: ORG_USER_AUDIT_EVENTS.POS_PIN_LOCKED,
          resourceId: memberId,
          metadata: { memberId },
        })
        return fail({
          error: Err.ORGANIZATION_USER_POS_PIN_LOCKED,
          msg: "Too many failed POS PIN attempts. Please try again later",
        })
      }

      return fail({
        error: Err.ORGANIZATION_USER_POS_PIN_INVALID,
        msg: "The POS PIN is incorrect",
      })
    }

    const updated = await repo.transaction((tx) =>
      repo.clearPosPinFailures(orgId, memberId, now, tx)
    )
    return ok({ data: updated ?? cred })
  }

  return {
    async getMyPosPinStatus(
      actorUserId: string,
      orgId: string
    ): Promise<Result<PosPinStatusDto, Code>> {
      const record = await repo.findByOrgAndUserWithOrgAndUser(
        orgId,
        actorUserId
      )
      if (!record) {
        return fail({
          error: Err.ORGANIZATION_USER_NOT_FOUND,
          msg: "Member not found",
        })
      }
      const cred = await repo.findPosPinCredential(orgId, record.membership.id)
      return ok({
        data: toPosPinStatusDto(record.membership, cred),
        msg: "POS PIN status retrieved",
      })
    },

    async getMemberPosPinStatus(
      actorUserId: string,
      orgId: string,
      memberId: string
    ): Promise<Result<PosPinStatusDto, Code>> {
      if (!(await can(actorUserId, "read:organization-user", orgId))) {
        return fail({
          error: Err.ORGANIZATION_USER_FORBIDDEN,
          msg: "You are not allowed to perform this action",
        })
      }
      const member = await repo.findById(orgId, memberId)
      if (!member) {
        return fail({
          error: Err.ORGANIZATION_USER_NOT_FOUND,
          msg: "Member not found",
        })
      }
      const cred = await repo.findPosPinCredential(orgId, member.id)
      return ok({
        data: toPosPinStatusDto(member, cred),
        msg: "POS PIN status retrieved",
      })
    },

    async setPosPinEligibility(
      actorUserId: string,
      orgId: string,
      memberId: string,
      input: SetPosPinEligibilityInput
    ): Promise<Result<PosPinStatusDto, Code>> {
      if (!(await can(actorUserId, "update:organization-user", orgId))) {
        return fail({
          error: Err.ORGANIZATION_USER_FORBIDDEN,
          msg: "You are not allowed to perform this action",
        })
      }

      const member = await repo.findById(orgId, memberId)
      if (!member) {
        return fail({
          error: Err.ORGANIZATION_USER_NOT_FOUND,
          msg: "Member not found",
        })
      }
      if (member.type === "portal") {
        return fail({
          error: Err.ORGANIZATION_USER_POS_PIN_PORTAL_NOT_ALLOWED,
          msg: "Portal memberships cannot enroll a POS PIN",
        })
      }

      const updated = await repo.setPosPinEligibility(
        orgId,
        memberId,
        input.isPosPinEligible
      )
      if (!updated) {
        return fail({
          error: Err.ORGANIZATION_USER_NOT_FOUND,
          msg: "Member not found",
        })
      }

      const cred = await repo.findPosPinCredential(orgId, memberId)

      await activityLog.log({
        orgId,
        actorId: actorUserId,
        action: ORG_USER_AUDIT_EVENTS.POS_PIN_ELIGIBILITY_CHANGED,
        resourceId: memberId,
        metadata: {
          memberId,
          targetUserId: updated.userId,
          isPosPinEligible: input.isPosPinEligible,
        },
      })

      return ok({
        data: toPosPinStatusDto(updated, cred),
        msg: "POS PIN eligibility updated",
      })
    },

    async enrollMyPosPin(
      actorUserId: string,
      orgId: string,
      input: EnrollPosPinInput
    ): Promise<Result<PosPinStatusDto, Code>> {
      const record = await repo.findByOrgAndUserWithOrgAndUser(
        orgId,
        actorUserId
      )
      const guard = checkActiveEligibleMember(record)
      if (!guard.success) return guard

      const { membership } = guard.data
      const existing = await repo.findPosPinCredential(orgId, membership.id)
      if (existing && existing.status === "active") {
        return fail({
          error: Err.ORGANIZATION_USER_POS_PIN_ALREADY_ENROLLED,
          msg: "A POS PIN is already enrolled for this membership",
        })
      }

      const { hash, salt, iterations } = await requireHasher().hash(input.pin)
      const now = clock()
      const saved = await repo.upsertPosPinCredential(orgId, membership.id, {
        status: "active",
        pinHash: hash,
        pinSalt: salt,
        pinIterations: iterations,
        pinPepperVersion: posPinPepperVersion,
        enrolledAt: existing?.enrolledAt ?? now,
        pinUpdatedAt: now,
        resetAt: null,
        resetByUserId: null,
        revokedAt: null,
        revokedByUserId: null,
        failedAttempts: 0,
        failureWindowStartedAt: null,
        lockedUntil: null,
      })

      await activityLog.log({
        orgId,
        actorId: actorUserId,
        action: ORG_USER_AUDIT_EVENTS.POS_PIN_ENROLLED,
        resourceId: membership.id,
        metadata: { memberId: membership.id },
      })

      return ok({
        data: toPosPinStatusDto(membership, saved),
        msg: "POS PIN enrolled",
      })
    },

    async changeMyPosPin(
      actorUserId: string,
      orgId: string,
      input: ChangePosPinInput
    ): Promise<Result<PosPinStatusDto, Code>> {
      const record = await repo.findByOrgAndUserWithOrgAndUser(
        orgId,
        actorUserId
      )
      const guard = checkActiveEligibleMember(record)
      if (!guard.success) return guard

      const { membership } = guard.data
      const verified = await verifyPinInternal(
        orgId,
        membership.id,
        input.currentPin,
        actorUserId
      )
      if (!verified.success) return verified

      const { hash, salt, iterations } = await requireHasher().hash(
        input.newPin
      )
      const now = clock()
      const saved = await repo.upsertPosPinCredential(orgId, membership.id, {
        status: "active",
        pinHash: hash,
        pinSalt: salt,
        pinIterations: iterations,
        pinPepperVersion: posPinPepperVersion,
        pinUpdatedAt: now,
        failedAttempts: 0,
        failureWindowStartedAt: null,
        lockedUntil: null,
      })

      await activityLog.log({
        orgId,
        actorId: actorUserId,
        action: ORG_USER_AUDIT_EVENTS.POS_PIN_CHANGED,
        resourceId: membership.id,
        metadata: { memberId: membership.id },
      })

      return ok({
        data: toPosPinStatusDto(membership, saved),
        msg: "POS PIN changed",
      })
    },

    async adminResetPosPin(
      actorUserId: string,
      orgId: string,
      memberId: string
    ): Promise<Result<PosPinStatusDto, Code>> {
      if (!(await can(actorUserId, "update:organization-user", orgId))) {
        return fail({
          error: Err.ORGANIZATION_USER_FORBIDDEN,
          msg: "You are not allowed to perform this action",
        })
      }

      const member = await repo.findById(orgId, memberId)
      if (!member) {
        return fail({
          error: Err.ORGANIZATION_USER_NOT_FOUND,
          msg: "Member not found",
        })
      }
      if (member.type === "portal") {
        return fail({
          error: Err.ORGANIZATION_USER_POS_PIN_PORTAL_NOT_ALLOWED,
          msg: "Portal memberships cannot enroll a POS PIN",
        })
      }

      const now = clock()
      const saved = await repo.upsertPosPinCredential(orgId, memberId, {
        status: "reset_required",
        pinHash: null,
        pinSalt: null,
        pinIterations: null,
        resetAt: now,
        resetByUserId: actorUserId,
        failedAttempts: 0,
        failureWindowStartedAt: null,
        lockedUntil: null,
      })

      await activityLog.log({
        orgId,
        actorId: actorUserId,
        action: ORG_USER_AUDIT_EVENTS.POS_PIN_RESET,
        resourceId: memberId,
        metadata: {
          memberId,
          targetUserId: member.userId,
        },
      })

      return ok({
        data: toPosPinStatusDto(member, saved),
        msg: "POS PIN reset",
      })
    },

    async adminRevokePosPin(
      actorUserId: string,
      orgId: string,
      memberId: string
    ): Promise<Result<PosPinStatusDto, Code>> {
      if (!(await can(actorUserId, "update:organization-user", orgId))) {
        return fail({
          error: Err.ORGANIZATION_USER_FORBIDDEN,
          msg: "You are not allowed to perform this action",
        })
      }

      const member = await repo.findById(orgId, memberId)
      if (!member) {
        return fail({
          error: Err.ORGANIZATION_USER_NOT_FOUND,
          msg: "Member not found",
        })
      }
      if (member.type === "portal") {
        return fail({
          error: Err.ORGANIZATION_USER_POS_PIN_PORTAL_NOT_ALLOWED,
          msg: "Portal memberships cannot enroll a POS PIN",
        })
      }

      const now = clock()
      const saved = await repo.upsertPosPinCredential(orgId, memberId, {
        status: "revoked",
        pinHash: null,
        pinSalt: null,
        pinIterations: null,
        revokedAt: now,
        revokedByUserId: actorUserId,
        failedAttempts: 0,
        failureWindowStartedAt: null,
        lockedUntil: null,
      })

      // A revoke takes the eligibility with it (#708 review ask): the member cannot re-enroll
      // behind the administrator's back, and granting it again is its own recorded decision.
      const revokedMember =
        (await repo.setPosPinEligibility(orgId, memberId, false)) ?? member

      await activityLog.log({
        orgId,
        actorId: actorUserId,
        action: ORG_USER_AUDIT_EVENTS.POS_PIN_REVOKED,
        resourceId: memberId,
        metadata: {
          memberId,
          targetUserId: member.userId,
          isPosPinEligible: false,
        },
      })

      return ok({
        data: toPosPinStatusDto(revokedMember, saved),
        msg: "POS PIN revoked",
      })
    },

    async verifyMemberPosPin(
      orgId: string,
      memberId: string,
      pin: string
    ): Promise<Result<{ verified: true; memberId: string }, Code>> {
      const record = await repo.findMemberWithOrgAndUser(orgId, memberId)
      const guard = checkActiveEligibleMember(record)
      if (!guard.success) return guard

      const verified = await verifyPinInternal(
        orgId,
        memberId,
        pin,
        guard.data.membership.userId
      )
      if (!verified.success) return verified

      return ok({ data: { verified: true, memberId } })
    },
  }
}
