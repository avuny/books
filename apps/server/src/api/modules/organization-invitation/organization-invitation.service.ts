import { randomBytes, createHash } from "node:crypto"
import {
  ORG_INVITATION_AUDIT_EVENTS,
  ORG_USER_AUDIT_EVENTS,
  OrganizationInvitationErrorCode,
  type AcceptInvitationByTokenInput,
  type AcceptMyInvitationInput,
  type CreateOrganizationInvitationInput,
  type InvitationPreviewDto,
  type MyInvitationDto,
  type OrganizationInvitationDto,
  type OrganizationInvitationOffsetListQuery,
  type OrganizationInvitationOffsetListResponse,
  type OrganizationUserDto,
  OrganizationUserErrorCode,
} from "@avuny/contracts"
import type { OrganizationInvitation, OrganizationUser } from "@avuny/db"
import { logger } from "@avuny/logger"
import { fail, ok, type Result } from "@avuny/utils"
import {
  organizationInvitationErrorsHttpMap as errors,
  type OrganizationInvitationErrorCode as Code,
} from "./organization-invitation.errors.js"
import {
  toInvitationPreviewDto,
  toMyInvitationDto,
  toOrganizationInvitationDto,
} from "./organization-invitation.mapper.js"
import { toOrganizationUserDto } from "../organization-user/index.js"
import type {
  InvitationDelivery,
  InvitationNotifier,
  OrganizationInvitationServiceDeps,
  TokenGenerator,
  UserDirectory,
} from "./organization-invitation.types.js"

export type {
  InvitationDelivery,
  InvitationNotifier,
  OrganizationInvitationServiceDeps,
  TokenGenerator,
  UserDirectory,
}

const Err = OrganizationInvitationErrorCode

/* ---------- policy ---------- */

export const INVITATION_TTL_DAYS = 7
export const RESEND_COOLDOWN_MS = 60_000
export const MAX_SEND_COUNT = 5

export const PERM = {
  create: "create:organization-invitation",
  read: "read:organization-invitation",
  update: "update:organization-invitation",
} as const

type PermissionKey = (typeof PERM)[keyof typeof PERM]

/* ---------- default crypto ---------- */

export class CryptoTokenGenerator implements TokenGenerator {
  generate(): { token: string; hash: string } {
    const token = randomBytes(32).toString("base64url")
    return { token, hash: this.hash(token) }
  }

  hash(token: string): string {
    return createHash("sha256").update(token, "utf8").digest("hex")
  }
}

const MSG = {
  forbidden: "You are not allowed to perform this action",
  notFound: "Invitation not found",
  notPending: "This invitation is no longer pending",
  expired: "This invitation has expired",
  orgUnavailable: "This organization is not accepting new members",
} as const

const addDays = (d: Date, days: number) =>
  new Date(d.getTime() + days * 86_400_000)

type AcceptRef = { kind: "id"; id: string } | { kind: "token"; token: string }

/**
 * A domain failure discovered after a write inside a transaction. Thrown, not
 * returned, so the transaction rolls back: returning would try to commit, and
 * after a constraint error PostgreSQL has already aborted the transaction.
 */
class TxFailure extends Error {
  readonly result: Result<never, Code>
  constructor(result: Result<never, Code>) {
    super(result.msg)
    this.result = result
  }
}

export const createOrganizationInvitationService = ({
  repo,
  organizationUserService,
  roleService,
  permissions,
  activityLog,
  limits,
  users,
  notifier,
  tokens: customTokens,
  now: customNow,
}: OrganizationInvitationServiceDeps) => {
  const tokens = customTokens ?? new CryptoTokenGenerator()
  const clock = customNow ?? (() => new Date())

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    permissions.check({ userId: actorId }, action, { orgId })

  const forbidden = () =>
    fail({
      error: Err.ORGANIZATION_INVITATION_FORBIDDEN,
      msg: MSG.forbidden,
    })

  const notFound = () =>
    fail({
      error: Err.ORGANIZATION_INVITATION_NOT_FOUND,
      msg: MSG.notFound,
    })

  /** Delivery must never roll back a committed invitation; the caller can resend. */
  async function deliver(d: InvitationDelivery): Promise<boolean> {
    try {
      await notifier.send(d)
      return true
    } catch (err) {
      // Never log the token.
      logger.error(
        {
          err,
          invitationId: d.invitation.id,
          identifier: d.invitation.identifier,
        },
        "Invitation delivery failed"
      )
      return false
    }
  }

  const deliveryOf = (
    row: OrganizationInvitation,
    org: { id: string; code: string; name: string },
    token: string
  ): InvitationDelivery => ({
    invitation: {
      id: row.id,
      identifier: row.identifier,
      roleId: row.roleId,
      inviteeUserId: row.inviteeUserId,
      expiresAt: row.expiresAt,
    },
    org,
    token,
  })

  /* ---------- accept (shared by id / token) ---------- */

  async function accept(
    userId: string,
    ref: AcceptRef
  ): Promise<Result<OrganizationUserDto, Code>> {
    const now = clock()
    const tokenHash = ref.kind === "token" ? tokens.hash(ref.token) : null
    const contact =
      ref.kind === "token" ? await users.getVerifiedContacts(userId) : null

    const row =
      ref.kind === "token"
        ? await repo.findByTokenHash(tokenHash!)
        : await repo.findForInvitee(ref.id, userId)

    if (!row) return notFound()

    // Identity check: targeted invite must match user; open token needs matching verified contact
    if (row.inviteeUserId && row.inviteeUserId !== userId) return notFound()
    if (!row.inviteeUserId) {
      const matches = Boolean(
        contact?.emails.some(
          (e) => e.toLowerCase() === row.identifier.toLowerCase()
        ) || contact?.phones.some((p) => p === row.identifier)
      )
      if (!matches) {
        return fail({
          error: Err.ORGANIZATION_INVITATION_IDENTITY_MISMATCH,
          msg: "This invitation was sent to a different verified email or phone",
        })
      }
    }

    if (row.status !== "pending") {
      return fail({
        error:
          row.status === "expired"
            ? Err.ORGANIZATION_INVITATION_EXPIRED
            : Err.ORGANIZATION_INVITATION_NOT_PENDING,
        msg: row.status === "expired" ? MSG.expired : MSG.notPending,
      })
    }

    if (row.expiresAt <= now) {
      await repo.markExpired(row.id)
      return fail({
        error: Err.ORGANIZATION_INVITATION_EXPIRED,
        msg: MSG.expired,
      })
    }

    const org = await repo.findOrganization(row.orgId)
    if (!org || org.deletedAt || org.status !== "active") {
      return fail({
        error: Err.ORGANIZATION_INVITATION_ORGANIZATION_UNAVAILABLE,
        msg: MSG.orgUnavailable,
      })
    }

    // Check if already an active member
    const existing = await organizationUserService.findMember(row.orgId, userId)
    if (existing?.isActive) {
      return fail({
        error: Err.ORGANIZATION_INVITATION_ALREADY_MEMBER,
        msg: "You are already a member of this organization",
      })
    }

    /*
     * Seat limit, counted and spent in one locked transaction (#2144).
     *
     * The per-org advisory lock serializes accept (and create) for this org, so
     * the active count read here cannot be raced by a parallel accept adding a
     * member between the count and the insert. Only ACTIVE members count: the
     * invitation being accepted is still pending and must not count against
     * itself (1 active + this invite = 2/2 succeeds), and other pending invites
     * reserve their seats at create time, not here.
     */
    const max = await limits.getMax(row.orgId, "managedUsers")
    let member: OrganizationUser
    try {
      member = await repo.transaction(async (tx) => {
        await organizationUserService.lockOrgMembership(row.orgId, tx)

        // Re-read under the lock: a parallel accept of this same invitation
        // (or a revoke) may have landed while the checks above ran.
        const fresh = await repo.findInOrg(row.orgId, row.id, tx)
        if (!fresh || fresh.status !== "pending") {
          throw new TxFailure(
            fail({
              error:
                fresh?.status === "expired"
                  ? Err.ORGANIZATION_INVITATION_EXPIRED
                  : Err.ORGANIZATION_INVITATION_NOT_PENDING,
              msg: fresh?.status === "expired" ? MSG.expired : MSG.notPending,
            })
          )
        }

        const existingNow = await organizationUserService.findMember(
          row.orgId,
          userId,
          tx
        )
        if (existingNow?.isActive) {
          throw new TxFailure(
            fail({
              error: Err.ORGANIZATION_INVITATION_ALREADY_MEMBER,
              msg: "You are already a member of this organization",
            })
          )
        }

        if (max !== null) {
          const active = await organizationUserService.countActive(
            row.orgId,
            "managed",
            tx
          )
          if (active >= max) {
            throw new TxFailure(
              fail({
                error: Err.ORGANIZATION_INVITATION_LIMIT_REACHED,
                msg: "The user limit has been reached",
              })
            )
          }
        }

        const memberResult = await organizationUserService.addMember(
          { orgId: row.orgId, userId, type: "managed" },
          tx
        )
        if (!memberResult.success) {
          throw new TxFailure(
            fail({
              error:
                memberResult.error ===
                OrganizationUserErrorCode.ORGANIZATION_USER_USERNAME_TAKEN
                  ? Err.ORGANIZATION_INVITATION_USERNAME_TAKEN
                  : Err.ORGANIZATION_INVITATION_ALREADY_MEMBER,
              msg:
                memberResult.error ===
                OrganizationUserErrorCode.ORGANIZATION_USER_USERNAME_TAKEN
                  ? "The username is already in use in this organization"
                  : "You are already a member of this organization",
            })
          )
        }

        const accepted = await repo.markAccepted(
          row.id,
          {
            acceptedOrgUserId: memberResult.data.id,
            inviteeUserId: userId,
            now,
          },
          tx
        )
        if (!accepted) {
          // Roll the member insert back with the invitation state.
          throw new TxFailure(
            fail({
              error: Err.ORGANIZATION_INVITATION_NOT_PENDING,
              msg: MSG.notPending,
            })
          )
        }
        await repo.revokeOtherPending(
          row.orgId,
          row.id,
          { inviteeUserId: userId, identifier: row.identifier },
          now,
          tx
        )
        return memberResult.data
      })
    } catch (err) {
      if (err instanceof TxFailure) return err.result
      throw err
    }


    /*
     * Grant the role the invitation promised (#706).
     *
     * The inviter's authority was judged when the invitation was created, and it is honored here: a
     * later change to the inviter's roles does not invalidate a grant that was legitimate when made,
     * and the invitee is not punished for it. The one thing that can still stop the grant is the role
     * itself - if it is gone, or its permission statements are no longer the ones the invitation was
     * issued against, the membership is accepted without it and the reason is recorded. A null
     * fingerprint (an invitation created before the column existed) is no verdict at all, so the role
     * is granted.
     */
    let withheld: { roleId: string; reason: string } | null = null
    if (row.roleId) {
      const currentFingerprint = await roleService.roleStatementsFingerprint(
        row.orgId,
        row.roleId
      )
      if (currentFingerprint === null) {
        withheld = {
          roleId: row.roleId,
          reason: "the role no longer exists in this organization",
        }
      } else if (row.roleFingerprint && currentFingerprint !== row.roleFingerprint) {
        withheld = {
          roleId: row.roleId,
          reason: "the role's permissions changed after the invitation was created",
        }
      }

      if (!withheld) {
        const inviterMember = await organizationUserService.findMemberById(
          row.orgId,
          row.invitedBy
        )
        // The service guards the write itself (#2136): the member must be an active managed member
        // of this organization and the role must be visible here. A refusal is treated like the
        // fingerprint mismatch above - the membership is accepted without the role, and the reason
        // is recorded - rather than failing an acceptance the invitee has already earned.
        const assigned = await roleService.assignRole({
          orgId: row.orgId,
          memberId: member.id,
          roleId: row.roleId,
          assignedByUserId: inviterMember?.userId ?? null,
        })
        if (!assigned.success) {
          withheld = { roleId: row.roleId, reason: `the grant was refused (${assigned.error})` }
          logger.warn(
            {
              orgId: row.orgId,
              invitationId: row.id,
              roleId: withheld.roleId,
              error: assigned.error,
              reason: withheld.reason,
            },
            "invitation accepted without its role: the grant was refused"
          )
        }
      } else {
        logger.warn(
          {
            orgId: row.orgId,
            invitationId: row.id,
            roleId: withheld.roleId,
            reason: withheld.reason,
          },
          "invitation accepted without its role: the role no longer matches what was granted"
        )
      }
    }

    await activityLog.log({
      action: ORG_INVITATION_AUDIT_EVENTS.ACCEPTED,
      actorId: userId,
      orgId: member.orgId,
      resource: "organization_invitation",
      resourceId: row.id,
      // A withheld role is part of what "accepted" means here, so it rides on the acceptance entry
      // rather than inventing an event type: a reviewer sees which case happened without reading code.
      ...(withheld
        ? { metadata: { roleWithheld: withheld.roleId, roleWithheldReason: withheld.reason } }
        : {}),
    })
    await activityLog.log({
      action: ORG_USER_AUDIT_EVENTS.JOINED,
      actorId: userId,
      orgId: member.orgId,
      resource: "organization_user",
      resourceId: member.id,
    })

    return ok({
      data: toOrganizationUserDto(member),
      msg: "You joined the organization",
    })
  }

  return {
    /* ------------------------------ manager side ------------------------------ */

    async create(
      actorId: string,
      orgId: string,
      input: CreateOrganizationInvitationInput
    ): Promise<Result<OrganizationInvitationDto, Code>> {
      if (!(await can(actorId, PERM.create, orgId))) return forbidden()

      const identifier = input.identifier.trim().toLowerCase()

      if (!input.roleId) {
        return fail({
          error: Err.ORGANIZATION_INVITATION_ROLE_NOT_FOUND,
          msg: "The specified role was not found",
        })
      }

      const roleResult = await roleService.getById(orgId, input.roleId)
      if (!roleResult.success) {
        return fail({
          error: Err.ORGANIZATION_INVITATION_ROLE_NOT_FOUND,
          msg: "The specified role was not found",
        })
      }

      /*
       * The role-grant policy, judged here rather than at acceptance (#706).
       *
       * An invitation is a promise to grant a role, so the inviter must be able to make that grant at
       * the moment they make it - the same question the roles route asks through setMemberRoles. Once
       * the invitation exists it was either validly issued or it was not, and a later change to the
       * inviter's own roles does not retroactively invalidate it. This is also the last moment the
       * refusal is useful: it happens before any mail goes out.
       */
      const grant = await roleService.canGrantRoles(orgId, actorId, [input.roleId])
      if (!grant.success) {
        return fail({
          error: Err.ORGANIZATION_INVITATION_FORBIDDEN,
          msg: "You can only invite with a role whose permissions you already have",
        })
      }

      /*
       * The snapshot (#706): what this role's permissions are right now. Stored on the invitation and
       * never rewritten, so acceptance can tell whether the role still means what it meant here. A
       * null fingerprint (role vanished between the check and the read) stores null, which acceptance
       * reads as "no verdict available".
       */
      const roleFingerprint = await roleService.roleStatementsFingerprint(orgId, input.roleId)

      // Check inviter membership
      const inviter = await organizationUserService.findMember(orgId, actorId)
      if (!inviter || !inviter.isActive) return forbidden()

      // Resolve invitee if account already exists
      const found = await users.findVerifiedByContact({
        identifier,
        email: identifier,
      })
      const inviteeUserId = found?.userId ?? null

      if (inviteeUserId) {
        const existing = await organizationUserService.findMember(
          orgId,
          inviteeUserId
        )
        if (existing?.isActive) {
          return fail({
            error: Err.ORGANIZATION_INVITATION_ALREADY_MEMBER,
            msg: "This person is already a member",
          })
        }
      }

      const now = clock()
      const issued = tokens.generate()

      /*
       * Seat limit, counted and spent in one locked transaction (#2144).
       *
       * The per-org advisory lock (the same `org_members:` lock accept takes)
       * serializes create/accept for this org, so the active + pending count
       * read here cannot be raced by a parallel create inserting between the
       * count and this insert. The plan maximum itself is read before the
       * transaction to keep the lock hold short; the counts are the race.
       */
      const max = await limits.getMax(orgId, "managedUsers")

      type CreateOutcome =
        | { failed: true; error: Code; msg: string }
        | {
            failed: false
            row: OrganizationInvitation
            org: { id: string; code: string; name: string }
          }
      let outcome: CreateOutcome
      try {
        outcome = await repo.transaction(async (tx) => {
          await organizationUserService.lockOrgMembership(orgId, tx)

          const org = await repo.findOrganization(orgId, tx)
          if (!org || org.deletedAt || org.status !== "active") {
            return {
              failed: true as const,
              error: Err.ORGANIZATION_INVITATION_ORGANIZATION_UNAVAILABLE,
              msg: MSG.orgUnavailable,
            }
          }

          await repo.expireStaleForTarget(
            orgId,
            { identifier, inviteeUserId },
            now,
            tx
          )

          if (max !== null) {
            const active = await organizationUserService.countActive(
              orgId,
              "managed",
              tx
            )
            const pending = await repo.countPending(orgId, now, tx)
            if (active + pending >= max) {
              return {
                failed: true as const,
                error: Err.ORGANIZATION_INVITATION_LIMIT_REACHED,
                msg: "The user limit has been reached",
              }
            }
          }

          const res = await repo.insert(
            {
              orgId,
              identifier,
              roleId: input.roleId,
              roleFingerprint,
              inviteeUserId,
              tokenHash: issued.hash,
              status: "pending",
              invitedBy: inviter.id,
              expiresAt: addDays(now, INVITATION_TTL_DAYS),
              lastSentAt: now,
              sendCount: 1,
            },
            tx
          )

          if (!res.ok) {
            // Thrown so the aborted transaction rolls back (see TxFailure).
            throw new TxFailure(
              fail({
                error: Err.ORGANIZATION_INVITATION_ALREADY_PENDING,
                msg: "There is already a pending invitation for this person",
              })
            )
          }

          return { failed: false as const, row: res.row, org }
        })
      } catch (err) {
        if (err instanceof TxFailure) return err.result
        throw err
      }

      if (outcome.failed) {
        return fail({ error: outcome.error, msg: outcome.msg })
      }

      await activityLog.log({
        action: ORG_INVITATION_AUDIT_EVENTS.CREATED,
        actorId,
        orgId,
        resource: "organization_invitation",
        resourceId: outcome.row.id,
        metadata: {
          identifier: outcome.row.identifier,
          roleId: outcome.row.roleId,
        },
      })

      const delivered = await deliver(
        deliveryOf(outcome.row, outcome.org, issued.token)
      )

      return ok({
        data: toOrganizationInvitationDto(outcome.row, now),
        msg: delivered
          ? "Invitation sent"
          : "Invitation created, but delivery failed. You can resend it",
      })
    },

    async list(
      actorId: string,
      orgId: string,
      query: OrganizationInvitationOffsetListQuery
    ): Promise<Result<OrganizationInvitationOffsetListResponse, Code>> {
      if (!(await can(actorId, PERM.read, orgId))) return forbidden()
      const now = clock()
      const { rows, total } = await repo.list(orgId, query, now)
      return ok({
        data: {
          items: rows.map((r) => toOrganizationInvitationDto(r, now)),
          page: query.page,
          pageSize: query.pageSize,
          total,
        },
        msg: "Invitations retrieved successfully",
      })
    },

    async revoke(
      actorId: string,
      orgId: string,
      invitationId: string
    ): Promise<Result<OrganizationInvitationDto, Code>> {
      if (!(await can(actorId, PERM.update, orgId))) return forbidden()
      const now = clock()

      const row = await repo.findInOrg(orgId, invitationId)
      if (!row) return notFound()
      if (row.status !== "pending") {
        return fail({
          error: Err.ORGANIZATION_INVITATION_NOT_PENDING,
          msg: MSG.notPending,
        })
      }

      const revoked = await repo.markRevoked(row.id, now)
      if (!revoked) {
        return fail({
          error: Err.ORGANIZATION_INVITATION_NOT_PENDING,
          msg: MSG.notPending,
        })
      }

      await activityLog.log({
        action: ORG_INVITATION_AUDIT_EVENTS.REVOKED,
        actorId,
        orgId,
        resource: "organization_invitation",
        resourceId: revoked.id,
      })

      return ok({
        data: toOrganizationInvitationDto(revoked, now),
        msg: "Invitation revoked",
      })
    },

    async resend(
      actorId: string,
      orgId: string,
      invitationId: string
    ): Promise<Result<OrganizationInvitationDto, Code>> {
      if (!(await can(actorId, PERM.update, orgId))) return forbidden()
      const now = clock()
      const issued = tokens.generate()

      const row = await repo.findInOrg(orgId, invitationId)
      if (!row) return notFound()
      if (row.status !== "pending") {
        return fail({
          error: Err.ORGANIZATION_INVITATION_NOT_PENDING,
          msg: MSG.notPending,
        })
      }
      if (row.expiresAt <= now) {
        await repo.markExpired(row.id)
        return fail({
          error: Err.ORGANIZATION_INVITATION_EXPIRED,
          msg: MSG.expired,
        })
      }
      if (row.sendCount >= MAX_SEND_COUNT) {
        return fail({
          error: Err.ORGANIZATION_INVITATION_RESEND_LIMIT_REACHED,
          msg: "This invitation was resent too many times",
        })
      }
      if (now.getTime() - row.lastSentAt.getTime() < RESEND_COOLDOWN_MS) {
        return fail({
          error: Err.ORGANIZATION_INVITATION_RESEND_TOO_SOON,
          msg: "Please wait before resending this invitation",
        })
      }

      const org = await repo.findOrganization(orgId)
      if (!org || org.deletedAt || org.status !== "active") {
        return fail({
          error: Err.ORGANIZATION_INVITATION_ORGANIZATION_UNAVAILABLE,
          msg: MSG.orgUnavailable,
        })
      }

      const rotated = await repo.rotateToken(row.id, {
        tokenHash: issued.hash,
        expiresAt: addDays(now, INVITATION_TTL_DAYS),
        now,
      })
      if (!rotated) {
        return fail({
          error: Err.ORGANIZATION_INVITATION_NOT_PENDING,
          msg: MSG.notPending,
        })
      }

      await activityLog.log({
        action: ORG_INVITATION_AUDIT_EVENTS.RESENT,
        actorId,
        orgId,
        resource: "organization_invitation",
        resourceId: rotated.id,
        metadata: { identifier: rotated.identifier },
      })

      const delivered = await deliver(
        deliveryOf(rotated, org, issued.token)
      )

      return ok({
        data: toOrganizationInvitationDto(rotated, now),
        msg: delivered
          ? "Invitation resent"
          : "Delivery failed. Try again shortly",
      })
    },

    /* ------------------------------ invitee side ------------------------------ */

    /** Public: what the sign-up / accept page shows for a link. */
    async preview(token: string): Promise<Result<InvitationPreviewDto, Code>> {
      const found = await repo.findPreviewByTokenHash(tokens.hash(token))
      if (!found) return notFound()
      const { invitation, org, roleName: previewRoleName } = found

      if (invitation.status !== "pending") {
        return fail({
          error:
            invitation.status === "expired"
              ? Err.ORGANIZATION_INVITATION_EXPIRED
              : Err.ORGANIZATION_INVITATION_NOT_PENDING,
          msg: invitation.status === "expired" ? MSG.expired : MSG.notPending,
        })
      }
      if (invitation.expiresAt <= clock()) {
        return fail({
          error: Err.ORGANIZATION_INVITATION_EXPIRED,
          msg: MSG.expired,
        })
      }
      if (org.deletedAt || org.status !== "active") {
        return fail({
          error: Err.ORGANIZATION_INVITATION_ORGANIZATION_UNAVAILABLE,
          msg: MSG.orgUnavailable,
        })
      }

      let roleName: string | null = previewRoleName ?? null
      if (!roleName && invitation.roleId) {
        const roleRes = await roleService.getById(
          invitation.orgId,
          invitation.roleId
        )
        if (roleRes.success) {
          roleName = roleRes.data.name
        }
      }

      return ok({
        data: toInvitationPreviewDto(invitation, org, roleName),
        msg: "Invitation retrieved successfully",
      })
    },

    async listMine(
      userId: string
    ): Promise<Result<{ items: MyInvitationDto[] }, Code>> {
      const rows = await repo.listPendingForUser(userId, clock())
      return ok({
        data: {
          items: rows.map(({ invitation, org, roleName }) =>
            toMyInvitationDto(invitation, org, roleName)
          ),
        },
        msg: "Invitations retrieved successfully",
      })
    },

    /** Accept from the dashboard inbox (invitation addressed to this user). */
    acceptMine(
      userId: string,
      invitationId: string,
      _input?: AcceptMyInvitationInput
    ) {
      return accept(userId, { kind: "id", id: invitationId })
    },

    /** Accept from an emailed link by a signed-in user. */
    acceptByToken(userId: string, input: AcceptInvitationByTokenInput) {
      return accept(userId, { kind: "token", token: input.token })
    },

    async decline(
      userId: string,
      invitationId: string
    ): Promise<Result<OrganizationInvitationDto, Code>> {
      const now = clock()
      const row = await repo.findForInvitee(invitationId, userId)
      if (!row) return notFound()
      if (row.status !== "pending") {
        return fail({
          error: Err.ORGANIZATION_INVITATION_NOT_PENDING,
          msg: MSG.notPending,
        })
      }
      if (row.expiresAt <= now) {
        await repo.markExpired(row.id)
        return fail({
          error: Err.ORGANIZATION_INVITATION_EXPIRED,
          msg: MSG.expired,
        })
      }

      const declined = await repo.markDeclined(row.id, now)
      if (!declined) {
        return fail({
          error: Err.ORGANIZATION_INVITATION_NOT_PENDING,
          msg: MSG.notPending,
        })
      }

      await activityLog.log({
        action: ORG_INVITATION_AUDIT_EVENTS.DECLINED,
        actorId: userId,
        orgId: declined.orgId,
        resource: "organization_invitation",
        resourceId: declined.id,
      })

      return ok({
        data: toOrganizationInvitationDto(declined, now),
        msg: "Invitation declined",
      })
    },

    /* ------------------------------ system hooks ------------------------------ */

    async linkPendingInvitations(
      userId: string,
      contact: {
        identifier?: string | null
        email?: string | null
        phone?: string | null
      }
    ): Promise<number> {
      const now = clock()
      const identifier = contact.identifier ?? contact.email ?? contact.phone
      const candidates = await repo.findLinkCandidates({ identifier }, now)
      if (!candidates.length) return 0
      const alreadyLinkedOrgs = new Set(
        await repo.listPendingOrgIdsForUser(userId, now)
      )
      const ids: string[] = []
      for (const c of candidates) {
        if (alreadyLinkedOrgs.has(c.orgId)) continue
        alreadyLinkedOrgs.add(c.orgId)
        ids.push(c.id)
      }
      return repo.linkInvitee(ids, userId)
    },

    expireDueInvitations(): Promise<number> {
      return repo.expireAllDue(clock())
    },
  }
}
